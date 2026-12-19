# Raccoon Rally — Security

Raccoon Rally is a public-facing web game. Its server is small: it serves
static files and keeps a score list. The goal is that even a compromised
server process can do next to nothing. This document lists the layers.

## Threat model

- **Untrusted input:** every HTTP request, mainly `POST /api/scores`
  (names, numbers), query strings and headers.
- **Assets:** the host system, the score file, the TLS private key, and the
  players' browsers (XSS through player names in the top list).
- **Out of scope:** cheating. Scores are computed in the browser, so a
  determined player can submit any number. Limits keep values plausible
  and the rate limit keeps the list from being flooded, but the top list is
  for fun, not money.

## Application layer

- **Memory-safe and minimal.** The server is written in Go with one
  dependency (`golang.org/x/sys`). The static client is embedded, so the
  file system is never served.
- **Strict input handling.**
  - JSON bodies must be `application/json` and a single object, with no
    trailing data. They are capped by `-max-body` (16 KiB).
  - Names are sanitised: control and format characters are removed, and
    names are at most 16 runes.
  - Level, difficulty, raccoon and score ranges are validated.
- **Cross-site protection.** Score submissions must come from the same
  origin, checked with `Origin` and `Sec-Fetch-Site`. They are also
  rate-limited per client IP (`-rate-limit`). `X-Forwarded-For` is honoured
  only from `-trusted-proxies`.
- **Headers on every response.**
  - `Content-Security-Policy`: `default-src 'self'`, `script-src 'self'`,
    `style-src 'self'`, `object-src 'none'`, `base-uri 'none'` and a
    configurable `frame-ancestors`. There is no inline script or style
    anywhere, so the CSP has no `unsafe-*` exceptions.
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
    `Cross-Origin-Resource-Policy: same-origin`.
  - A `Permissions-Policy` that denies camera, microphone, geolocation,
    payment and USB, and allows gamepads and fullscreen.
  - HSTS when TLS is on.
- **XSS-safe client.** Player names and other dynamic text reach the DOM
  only through `textContent`. `innerHTML` is used only to clear elements.
- **Robust I/O.** Timeouts on read, write and idle. Panics are recovered
  per request. The score file is written atomically
  (temp file → fsync → rename) with mode 0600.
- **TLS.** TLS 1.2 or newer, with Go's modern cipher suites. Certificates
  are hot-reloaded on SIGHUP.

## Process sandbox (built in, Linux)

After the sockets are open and every needed file has been located, the
server confines itself. This happens before it serves a single request
(`internal/sandbox`, on by default, `-sandbox=false` to disable):

1. **Privilege drop.** When started as root, the server switches to
   `-user` / `-group` once the ports are bound.
2. **No core dumps, not dumpable.** `RLIMIT_CORE=0` and
   `PR_SET_DUMPABLE=0`, so the TLS key can't leak through a core file or
   ptrace.
3. **`no_new_privs`** on every thread.
4. **Landlock.**
   - Files: read-only access to the configuration and certificate files,
     read-write access to the data directory only, and nothing else (not
     even `/etc/passwd`).
   - Network (ABI 4+, kernel 6.7+): TCP *bind* only on the configured
     ports, and no TCP *connect* at all, so the server cannot be used to
     reach other hosts.
   - Scoping (ABI 6+): abstract unix sockets and signals are scoped.
5. **Capabilities.** All capabilities are dropped: effective, permitted,
   inheritable, ambient and the bounding set.
6. **seccomp-bpf.** A filter, synchronised to all threads, returns `EPERM`
   for about 80 system calls a game server never needs, including:
   - `execve` and `execveat`, so no shell can be spawned;
   - `ptrace` and `process_vm_*`;
   - module loading, `kexec` and `bpf`;
   - `mount` and the new mount API, `unshare`, `setns`, `pivot_root`;
   - `io_uring`, `userfaultfd`, `perf_event_open` and `keyctl`;
   - every `set*id`;
   - `seccomp` and `landlock_*` themselves, once applied.

