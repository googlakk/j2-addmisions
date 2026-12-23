#!/bin/sh
# Proves the newest (or given) dump restores: loads it into a throwaway database and counts rows.
# Does not touch the live database.
set -eu
PROJECT=${PROJECT:-gpi}
BASE=${BASE:-$HOME/projects/$PROJECT}
FILE=${1:-$(ls -1t "$BASE"/backups/"$PROJECT"-*.dump | head -1)}
cd "$BASE/app"
DC="docker compose -p $PROJECT -f compose.server.yaml"
$DC exec -T db sh -c 'dropdb -U gpi --if-exists restore_check && createdb -U gpi restore_check'
$DC exec -T db pg_restore -U gpi -d restore_check --no-owner < "$FILE"
$DC exec -T db psql -U gpi -d restore_check -Atc "select 'leads=' || count(*) from leads union all select 'users=' || count(*) from users"
$DC exec -T db dropdb -U gpi restore_check
echo "restore ok: $FILE"
