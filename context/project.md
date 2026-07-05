# Spanish Notes v2 — Context

- **What it is:** A React + Vite single-page app for browsing, searching, and studying personal Spanish-learning notes (organized by week/lesson).
- **Who it's for:** The owner (personal study tool), used primarily on mobile.
- **Key differentiator:** Clean documentation-style reading UI over ~44 weeks of hand-written notes, with progress tracking, tap-to-hear pronunciation, and conjugation reference tables.
- **Current stage:** Working app, containerized, ready to self-host.
- **Current goals:** Mobile-first usability; self-hosting on a personal Docker host.

## Architecture

- **Stack:** React 19 + Vite 6 + TypeScript. Tailwind via CDN (`cdn.tailwindcss.com`); React via `esm.sh` importmap in `index.html`. No local Tailwind build.
- **Source of truth for content:** `src/data.ts` exports `notesData: NoteData[]` (id, title, subtitle, HTML content). This REPLACED the original `_original/scripts.js` (now removed; recoverable in git history).
- **Layout:** Standard Vite `src/` layout. App source in `src/`; `index.html` + config + Docker files at repo root. Entry is `src/index.tsx`; global CSS is `src/index.css`.
- **Components:** `Sidebar` (week list, search, All/Favorites/Unread filters), `NoteView` (renders note HTML + tap-to-hear + conjugation table styling), `BottomNav` (mobile), `TtsSettingsSheet`, `Icons`.
- **State/persistence:** `src/utils/storage.ts` uses localStorage. Keys: `spanish_notes_progress` (read/favorites) and `spanish_notes_tts` (enabled/rate/voiceURI).
- **TTS:** `src/utils/tts.ts` wraps browser SpeechSynthesis (zero API cost). `extractSpanish()` heuristic: reads text after `→`/`->`, else the Spanish term before `:`, else the whole line.
- **PWA:** `public/manifest.webmanifest`, `public/sw.js` (network-first navigations, cache-first same-origin assets), icons in `public/icons/`.

## Deployment

- **Container:** Multi-stage `Dockerfile` (Node 22 build → nginx serve). `nginx.conf` has SPA fallback + asset caching + gzip. `docker-compose.yml` maps host `8080` → container `80`.
- **Run:** `docker compose up -d --build`, browse port 8080.
- **Gotcha (npm bug npm/cli#4828):** `npm ci` in Docker fails to install platform-specific rollup/esbuild native binaries when a cross-platform lockfile is copied in. The Dockerfile intentionally installs from `package.json` only (`npm install`), NOT `npm ci` with the lockfile.
- **Runtime dependency:** Because Tailwind + React load from CDNs, the container needs outbound internet to render. Not fully offline/air-gapped. To fix, bundle Tailwind + React locally.

## Constraints / conventions

- **Never read `src/data.ts` in full.** It is very large (~15k lines) and will flood the context window. Instead use ripgrep/Grep for targeted markers: `id: "week-N"` (week boundaries), `<h3>Ep` (episode/verb headers), or specific Spanish/English strings. Read only the small line range you need. The same applies to `_original/scripts.js` if referenced from git history.
- Conjugation tables were added for weeks 47-20 only (user does not want tables for weeks 19-5).
- Git: primary branch is `main`. Work has also happened on `writer`; a stale `data-migration` branch exists but is buggy/abandoned — ignore it.
- README.md is stale (references AI Studio / GEMINI_API_KEY that the app doesn't meaningfully use).

## Decisions log

### 2026-07-04 — Reorg + mobile features
- Moved all app source into `src/` (git mv, history preserved). Updated `index.html` script path, vite alias `@`→`src`, tsconfig paths.
- Added tap-to-hear TTS, mobile bottom nav, All/Favorites/Unread sidebar filters, search autofocus, safe-area/tap-target polish, and PWA installability.
- App icon: "ñ" in a speech bubble on blue gradient (`public/icons/icon-{192,512}.png`).
- No speech recognition (user opted out).

### 2026-07-04 — Content migration + tables + containerize
- Migrated all 44 weeks (47→5) from `_original/scripts.js` into `src/data.ts` via a throwaway deterministic generator script (verbatim copy, dedup of duplicate Week 28).
- Added styled conjugation reference tables (weeks 47-20) via a throwaway generator with regular-verb rules + explicit irregular/stem/orthographic overrides + gustar-type usage tables. Generators were deleted after use.
- Containerized and archived `_original/` (git rm).
