package server

import (
	"compress/gzip"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/rom/raccoonrally/internal/config"
	"github.com/rom/raccoonrally/internal/scores"
)

var testWeb = fstest.MapFS{
	"index.html":           {Data: []byte("<!doctype html><title>Raccoon Rally</title>" + strings.Repeat("<!-- padding -->", 64))},
	"js/main.js":           {Data: []byte("console.log('rally');" + strings.Repeat("// raccoons\n", 100))},
	"js/mod.mjs":           {Data: []byte("export const x = 1;")},
	"css/app.css":          {Data: []byte("body{color:#000}")},
	"img/bandit.svg":       {Data: []byte("<svg xmlns='http://www.w3.org/2000/svg'/>")},
	"img/bandit.webp":      {Data: []byte("RIFF....WEBP")},
	"fonts/f.woff2":        {Data: []byte("wOF2")},
	"i18n/sv.json":         {Data: []byte(`{"hello":"hej"}`)},
	"manifest.webmanifest": {Data: []byte(`{"name":"Raccoon Rally"}`)},
	".secret":              {Data: []byte("hidden")},
}

func newTestServer(t *testing.T, mod func(*config.Config)) (*Server, http.Handler) {
	t.Helper()
	cfg := config.Default()
	cfg.DataDir = t.TempDir()
	cfg.LauncherURL = "https://arcade.example/"
	if mod != nil {
		mod(cfg)
	}
	if err := cfg.Validate(); err != nil {
		t.Fatal(err)
	}
	st, err := scores.Open(filepath.Join(cfg.DataDir, "scores.json"), cfg.MaxScores, config.Difficulties)
	if err != nil {
		t.Fatal(err)
	}
	s, err := New(Options{Config: cfg, Web: testWeb, Scores: st, Log: slog.New(slog.NewTextHandler(io.Discard, nil)), Version: "test"})
	if err != nil {
		t.Fatal(err)
	}
	return s, s.Handler()
}

func do(h http.Handler, r *http.Request) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func postScore(h http.Handler, body string, mod func(*http.Request)) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodPost, "http://rally.test/api/scores", strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	r.RemoteAddr = "192.0.2.10:5555"
	if mod != nil {
		mod(r)
	}
	return do(h, r)
}

const goodScore = `{"name":"  Åsa  the Bandit ","score":12345,"level":7,"difficulty":"hard","raccoon":"bandit","xp":900}`

func TestHealthz(t *testing.T) {
	_, h := newTestServer(t, nil)
	w := do(h, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if w.Code != 200 || w.Body.String() != "ok" || !strings.HasPrefix(w.Header().Get("Content-Type"), "text/plain") {
		t.Fatalf("healthz: %d %q %q", w.Code, w.Body.String(), w.Header().Get("Content-Type"))
	}
}

func TestClientConfig(t *testing.T) {
	_, h := newTestServer(t, func(c *config.Config) {
		c.Lang, c.Difficulty, c.Demo, c.DemoIdle, c.StartLevel, c.UnlockAll = "sv", "insane", true, 30, 11, true
		c.MusicVolume, c.SFXVolume, c.Theme = 5, 6, "neon"
	})
	w := do(h, httptest.NewRequest(http.MethodGet, "/api/config", nil))
	if w.Code != 200 || !strings.HasPrefix(w.Header().Get("Content-Type"), "application/json") {
		t.Fatalf("config: %d %s", w.Code, w.Header().Get("Content-Type"))
	}
	var m map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &m); err != nil {
		t.Fatal(err)
	}
	want := map[string]any{
		"version": "test", "defaultLanguage": "sv", "defaultDifficulty": "insane", "demo": true,
		"demoIdleSeconds": 30.0, "startLevel": 11.0, "unlockAll": true, "musicVolume": 5.0, "sfxVolume": 6.0,
		"theme": "neon", "launcherUrl": "https://arcade.example/", "levels": 40.0,
	}
	for k, v := range want {
		if m[k] != v {
			t.Errorf("%s = %v, want %v", k, m[k], v)
		}
	}
	diffs, _ := json.Marshal(m["difficulties"])
	if string(diffs) != `["super-easy","easy","normal","hard","super-hard","insane"]` {
		t.Errorf("difficulties %s", diffs)
	}
	langs, _ := json.Marshal(m["languages"])
	if string(langs) != `["en","sv"]` {
		t.Errorf("languages %s", langs)
	}
	if len(m) != 14 {
		t.Errorf("config has %d keys: %v", len(m), m)
	}
}

