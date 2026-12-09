# KEROMARI API

NestJS + MongoDB + Telegram bot: https://api.keromari.com

Frontend: [onokerem/keromari-ui](https://github.com/onokerem/keromari-ui).

## Local development

```sh
cp .env.example .env
npm ci
docker compose up -d
npm run start:dev
```

The API runs on port 3001, using a separate local MongoDB on port 27027 (`keromari_local`). Leave `TELEGRAM_TOKEN` empty locally so development does not compete with production polling. An optional ignored production snapshot can be imported using `node scripts/seed-snapshot.cjs`; this script only accepts a local database ending in `_local`.

## Telegram

Send an audio file (or an audio document) up to 20 MB to the existing bot. Its metadata supplies the title/artist, and it becomes the latest song. Every upload gets a unique file in `UPLOADS_DIR`, served by the API at `/media/<filename>` with range requests supported by Express. History keeps the original files. Uploads live outside Git and must be included in server backups.

Other commands:

```text
/soz Your quote
/sarki Title | Artist | https://example.com/song.mp3
/liste
/urun Product | https://shop.example | https://image.example/photo.jpg
```

HTTPS MP3, M4A, WAV, OGG, AAC, FLAC links and Spotify/YouTube share links are supported. `/sarki` requires a playable link; sending only a title no longer silently reuses the old audio file. New quotes append to history; `/quotes/history` returns the latest 100.

Existing bot access behavior is retained: a configured `ADMIN_ID` restricts commands to that Telegram ID/username; an empty value leaves the previous open access behavior. The public content API retains its existing routes and access behavior. `bot/` contains the old Supabase Python implementation, retained for reference; the active bot is `src/telegram.service.ts`.

## Checks

```sh
npm test -- --runInBand
npm run test:e2e -- --runInBand
npm run build
```

Node 24.9+ is needed for the current Jest ESM test setup. Production Node 22.23 supports the existing NestJS runtime.

## Production

Checkout: `/opt/kerorika-backend`; `.env` and `uploads/` remain on the server. Deploy using a local GitHub SSH agent:

```sh
ssh -A root@159.195.158.32 'cd /opt/kerorika-backend && bash scripts/deploy.sh'
```

The script pulls `main`, installs only if the lockfile changed, builds, and restarts `kerorika-backend` with PM2. Database records are not modified by deployment.
