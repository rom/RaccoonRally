package config

import (
	"bytes"
	"encoding/json"
	"io"
	"net/netip"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func noEnv(string) (string, bool) { return "", false }

func envMap(m map[string]string) func(string) (string, bool) {
	return func(k string) (string, bool) { v, ok := m[k]; return v, ok }
}

func load(t *testing.T, args []string, env func(string) (string, bool)) *Config {
	t.Helper()
	c, _, err := Load(args, env, io.Discard)
	if err != nil {
		t.Fatalf("Load(%v): %v", args, err)
	}
	return c
}

func writeFile(t *testing.T, body string) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), "rr.json")
	if err := os.WriteFile(p, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	return p
}

func TestDefaults(t *testing.T) {
	c := load(t, nil, noEnv)
	if err := c.Validate(); err != nil {
		t.Fatal(err)
	}
	if c.Listen != "0.0.0.0" || c.Port != 8080 || c.DataDir != "data" || c.Lang != "en" ||
		c.Difficulty != "normal" || c.DemoIdle != 45 || c.StartLevel != 1 || c.MusicVolume != 70 ||
		c.SFXVolume != 80 || c.Theme != "classic" || c.MaxScores != 100 || c.FrameAncestors != "'self'" ||
		c.MaxBody != 16384 || c.RateLimit != 12 || !c.Sandbox || c.SandboxStrict {
		t.Fatalf("unexpected defaults: %+v", c)
	}
	if c.ScoresFile != filepath.Join("data", "scores.json") {
		t.Fatalf("scores file %q", c.ScoresFile)
	}
	if c.TLS() {
		t.Fatal("TLS on by default")
	}
}

func TestPrecedence(t *testing.T) {
	file := writeFile(t, `{"_note":"comment","port": 7000, "lang": "sv", "theme": "night", "musicVolume": 10,
		"readTimeout": "5s", "trustedProxies": ["10.0.0.0/8"], "dataDir": "state"}`)
	env := envMap(map[string]string{
		"RACCOONRALLY_PORT":         "7100",
		"RACCOONRALLY_THEME":        "neon",
		"RACCOONRALLY_DEMO":         "true",
		"RACCOONRALLY_READ_TIMEOUT": "7s",
	})

	// file only
	c := load(t, []string{"-config", file}, noEnv)
	if c.Port != 7000 || c.Lang != "sv" || c.Theme != "night" || c.MusicVolume != 10 || c.ReadTimeout.Duration != 5*time.Second {
		t.Fatalf("file not applied: %+v", c)
	}
	if want := filepath.Join(filepath.Dir(file), "state"); c.DataDir != want {
		t.Fatalf("relative dataDir in file: got %q, want %q", c.DataDir, want)
	}

	// env overrides file
	c = load(t, []string{"-config", file}, env)
	if c.Port != 7100 || c.Theme != "neon" || !c.Demo || c.Lang != "sv" || c.ReadTimeout.Duration != 7*time.Second {
		t.Fatalf("env not applied: %+v", c)
	}

	// explicit flags override env, also when set to the default value
	c = load(t, []string{"-config", file, "-port", "8080", "-demo=false", "-theme", "forest", "-trusted-proxies", "127.0.0.1/32, ::1"}, env)
	if c.Port != 8080 || c.Demo || c.Theme != "forest" || c.MusicVolume != 10 {
		t.Fatalf("flags not applied: %+v", c)
	}
	if err := c.Validate(); err != nil {
		t.Fatal(err)
	}
	if !c.TrustedProxy(netip.MustParseAddr("::1")) || !c.TrustedProxy(netip.MustParseAddr("127.0.0.1")) ||
		c.TrustedProxy(netip.MustParseAddr("10.1.2.3")) {
		t.Fatalf("trusted proxies: %v", c.TrustedProxies)
	}

	// config file from the environment
	c = load(t, nil, envMap(map[string]string{"RACCOONRALLY_CONFIG": file}))
	if c.Port != 7000 {
		t.Fatal("RACCOONRALLY_CONFIG ignored")
	}
}

func TestLoadErrors(t *testing.T) {
	for name, tc := range map[string]struct {
		args []string
		env  map[string]string
		file string
	}{
		"unknown key":   {file: `{"prot": 1}`},
		"bad json":      {file: `{"port": }`},
		"bad duration":  {file: `{"idleTimeout": "soon"}`},
		"bad flag int":  {args: []string{"-port", "x"}},
		"bad env bool":  {env: map[string]string{"RACCOONRALLY_DEMO": "maybe"}},
		"unknown flag":  {args: []string{"-nope"}},
		"stray arg":     {args: []string{"extra"}},
		"missing file":  {args: []string{"-config", "/nonexistent/rr.json"}},
		"bad flag dur.": {args: []string{"-write-timeout", "10"}},
	} {
		t.Run(name, func(t *testing.T) {
			args := tc.args
			if tc.file != "" {
				args = append([]string{"-config", writeFile(t, tc.file)}, args...)
			}
			if _, _, err := Load(args, envMap(tc.env), io.Discard); err == nil {
				t.Fatal("expected an error")
			}
		})
	}
}

