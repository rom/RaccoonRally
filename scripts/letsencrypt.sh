#!/usr/bin/env bash
# Obtains (and sets up renewal of) a Let's Encrypt certificate for Raccoon
# Rally with certbot, installs it into /etc/raccoonrally/tls and reloads the
# server (SIGHUP re-reads the files without dropping players).
#
# Usage:
#   sudo scripts/letsencrypt.sh -d game.example.com [-d www.game.example.com] [options]
# Options:
#   -d DOMAIN  host name (repeatable; the first one names the certificate)
#   -m EMAIL   account e-mail for expiry notices (recommended)
#   -w DIR     webroot mode: another web server already answers port 80 for
#              DOMAIN and serves DIR/.well-known/acme-challenge/
#              (without -w certbot's standalone mode is used: port 80 must be free)
#   -S         standalone mode while Raccoon Rally itself holds port 80
#              ("redirectHttpPort": 80): stop the service for the few seconds
#              of the challenge (also on every renewal)
#   -t DIR     target directory                (default /etc/raccoonrally/tls)
#   -u NAME    systemd service to reload       (default raccoonrally.service)
#   -s         Let's Encrypt staging environment (for testing)
#   -r         only (re)install the renewal deploy hook, do not request
#   -h         this help (also --help)
#
# Renewal runs from certbot's own systemd timer or cron job; the deploy hook
# installed by this script copies every renewed certificate into the target
# directory (root:raccoonrally, key 0640) and reloads the service.
set -euo pipefail

usage() { sed -n '2,25p' "$0" | sed 's/^# \{0,1\}//'; }
[ "${1:-}" = "--help" ] && { usage; exit 0; }

domains=() email="" webroot="" staging=0 hook_only=0 stop_service=0
target=/etc/raccoonrally/tls unit=raccoonrally.service
while getopts "d:m:w:St:u:srh" o; do
  case "$o" in
    d) domains+=("$OPTARG") ;;
    m) email=$OPTARG ;;
    w) webroot=$OPTARG ;;
    S) stop_service=1 ;;
    t) target=$OPTARG ;;
    u) unit=$OPTARG ;;
    s) staging=1 ;;
    r) hook_only=1 ;;
    h) usage; exit 0 ;;
    *) usage >&2; exit 1 ;;
  esac
done
shift $((OPTIND - 1))
[ $# -eq 0 ] || { echo "unexpected arguments: $*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo)" >&2; exit 1; }
[ ${#domains[@]} -gt 0 ] || { echo "at least one -d DOMAIN is required" >&2; usage >&2; exit 1; }
[ -n "$webroot" ] && [ "$stop_service" -eq 1 ] && { echo "-w and -S are mutually exclusive" >&2; exit 1; }
name_re='^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$'
for d in "${domains[@]}"; do [[ "$d" =~ $name_re ]] || { echo "invalid domain: $d" >&2; exit 1; }; done
[[ "$unit" =~ ^[A-Za-z0-9@._-]+$ ]] || { echo "invalid unit name: $unit" >&2; exit 1; }
[[ "$target" = /* ]] || { echo "-t needs an absolute path" >&2; exit 1; }
if [ -n "$email" ] && ! [[ "$email" =~ ^[^[:space:]@]+@[^[:space:]@]+$ ]]; then echo "invalid e-mail: $email" >&2; exit 1; fi
command -v certbot >/dev/null || { echo "certbot not found (e.g. apt install certbot / dnf install certbot)" >&2; exit 1; }
name=${domains[0]}

install -d -m 0750 "$target"
getent group raccoonrally >/dev/null 2>&1 && chgrp raccoonrally "$target"

# deploy hook: copies the renewed certificate atomically and reloads the game
hook=/etc/letsencrypt/renewal-hooks/deploy/raccoonrally.sh
install -d /etc/letsencrypt/renewal-hooks/deploy
cat > "$hook" <<HOOK
#!/bin/sh
# Installed by Raccoon Rally's scripts/letsencrypt.sh
set -eu
live=/etc/letsencrypt/live/$name
[ -n "\${RENEWED_LINEAGE:-}" ] && [ "\$RENEWED_LINEAGE" != "\$live" ] && exit 0
umask 077
grp=root; getent group raccoonrally >/dev/null 2>&1 && grp=raccoonrally
install -m 0644 -o root -g root "\$live/fullchain.pem" "$target/fullchain.pem.new"
install -m 0640 -o root -g "\$grp" "\$live/privkey.pem" "$target/privkey.pem.new"
mv -f "$target/privkey.pem.new" "$target/privkey.pem"
mv -f "$target/fullchain.pem.new" "$target/fullchain.pem"
if command -v restorecon >/dev/null 2>&1; then restorecon -R "$target" || true; fi
systemctl reload "$unit" 2>/dev/null || pkill -HUP -x raccoonrally || true
HOOK
chmod 0755 "$hook"
echo "deploy hook installed: $hook"
[ "$hook_only" -eq 1 ] && exit 0

args=(certonly --non-interactive --agree-tos --keep-until-expiring --expand --cert-name "$name" --key-type ecdsa)
for d in "${domains[@]}"; do args+=(-d "$d"); done
if [ -n "$email" ]; then args+=(-m "$email"); else args+=(--register-unsafely-without-email); fi
[ "$staging" -eq 1 ] && args+=(--staging)
if [ -n "$webroot" ]; then
  install -d "$webroot/.well-known/acme-challenge"
  args+=(--webroot -w "$webroot")
else
  args+=(--standalone --preferred-challenges http)
  if [ "$stop_service" -eq 1 ]; then
    # stored in the renewal configuration, so renewals do the same
    args+=(--pre-hook "systemctl stop $unit" --post-hook "systemctl start $unit")
  fi
fi
echo "requesting a certificate for: ${domains[*]}"
certbot "${args[@]}"
RENEWED_LINEAGE=/etc/letsencrypt/live/$name "$hook"

cat <<MSG

Certificate installed in $target. In /etc/raccoonrally/raccoonrally.json set:
  "port": 443, "redirectHttpPort": 80,
  "tlsCert": "$target/fullchain.pem", "tlsKey": "$target/privkey.pem"
then: systemctl restart $unit
(raccoonrally.service already grants CAP_NET_BIND_SERVICE for ports 80/443.)
Optional immediate reloads on change: systemctl enable --now raccoonrally-certs-reload.path
MSG
