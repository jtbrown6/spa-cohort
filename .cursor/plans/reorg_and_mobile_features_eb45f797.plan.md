---
name: Reorg and mobile features
overview: "Reorganize the app source into a standard Vite src/ layout (keeping index.html, config, and Docker files at the repo root), then add mobile-first features: tap-to-hear TTS via browser SpeechSynthesis, a mobile bottom navigation bar, and general mobile polish (safe-area insets, tap targets, PWA installability)."
todos:
  - id: reorg
    content: git mv app source into src/; update index.html script path, remove dead index.css link, add import; update vite alias + tsconfig paths
    status: completed
  - id: verify-reorg
    content: Verify build + dev server after reorg (before adding features)
    status: completed
  - id: tts-util
    content: Add src/utils/tts.ts (voice selection, speak, extractSpanish heuristic) and persist TTS prefs
    status: completed
  - id: noteview-tts
    content: Wire tap-to-hear + highlight + header rate control into NoteView
    status: completed
  - id: bottomnav
    content: Add BottomNav + TtsSettingsSheet, lift filter/search/settings state into App, add icons
    status: completed
  - id: sidebar-filter
    content: Add favorites/unread filter + autofocus search to Sidebar
    status: completed
  - id: polish
    content: Add src/index.css (safe-area, tap targets, highlight), viewport-fit/theme-color meta, content bottom padding
    status: completed
  - id: pwa
    content: Add manifest.webmanifest + icons + apple meta + minimal service worker for installability
    status: completed
  - id: verify-all
    content: "Verify: build, docker build/run smoke test, lint, mobile responsive check"
    status: completed
isProject: false
---

# Reorganize into src/ and Add Mobile Features

## Part 1: Folder reorganization (standard Vite `src/`)

Move all app source into `src/`, keep entry/config/Docker at root.

- Move into `src/`: [App.tsx](/Users/jamal.brown/Documents/lab/spa/App.tsx), [index.tsx](/Users/jamal.brown/Documents/lab/spa/index.tsx), [types.ts](/Users/jamal.brown/Documents/lab/spa/types.ts), [data.ts](/Users/jamal.brown/Documents/lab/spa/data.ts), [metadata.json](/Users/jamal.brown/Documents/lab/spa/metadata.json), [components/](/Users/jamal.brown/Documents/lab/spa/components), [utils/](/Users/jamal.brown/Documents/lab/spa/utils). All internal imports are relative (e.g. App imports `./components/Sidebar`, `./data`), so moving them together keeps imports valid.
- Keep at root: `index.html`, `vite.config.ts`, `tsconfig.json`, `package.json`, `package-lock.json`, `Dockerfile`, `nginx.conf`, `docker-compose.yml`, `.dockerignore`, `.gitignore`, `README.md`.
- Update [index.html](/Users/jamal.brown/Documents/lab/spa/index.html): change `<script type="module" src="/index.tsx">` to `/src/index.tsx`; remove the dead `<link rel="stylesheet" href="/index.css">` (file never existed) and instead `import './index.css'` from `src/index.tsx`.
- Update [vite.config.ts](/Users/jamal.brown/Documents/lab/spa/vite.config.ts) alias `@` -> `path.resolve(__dirname, 'src')` and [tsconfig.json](/Users/jamal.brown/Documents/lab/spa/tsconfig.json) `paths` `@/*` -> `./src/*`.
- Docker is unaffected: the Dockerfile does `COPY . .` then `npm run build`.

Use `git mv` so history is preserved.

## Part 2: Tap-to-hear TTS (SpeechSynthesis, zero cost)

- New `src/utils/tts.ts`: wraps `window.speechSynthesis`. Loads voices (handles async `voiceschanged`), picks a Spanish voice (prefer `es-MX`/`es-ES`, fallback any `es-*`), exposes `speak(text, {rate})` and `getSpanishVoices()`. Includes a `extractSpanish(text)` helper:
  - If line has an arrow (`->` or the unicode arrow), speak the part after the last arrow (examples are "English -> Spanish").
  - Else if it looks like a vocab entry ("term: definition" where the part before `:` is <= 3 words), speak the part before `:` (Spanish term).
  - Else speak the whole line.
- Update [components/NoteView.tsx](/Users/jamal.brown/Documents/lab/spa/components/NoteView.tsx): add an `onClick` handler on the content `div` (event delegation). On tap, find the closest text leaf (`li`, `p`, `td`, `th`, `h4`), run `extractSpanish`, speak it, and briefly highlight the tapped element (CSS class). Add a speaker/rate control in the header (Normal/Slow rate, persisted).
- Persist TTS prefs (voice, rate) in localStorage via the existing [utils/storage.ts](/Users/jamal.brown/Documents/lab/spa/utils/storage.ts) pattern.

## Part 3: Mobile bottom navigation

- New `src/components/BottomNav.tsx`: fixed bottom bar, `md:hidden`, 4 items — Browse (open sidebar), Search (open sidebar + focus search), Favorites (open sidebar filtered to favorites), Listen (open TTS settings sheet).
- Lift small state into [App.tsx](/Users/jamal.brown/Documents/lab/spa/App.tsx): `sidebarFilter` ('all' | 'favorites' | 'unread'), `autoFocusSearch`, and TTS settings sheet open state.
- Update [components/Sidebar.tsx](/Users/jamal.brown/Documents/lab/spa/components/Sidebar.tsx): accept a `filter` prop (filter list by favorites/unread in addition to the search term) and an `autoFocusSearch` flag (focus the input on open).
- New `src/components/TtsSettingsSheet.tsx`: small bottom sheet to toggle tap-to-hear, choose voice, and set rate.
- Add icons to [components/Icons.tsx](/Users/jamal.brown/Documents/lab/spa/components/Icons.tsx): Home/List, Star, Speaker, Settings.

## Part 4: General mobile polish

- New `src/index.css` (imported in `src/index.tsx`): safe-area padding using `env(safe-area-inset-*)`, min 44px tap targets, the TTS tap highlight animation, and momentum scroll fixes.
- [index.html](/Users/jamal.brown/Documents/lab/spa/index.html): set `<meta name="viewport" ... viewport-fit=cover>`, add `theme-color`, and apple mobile-web-app meta tags.
- Add bottom padding to the note content so the bottom nav never covers text.
- PWA installability: add `public/manifest.webmanifest` + app icons, link it in `index.html`, and register a minimal service worker in `src/index.tsx`. Note: full offline is limited because React/Tailwind load from CDNs (`esm.sh`, `cdn.tailwindcss.com`); the SW caches the same-origin app shell for installability.

## Part 5: Verification

- `npm run build` (tsc + vite) passes; dev server renders at localhost:3000.
- `docker build` + run, smoke test `/` and SPA fallback (as done previously).
- Manual mobile check via responsive view: bottom nav, tap-to-hear, safe areas.
- `ReadLints` on changed files.

## Notes / decisions

- No speech recognition (per your selection).
- Spanish extraction is heuristic (arrow/colon based) and easy to tweak later.
- This will be committed on `main` (current branch) after you review.