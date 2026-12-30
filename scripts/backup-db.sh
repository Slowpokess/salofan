#!/bin/sh
set -eu

db_path="${SALOFAN_DB_PATH:-prisma/salofan.db}"
backup_dir="${SALOFAN_BACKUP_DIR:-backups}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"

if [ ! -f "$db_path" ]; then
  echo "Database not found: $db_path" >&2
  exit 1
fi

mkdir -p "$backup_dir"
destination="$backup_dir/salofan-$timestamp.db"
sqlite3 "$db_path" ".backup '$destination'"
echo "$destination"
