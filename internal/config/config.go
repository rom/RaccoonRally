// Package config loads and validates the Raccoon Rally server configuration.
//
// Sources, later ones win: built-in defaults, the JSON configuration file
// (-config or RACCOONRALLY_CONFIG), RACCOONRALLY_* environment variables, and
// command line flags that were given explicitly. Every setting has the same
// name in all three places: the flag "-tls-cert" is "tlsCert" in the file and
// RACCOONRALLY_TLS_CERT in the environment.
package config

import (
	"bytes"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net"
	"net/netip"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// Levels is the number of levels of the game.
const Levels = 40

// Difficulties in increasing order. Score lists are kept per difficulty.
var Difficulties = []string{"super-easy", "easy", "normal", "hard", "super-hard", "insane"}

// Languages the client is translated into.
var Languages = []string{"en", "sv"}

// Themes the client knows (web/css).
var Themes = []string{"classic", "night", "neon", "forest", "high-contrast"}

// EnvPrefix prefixes every environment variable.
const EnvPrefix = "RACCOONRALLY_"

// Duration is a time.Duration that (un)marshals as a Go duration string.
type Duration struct{ time.Duration }

// UnmarshalJSON accepts "15s" style strings and plain numbers (seconds).
func (d *Duration) UnmarshalJSON(b []byte) error {
	var s string
	if err := json.Unmarshal(b, &s); err == nil {
		v, err := time.ParseDuration(s)
		if err != nil {
			return err
		}
		d.Duration = v
		return nil
	}
	var n float64
	if err := json.Unmarshal(b, &n); err != nil {
		return errors.New(`duration must be a string like "15s" or a number of seconds`)
	}
	d.Duration = time.Duration(n * float64(time.Second))
	return nil
}

// MarshalJSON writes the duration as a string.
func (d Duration) MarshalJSON() ([]byte, error) { return json.Marshal(d.String()) }

// Config is the complete server configuration.
type Config struct {
	// network
	Listen           string `json:"listen"`
	Port             int    `json:"port"`
	TLSCert          string `json:"tlsCert"`
	TLSKey           string `json:"tlsKey"`
	RedirectHTTPPort int    `json:"redirectHttpPort"`

	TrustedProxies    []string `json:"trustedProxies"`
	TrustProxyHeaders bool     `json:"trustProxyHeaders"`

	// state
	DataDir    string `json:"dataDir"`
	ScoresFile string `json:"scoresFile"`
	MaxScores  int    `json:"maxScores"`

	// game defaults handed to the client
	Lang        string `json:"lang"`
	Difficulty  string `json:"difficulty"`
	Demo        bool   `json:"demo"`
	DemoIdle    int    `json:"demoIdle"`
	StartLevel  int    `json:"startLevel"`
	UnlockAll   bool   `json:"unlockAll"`
	MusicVolume int    `json:"musicVolume"`
	SFXVolume   int    `json:"sfxVolume"`
	Theme       string `json:"theme"`
	LauncherURL string `json:"launcherUrl"`

	// HTTP
	FrameAncestors string   `json:"frameAncestors"`
	ReadTimeout    Duration `json:"readTimeout"`
	WriteTimeout   Duration `json:"writeTimeout"`
	IdleTimeout    Duration `json:"idleTimeout"`
	MaxBody        int64    `json:"maxBody"`
	RateLimit      int      `json:"rateLimit"`

	// logging
	LogLevel  string `json:"logLevel"`
	LogFormat string `json:"logFormat"`

	// sandbox
	Sandbox       bool   `json:"sandbox"`
	SandboxStrict bool   `json:"sandboxStrict"`
	User          string `json:"user"`
	Group         string `json:"group"`

	proxies []netip.Prefix // parsed TrustedProxies
}

// Options are command line switches that are not configuration settings.
type Options struct {
	ConfigFile  string
	PrintConfig bool
	Version     bool
	WriteConfig string
}

// Default returns the built-in defaults.
func Default() *Config {
	return &Config{
		Listen: "0.0.0.0", Port: 8080, DataDir: "data", MaxScores: 100,
		Lang: "en", Difficulty: "normal", DemoIdle: 45, StartLevel: 1,
		MusicVolume: 70, SFXVolume: 80, Theme: "classic",
		FrameAncestors: "'self'",
		ReadTimeout:    Duration{15 * time.Second},
		WriteTimeout:   Duration{30 * time.Second},
		IdleTimeout:    Duration{120 * time.Second},
		MaxBody:        16384, RateLimit: 12,
		LogLevel: "info", LogFormat: "text",
		Sandbox: true,
	}
}

// option describes one setting: its flag name, help text and how a string
// (from a flag or an environment variable) is applied.
type option struct {
	name   string // flag name; JSON key is the camelCase form
	usage  string
	arg    string // value placeholder in -help ("" for booleans)
	isBool bool
	set    func(c *Config, v string) error
}

func strOpt(name, usage string, f func(*Config) *string) option {
	return option{name: name, usage: usage, arg: "string", set: func(c *Config, v string) error { *f(c) = v; return nil }}
}

func intOpt(name, usage string, f func(*Config) *int) option {
	return option{name: name, usage: usage, arg: "int", set: func(c *Config, v string) error {
		n, err := strconv.Atoi(strings.TrimSpace(v))
		if err != nil {
			return fmt.Errorf("not an integer: %q", v)
		}
		*f(c) = n
		return nil
	}}
}

func boolOpt(name, usage string, f func(*Config) *bool) option {
	return option{name: name, usage: usage, isBool: true, set: func(c *Config, v string) error {
		b, err := strconv.ParseBool(strings.TrimSpace(v))
		if err != nil {
			return fmt.Errorf("not a boolean: %q", v)
		}
		*f(c) = b
		return nil
	}}
}

func durOpt(name, usage string, f func(*Config) *Duration) option {
	return option{name: name, usage: usage, arg: "duration", set: func(c *Config, v string) error {
		d, err := time.ParseDuration(strings.TrimSpace(v))
		if err != nil {
			return err
		}
		f(c).Duration = d
		return nil
	}}
}

// options lists every setting in the order of -help and -write-config.
var options = []option{
	strOpt("listen", "listen address (IP or host name)", func(c *Config) *string { return &c.Listen }),
	intOpt("port", "listen port (0 = any free port)", func(c *Config) *int { return &c.Port }),
	strOpt("data-dir", "directory for persistent state (scores)", func(c *Config) *string { return &c.DataDir }),
	strOpt("tls-cert", "TLS certificate chain (PEM); HTTPS when -tls-cert and -tls-key are set; SIGHUP reloads it", func(c *Config) *string { return &c.TLSCert }),
	strOpt("tls-key", "TLS private key (PEM)", func(c *Config) *string { return &c.TLSKey }),
	intOpt("redirect-http-port", "extra plain HTTP port redirecting to HTTPS (0 = off; needs TLS)", func(c *Config) *int { return &c.RedirectHTTPPort }),
	{name: "trusted-proxies", arg: "list", usage: "comma separated CIDRs/IPs of reverse proxies whose X-Forwarded-For is honoured",
		set: func(c *Config, v string) error { c.TrustedProxies = splitList(v); return nil }},
	boolOpt("trust-proxy-headers", "honour X-Forwarded-For from every client (only behind a proxy that overwrites it)", func(c *Config) *bool { return &c.TrustProxyHeaders }),
	strOpt("lang", "default UI language: "+strings.Join(Languages, ", "), func(c *Config) *string { return &c.Lang }),
	strOpt("difficulty", "default difficulty: "+strings.Join(Difficulties, ", "), func(c *Config) *string { return &c.Difficulty }),
	boolOpt("demo", "start the client straight into demo mode", func(c *Config) *bool { return &c.Demo }),
	intOpt("demo-idle", "seconds of title screen idle time before the demo starts (0 = never)", func(c *Config) *int { return &c.DemoIdle }),
	intOpt("start-level", fmt.Sprintf("level the game starts at (1..%d, for testing)", Levels), func(c *Config) *int { return &c.StartLevel }),
	boolOpt("unlock-all", "make every level selectable", func(c *Config) *bool { return &c.UnlockAll }),
	intOpt("music-volume", "default music volume 0..100", func(c *Config) *int { return &c.MusicVolume }),
	intOpt("sfx-volume", "default sound effect volume 0..100", func(c *Config) *int { return &c.SFXVolume }),
	strOpt("theme", "default colour theme: "+strings.Join(Themes, ", "), func(c *Config) *string { return &c.Theme }),
	intOpt("max-scores", "scores kept per difficulty", func(c *Config) *int { return &c.MaxScores }),
	strOpt("scores-file", "score list file (default <data-dir>/scores.json)", func(c *Config) *string { return &c.ScoresFile }),
	strOpt("launcher-url", "URL the client returns to on Quit when not framed by a launcher (http(s) URL or /path)", func(c *Config) *string { return &c.LauncherURL }),
	strOpt("frame-ancestors", "CSP frame-ancestors sources allowed to embed the game", func(c *Config) *string { return &c.FrameAncestors }),
	strOpt("log-level", "debug, info, warn or error", func(c *Config) *string { return &c.LogLevel }),
	strOpt("log-format", "text or json", func(c *Config) *string { return &c.LogFormat }),
	durOpt("read-timeout", "HTTP read timeout", func(c *Config) *Duration { return &c.ReadTimeout }),
	durOpt("write-timeout", "HTTP write timeout", func(c *Config) *Duration { return &c.WriteTimeout }),
	durOpt("idle-timeout", "HTTP keep-alive idle timeout", func(c *Config) *Duration { return &c.IdleTimeout }),
	{name: "max-body", arg: "bytes", usage: "maximum request body in bytes", set: func(c *Config, v string) error {
		n, err := strconv.ParseInt(strings.TrimSpace(v), 10, 64)
		if err != nil {
			return fmt.Errorf("not an integer: %q", v)
		}
		c.MaxBody = n
		return nil
	}},
	intOpt("rate-limit", "score submissions per minute per client IP (0 = unlimited)", func(c *Config) *int { return &c.RateLimit }),
	boolOpt("sandbox", "confine the process after start (Landlock, seccomp, no_new_privs, no capabilities)", func(c *Config) *bool { return &c.Sandbox }),
	boolOpt("sandbox-strict", "fail when a sandbox mechanism is unavailable instead of warning", func(c *Config) *bool { return &c.SandboxStrict }),
	strOpt("user", "user to switch to after binding when started as root", func(c *Config) *string { return &c.User }),
	strOpt("group", "group to switch to (default: the user's primary group)", func(c *Config) *string { return &c.Group }),
}

// JSONKey returns the configuration file key of a flag name ("tls-cert" ->
// "tlsCert"; acronyms follow the struct tags).
func JSONKey(flagName string) string {
	switch flagName {
	case "sfx-volume":
		return "sfxVolume"
	case "launcher-url":
		return "launcherUrl"
	case "redirect-http-port":
		return "redirectHttpPort"
	}
	parts := strings.Split(flagName, "-")
	for i := 1; i < len(parts); i++ {
		parts[i] = strings.ToUpper(parts[i][:1]) + parts[i][1:]
	}
	return strings.Join(parts, "")
}

// EnvName returns the environment variable of a flag name.
func EnvName(flagName string) string {
	return EnvPrefix + strings.ToUpper(strings.ReplaceAll(flagName, "-", "_"))
}

// FlagNames returns every configuration flag (without -config and the
// other one-shot switches).
func FlagNames() []string {
	out := make([]string, len(options))
	for i, o := range options {
		out[i] = o.name
	}
	return out
}

// rawValue records a flag's value; it is applied after the file and the
// environment so that explicit flags win.
type rawValue struct {
	v      string
	isBool bool
}

func (r *rawValue) String() string     { return r.v }
func (r *rawValue) Set(s string) error { r.v = s; return nil }
func (r *rawValue) IsBoolFlag() bool   { return r.isBool }

// Load reads the configuration from all sources. It does not validate;
// call Validate.
func Load(args []string, env func(string) (string, bool), stderr io.Writer) (*Config, Options, error) {
	var o Options
	cfg := Default()

	fs := flag.NewFlagSet("raccoonrally", flag.ContinueOnError)
	fs.SetOutput(stderr)
	fs.StringVar(&o.ConfigFile, "config", "", "JSON configuration file (env "+EnvPrefix+"CONFIG)")
	fs.BoolVar(&o.PrintConfig, "print-config", false, "print the effective configuration as JSON and exit")
	fs.BoolVar(&o.Version, "version", false, "print the version and exit")
	fs.StringVar(&o.WriteConfig, "write-config", "", "write a configuration file with every default and its description to `path` (- = stdout) and exit")
	raw := map[string]*rawValue{}
	defaults := defaultStrings()
	for _, op := range options {
		rv := &rawValue{isBool: op.isBool}
		raw[op.name] = rv
		usage := fmt.Sprintf("%s (env %s, default %s)", op.usage, EnvName(op.name), defaults[op.name])
		if op.arg != "" {
			// flag shows a back-quoted word as the value placeholder
			usage = fmt.Sprintf("%s (`%s`; env %s, default %s)", op.usage, op.arg, EnvName(op.name), defaults[op.name])
		}
		fs.Var(rv, op.name, usage)
	}
	fs.Usage = func() {
		fmt.Fprintf(stderr, "Usage: raccoonrally [flags]\n\nRaccoon Rally game server. Flags override %s* environment variables,\nwhich override the -config file, which overrides the defaults.\n\n", EnvPrefix)
		fs.PrintDefaults()
	}
	if err := fs.Parse(args); err != nil {
		return nil, o, err
	}
	if fs.NArg() > 0 {
		return nil, o, fmt.Errorf("unexpected arguments: %v", fs.Args())
	}
	if o.ConfigFile == "" {
		if v, ok := env(EnvPrefix + "CONFIG"); ok {
			o.ConfigFile = v
		}
	}
	if o.ConfigFile != "" {
		if err := cfg.loadFile(o.ConfigFile); err != nil {
			return nil, o, err
		}
	}
	for _, op := range options {
		if v, ok := env(EnvName(op.name)); ok && v != "" {
			if err := op.set(cfg, v); err != nil {
				return nil, o, fmt.Errorf("%s: %w", EnvName(op.name), err)
			}
		}
	}
	var ferr error
	fs.Visit(func(f *flag.Flag) {
		rv, ok := raw[f.Name]
		if !ok || ferr != nil {
			return
		}
		for _, op := range options {
			if op.name == f.Name {
				if err := op.set(cfg, rv.v); err != nil {
					ferr = fmt.Errorf("-%s: %w", f.Name, err)
				}
			}
		}
	})
	if ferr != nil {
		return nil, o, ferr
	}
	return cfg, o, nil
}

// loadFile merges a JSON configuration file into c. Keys starting with "_"
// are comments; unknown keys are errors. Relative paths in the file are
// relative to the file's directory.
func (c *Config) loadFile(path string) error {
	b, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	var m map[string]json.RawMessage
	if err := json.Unmarshal(b, &m); err != nil {
		return fmt.Errorf("%s: %w", path, err)
	}
	for k := range m {
		if strings.HasPrefix(k, "_") {
			delete(m, k)
		}
	}
	clean, _ := json.Marshal(m)
	dec := json.NewDecoder(bytes.NewReader(clean))
	dec.DisallowUnknownFields()
	if err := dec.Decode(c); err != nil {
		return fmt.Errorf("%s: %w", path, err)
	}
	abs, err := filepath.Abs(path)
	if err != nil {
		return err
	}
	base := filepath.Dir(abs)
	for key, p := range map[string]*string{
		"dataDir": &c.DataDir, "scoresFile": &c.ScoresFile, "tlsCert": &c.TLSCert, "tlsKey": &c.TLSKey,
	} {
		if _, inFile := m[key]; inFile && *p != "" && !filepath.IsAbs(*p) {
			*p = filepath.Join(base, *p)
		}
	}
	return nil
}

// defaultStrings renders the default of every option for -help.
func defaultStrings() map[string]string {
	b, _ := json.Marshal(Default())
	var m map[string]json.RawMessage
	_ = json.Unmarshal(b, &m)
	out := map[string]string{}
	for _, op := range options {
		v := string(m[JSONKey(op.name)])
		if v == `""` || v == "null" || v == "[]" {
			v = "none"
		}
		out[op.name] = v
	}
	return out
}

// WriteTemplate writes a configuration file containing every setting with
// its default and, as "_key" entries, its description.
func WriteTemplate(w io.Writer) error {
	b, err := json.Marshal(Default())
	if err != nil {
		return err
	}
	var m map[string]json.RawMessage
	if err := json.Unmarshal(b, &m); err != nil {
		return err
	}
	var buf bytes.Buffer
	buf.WriteString("{\n")
	buf.WriteString(`  "_comment": "Raccoon Rally configuration. Keys starting with _ are comments. Flags and RACCOONRALLY_* environment variables override these values.",` + "\n")
	for i, op := range options {
		key := JSONKey(op.name)
		val := m[key]
		if string(val) == "null" {
			val = json.RawMessage("[]")
		}
		desc, _ := json.Marshal(fmt.Sprintf("-%s / %s: %s", op.name, EnvName(op.name), op.usage))
		fmt.Fprintf(&buf, "  %q: %s,\n  %q: %s", "_"+key, desc, key, val)
		if i < len(options)-1 {
			buf.WriteString(",")
		}
		buf.WriteString("\n")
	}
	buf.WriteString("}\n")
	_, err = w.Write(buf.Bytes())
	return err
}

var (
	hostRe = regexp.MustCompile(`^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$`)
	userRe = regexp.MustCompile(`^[a-z_][a-z0-9_-]{0,31}\$?$`)
	// CSP source expressions: keywords, schemes and host sources.
	cspKeywordRe = regexp.MustCompile(`^'(self|none)'$`)
	cspSchemeRe  = regexp.MustCompile(`^[a-z][a-z0-9+.-]*:$`)
	cspHostRe    = regexp.MustCompile(`^([a-z][a-z0-9+.-]*://)?(\*\.)?[A-Za-z0-9.-]+(:(\d{1,5}|\*))?(/[A-Za-z0-9._~/-]*)?$|^\*$`)
)

// Validate checks every setting and fills in derived values. All problems
// are reported at once.
func (c *Config) Validate() error {
	var errs []error
	bad := func(format string, a ...any) { errs = append(errs, fmt.Errorf(format, a...)) }

	if c.Listen != "" && net.ParseIP(c.Listen) == nil && !hostRe.MatchString(c.Listen) {
		bad("listen: %q is neither an IP address nor a host name", c.Listen)
	}
	if c.Port < 0 || c.Port > 65535 {
		bad("port: %d out of range 0..65535", c.Port)
	}
	if (c.TLSCert == "") != (c.TLSKey == "") {
		bad("tlsCert and tlsKey must be set together")
	}
	if c.RedirectHTTPPort < 0 || c.RedirectHTTPPort > 65535 {
		bad("redirectHttpPort: %d out of range 0..65535", c.RedirectHTTPPort)
	} else if c.RedirectHTTPPort != 0 {
		if !c.TLS() {
			bad("redirectHttpPort needs TLS (tlsCert and tlsKey)")
		}
		if c.RedirectHTTPPort == c.Port {
			bad("redirectHttpPort must differ from port")
		}
	}
	c.proxies = nil
	for _, p := range c.TrustedProxies {
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		pfx, err := netip.ParsePrefix(p)
		if err != nil {
			a, aerr := netip.ParseAddr(p)
			if aerr != nil {
				bad("trustedProxies: %q is not a CIDR or IP address", p)
				continue
			}
			pfx = netip.PrefixFrom(a, a.BitLen())
		}
		c.proxies = append(c.proxies, pfx.Masked())
	}
	if c.DataDir == "" {
		bad("dataDir must not be empty")
	}
	if c.MaxScores < 1 || c.MaxScores > 10000 {
		bad("maxScores: %d out of range 1..10000", c.MaxScores)
	}
	if !slices.Contains(Languages, c.Lang) {
		bad("lang: %q is not one of %s", c.Lang, strings.Join(Languages, ", "))
	}
	if !slices.Contains(Difficulties, c.Difficulty) {
		bad("difficulty: %q is not one of %s", c.Difficulty, strings.Join(Difficulties, ", "))
	}
	if c.DemoIdle < 0 || c.DemoIdle > 3600 {
		bad("demoIdle: %d out of range 0..3600 seconds", c.DemoIdle)
	}
	if c.StartLevel < 1 || c.StartLevel > Levels {
		bad("startLevel: %d out of range 1..%d", c.StartLevel, Levels)
	}
	if c.MusicVolume < 0 || c.MusicVolume > 100 {
		bad("musicVolume: %d out of range 0..100", c.MusicVolume)
	}
	if c.SFXVolume < 0 || c.SFXVolume > 100 {
		bad("sfxVolume: %d out of range 0..100", c.SFXVolume)
	}
	if !slices.Contains(Themes, c.Theme) {
		bad("theme: %q is not one of %s", c.Theme, strings.Join(Themes, ", "))
	}
	if err := validLauncherURL(c.LauncherURL); err != nil {
		bad("launcherUrl: %v", err)
	}
	if err := validFrameAncestors(c.FrameAncestors); err != nil {
		bad("frameAncestors: %v", err)
	}
	if !slices.Contains([]string{"debug", "info", "warn", "error"}, c.LogLevel) {
		bad("logLevel: %q is not one of debug, info, warn, error", c.LogLevel)
	}
	if c.LogFormat != "text" && c.LogFormat != "json" {
		bad("logFormat: %q is not text or json", c.LogFormat)
	}
	for _, d := range []struct {
		name string
		v    time.Duration
	}{{"readTimeout", c.ReadTimeout.Duration}, {"writeTimeout", c.WriteTimeout.Duration}, {"idleTimeout", c.IdleTimeout.Duration}} {
		if d.v < time.Second || d.v > time.Hour {
			bad("%s: %s out of range 1s..1h", d.name, d.v)
		}
	}
	if c.MaxBody < 256 || c.MaxBody > 1<<20 {
		bad("maxBody: %d out of range 256..1048576", c.MaxBody)
	}
	if c.RateLimit < 0 || c.RateLimit > 100000 {
		bad("rateLimit: %d out of range 0..100000", c.RateLimit)
	}
	if c.User != "" && !userRe.MatchString(c.User) {
		bad("user: %q is not a valid user name", c.User)
	}
	if c.Group != "" && !userRe.MatchString(c.Group) {
		bad("group: %q is not a valid group name", c.Group)
	}
	if c.Group != "" && c.User == "" {
		bad("group needs user")
	}
	if c.ScoresFile == "" && c.DataDir != "" {
		c.ScoresFile = filepath.Join(c.DataDir, "scores.json")
	}
	return errors.Join(errs...)
}

func validLauncherURL(s string) error {
	if s == "" {
		return nil
	}
	if strings.ContainsAny(s, " \t\r\n\"'<>\\") {
		return errors.New("contains invalid characters")
	}
	if strings.HasPrefix(s, "/") && !strings.HasPrefix(s, "//") {
		return nil
	}
	u, err := url.Parse(s)
	if err != nil {
		return err
	}
	if (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil {
		return errors.New("must be an absolute http(s) URL without credentials or a path starting with /")
	}
	return nil
}

func validFrameAncestors(s string) error {
	toks := strings.Fields(s)
	if len(toks) == 0 {
		return errors.New("must not be empty (use 'none' to forbid framing)")
	}
	for _, t := range toks {
		if !cspKeywordRe.MatchString(t) && !cspSchemeRe.MatchString(t) && !cspHostRe.MatchString(t) {
			return fmt.Errorf("%q is not a valid CSP source", t)
		}
		if t == "'none'" && len(toks) > 1 {
			return errors.New("'none' must stand alone")
		}
	}
	return nil
}

func splitList(v string) []string {
	var out []string
	for _, p := range strings.Split(v, ",") {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

// TLS reports whether HTTPS is configured.
func (c *Config) TLS() bool { return c.TLSCert != "" && c.TLSKey != "" }

// Addr is the main listen address.
func (c *Config) Addr() string { return net.JoinHostPort(c.Listen, strconv.Itoa(c.Port)) }

// RedirectAddr is the HTTP redirect listener's address.
func (c *Config) RedirectAddr() string {
	return net.JoinHostPort(c.Listen, strconv.Itoa(c.RedirectHTTPPort))
}

// TrustedProxy reports whether addr belongs to a trusted proxy. Validate
// must have been called.
func (c *Config) TrustedProxy(addr netip.Addr) bool {
	addr = addr.Unmap()
	for _, p := range c.proxies {
		if p.Contains(addr) {
			return true
		}
	}
	return false
}
