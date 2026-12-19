// Package server is the HTTP front end of Raccoon Rally: the embedded
// browser client, the client configuration, the top lists, health checks,
// security headers and TLS.
package server

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/rom/raccoonrally/internal/config"
	"github.com/rom/raccoonrally/internal/scores"
)

// Server bundles everything the HTTP layer needs.
type Server struct {
	cfg     *config.Config
	web     fs.FS
	scores  *scores.Store
	log     *slog.Logger
	limiter *limiter
	certs   *CertReloader
	static  *staticFiles
	version string
	csp     string
}

// Options for New.
type Options struct {
	Config  *config.Config // validated
	Web     fs.FS          // client files, index.html at the root
	Scores  *scores.Store
	Log     *slog.Logger
	Version string
}

// New creates the server. With TLS configured the key pair is loaded now,
// so that errors surface before the sandbox hides the files.
func New(o Options) (*Server, error) {
	if o.Log == nil {
		o.Log = slog.Default()
	}
	burst := o.Config.RateLimit / 4
	if burst < 3 {
		burst = 3
	}
	s := &Server{
		cfg: o.Config, web: o.Web, scores: o.Scores, log: o.Log, version: o.Version,
		limiter: newLimiter(o.Config.RateLimit, burst),
		static:  newStaticFiles(o.Web),
		csp: "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; " +
			"media-src 'self' blob: data:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; " +
			"manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; " +
			"frame-ancestors " + o.Config.FrameAncestors,
	}
	if o.Config.TLS() {
		c, err := NewCertReloader(o.Config.TLSCert, o.Config.TLSKey, func(err error) {
			if err != nil {
				o.Log.Error("TLS certificate changed but could not be loaded", "err", err)
			} else {
				o.Log.Info("TLS certificate reloaded (files changed)")
			}
		})
		if err != nil {
			return nil, err
		}
		s.certs = c
	}
	return s, nil
}

// Certs returns the certificate reloader (nil without TLS).
func (s *Server) Certs() *CertReloader { return s.certs }

// Handler returns the complete HTTP handler.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		io.WriteString(w, "ok")
	})
	mux.HandleFunc("GET /api/config", s.handleConfig)
	mux.HandleFunc("GET /api/scores", s.handleScores)
	mux.HandleFunc("POST /api/scores", s.handleAddScore)
	for _, p := range []struct{ path, allow string }{{"/api/config", "GET, HEAD"}, {"/api/scores", "GET, HEAD, POST"}} {
		mux.HandleFunc(p.path, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Allow", p.allow)
			writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		})
	}
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusNotFound, "not found")
	})
	mux.Handle("/", s.static)
	return s.recoverer(s.accessLog(s.securityHeaders(mux)))
}

// --- API ---------------------------------------------------------------------

// ClientConfig is the JSON document of GET /api/config.
type ClientConfig struct {
	Version           string   `json:"version"`
	DefaultLanguage   string   `json:"defaultLanguage"`
	Languages         []string `json:"languages"`
	DefaultDifficulty string   `json:"defaultDifficulty"`
	Difficulties      []string `json:"difficulties"`
	Demo              bool     `json:"demo"`
	DemoIdleSeconds   int      `json:"demoIdleSeconds"`
	StartLevel        int      `json:"startLevel"`
	UnlockAll         bool     `json:"unlockAll"`
	MusicVolume       int      `json:"musicVolume"`
	SFXVolume         int      `json:"sfxVolume"`
	Theme             string   `json:"theme"`
	LauncherURL       string   `json:"launcherUrl"`
	Levels            int      `json:"levels"`
}

func (s *Server) handleConfig(w http.ResponseWriter, r *http.Request) {
	c := s.cfg
	writeJSON(w, http.StatusOK, ClientConfig{
		Version: s.version, DefaultLanguage: c.Lang, Languages: config.Languages,
		DefaultDifficulty: c.Difficulty, Difficulties: config.Difficulties,
		Demo: c.Demo, DemoIdleSeconds: c.DemoIdle, StartLevel: c.StartLevel, UnlockAll: c.UnlockAll,
		MusicVolume: c.MusicVolume, SFXVolume: c.SFXVolume, Theme: c.Theme,
		LauncherURL: c.LauncherURL, Levels: config.Levels,
	})
}

// ScoreList is the JSON document of GET /api/scores.
type ScoreList struct {
	Scores     []scores.Entry `json:"scores"`
	Difficulty string         `json:"difficulty"`
}