func TestScoresHappyPath(t *testing.T) {
	_, h := newTestServer(t, nil)
	w := postScore(h, goodScore, func(r *http.Request) { r.Header.Set("Origin", "http://rally.test") })
	if w.Code != 200 {
		t.Fatalf("post: %d %s", w.Code, w.Body.String())
	}
	var res ScoreResult
	if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
		t.Fatal(err)
	}
	if !res.Accepted || res.Rank != 1 || res.Entry.Name != "Åsa the Bandit" {
		t.Fatalf("result %+v", res)
	}
	w = postScore(h, `{"name":"Rocky","score":99999,"level":10,"difficulty":"hard","raccoon":"rocky","xp":1}`, nil)
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"rank":1`) {
		t.Fatalf("second post: %d %s", w.Code, w.Body.String())
	}
	w = postScore(h, `{"name":"Easy","score":5,"level":1,"difficulty":"easy","raccoon":"pip","xp":0}`, nil)
	if w.Code != 200 {
		t.Fatal(w.Body.String())
	}

	for _, tc := range []struct {
		query string
		names []string
	}{
		{"", []string{"Rocky", "Åsa the Bandit", "Easy"}},
		{"?difficulty=all&limit=2", []string{"Rocky", "Åsa the Bandit"}},
		{"?difficulty=hard", []string{"Rocky", "Åsa the Bandit"}},
		{"?difficulty=easy&limit=500", []string{"Easy"}},
		{"?difficulty=insane", nil},
	} {
		w := do(h, httptest.NewRequest(http.MethodGet, "/api/scores"+tc.query, nil))
		if w.Code != 200 {
			t.Fatalf("%s: %d", tc.query, w.Code)
		}
		var l struct {
			Scores []map[string]any `json:"scores"`
			Diff   string           `json:"difficulty"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &l); err != nil {
			t.Fatal(err)
		}
		if l.Scores == nil {
			t.Fatalf("%s: scores must be an array: %s", tc.query, w.Body.String())
		}
		var names []string
		for _, e := range l.Scores {
			names = append(names, e["name"].(string))
			for _, k := range []string{"name", "score", "level", "difficulty", "raccoon", "xp", "date"} {
				if _, ok := e[k]; !ok {
					t.Fatalf("entry lacks %s: %v", k, e)
				}
			}
		}
		if strings.Join(names, "|") != strings.Join(tc.names, "|") {
			t.Fatalf("%s: got %v want %v", tc.query, names, tc.names)
		}
	}
	for _, q := range []string{"?difficulty=medium", "?limit=0", "?limit=x"} {
		if w := do(h, httptest.NewRequest(http.MethodGet, "/api/scores"+q, nil)); w.Code != 400 {
			t.Errorf("%s: %d", q, w.Code)
		}
	}
}

func TestScoresRejects(t *testing.T) {
	_, h := newTestServer(t, func(c *config.Config) { c.RateLimit = 0 })
	cases := map[string]struct {
		body string
		mod  func(*http.Request)
		code int
	}{
		"bad json":     {`{"name":`, nil, 400},
		"trailing":     {goodScore + `{}`, nil, 400},
		"bad name":     {`{"name":"<b>x</b>","score":1,"level":1,"difficulty":"easy","raccoon":"r"}`, nil, 400},
		"empty name":   {`{"name":" \u202e ","score":1,"level":1,"difficulty":"easy","raccoon":"r"}`, nil, 400},
		"unknown diff": {`{"name":"x","score":1,"level":1,"difficulty":"medium","raccoon":"r"}`, nil, 400},
		"huge score":   {`{"name":"x","score":50000001,"level":1,"difficulty":"easy","raccoon":"r"}`, nil, 400},
		"content type": {goodScore, func(r *http.Request) { r.Header.Set("Content-Type", "text/plain") }, 400},
		"cross origin": {goodScore, func(r *http.Request) { r.Header.Set("Origin", "https://evil.example") }, 403},
		"origin port":  {goodScore, func(r *http.Request) { r.Header.Set("Origin", "http://rally.test:9999") }, 403},
		"null origin":  {goodScore, func(r *http.Request) { r.Header.Set("Origin", "null") }, 403},
		"cross site":   {goodScore, func(r *http.Request) { r.Header.Set("Sec-Fetch-Site", "cross-site") }, 403},
		"too large":    {`{"name":"` + strings.Repeat("a", 20000) + `"}`, nil, 413},
		"same origin ok": {goodScore, func(r *http.Request) {
			r.Header.Set("Origin", "http://RALLY.test")
			r.Header.Set("Sec-Fetch-Site", "same-origin")
		}, 200},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			w := postScore(h, tc.body, tc.mod)
			if w.Code != tc.code {
				t.Fatalf("got %d want %d: %s", w.Code, tc.code, w.Body.String())
			}
			if !strings.HasPrefix(w.Header().Get("Content-Type"), "application/json") {
				t.Fatalf("content type %q", w.Header().Get("Content-Type"))
			}
		})
	}
}