func TestValidate(t *testing.T) {
	bad := map[string]func(*Config){
		"port":            func(c *Config) { c.Port = 70000 },
		"listen":          func(c *Config) { c.Listen = "bad host!" },
		"tls half":        func(c *Config) { c.TLSCert = "a.pem" },
		"redirect no tls": func(c *Config) { c.RedirectHTTPPort = 8081 },
		"proxy":           func(c *Config) { c.TrustedProxies = []string{"10.0.0.0/33"} },
		"lang":            func(c *Config) { c.Lang = "de" },
		"difficulty":      func(c *Config) { c.Difficulty = "medium" },
		"demo idle":       func(c *Config) { c.DemoIdle = -1 },
		"start level 0":   func(c *Config) { c.StartLevel = 0 },
		"start level 41":  func(c *Config) { c.StartLevel = 41 },
		"music":           func(c *Config) { c.MusicVolume = 101 },
		"sfx":             func(c *Config) { c.SFXVolume = -1 },
		"theme":           func(c *Config) { c.Theme = "pink" },
		"max scores":      func(c *Config) { c.MaxScores = 0 },
		"launcher js":     func(c *Config) { c.LauncherURL = "javascript:alert(1)" },
		"launcher proto":  func(c *Config) { c.LauncherURL = "//evil.example" },
		"frame inject":    func(c *Config) { c.FrameAncestors = "'self'; script-src *" },
		"frame none mix":  func(c *Config) { c.FrameAncestors = "'none' 'self'" },
		"frame empty":     func(c *Config) { c.FrameAncestors = " " },
		"log level":       func(c *Config) { c.LogLevel = "loud" },
		"log format":      func(c *Config) { c.LogFormat = "xml" },
		"read timeout":    func(c *Config) { c.ReadTimeout.Duration = 0 },
		"max body":        func(c *Config) { c.MaxBody = 10 },
		"rate":            func(c *Config) { c.RateLimit = -1 },
		"user":            func(c *Config) { c.User = "root;rm" },
		"group no user":   func(c *Config) { c.Group = "games" },
		"data dir":        func(c *Config) { c.DataDir = "" },
	}
	for name, mod := range bad {
		t.Run(name, func(t *testing.T) {
			c := Default()
			mod(c)
			if err := c.Validate(); err == nil {
				t.Fatal("expected a validation error")
			}
		})
	}
	good := map[string]func(*Config){
		"tls+redirect":   func(c *Config) { c.TLSCert, c.TLSKey, c.RedirectHTTPPort = "c.pem", "k.pem", 8081 },
		"launcher http":  func(c *Config) { c.LauncherURL = "https://arcade.example:8080/" },
		"launcher path":  func(c *Config) { c.LauncherURL = "/" },
		"frame list":     func(c *Config) { c.FrameAncestors = "'self' https://arcade.example:8080 http://localhost:*" },
		"listen v6":      func(c *Config) { c.Listen = "::1" },
		"listen host":    func(c *Config) { c.Listen = "localhost" },
		"proxy bare ip":  func(c *Config) { c.TrustedProxies = []string{"192.168.1.1", "fd00::/8"} },
		"insane level40": func(c *Config) { c.Difficulty, c.StartLevel = "insane", 40 },
		"port 0":         func(c *Config) { c.Port = 0 },
	}
	for name, mod := range good {
		t.Run(name, func(t *testing.T) {
			c := Default()
			mod(c)
			if err := c.Validate(); err != nil {
				t.Fatal(err)
			}
		})
	}
}

// Every flag has a JSON key and the template round-trips through Load.
func TestTemplate(t *testing.T) {
	var buf bytes.Buffer
	if err := WriteTemplate(&buf); err != nil {
		t.Fatal(err)
	}
	var m map[string]json.RawMessage
	if err := json.Unmarshal(buf.Bytes(), &m); err != nil {
		t.Fatalf("template is not JSON: %v\n%s", err, buf.String())
	}
	b, _ := json.Marshal(Default())
	var fields map[string]json.RawMessage
	_ = json.Unmarshal(b, &fields)
	if len(fields) != len(FlagNames()) {
		t.Fatalf("%d config fields but %d flags", len(fields), len(FlagNames()))
	}
	for _, f := range FlagNames() {
		k := JSONKey(f)
		if _, ok := fields[k]; !ok {
			t.Errorf("flag -%s maps to unknown key %q", f, k)
		}
		if _, ok := m[k]; !ok {
			t.Errorf("template lacks %q", k)
		}
		if _, ok := m["_"+k]; !ok {
			t.Errorf("template lacks comment for %q", k)
		}
		if !strings.HasPrefix(EnvName(f), EnvPrefix) {
			t.Errorf("env name %s", EnvName(f))
		}
	}
	p := writeFile(t, buf.String())
	c := load(t, []string{"-config", p}, noEnv)
	if err := c.Validate(); err != nil {
		t.Fatal(err)
	}
}

// The example configuration in configs/ must load.
func TestExampleConfig(t *testing.T) {
	c := load(t, []string{"-config", "../../configs/raccoonrally.json"}, noEnv)
	if err := c.Validate(); err != nil {
		t.Fatal(err)
	}
}
