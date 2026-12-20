# Deployment

## Backend: Railway
See `docs/SETUP_PHASE3.md` section 5. After deploy, check `https://<railway-domain>/health`.

## Frontend: Vercel
1. Vercel > Add New Project > import the repo.
2. Root directory: `apps/web`. Framework preset: Vite. Build command: `cd ../.. && npm install && npm run build:web`. Output: `dist`.
3. Environment variables: all `VITE_*` values (see `apps/web/.env.example`), with `VITE_API_URL` = `https://<railway-domain>/api/v1`.
4. Edit `apps/web/vercel.json` and replace the Railway placeholder in the CSP `connect-src`.
5. Add the Vercel domain to Railway `CORS_ORIGINS` and to Firebase Auth authorized domains.

## Frontend preview: GitHub Pages (optional)
Repo Settings > Secrets and variables > Actions > **Variables**: add the same `VITE_*` values. The workflow passes them to the build. Add your `https://<user>.github.io` origin to `CORS_ORIGINS` and Firebase authorized domains.

## Firebase rules and indexes
```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```
Index builds take a few minutes; a query that needs one fails with a link to create it until it finishes.

## Release checklist
1. `npm run typecheck && npm run test && npm run test:rules`
2. Deploy rules and indexes, then the API, then the web app.
3. Smoke test: sign up, create a team, register, approve, assign slot, publish a room, publish results, see rankings.
4. Walk through `docs/SECURITY.md`.