func TestRateLimit(t *testing.T) {
	_, h := newTestServer(t, func(c *config.Config) {
		c.RateLimit = 12
		c.TrustedProxies = []string{"127.0.0.1/32"}
	})
	got429 := false
	for i := 0; i < 10; i++ {
		w := postScore(h, goodScore, nil)
		if w.Code == http.StatusTooManyRequests {
			got429 = true
			if w.Header().Get("Retry-After") == "" {
				t.Fatal("no Retry-After")
			}
			break
		}
		if w.Code != 200 {
			t.Fatal(w.Body.String())
		}
	}
	if !got429 {
		t.Fatal("never rate limited")
	}
	// another client is not affected
	if w := postScore(h, goodScore, func(r *http.Request) { r.RemoteAddr = "192.0.2.11:1" }); w.Code != 200 {
		t.Fatalf("other client: %d", w.Code)
	}
	// clients behind the trusted proxy are told apart by X-Forwarded-For;
	// a forged left-most entry does not help
	viaProxy := func(xff string) int {
		return postScore(h, goodScore, func(r *http.Request) {
			r.RemoteAddr = "127.0.0.1:4000"
			r.Header.Set("X-Forwarded-For", xff)
		}).Code
	}
	for i := 0; i < 3; i++ {
		if c := viaProxy("198.51.100.1"); c != 200 {
			t.Fatalf("proxied client %d", c)
		}
	}
	if c := viaProxy("192.0.2.10"); c != 429 {
		t.Fatalf("limited client behind proxy: %d", c)
	}
	if c := viaProxy("198.51.100.99, 192.0.2.10"); c != 429 {
		t.Fatalf("forged XFF bypassed the limit: %d", c)
	}
	// X-Forwarded-For from an untrusted peer is ignored
	if w := postScore(h, goodScore, func(r *http.Request) { r.Header.Set("X-Forwarded-For", "203.0.113.5") }); w.Code != 429 {
		t.Fatalf("untrusted XFF honoured: %d", w.Code)
	}
}

func TestSecurityHeaders(t *testing.T) {
	_, h := newTestServer(t, func(c *config.Config) { c.FrameAncestors = "'self' http://arcade.lan:8080" })
	for _, p := range []string{"/", "/healthz", "/api/config", "/api/nope", "/missing.js"} {
		w := do(h, httptest.NewRequest(http.MethodGet, p, nil))
		hd := w.Header()
		csp := hd.Get("Content-Security-Policy")
		for _, want := range []string{"default-src 'self'", "script-src 'self'", "object-src 'none'", "base-uri 'none'",
			"worker-src 'self' blob:", "media-src 'self' blob: data:", "frame-ancestors 'self' http://arcade.lan:8080"} {
			if !strings.Contains(csp, want) {
				t.Errorf("%s: CSP lacks %q: %s", p, want, csp)
			}
		}
		if hd.Get("X-Content-Type-Options") != "nosniff" || hd.Get("Referrer-Policy") != "no-referrer" ||
			hd.Get("Cross-Origin-Resource-Policy") != "same-origin" {
			t.Errorf("%s: headers %v", p, hd)
		}
		pp := hd.Get("Permissions-Policy")
		if !strings.Contains(pp, "camera=()") || !strings.Contains(pp, "gamepad=*") || !strings.Contains(pp, "fullscreen=(self)") {
			t.Errorf("%s: Permissions-Policy %q", p, pp)
		}
		if hd.Get("X-Frame-Options") != "" {
			t.Errorf("%s: X-Frame-Options must not be sent", p)
		}
		if hd.Get("Strict-Transport-Security") != "" {
			t.Errorf("%s: HSTS without TLS", p)
		}
	}
}

