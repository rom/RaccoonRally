package server

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"strings"
	"sync"
	"time"
)

// contentTypes overrides the platform MIME table (which differs between
// systems and is unreadable once the sandbox is active).
var contentTypes = map[string]string{
	".html":        "text/html; charset=utf-8",
	".htm":         "text/html; charset=utf-8",
	".js":          "text/javascript; charset=utf-8",
	".mjs":         "text/javascript; charset=utf-8",
	".css":         "text/css; charset=utf-8",
	".json":        "application/json; charset=utf-8",
	".map":         "application/json; charset=utf-8",
	".webmanifest": "application/manifest+json; charset=utf-8",
	".svg":         "image/svg+xml",
	".png":         "image/png",
	".jpg":         "image/jpeg",
	".jpeg":        "image/jpeg",
	".gif":         "image/gif",
	".webp":        "image/webp",
	".avif":        "image/avif",
	".ico":         "image/x-icon",
	".woff":        "font/woff",
	".woff2":       "font/woff2",
	".ttf":         "font/ttf",
	".otf":         "font/otf",
	".mp3":         "audio/mpeg",
	".ogg":         "audio/ogg",
	".oga":         "audio/ogg",
	".opus":        "audio/ogg",
	".wav":         "audio/wav",
	".m4a":         "audio/mp4",
	".mp4":         "video/mp4",
	".webm":        "video/webm",
	".wasm":        "application/wasm",
	".txt":         "text/plain; charset=utf-8",
	".md":          "text/markdown; charset=utf-8",
	".xml":         "application/xml; charset=utf-8",
	".glb":         "model/gltf-binary",
	".gltf":        "model/gltf+json",
}

// contentType returns the MIME type for a file name.
func contentType(name string) string {
	ext := strings.ToLower(path.Ext(name))
	if ct, ok := contentTypes[ext]; ok {
		return ct
	}
	if ct := mime.TypeByExtension(ext); ct != "" {
		return ct
	}
	return "application/octet-stream"
}

// compressible reports whether gzip helps for a MIME type.
func compressible(ct string) bool {
	ct, _, _ = strings.Cut(ct, ";")
	switch {
	case strings.HasPrefix(ct, "text/"):
		return true
	case ct == "application/json", ct == "application/manifest+json", ct == "image/svg+xml",
		ct == "application/xml", ct == "application/wasm", ct == "model/gltf+json", ct == "image/x-icon",
		ct == "font/ttf", ct == "font/otf", ct == "audio/wav":
		return true
	}
	return false
}

const (
	minGzipSize = 512
	maxGzipSize = 16 << 20
)

// staticFiles serves the client. The file system is immutable (embedded),
// so an ETag and, for text types, a gzip copy are computed once per file.
type staticFiles struct {
	fsys fs.FS
	mu   sync.Mutex
	meta map[string]*fileMeta
}

type fileMeta struct {
	etag string
	gz   []byte // nil: serve uncompressed
}

func newStaticFiles(fsys fs.FS) *staticFiles {
	return &staticFiles{fsys: fsys, meta: map[string]*fileMeta{}}
}

func (sf *staticFiles) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	name := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
	if name == "" {
		name = "index.html"
	}
	for _, seg := range strings.Split(name, "/") {
		if strings.HasPrefix(seg, ".") {
			http.NotFound(w, r)
			return
		}
	}
	st, err := fs.Stat(sf.fsys, name)
	if err == nil && st.IsDir() {
		name = path.Join(name, "index.html")
		st, err = fs.Stat(sf.fsys, name)
	}
	if err != nil || !st.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}

	ct := contentType(name)
	h := w.Header()
	h.Set("Content-Type", ct)
	if strings.HasPrefix(ct, "text/html") {
		h.Set("Cache-Control", "no-cache")
	} else {
		h.Set("Cache-Control", "public, max-age=3600")
	}
	meta, err := sf.metaFor(name, ct, st.Size())
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	if meta.gz != nil {
		h.Add("Vary", "Accept-Encoding")
		if r.Header.Get("Range") == "" && acceptsGzip(r) {
			h.Set("Content-Encoding", "gzip")
			h.Set("ETag", `"`+meta.etag+`-gz"`)
			http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(meta.gz))
			return
		}
	}
	h.Set("ETag", `"`+meta.etag+`"`)
	f, err := sf.fsys.Open(name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	rs, ok := f.(io.ReadSeeker)
	if !ok {
		b, err := io.ReadAll(f)
		if err != nil {
			http.Error(w, "internal error", http.StatusInternalServerError)
			return
		}
		rs = bytes.NewReader(b)
	}
	http.ServeContent(w, r, name, time.Time{}, rs)
}

func (sf *staticFiles) metaFor(name, ct string, size int64) (*fileMeta, error) {
	sf.mu.Lock()
	m, ok := sf.meta[name]
	sf.mu.Unlock()
	if ok {
		return m, nil
	}
	f, err := sf.fsys.Open(name)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	sum := sha256.New()
	m = &fileMeta{}
	if compressible(ct) && size >= minGzipSize && size <= maxGzipSize {
		var buf bytes.Buffer
		zw, _ := gzip.NewWriterLevel(&buf, gzip.BestCompression)
		if _, err := io.Copy(io.MultiWriter(sum, zw), f); err != nil {
			return nil, err
		}
		if err := zw.Close(); err != nil {
			return nil, err
		}
		if int64(buf.Len()) < size {
			m.gz = buf.Bytes()
		}
	} else if _, err := io.Copy(sum, f); err != nil {
		return nil, err
	}
	m.etag = hex.EncodeToString(sum.Sum(nil)[:12])
	sf.mu.Lock()
	sf.meta[name] = m
	sf.mu.Unlock()
	return m, nil
}

// acceptsGzip parses Accept-Encoding ("gzip", "gzip;q=0", "*").
func acceptsGzip(r *http.Request) bool {
	ok := false
	for _, part := range strings.Split(strings.Join(r.Header.Values("Accept-Encoding"), ","), ",") {
		enc, params, _ := strings.Cut(strings.TrimSpace(part), ";")
		enc = strings.ToLower(strings.TrimSpace(enc))
		if enc != "gzip" && enc != "x-gzip" && enc != "*" {
			continue
		}
		q := strings.ReplaceAll(strings.ToLower(params), " ", "")
		zero := strings.HasPrefix(q, "q=0") && strings.Trim(strings.TrimPrefix(q, "q="), "0.") == ""
		if enc == "*" {
			if !zero {
				ok = true
			}
			continue
		}
		return !zero // an explicit gzip entry wins over *
	}
	return ok
}

var errNoWeb = errors.New("client files missing")

// CheckWeb verifies that the client file system has an index.html.
func CheckWeb(fsys fs.FS) error {
	if _, err := fs.Stat(fsys, "index.html"); err != nil {
		return errNoWeb
	}
	return nil
}
