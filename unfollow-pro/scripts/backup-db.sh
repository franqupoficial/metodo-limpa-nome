#!/usr/bin/env bash
# Backup diário do PostgreSQL (agende no cron). Mantém os últimos 14 arquivos.
set -euo pipefail
set -a; . /etc/unfollow-pro/env; set +a
DEST="${BACKUP_DIR:-/var/backups/unfollow-pro}"
mkdir -p "$DEST"
pg_dump --format=custom --dbname="${DATABASE_URL%%\?*}" --file="$DEST/unfollow_pro_$(date +%Y%m%d_%H%M%S).dump"
ls -1t "$DEST"/*.dump | tail -n +15 | xargs -r rm --
