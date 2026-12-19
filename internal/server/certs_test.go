package server

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"math/big"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/rom/raccoonrally/internal/config"
)

func writeCert(t *testing.T, dir, cn string) (string, string) {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(time.Now().UnixNano()), Subject: pkix.Name{CommonName: cn},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour),
		DNSNames: []string{"localhost"}, IPAddresses: []net.IP{net.ParseIP("127.0.0.1")},
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	if err != nil {
		t.Fatal(err)
	}
	kb, _ := x509.MarshalECPrivateKey(key)
	cert, keyf := filepath.Join(dir, "fullchain.pem"), filepath.Join(dir, "privkey.pem")
	if err := os.WriteFile(cert, pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(keyf, pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: kb}), 0o600); err != nil {
		t.Fatal(err)
	}
	return cert, keyf
}

func leafCN(t *testing.T, c *CertReloader) string {
	t.Helper()
	cert, _ := c.GetCertificate(nil)
	x, err := x509.ParseCertificate(cert.Certificate[0])
	if err != nil {
		t.Fatal(err)
	}
	return x.Subject.CommonName
}

func TestCertReload(t *testing.T) {
	dir := t.TempDir()
	cert, key := writeCert(t, dir, "one")
	reloaded := 0
	c, err := NewCertReloader(cert, key, func(err error) {
		if err == nil {
			reloaded++
		}
	})
	if err != nil {
		t.Fatal(err)
	}
	if leafCN(t, c) != "one" {
		t.Fatal("first cert")
	}
	// explicit reload (SIGHUP)
	writeCert(t, dir, "two")
	if err := c.Reload(); err != nil || leafCN(t, c) != "two" {
		t.Fatalf("reload: %v", err)
	}
	// automatic reload when the files change
	c.checkEvery = 0
	writeCert(t, dir, "three")
	future := time.Now().Add(time.Minute)
	_ = os.Chtimes(cert, future, future)
	if leafCN(t, c) != "three" || reloaded != 1 {
		t.Fatalf("auto reload: reloaded=%d", reloaded)
	}
	// a broken file keeps the old certificate
	if err := os.WriteFile(cert, []byte("garbage"), 0o600); err != nil {
		t.Fatal(err)
	}
	if c.Reload() == nil || leafCN(t, c) != "three" {
		t.Fatal("broken cert replaced the working one")
	}
}

func TestTLSHeadersAndRedirect(t *testing.T) {
	dir := t.TempDir()
	cert, key := writeCert(t, dir, "rally")
	s, h := newTestServer(t, func(c *config.Config) { c.TLSCert, c.TLSKey, c.RedirectHTTPPort = cert, key, 8081 })
	w := do(h, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if w.Header().Get("Strict-Transport-Security") == "" {
		t.Fatal("no HSTS with TLS")
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	rs := s.redirectServer(ln)
	port := ln.Addr().(*net.TCPAddr).Port
	r := httptest.NewRequest(http.MethodGet, "http://rally.lan:8081/play?x=1", nil)
	w = do(rs.Handler, r)
	want := "https://rally.lan:" + itoa(port) + "/play?x=1"
	if w.Code != http.StatusMovedPermanently || w.Header().Get("Location") != want {
		t.Fatalf("redirect: %d %q want %q", w.Code, w.Header().Get("Location"), want)
	}
	r = httptest.NewRequest(http.MethodGet, "/", nil)
	r.Host = "evil.example/@x"
	if w := do(rs.Handler, r); w.Code != http.StatusBadRequest {
		t.Fatalf("bad host: %d", w.Code)
	}
}

func itoa(n int) string { return big.NewInt(int64(n)).String() }
