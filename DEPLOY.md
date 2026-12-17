# Deploy: GPI on the shared server

The server also runs the school's production (`/opt/bilimos`, containers `bilimos-*`, the system Docker).
Never touch those. GPI runs only in Emir's rootless Docker, project name `gpi`.
Follow `SERVER-protokol.md` (kept by Emir, not in this repo).

| What | Value |
| --- | --- |
| SSH | `ssh intellect-emir` |
| Folder | `~/projects/gpi/app` (code), `~/projects/gpi/backups` (dumps) |
| Compose | `docker compose -p gpi -f compose.server.yaml` |
| App port | see `APP_PORT` in `~/projects/gpi/app/.env` (published as `0.0.0.0:<port>:3000`) |
| Domain | see `/srv/caddy-sites/staging/gpi.caddy` |
| Services | `app` (Next.js), `db` (PostgreSQL 16, not published), `redis`, `cron` (minute tick) |
| Health | `curl http://127.0.0.1:<port>/api/health` → `{"ok":true}` |

Secrets live only in `~/projects/gpi/app/.env` (mode 600). Template: `.env.server.example`.
`PLATFORM_PUBLIC=false` keeps the participant platform closed (cabinet, test, mock checkout):
only the public site, login and admin are open. Until a real SMS provider is connected,
the staff login code is printed in the app log: `docker compose -p gpi -f compose.server.yaml logs app | grep sms`.

## Update

From the Mac, in the repository, on the branch that is deployed (normally `main`):

```sh
git pull
ssh intellect-emir 'cd ~/projects/gpi && rm -rf app.prev && cp -a app app.prev'
git archive HEAD | ssh intellect-emir 'tar -x -C ~/projects/gpi/app'
ssh intellect-emir 'cd ~/projects/gpi/app && docker compose -p gpi -f compose.server.yaml up -d --build && docker compose -p gpi -f compose.server.yaml ps'
```

`git archive` does not delete files removed from the repo; that is harmless for this app.
Migrations run automatically when the app container starts.
Before and after: `curl -s -o /dev/null -w '%{http_code}' https://intellect.bilimos.kg/api/health` must be 200.

## Rollback

```sh
ssh intellect-emir 'cd ~/projects/gpi && rm -rf app.bad && mv app app.bad && mv app.prev app && cp app.bad/.env app/.env && cd app && docker compose -p gpi -f compose.server.yaml up -d --build'
```

If a migration changed data, restore the last dump as well (below).
To take GPI off the air completely: `docker compose -p gpi -f compose.server.yaml down` (volumes are kept),
then remove `/srv/caddy-sites/staging/gpi.caddy` and run `sudo caddy-sites-apply --check && sudo caddy-sites-apply`.

## Backup

Daily at 03:15 server time by the user crontab (`crontab -l`):

```
15 3 * * * ~/projects/gpi/app/scripts/server/backup.sh >> ~/projects/gpi/backups/backup.log 2>&1
```

- Manual backup: `~/projects/gpi/app/scripts/server/backup.sh`
- Check a dump restores (into a throwaway database, live data untouched): `~/projects/gpi/app/scripts/server/restore-check.sh`
- Keeps the last 14 dumps. Keep a copy off the server too, e.g. from the Mac:
  `rsync -a intellect-emir:projects/gpi/backups/ ~/Backups/gpi/`

Restore into the live database (overwrites it):

```sh
cd ~/projects/gpi/app
docker compose -p gpi -f compose.server.yaml stop app cron
docker compose -p gpi -f compose.server.yaml exec -T db pg_restore -U gpi -d gpi --clean --if-exists --no-owner < ~/projects/gpi/backups/<file>.dump
docker compose -p gpi -f compose.server.yaml start app cron
```

The app stores no uploaded files; everything is in PostgreSQL. Redis holds only login codes and rate limits.
