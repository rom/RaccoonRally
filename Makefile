# Raccoon Rally build helpers. "make help" lists the targets.
VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
BIN     := bin/raccoonrally
PKG     := ./cmd/raccoonrally
GOFLAGS := -trimpath -buildvcs=false
LDFLAGS := -s -w -X main.version=$(VERSION)
DIST    := dist
ARCHS   := amd64 arm64

# CGO must be off: the sandbox uses syscall.AllThreadsSyscall, which is only
# available in cgo-free binaries. The result is a fully static executable.
export CGO_ENABLED=0

PORT   ?= 8080
ARGS   ?=
DOMAIN ?=
EMAIL  ?=

.PHONY: all build run test vet lint clean install uninstall certs-selfsigned certs-letsencrypt screenshots dist help

all: build

help:
	@echo "make build              build $(BIN) (version $(VERSION))"
	@echo "make run [PORT=8080] [ARGS='-demo -lang sv']   build and run locally (state in ./data)"
	@echo "make test | vet | lint  unit tests, go vet (linux amd64/arm64 + darwin), gofmt check"
	@echo "make install            install as a hardened systemd service (sudo)"
	@echo "make uninstall          remove the service (configuration and scores are kept)"
	@echo "make certs-selfsigned   private CA + server certificate in ./tls"
	@echo "make certs-letsencrypt DOMAIN=game.example.com [EMAIL=you@example.com]"
	@echo "make screenshots        regenerate the README screenshots (node scripts/screenshots.mjs)"
	@echo "make dist               release tarballs for linux/amd64 and linux/arm64 in $(DIST)/"

build:
	go build $(GOFLAGS) -ldflags '$(LDFLAGS)' -o $(BIN) $(PKG)

# The sandbox is applied as in production (ARGS=-sandbox=false skips it).
run: build
	$(BIN) -port $(PORT) -data-dir data -log-level debug $(ARGS)

test: vet
	go test ./...

# also vet for other targets so Linux-only code stays behind build tags
vet:
	go vet ./...
	GOOS=linux GOARCH=arm64 go vet ./...
	GOOS=darwin GOARCH=arm64 go vet ./...

lint:
	@out=$$(gofmt -l .); if [ -n "$$out" ]; then echo "gofmt needed:"; echo "$$out"; exit 1; fi
	@echo "gofmt: ok"

clean:
	rm -rf bin $(DIST)

install: build
	sudo scripts/install.sh -b $(BIN)

uninstall:
	sudo scripts/install.sh --uninstall

certs-selfsigned:
	scripts/gen-selfsigned.sh -o tls

certs-letsencrypt:
	@[ -n "$(DOMAIN)" ] || { echo "usage: make certs-letsencrypt DOMAIN=game.example.com [EMAIL=you@example.com]"; exit 1; }
	sudo scripts/letsencrypt.sh -d $(DOMAIN) $(if $(EMAIL),-m $(EMAIL))

screenshots: build
	node scripts/screenshots.mjs

dist:
	rm -rf $(DIST)
	mkdir -p $(DIST)
	@set -e; for arch in $(ARCHS); do \
		name=raccoonrally-$(VERSION)-linux-$$arch; \
		dir=$(DIST)/$$name; \
		mkdir -p $$dir/bin; \
		GOOS=linux GOARCH=$$arch go build $(GOFLAGS) -ldflags '$(LDFLAGS)' -o $$dir/bin/raccoonrally $(PKG); \
		cp -r configs deploy scripts LICENSE README.md $$dir/; \
		if [ -d docs ]; then cp -r docs $$dir/; fi; \
		tar -C $(DIST) --owner=0 --group=0 -czf $(DIST)/$$name.tar.gz $$name; \
		rm -r $$dir; \
		echo "$(DIST)/$$name.tar.gz"; \
	done
	cd $(DIST) && sha256sum *.tar.gz > SHA256SUMS