Each mechanism degrades gracefully on older kernels and logs a warning.
`-sandbox-strict` turns a missing mechanism into a fatal error.

## systemd hardening

`deploy/systemd/raccoonrally.service` confines the service again, from the
outside:

| Area | Settings |
|---|---|
| Identity | dedicated `raccoonrally` user, `NoNewPrivileges`, `SecureBits=noroot-locked`, `UMask=0077` |
| Capabilities | `CapabilityBoundingSet=` and `AmbientCapabilities=CAP_NET_BIND_SERVICE` only (the server drops it after binding) |
| File system | `ProtectSystem=strict`, `ProtectHome`, `PrivateTmp`, `ReadWritePaths=/var/lib/raccoonrally`, `ReadOnlyPaths=/etc/raccoonrally`, `InaccessiblePaths` for /root, /boot, /media, /mnt, /srv, /opt, `NoExecPaths=/` with `ExecPaths=` only the binary |
| Kernel | `ProtectKernelTunables`, `ProtectKernelModules`, `ProtectKernelLogs`, `ProtectControlGroups`, `ProtectClock`, `ProtectHostname`, `ProtectProc=invisible`, `ProcSubset=pid`, `PrivateDevices`, `DevicePolicy=closed` |
| Memory and personality | `MemoryDenyWriteExecute`, `LockPersonality`, `RestrictRealtime`, `RestrictSUIDSGID` |
| IPC and namespaces | `PrivateIPC`, `RemoveIPC`, `KeyringMode=private`, `RestrictNamespaces` |
| Network | `RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX`, `SocketBindDeny=any` plus `SocketBindAllow` on tcp 80, 443 and 8080 |
| System calls | `SystemCallArchitectures=native`, `SystemCallFilter=@system-service` minus @privileged, @resources, @mount, @debug, @obsolete, @raw-io, @reboot, @swap, @module, @clock (plus the few calls the built-in sandbox needs) |
| Resources | `LimitNOFILE=8192`, `LimitCORE=0`, `TasksMax=256`, `MemoryMax=512M`, `CPUQuota=200%` |

`systemd-analyze security raccoonrally` rates the unit as well confined.
The exact score depends on your systemd version.

## Mandatory access control

- **SELinux.** `deploy/selinux/raccoonrally.{te,fc,if}` define a confined
  domain, `raccoonrally_t`, with its own types:
  - the executable, `raccoonrally_exec_t`;
  - configuration, `raccoonrally_etc_t`;
  - certificates, `raccoonrally_cert_t`;
  - state, `raccoonrally_var_lib_t`;
  - port, `raccoonrally_port_t`.

  Build and load it with `deploy/selinux/build.sh`; `install.sh` does this
  for you. To label an extra port:
  `semanage port -a -t raccoonrally_port_t -p tcp 9000`.
- **AppArmor.** `deploy/apparmor/usr.local.bin.raccoonrally` is an enforcing
  profile. It allows reading the binary, `/etc/raccoonrally` and the
  Let's Encrypt certificates, writing only `/var/lib/raccoonrally`, TCP
  sockets, and the few capabilities used while binding and dropping
  privileges.

## Certificates and secrets

- Private keys are owned by `root:raccoonrally` with mode 0640, under
  `/etc/raccoonrally/tls/`. The scripts set this.
- `gen-selfsigned.sh` keeps the CA key at 0600. Never commit `tls/`; it is
  in `.gitignore`.
- The server has no other secrets. There are no accounts and no cookies.
  Players are identified only by the name they type.

## Privacy

- No analytics, no third-party requests, no cookies.
- Settings and progress stay in the browser's `localStorage`.
- Only the name, score, level, difficulty, raccoon and XP of a finished run
  are sent to the server. Access logs include client IPs: rotate them
  according to your policy (journald does this by default).

## Reporting

Please report vulnerabilities privately to the repository owner through
GitHub's *Report a vulnerability* (security advisories), rather than in a
public issue.