func TestStatic(t *testing.T) {
	_, h := newTestServer(t, nil)
	w := do(h, httptest.NewRequest(http.MethodGet, "/", nil))
	if w.Code != 200 || !strings.Contains(w.Body.String(), "Raccoon Rally") ||
		w.Header().Get("Content-Type") != "text/html; charset=utf-8" || w.Header().Get("Cache-Control") != "no-cache" {
		t.Fatalf("index: %d %v", w.Code, w.Header())
	}
	types := map[string]string{
		"/js/main.js":           "text/javascript; charset=utf-8",
		"/js/mod.mjs":           "text/javascript; charset=utf-8",
		"/css/app.css":          "text/css; charset=utf-8",
		"/img/bandit.svg":       "image/svg+xml",
		"/img/bandit.webp":      "image/webp",
		"/fonts/f.woff2":        "font/woff2",
		"/i18n/sv.json":         "application/json; charset=utf-8",
		"/manifest.webmanifest": "application/manifest+json; charset=utf-8",
		"/index.html":           "text/html; charset=utf-8",
	}
	for p, ct := range types {
		w := do(h, httptest.NewRequest(http.MethodGet, p, nil))
		if w.Code != 200 || w.Header().Get("Content-Type") != ct {
			t.Errorf("%s: %d %q", p, w.Code, w.Header().Get("Content-Type"))
		}
		if p != "/index.html" && w.Header().Get("Cache-Control") != "public, max-age=3600" {
			t.Errorf("%s: Cache-Control %q", p, w.Header().Get("Cache-Control"))
		}
	}
	for _, p := range []string{"/nope.js", "/.secret", "/js/", "/js/.hidden/x.js"} {
		if w := do(h, httptest.NewRequest(http.MethodGet, p, nil)); w.Code != 404 {
			t.Errorf("%s: %d", p, w.Code)
		}
	}
	if w := do(h, httptest.NewRequest(http.MethodPost, "/index.html", nil)); w.Code != 405 || w.Header().Get("Allow") == "" {
		t.Errorf("POST static: %d", w.Code)
	}
	if w := do(h, httptest.NewRequest(http.MethodHead, "/js/main.js", nil)); w.Code != 200 || w.Body.Len() != 0 {
		t.Errorf("HEAD: %d %d", w.Code, w.Body.Len())
	}
}

func TestGzipAndETag(t *testing.T) {
	_, h := newTestServer(t, nil)
	r := httptest.NewRequest(http.MethodGet, "/js/main.js", nil)
	r.Header.Set("Accept-Encoding", "br, gzip")
	w := do(h, r)
	if w.Header().Get("Content-Encoding") != "gzip" || !strings.Contains(w.Header().Get("Vary"), "Accept-Encoding") {
		t.Fatalf("not gzipped: %v", w.Header())
	}
	zr, err := gzip.NewReader(w.Body)
	if err != nil {
		t.Fatal(err)
	}
	plain, _ := io.ReadAll(zr)
	if !strings.HasPrefix(string(plain), "console.log('rally');") {
		t.Fatalf("gzip content %q", plain[:20])
	}
	etag := w.Header().Get("ETag")
	r = httptest.NewRequest(http.MethodGet, "/js/main.js", nil)
	r.Header.Set("Accept-Encoding", "gzip")
	r.Header.Set("If-None-Match", etag)
	if w := do(h, r); w.Code != http.StatusNotModified {
		t.Fatalf("If-None-Match: %d", w.Code)
	}
	// gzip;q=0 and binary types are not compressed
	r = httptest.NewRequest(http.MethodGet, "/js/main.js", nil)
	r.Header.Set("Accept-Encoding", "gzip;q=0")
	if w := do(h, r); w.Header().Get("Content-Encoding") != "" {
		t.Fatal("compressed despite q=0")
	}
	r = httptest.NewRequest(http.MethodGet, "/img/bandit.webp", nil)
	r.Header.Set("Accept-Encoding", "gzip")
	if w := do(h, r); w.Header().Get("Content-Encoding") != "" {
		t.Fatal("webp compressed")
	}
}

func TestUnknownAPI(t *testing.T) {
	_, h := newTestServer(t, nil)
	for _, p := range []string{"/api/nope", "/api/", "/api/scores/1"} {
		w := do(h, httptest.NewRequest(http.MethodGet, p, nil))
		if w.Code != 404 || !strings.HasPrefix(w.Header().Get("Content-Type"), "application/json") ||
			!strings.Contains(w.Body.String(), `"error"`) {
			t.Errorf("%s: %d %s", p, w.Code, w.Body.String())
		}
	}
	if w := do(h, httptest.NewRequest(http.MethodDelete, "/api/scores", nil)); w.Code != 405 {
		t.Errorf("DELETE /api/scores: %d", w.Code)
	}
}

func TestAcceptsGzip(t *testing.T) {
	for v, want := range map[string]bool{
		"": false, "gzip": true, "GZIP": true, "deflate, gzip;q=0.5": true, "gzip;q=0": false,
		"gzip; q=0.0": false, "*": true, "*;q=0": false, "br": false, "gzip;q=0, *": false,
	} {
		r := httptest.NewRequest(http.MethodGet, "/", nil)
		if v != "" {
			r.Header.Set("Accept-Encoding", v)
		}
		if got := acceptsGzip(r); got != want {
			t.Errorf("%q: %v", v, got)
		}
	}
}
