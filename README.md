# VOID LOBBIES

Free Fire tournament and scrim platform. React + Vite + Tailwind frontend, Express API on Railway, Firebase (Auth, Firestore, Storage).

## Status
All 11 phases are written. **None of it has been run yet**: the first job is `npm install`, `npm run typecheck`, `npm run test`, `npm run test:rules`, then the checklists in `docs/PROGRESS.md`. Setup is in `docs/SETUP_PHASE3.md`, release steps in `docs/DEPLOY.md`, security in `docs/SECURITY.md`.

## Setup
```bash
npm install
npm run test            # scoring engine and period-key tests (packages/shared)
npm run dev:web         # http://localhost:5173
npm run typecheck
npm run build:web
```
Copy `apps/web/.env.example` to `apps/web/.env` (not needed until Phase 3).

## Layout
- `packages/shared`: constants, Zod schemas, scoring engine, week/month keys (used by web and API)
- `apps/web`: React app (`src/design` tokens and themes, `src/components/ui`, `src/components/layout`, `src/pages`)
- `firebase/`: draft Firestore and Storage rules
- `docs/`: progress log

Architecture: see the proposal doc shared in chat.

## Preview on GitHub Pages
1. Push this repo to GitHub (branch `main`).
2. Repo Settings > Pages > Source: **GitHub Actions**.
3. Push again (or run the workflow manually). The site appears at `https://<user>.github.io/<repo>/`.
Pages hosts only the frontend preview. The API (Railway) and Firebase come later.
