# Raccoon Rally — Installation

## Requirements

- **Build:** Go 1.24 or newer, and `make`. There is no Node, npm or
  bundler: the client is plain JavaScript embedded in the binary.
- **Run:** any Linux (amd64 or arm64), macOS or Windows host. The sandbox
  and the systemd hardening are Linux-only. Landlock needs kernel 5.13 or
  newer, and its network rules need 6.7 or newer. Older kernels fall back
  with a warning, unless `-sandbox-strict` is set.
- **Players:** any current browser. WebAudio, Canvas 2D and ES modules are
  all that is needed.

## Build

```bash
git clone https://github.com/rom/raccoonrally.git
cd raccoonrally
make build          # → bin/raccoonrally (static, CGO_ENABLED=0, trimmed)
make test           # vet + unit tests
./bin/raccoonrally  # http://localhost:8080
```

`make dist` builds release tarballs for linux/amd64 and linux/arm64 in
`dist/`. Each one contains the binary, configs, deploy files, scripts and
docs.

## Install as a service (Linux, systemd)

```bash
make build
sudo scripts/install.sh            # or: make install
```

The installer can be run again to upgrade. It does the following:

- creates the system user and group `raccoonrally`;
- installs `/usr/local/bin/raccoonrally` (root-owned);
- installs the documentation to `/usr/local/share/doc/raccoonrally/`;
- creates `/etc/raccoonrally/raccoonrally.json` from
  `configs/raccoonrally.json`, if it does not exist yet;
- creates `/etc/raccoonrally/tls/` and `/var/lib/raccoonrally/` (mode 0700,
  for the scores);
- installs `raccoonrally.service` and a path unit that reloads the server
  when the certificate files change;
- loads the SELinux module (`deploy/selinux/`) when SELinux is enabled and
  `selinux-policy-devel` is present, or the AppArmor profile
  (`deploy/apparmor/`) when AppArmor is enabled. `--no-mac` skips both;
- enables and starts the service. `--no-start` only enables it.

```bash
systemctl status raccoonrally
journalctl -u raccoonrally -f
sudo systemctl reload raccoonrally         # re-read TLS certificate (SIGHUP)
sudo scripts/install.sh --uninstall        # keep config and scores
sudo scripts/install.sh --uninstall --purge
```

After editing `/etc/raccoonrally/raccoonrally.json`, run
`sudo systemctl restart raccoonrally`.

### Ports below 1024

The unit grants only `CAP_NET_BIND_SERVICE`, so the service can bind 80 and
443 directly. `SocketBindAllow=` lists 80, 443 and 8080. If you use another
port, add it in an override:

```bash
sudo systemctl edit raccoonrally
# [Service]
# SocketBindAllow=tcp:9000
```

## TLS certificates

### Self-signed, for a LAN, a kiosk or testing

```bash
scripts/gen-selfsigned.sh -o tls -n arcade.lan -i 192.168.1.20   # or: make certs-selfsigned
./bin/raccoonrally -tls-cert tls/fullchain.pem -tls-key tls/privkey.pem -port 8443
```

The script creates a small private CA (`tls/ca.pem`) and a server
certificate signed by it. Import `ca.pem` into the browser or OS trust store
to get rid of the warning. Running the script again reuses the CA, so
renewed certificates stay trusted. Options: `-n` DNS name (repeatable),
`-i` IP (repeatable), `-D` validity in days (397), `-k ec|rsa`.

For the service, copy the files to `/etc/raccoonrally/tls/`
(root:raccoonrally, key mode 0640), then set `tlsCert` and `tlsKey` in the
config.

### Let's Encrypt, for public hosts

```bash
sudo scripts/letsencrypt.sh -d game.example.com -m you@example.com
# or: make certs-letsencrypt DOMAIN=game.example.com EMAIL=you@example.com
```

The script uses certbot:

- standalone mode by default (port 80 must be free);
- `-w DIR` for webroot mode behind another web server;
- `-S` stops Raccoon Rally for the challenge if it holds port 80 itself.

It installs a deploy hook. On every renewal, the hook copies the certificate
into `/etc/raccoonrally/tls/` and reloads the service, without dropping
players. `-s` uses the staging environment.

Then serve HTTPS on 443 and redirect HTTP on 80:

```json
{
  "port": 443,
  "redirectHttpPort": 80,
  "tlsCert": "/etc/raccoonrally/tls/fullchain.pem",
  "tlsKey": "/etc/raccoonrally/tls/privkey.pem"
}
```

## Behind a reverse proxy

Keep Raccoon Rally on plain HTTP on localhost, and tell it which proxy to
trust for client IPs. The score rate limit is per IP.

```bash
raccoonrally -listen 127.0.0.1 -port 8080 -trusted-proxies 127.0.0.1/32,::1/128
```

nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Caddy: `reverse_proxy 127.0.0.1:8080`.

The game can also be served under a sub-path (`/games/raccoonrally/`),
because every client URL is relative. Strip the prefix in the proxy.

## Embedding

By default, only pages from the same origin may frame the game
(`frame-ancestors 'self'`). To embed it from another site or a launcher on
another port, list that origin:

```bash
raccoonrally -frame-ancestors "'self' https://arcade.example.com http://localhost:8000"
```

See [ARCADE.md](ARCADE.md) for the arcade launcher.

## Containers

The binary is static and needs nothing else, so a scratch or distroless
image works:

```dockerfile
FROM golang:1.24 AS build
WORKDIR /src
COPY . .
RUN make build

FROM gcr.io/distroless/static:nonroot
COPY --from=build /src/bin/raccoonrally /raccoonrally
EXPOSE 8080
VOLUME /data
ENTRYPOINT ["/raccoonrally", "-data-dir", "/data"]
```

The seccomp and Landlock layers still apply inside a container, and they
work alongside the runtime's own seccomp profile.

## Static hosting (no server)

Copy `web/` to any static host. Everything works except the shared top
list: the browser keeps a local one instead.