func (s *Server) handleScores(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	diff := q.Get("difficulty")
	if diff == "" {
		diff = "all"
	}
	limit := 10
	if v := q.Get("limit"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 {
			writeError(w, http.StatusBadRequest, "limit must be a positive integer")
			return
		}
		limit = min(n, 100)
	}
	list, ok := s.scores.Top(diff, limit)
	if !ok {
		writeError(w, http.StatusBadRequest, "unknown difficulty")
		return
	}
	writeJSON(w, http.StatusOK, ScoreList{Scores: list, Difficulty: diff})
}

// ScoreSubmission is the JSON body of POST /api/scores.
type ScoreSubmission struct {
	Name       string `json:"name"`
	Score      int64  `json:"score"`
	Level      int    `json:"level"`
	Difficulty string `json:"difficulty"`
	Raccoon    string `json:"raccoon"`
	XP         int64  `json:"xp"`
}

// ScoreResult is the JSON answer of POST /api/scores.
type ScoreResult struct {
	Accepted bool         `json:"accepted"`
	Rank     int          `json:"rank"`
	Entry    scores.Entry `json:"entry"`
}

func (s *Server) handleAddScore(w http.ResponseWriter, r *http.Request) {
	if err := sameOrigin(r); err != nil {
		writeError(w, http.StatusForbidden, err.Error())
		return
	}
	if !s.limiter.Allow(clientIP(r, s.cfg)) {
		w.Header().Set("Retry-After", "10")
		writeError(w, http.StatusTooManyRequests, "too many score submissions, try again later")
		return
	}
	var sub ScoreSubmission
	r.Body = http.MaxBytesReader(w, r.Body, s.cfg.MaxBody)
	if err := readJSON(r, &sub); err != nil {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			writeError(w, http.StatusRequestEntityTooLarge, "request body too large")
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	e, rank, err := s.scores.Add(scores.Entry{
		Name: sub.Name, Score: sub.Score, Level: sub.Level, Difficulty: sub.Difficulty, Raccoon: sub.Raccoon, XP: sub.XP,
	})
	if errors.Is(err, scores.ErrInvalid) {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err != nil {
		s.log.Error("saving score failed", "err", err)
		writeError(w, http.StatusInternalServerError, "could not save the score")
		return
	}
	s.log.Info("score submitted", "name", e.Name, "score", e.Score, "level", e.Level,
		"difficulty", e.Difficulty, "raccoon", e.Raccoon, "rank", rank)
	writeJSON(w, http.StatusOK, ScoreResult{Accepted: rank > 0, Rank: rank, Entry: e})
}

// sameOrigin refuses cross-site requests: an Origin header, when present,
// must name the host the request was sent to, and browsers' Sec-Fetch-Site
// must not report another site. Behind the arcade launcher the Host header
// is preserved, so the check holds there as well.
func sameOrigin(r *http.Request) error {
	if o := r.Header.Get("Origin"); o != "" {
		u, err := url.Parse(o)
		if err != nil || u.Host == "" || !strings.EqualFold(u.Host, r.Host) {
			return errors.New("cross-origin request refused")
		}
	}
	switch r.Header.Get("Sec-Fetch-Site") {
	case "", "same-origin", "none":
	default:
		return errors.New("cross-site request refused")
	}
	return nil
}

// --- middleware --------------------------------------------------------------

func (s *Server) securityHeaders(next http.Handler) http.Handler {
	tlsOn := s.cfg.TLS()
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", s.csp)
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cross-Origin-Resource-Policy", "same-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), "+
			"serial=(), interest-cohort=(), gamepad=*, fullscreen=(self)")
		if tlsOn {
			h.Set("Strict-Transport-Security", "max-age=31536000")
		}
		// No X-Frame-Options: the arcade launcher frames the game;
		// frame-ancestors decides who may.
		next.ServeHTTP(w, r)
	})
}

type statusWriter struct {
	http.ResponseWriter
	status int
	n      int64
}

func (w *statusWriter) WriteHeader(code int) {
	if w.status == 0 {
		w.status = code
	}
	w.ResponseWriter.WriteHeader(code)
}

func (w *statusWriter) Write(b []byte) (int, error) {
	if w.status == 0 {
		w.status = http.StatusOK
	}
	n, err := w.ResponseWriter.Write(b)
	w.n += int64(n)
	return n, err
}

func (w *statusWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func (s *Server) accessLog(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		sw := &statusWriter{ResponseWriter: w}
		next.ServeHTTP(sw, r)
		lvl := slog.LevelDebug
		if strings.HasPrefix(r.URL.Path, "/api/") {
			lvl = slog.LevelInfo
		}
		if sw.status == 0 {
			sw.status = http.StatusOK
		}
		s.log.Log(r.Context(), lvl, "http", "method", r.Method, "path", r.URL.Path, "status", sw.status,
			"bytes", sw.n, "dur", time.Since(start).Round(time.Microsecond), "ip", clientIP(r, s.cfg))
	})
}

