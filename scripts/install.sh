#!/usr/bin/env bash
# Installs Raccoon Rally as a hardened systemd service. Safe to run again
# (upgrades the binary and units, keeps configuration and scores).
#
# Usage: sudo scripts/install.sh [options]
#        sudo scripts/install.sh --uninstall [--purge]
# Options:
#   -b, --binary FILE   server binary              (default: ./bin/raccoonrally, see 'make build')
#   -c, --config FILE   configuration template     (default: ./configs/raccoonrally.json;
#                       only used when /etc/raccoonrally/raccoonrally.json does not exist)
#       --no-mac        do not install the SELinux module / AppArmor profile
#       --no-start      install and enable, but do not (re)start the service
#       --uninstall     stop and remove service, binary, units, policies
#       --purge         with --uninstall: also delete /etc/raccoonrally and
#                       /var/lib/raccoonrally (configuration, certificates, scores)
#   -h, --help          this help
#
# What it does:
#   * creates the system user and group "raccoonrally"
#   * installs the binary to /usr/local/bin/raccoonrally (root owned)
#   * creates /etc/raccoonrally/raccoonrally.json (if absent), /etc/raccoonrally/tls
#     and /var/lib/raccoonrally (0700, owned by the service user)
#   * installs deploy/systemd/* (service + certificate reload path unit)
#   * loads the SELinux module (SELinux enabled and devel files present) or
#     the AppArmor profile (AppArmor enabled)
#   * enables and (re)starts raccoonrally.service
set -euo pipefail

usage() { sed -n '2,26p' "$0" | sed 's/^# \{0,1\}//'; }
root=$(cd "$(dirname "$0")/.." && pwd)
units=(raccoonrally.service raccoonrally-certs-reload.path raccoonrally-certs-reload.service)
bin=$root/bin/raccoonrally
template=$root/configs/raccoonrally.json
mac=1 start=1 uninstall=0 purge=0

while [ $# -gt 0 ]; do
  case "$1" in
    -b|--binary) bin=${2:?missing file}; shift 2 ;;
    -c|--config) template=${2:?missing file}; shift 2 ;;
    --no-mac) mac=0; shift ;;
    --no-start) start=0; shift ;;
    --uninstall) uninstall=1; shift ;;
    --purge) purge=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
done
[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo)" >&2; exit 1; }
[ "$purge" -eq 1 ] && [ "$uninstall" -eq 0 ] && { echo "--purge needs --uninstall" >&2; exit 1; }

if [ "$uninstall" -eq 1 ]; then
  systemctl disable --now raccoonrally.service raccoonrally-certs-reload.path 2>/dev/null || true
  for u in "${units[@]}"; do rm -f "/etc/systemd/system/$u"; done
  systemctl daemon-reload
  rm -f /usr/local/bin/raccoonrally
  rm -rf /usr/local/share/doc/raccoonrally
  if command -v semodule >/dev/null && grep -qw raccoonrally <<<"$(semodule -l 2>/dev/null)"; then
    semodule -r raccoonrally || true
  fi
  if [ -f /etc/apparmor.d/usr.local.bin.raccoonrally ]; then
    apparmor_parser -R /etc/apparmor.d/usr.local.bin.raccoonrally 2>/dev/null || true
    rm -f /etc/apparmor.d/usr.local.bin.raccoonrally
  fi
  rm -f /etc/letsencrypt/renewal-hooks/deploy/raccoonrally.sh
  if [ "$purge" -eq 1 ]; then
    rm -rf /etc/raccoonrally /var/lib/raccoonrally /var/lib/private/raccoonrally
    if id raccoonrally >/dev/null 2>&1; then userdel raccoonrally || true; fi
    echo "Uninstalled and purged (configuration, certificates, scores and user removed)."
  else
    echo "Uninstalled. Configuration (/etc/raccoonrally), scores (/var/lib/raccoonrally) and the user were kept."
  fi
  exit 0
