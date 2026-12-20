#!/bin/sh
# Create a verified PostgreSQL custom-format backup and SHA-256 checksum.
# Usage: deploy/backup-host.sh /secure/backups/dir
# Optional: PILA_PG_SERVICE (defaults to pila_owner)
# Encrypt off-host copies before upload, for example:
#   age -r "<recipient-public-key>" -o "$file.age" "$file"
#   gpg --encrypt --recipient "<key-id>" --output "$file.gpg" "$file"
set -eu
umask 077

BACKUP_DIR="${1:-${BACKUP_DIR:-}}"
PILA_PG_SERVICE="${PILA_PG_SERVICE:-pila_owner}"

if [ -z "$BACKUP_DIR" ]; then
  echo "Usage: $0 <backup-dir>" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

file="$BACKUP_DIR/pila-$(date -u +%Y%m%dT%H%M%SZ).dump"
checksum="$file.sha256"

cleanup() {
  rm -f "$file" "$checksum"
}
trap cleanup EXIT

pg_dump "service=$PILA_PG_SERVICE" -Fc -f "$file"
pg_restore --list "$file" >/dev/null
sha256sum "$file" > "$checksum"

trap - EXIT
echo "$file"
