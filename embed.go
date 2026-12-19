// Package raccoonrally holds the embedded browser client of Raccoon Rally.
// The server itself lives in cmd/raccoonrally and internal/.
package raccoonrally

import "embed"

// Web is the browser client: the web/ directory (index.html, js, css,
// images, audio, translations), embedded at build time.
//
//go:embed all:web
var Web embed.FS