fi

[ -x "$bin" ] || { echo "binary $bin not found; run 'make build' first" >&2; exit 1; }
[ -f "$template" ] || { echo "configuration template $template not found" >&2; exit 1; }
command -v systemctl >/dev/null || { echo "systemd is required" >&2; exit 1; }

if ! id raccoonrally >/dev/null 2>&1; then
  useradd --system --user-group --no-create-home --home-dir /var/lib/raccoonrally \
    --shell "$(command -v nologin || echo /bin/false)" --comment "Raccoon Rally game server" raccoonrally
  echo "created system user raccoonrally"
fi

# binary: copied next to the target and renamed, so a running server is never
# replaced by half a file
install -o root -g root -m 0755 "$bin" /usr/local/bin/.raccoonrally.new
mv -f /usr/local/bin/.raccoonrally.new /usr/local/bin/raccoonrally

if compgen -G "$root/docs/*.md" >/dev/null; then
  install -d -o root -g root -m 0755 /usr/local/share/doc/raccoonrally
  install -m 0644 "$root"/docs/*.md /usr/local/share/doc/raccoonrally/
fi

install -d -o root -g raccoonrally -m 0750 /etc/raccoonrally /etc/raccoonrally/tls
install -d -o raccoonrally -g raccoonrally -m 0700 /var/lib/raccoonrally
for f in /etc/raccoonrally/tls/*.pem; do
  if [ -e "$f" ]; then chown root:raccoonrally "$f"; chmod 0640 "$f"; fi
done
if [ ! -f /etc/raccoonrally/raccoonrally.json ]; then
  install -o root -g raccoonrally -m 0640 "$template" /etc/raccoonrally/raccoonrally.json
  echo "created /etc/raccoonrally/raccoonrally.json"
fi
# validate the configuration as the service user
setpriv=()
command -v setpriv >/dev/null && setpriv=(setpriv --reuid=raccoonrally --regid=raccoonrally --init-groups --)
"${setpriv[@]}" /usr/local/bin/raccoonrally -config /etc/raccoonrally/raccoonrally.json -print-config >/dev/null

for u in "${units[@]}"; do install -m 0644 "$root/deploy/systemd/$u" "/etc/systemd/system/$u"; done

if [ "$mac" -eq 1 ]; then
  if command -v selinuxenabled >/dev/null && selinuxenabled; then
    if [ -f /usr/share/selinux/devel/Makefile ]; then
      "$root/deploy/selinux/build.sh"
    else
      echo "SELinux is enabled but selinux-policy-devel is missing; Raccoon Rally runs without its own SELinux domain." >&2
    fi
  elif [ -d /sys/kernel/security/apparmor ] && command -v apparmor_parser >/dev/null; then
    install -m 0644 "$root/deploy/apparmor/usr.local.bin.raccoonrally" /etc/apparmor.d/usr.local.bin.raccoonrally
    apparmor_parser -r /etc/apparmor.d/usr.local.bin.raccoonrally
    echo "AppArmor profile loaded (raccoonrally)"
  fi
fi

systemctl daemon-reload
systemctl enable raccoonrally.service
if [ -f /etc/raccoonrally/tls/fullchain.pem ]; then systemctl enable --now raccoonrally-certs-reload.path; fi
if [ "$start" -eq 1 ]; then
  systemctl restart raccoonrally.service
  systemctl --no-pager status raccoonrally.service | head -5 || true
fi
cat <<MSG

Installed. Next steps:
  * edit /etc/raccoonrally/raccoonrally.json (port, TLS, defaults) and: systemctl restart raccoonrally
  * TLS: scripts/gen-selfsigned.sh -o /etc/raccoonrally/tls   or   scripts/letsencrypt.sh -d DOMAIN
  * security exposure report: systemd-analyze security raccoonrally.service
  * logs: journalctl -u raccoonrally -f
MSG
