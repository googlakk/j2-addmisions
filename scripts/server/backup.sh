#!/bin/sh
# Daily PostgreSQL backup for GPI. Keeps the last 14 dumps.
# Run from cron:  15 3 * * * ~/projects/gpi/app/scripts/server/backup.sh >> ~/projects/gpi/backups/backup.log 2>&1
set -eu
PROJECT=${PROJECT:-gpi}
BASE=${BASE:-$HOME/projects/$PROJECT}
DEST="$BASE/backups"
KEEP=${KEEP:-14}
mkdir -p "$DEST"
cd "$BASE/app"
FILE="$DEST/$PROJECT-$(date +%F-%H%M).dump"
docker compose -p "$PROJECT" -f compose.server.yaml exec -T db pg_dump -U gpi -d gpi -Fc > "$FILE.part"
mv "$FILE.part" "$FILE"
chmod 600 "$FILE"
ls -1t "$DEST"/"$PROJECT"-*.dump | tail -n +$((KEEP + 1)) | xargs -r rm -f
echo "$(date '+%F %T') backup ok: $FILE ($(du -h "$FILE" | cut -f1))"