func (s *Server) recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if v := recover(); v != nil {
				if v == http.ErrAbortHandler {
					panic(v)
				}
				s.log.Error("panic in handler", "err", v, "path", r.URL.Path)
				http.Error(w, "internal error", http.StatusInternalServerError)
			}
		}()
		next.ServeHTTP(w, r)
	})
}

// --- helpers -----------------------------------------------------------------

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}

func readJSON(r *http.Request, v any) error {
	ct := strings.ToLower(strings.TrimSpace(r.Header.Get("Content-Type")))
	if ct != "application/json" && !strings.HasPrefix(ct, "application/json;") {
		return errors.New("Content-Type must be application/json")
	}
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(v); err != nil {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			return err
		}
		return fmt.Errorf("invalid JSON: %w", err)
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return errors.New("invalid JSON: trailing data after the object")
	}
	return nil
}

// --- serving -----------------------------------------------------------------

// TLSConfig returns the hardened TLS configuration.
func (s *Server) TLSConfig() *tls.Config {
	return &tls.Config{
		MinVersion:       tls.VersionTLS12,
		GetCertificate:   s.certs.GetCertificate,
		CurvePreferences: []tls.CurveID{tls.X25519MLKEM768, tls.X25519, tls.CurveP256, tls.CurveP384},
		CipherSuites: []uint16{
			tls.TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384, tls.TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384,
			tls.TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305, tls.TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305,
			tls.TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256, tls.TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256,
		},
		NextProtos: []string{"h2", "http/1.1"},
	}
}

func (s *Server) httpServer(h http.Handler) *http.Server {
	srv := &http.Server{
		Handler:           h,
		ReadTimeout:       s.cfg.ReadTimeout.Duration,
		ReadHeaderTimeout: min(s.cfg.ReadTimeout.Duration, 10*time.Second),
		WriteTimeout:      s.cfg.WriteTimeout.Duration,
		IdleTimeout:       s.cfg.IdleTimeout.Duration,
		MaxHeaderBytes:    32 << 10,
		ErrorLog:          slog.NewLogLogger(s.log.Handler(), slog.LevelDebug),
	}
	if s.cfg.TLS() {
		srv.TLSConfig = s.TLSConfig()
	}
	return srv
}

// Serve runs the server on ln (and the HTTP to HTTPS redirect on redirect,
// when not nil) until ctx ends, then shuts down gracefully.
func (s *Server) Serve(ctx context.Context, ln, redirect net.Listener) error {
	main := s.httpServer(s.Handler())
	errc := make(chan error, 2)
	go func() {
		if s.cfg.TLS() {
			errc <- main.ServeTLS(ln, "", "")
		} else {
			errc <- main.Serve(ln)
		}
	}()
	var rsrv *http.Server
	if redirect != nil {
		rsrv = s.redirectServer(ln)
		go func() { errc <- rsrv.Serve(redirect) }()
	}
	var err error
	select {
	case <-ctx.Done():
	case err = <-errc:
		if errors.Is(err, http.ErrServerClosed) {
			err = nil
		}
	}
	sctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	err = errors.Join(err, shutdown(sctx, main))
	if rsrv != nil {
		err = errors.Join(err, shutdown(sctx, rsrv))
	}
	return err
}

func shutdown(ctx context.Context, srv *http.Server) error {
	if err := srv.Shutdown(ctx); err != nil {
		return srv.Close()
	}
	return nil
}

// redirectServer answers plain HTTP with a redirect to HTTPS on the same
// host name and the main listener's port.
func (s *Server) redirectServer(main net.Listener) *http.Server {
	port := s.cfg.Port
	if a, ok := main.Addr().(*net.TCPAddr); ok {
		port = a.Port
	}
	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host := r.Host
		if h, _, err := net.SplitHostPort(host); err == nil {
			host = h
		}
		host = strings.Trim(host, "[]")
		if host == "" || strings.ContainsAny(host, "/\\@ ?#%") {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		if strings.Contains(host, ":") {
			host = "[" + host + "]"
		}
		target := "https://" + host
		if port != 443 {
			target += ":" + strconv.Itoa(port)
		}
		http.Redirect(w, r, target+r.URL.RequestURI(), http.StatusMovedPermanently)
	})
	return &http.Server{
		Handler: s.securityHeaders(h), ReadTimeout: 5 * time.Second, ReadHeaderTimeout: 5 * time.Second,
		WriteTimeout: 10 * time.Second, IdleTimeout: 30 * time.Second, MaxHeaderBytes: 8 << 10,
		ErrorLog: slog.NewLogLogger(s.log.Handler(), slog.LevelDebug),
	}
}
