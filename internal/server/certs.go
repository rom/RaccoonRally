package server

import (
	"crypto/tls"
	"fmt"
	"os"
	"sync"
	"sync/atomic"
	"time"
)

// CertReloader keeps the current certificate and reloads it on demand
// (SIGHUP) or when the files change: the modification times are checked at
// most every checkEvery on a TLS handshake. A failed reload keeps the old
// certificate.
type CertReloader struct {
	certFile, keyFile string
	cur               atomic.Pointer[tls.Certificate]

	mu         sync.Mutex
	stamp      string
	lastCheck  time.Time
	checkEvery time.Duration
	onReload   func(error)
}

// NewCertReloader loads the key pair once. onReload (optional) is called
// after every automatic reload attempt.
func NewCertReloader(certFile, keyFile string, onReload func(error)) (*CertReloader, error) {
	c := &CertReloader{certFile: certFile, keyFile: keyFile, checkEvery: 30 * time.Second, onReload: onReload}
	if err := c.Reload(); err != nil {
		return nil, err
	}
	return c, nil
}

// fileStamp identifies the current state of both files ("" when either
// cannot be examined, which is then not taken as a change).
func (c *CertReloader) fileStamp() string {
	var s string
	for _, p := range []string{c.certFile, c.keyFile} {
		st, err := os.Stat(p)
		if err != nil {
			return ""
		}
		s += fmt.Sprintf("%d/%d;", st.ModTime().UnixNano(), st.Size())
	}
	return s
}

// Reload re-reads the key pair; the old certificate stays active on error.
func (c *CertReloader) Reload() error {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.reloadLocked()
}

func (c *CertReloader) reloadLocked() error {
	stamp := c.fileStamp()
	kp, err := tls.LoadX509KeyPair(c.certFile, c.keyFile)
	if err != nil {
		return fmt.Errorf("loading TLS key pair: %w", err)
	}
	c.cur.Store(&kp)
	c.stamp = stamp
	return nil
}

// GetCertificate implements tls.Config.GetCertificate.
func (c *CertReloader) GetCertificate(*tls.ClientHelloInfo) (*tls.Certificate, error) {
	c.maybeReload()
	return c.cur.Load(), nil
}

func (c *CertReloader) maybeReload() {
	if !c.mu.TryLock() {
		return // another handshake is checking
	}
	defer c.mu.Unlock()
	if time.Since(c.lastCheck) < c.checkEvery {
		return
	}
	c.lastCheck = time.Now()
	if st := c.fileStamp(); st == "" || st == c.stamp {
		return
	}
	err := c.reloadLocked()
	if err != nil {
		// do not retry a broken pair until the files change again
		c.stamp = c.fileStamp()
	}
	if c.onReload != nil {
		c.onReload(err)
	}
}
