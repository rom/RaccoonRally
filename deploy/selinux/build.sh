#!/usr/bin/env bash
# Builds and installs the Raccoon Rally SELinux policy module and labels the
# installed files (and, optionally, an extra port).
#
# Usage: sudo deploy/selinux/build.sh [-p PORT]... [-h]
#   -p PORT  label TCP PORT (or range A-B) as raccoonrally_port_t. Not needed
#            for 8080 (http_cache_port_t) or 80/443 (http_port_t), which the
#            module allows already.
# Requires selinux-policy-devel (Fedora/RHEL) or selinux-policy-dev (Debian).
set -euo pipefail

usage() { sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; }
ports=()
while getopts "p:h" o; do
  case "$o" in
    p) ports+=("$OPTARG") ;;
    h) usage; exit 0 ;;
    *) usage >&2; exit 1 ;;
  esac
done
[ "$(id -u)" -eq 0 ] || { echo "run as root" >&2; exit 1; }
for p in "${ports[@]}"; do
  [[ "$p" =~ ^[0-9]{1,5}(-[0-9]{1,5})?$ ]] || { echo "invalid port: $p" >&2; exit 1; }
done
if ! command -v make >/dev/null || [ ! -f /usr/share/selinux/devel/Makefile ]; then
  echo "error: SELinux policy development files not found (install selinux-policy-devel)" >&2
  exit 1
fi
cd "$(dirname "$0")"

make -f /usr/share/selinux/devel/Makefile raccoonrally.pp
semodule -i raccoonrally.pp

for p in "${ports[@]}"; do
  if ! semanage port -a -t raccoonrally_port_t -p tcp "$p" 2>/dev/null; then
    echo "note: port $p already has an SELinux type (semanage port -l | grep -w $p);" >&2
    echo "      if it is not http_port_t or http_cache_port_t, relabel it with" >&2
    echo "      semanage port -m -t raccoonrally_port_t -p tcp $p" >&2
  fi
done

for path in /usr/local/bin/raccoonrally /etc/raccoonrally /var/lib/raccoonrally /var/lib/private/raccoonrally \
            /etc/systemd/system/raccoonrally.service; do
  if [ -e "$path" ]; then restorecon -RF "$path"; fi
done
echo "SELinux module installed. Check with:"
echo "  semodule -l | grep raccoonrally"
echo "  ps -eZ | grep raccoonrally_t"
