// Command raccoonrally serves the Raccoon Rally browser game: the embedded
// client, its configuration, and the persistent top lists.
//
// It runs standalone or as a game of the arcade launcher
// (github.com/rom/arcadelauncher), which starts it as
//
//	raccoonrally -listen {address} -port {port} -data-dir {data} -trusted-proxies 127.0.0.1/32,::1/128
//
// and polls /healthz and /api/scores.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log/slog"
	"mime"
	"net"
	"os"
	"os/signal"
	"os/user"
	"path/filepath"
	"strconv"
	"syscall"
	"time"

	"github.com/rom/raccoonrally"
	"github.com/rom/raccoonrally/internal/config"
	"github.com/rom/raccoonrally/internal/sandbox"
	"github.com/rom/raccoonrally/internal/scores"
	"github.com/rom/raccoonrally/internal/server"
)

// version is set at build time (-ldflags "-X main.version=...").
var version = "dev"

func main() {
	if err := run(); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			os.Exit(0)
		}
		fmt.Fprintln(os.Stderr, "raccoonrally:", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, opts, err := config.Load(os.Args[1:], os.LookupEnv, os.Stderr)
	if err != nil {
		return err
	}
	if opts.Version {
		fmt.Println("raccoonrally", version)
		return nil
	}
	if opts.WriteConfig != "" {
		return writeConfig(opts.WriteConfig)
	}
	if err := cfg.Validate(); err != nil {
		return fmt.Errorf("invalid configuration:\n%w", err)
	}
	if opts.PrintConfig {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		return enc.Encode(cfg)
	}

	log := newLogger(cfg)
	slog.SetDefault(log)

	// --- state (created before the sandbox locks paths) ------------------
	owner := sandboxOwner(cfg, log)
	scoresDir := filepath.Dir(cfg.ScoresFile)
	for _, d := range uniq(cfg.DataDir, scoresDir) {
		if err := os.MkdirAll(d, 0o700); err != nil {
			return fmt.Errorf("creating %s: %w", d, err)
		}
		if owner != nil {
			if err := os.Lchown(d, owner[0], owner[1]); err != nil {
				return err
			}
			if st, err := os.Stat(cfg.ScoresFile); err == nil && st.Mode().IsRegular() && filepath.Dir(cfg.ScoresFile) == d {
				_ = os.Lchown(cfg.ScoresFile, owner[0], owner[1])
			}
		}
	}
	store, err := scores.Open(cfg.ScoresFile, cfg.MaxScores, config.Difficulties)
	if err != nil {
		return err
	}

	web, err := fs.Sub(raccoonrally.Web, "web")
	if err != nil {
		return err
	}
	if err := server.CheckWeb(web); err != nil {
		log.Warn("the embedded client has no index.html; rebuild with the web/ directory in place")
	}
	srv, err := server.New(server.Options{Config: cfg, Web: web, Scores: store, Log: log, Version: version})
	if err != nil {
		return err
	}

	// Warm up lazily loaded tables before the sandbox hides their files.
	_ = mime.TypeByExtension(".html")
	_ = time.Now().Local().String()

	// --- listeners (while we may still hold CAP_NET_BIND_SERVICE) --------
	var bindPorts []int
	listen := func(addr string) (net.Listener, error) {
		ln, err := net.Listen("tcp", addr)
		if err != nil {
			return nil, fmt.Errorf("listen %s: %w", addr, err)
		}
		bindPorts = append(bindPorts, ln.Addr().(*net.TCPAddr).Port)
		return ln, nil
	}
	ln, err := listen(cfg.Addr())
	if err != nil {
		return err
	}
	var redirect net.Listener
	if cfg.RedirectHTTPPort != 0 {
		if redirect, err = listen(cfg.RedirectAddr()); err != nil {
			return err
		}
	}

	// --- sandbox -----------------------------------------------------------
	if cfg.Sandbox {
		if err := applySandbox(cfg, scoresDir, bindPorts, log); err != nil {
			return err
		}
	} else {
		log.Warn("sandbox disabled by configuration")
		if os.Geteuid() == 0 {
			log.Warn("running as root without sandbox; use -user or a systemd unit")
		}
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	hup := make(chan os.Signal, 1)
	signal.Notify(hup, syscall.SIGHUP)
	go func() {
		for range hup {
			c := srv.Certs()
			if c == nil {
				log.Info("SIGHUP ignored: TLS not configured")
				continue
			}
			if err := c.Reload(); err != nil {
				log.Error("certificate reload failed; keeping the old certificate", "err", err)
			} else {
				log.Info("certificate reloaded")
			}
		}
	}()

	scheme := "http"
	if cfg.TLS() {
		scheme = "https"
	}
	log.Info("raccoon rally listening", "version", version, "addr", ln.Addr().String(), "scheme", scheme,
		"dataDir", cfg.DataDir, "scores", cfg.ScoresFile)

	err = srv.Serve(ctx, ln, redirect)
	stop()
	if serr := store.Save(); serr != nil {
		log.Error("saving scores failed", "err", serr)
		err = errors.Join(err, serr)
	}
	log.Info("raccoon rally stopped")
	return err
}

func applySandbox(cfg *config.Config, scoresDir string, bindPorts []int, log *slog.Logger) error {
	ro := append([]string{}, sandbox.SystemReadPaths...)
	if cfg.TLS() {
		ro = append(ro, cfg.TLSCert, cfg.TLSKey, filepath.Dir(cfg.TLSCert), filepath.Dir(cfg.TLSKey))
	}
	rep, err := sandbox.Apply(sandbox.Options{
		User: cfg.User, Group: cfg.Group,
		NoNewPrivs: true, Landlock: true, Seccomp: true, DropCaps: true,
		ReadOnly: ro, ReadWrite: uniq(cfg.DataDir, scoresDir), BindPorts: bindPorts,
		Strict: cfg.SandboxStrict, Log: log,
	})
	if err != nil {
		return fmt.Errorf("sandbox: %w", err)
	}
	log.Info("sandbox active", "userSwitched", rep.UserSwitched, "uid", os.Getuid(), "noNewPrivs", rep.NoNewPrivs,
		"landlockABI", rep.LandlockABI, "capsDropped", rep.CapsDropped, "seccomp", rep.Seccomp)
	if os.Geteuid() == 0 {
		log.Warn("still running as uid 0 (capabilities dropped); set -user for a real privilege drop")
	}
	return nil
}

// sandboxOwner returns uid/gid of -user when running as root, so that state
// directories are created with the right owner.
func sandboxOwner(cfg *config.Config, log *slog.Logger) []int {
	if os.Geteuid() != 0 || cfg.User == "" {
		return nil
	}
	u, err := user.Lookup(cfg.User)
	if err != nil {
		log.Warn("user not found", "user", cfg.User, "err", err)
		return nil
	}
	uid, _ := strconv.Atoi(u.Uid)
	gid, _ := strconv.Atoi(u.Gid)
	if cfg.Group != "" {
		if g, err := user.LookupGroup(cfg.Group); err == nil {
			gid, _ = strconv.Atoi(g.Gid)
		}
	}
	return []int{uid, gid}
}

func newLogger(cfg *config.Config) *slog.Logger {
	var lvl slog.Level
	_ = lvl.UnmarshalText([]byte(cfg.LogLevel))
	o := &slog.HandlerOptions{Level: lvl}
	if cfg.LogFormat == "json" {
		return slog.New(slog.NewJSONHandler(os.Stderr, o))
	}
	return slog.New(slog.NewTextHandler(os.Stderr, o))
}

func writeConfig(path string) error {
	if path == "-" {
		return config.WriteTemplate(os.Stdout)
	}
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o640)
	if err != nil {
		return fmt.Errorf("write-config: %w (an existing file is never overwritten)", err)
	}
	if err := config.WriteTemplate(f); err != nil {
		f.Close()
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	fmt.Fprintln(os.Stderr, "wrote", path)
	return nil
}

func uniq(paths ...string) []string {
	var out []string
	seen := map[string]bool{}
	for _, p := range paths {
		if a, err := filepath.Abs(p); err == nil {
			p = a
		}
		if !seen[p] {
			seen[p] = true
			out = append(out, p)
		}
	}
	return out
}
