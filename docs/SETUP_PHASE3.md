# Phase 3 setup: Firebase, Railway, first admin

Do these once. Nothing here goes into GitHub except `.env.example` files.

## 1. Firebase project
1. https://console.firebase.google.com > Add project > name it `void-lobbies`.
2. **Build > Authentication > Get started > Sign-in method > Email/Password > Enable.**
3. **Build > Firestore Database > Create database** (production mode, pick the region closest to your players, e.g. `asia-south1`).
4. **Build > Storage > Get started** (same region).
5. **Project settings > General > Your apps > Web (</>)** > register app `void-lobbies-web`. Copy the config values.
6. **Authentication > Settings > Authorized domains:** add `localhost`, your GitHub Pages domain (`<user>.github.io`) and later your Vercel domain.

## 2. Service account (backend secret)
1. **Project settings > Service accounts > Generate new private key.** A JSON file downloads.
2. Keep it OUT of the repo. You only need three fields from it: `project_id`, `client_email`, `private_key`.

## 3. Deploy rules
```bash
npm install -g firebase-tools
firebase login
firebase use --add            # choose your project
firebase deploy --only firestore:rules,firestore:indexes,storage
```
Run the rules tests first: `npm run test:rules` (needs Java for the emulator).

## 4. Frontend environment
Create `apps/web/.env` from `.env.example`:

| Variable | Value |
|---|---|
| VITE_FIREBASE_API_KEY, AUTH_DOMAIN, PROJECT_ID, STORAGE_BUCKET, APP_ID | from step 1.5 (public identifiers, not secrets) |
| VITE_API_URL | `http://localhost:8080/api/v1` locally, your Railway URL + `/api/v1` in production |

For GitHub Pages, add the same values as **repository secrets or variables** and pass them in the workflow `env:` of the build step (the workflow currently builds without them, so sign-in is shown as "not configured").

## 5. Backend on Railway
1. https://railway.app > New Project > Deploy from GitHub repo > pick this repo.
2. Service > Variables:

| Variable | Value |
|---|---|
| NODE_ENV | production |
| CORS_ORIGINS | exact frontend origins, comma separated (e.g. `https://<user>.github.io`; no path, no trailing slash) |
| TIMEZONE | Asia/Kolkata |
| FIREBASE_PROJECT_ID | `project_id` from the JSON |
| FIREBASE_CLIENT_EMAIL | `client_email` from the JSON |
| FIREBASE_PRIVATE_KEY | `private_key` from the JSON (secret) |
| FIREBASE_STORAGE_BUCKET | e.g. `your-project.firebasestorage.app` |

3. Settings > Networking > Generate domain. Check `https://<domain>/health` returns `{"ok":true}`.
4. `railway.json` already sets build and start commands.

## 6. Run locally
```bash
cp apps/api/.env.example apps/api/.env   # fill in the service account values
npm install
npm run dev:api     # http://localhost:8080
npm run dev:web     # http://localhost:5173
```

## 7. Create the first admin
1. Sign up in the app with your own email.
2. In `apps/api/.env` (service account filled in), run:
```bash
npm run make-superadmin -w @void/api -- you@example.com
```
3. Sign out and sign in again. The shield icon (Admin) appears in the header.

## Phase 3 test checklist
- [ ] Register with valid details: account created, profile page shows name and UID.
- [ ] Register again with the same Free Fire UID on another email: rejected with a clear message, and no leftover account.
- [ ] Sign out, sign in, refresh the page: still signed in.
- [ ] Forgot password sends the reset email.
- [ ] Signed-out visit to `/profile` redirects to sign in.
- [ ] Normal player visiting `/admin` sees "Admins only".
- [ ] Calling `POST /api/v1/admin/users/<id>/role` with a player token returns 403.
- [ ] `npm run test:rules` passes.

## Added in Phases 4 and 5
- Re-deploy rules and indexes: `firebase deploy --only firestore:rules,firestore:indexes,storage`.
- `FIREBASE_STORAGE_BUCKET` is now **required** on the API (avatar, logo and banner uploads are verified against it).
- New checklist:
  - [ ] Change display name and upload an avatar; refresh and see both.
  - [ ] Create a team; second account invites by UID, accepts; captain removes and re-invites.
  - [ ] As admin, create a squad tournament (draft), open registration, see it in the public list.
  - [ ] Register a full team; try again with the same player in another team (must be refused).
  - [ ] While registered, try to remove a team member (must be refused). Cancel registration, then it works.
  - [ ] Search by name prefix, filter by status and mode, "Load more" with more than 20 events.
