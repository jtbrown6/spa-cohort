# Spanish Notes

A React + Vite single-page app for browsing, searching, and studying personal Spanish-learning notes, organized by week and lesson. It's mobile-first and built to be self-hosted.

## Features

- Documentation-style reading UI over ~44 weeks of notes
- Search and All / Favorites / Unread filters
- Progress tracking (read + favorites), saved locally in your browser
- Tap-to-hear pronunciation via the browser's built-in speech synthesis (no API keys, no cost)
- Conjugation reference tables
- Installable as a PWA

## Tech stack

- React 19 + Vite 6 + TypeScript
- Tailwind and React are loaded from CDNs at runtime (via `index.html`), so no local Tailwind build step
- Content lives in `src/data.ts`; state persists to `localStorage`

## Run with Docker (recommended)

**Prerequisites:** Docker + Docker Compose.

```bash
docker compose up -d --build
```

Then open http://localhost:8080.

### How it works

- A multi-stage `Dockerfile` builds the app with Node 22, then serves the static output with nginx.
- `nginx.conf` handles SPA routing (fallback to `index.html`), asset caching, and gzip.
- `docker-compose.yml` maps host port `8080` to container port `80`.
- **Note:** because Tailwind and React load from CDNs, the container needs outbound internet access to render. It is not fully offline/air-gapped.

## Run locally (dev)

**Prerequisites:** Node.js.

```bash
npm install
npm run dev
```

Other scripts: `npm run build` (production build) and `npm run preview` (preview the build).
