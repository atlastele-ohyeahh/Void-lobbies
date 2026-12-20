# Development progress

## Decisions (approved)
- Scrims are `kind: "scrim"` on the tournaments collection.
- MVP: most kills in the match; tie broken by better team placement.
- Weeks start Monday, `Asia/Kolkata`.
- Tournament and scrim listings are public; everything else needs login.
- Mobile nav: Home, Scrims, Profile, Rankings, Tournaments.
- Results rows store placement, kill points, placement points, bonus points, total.

## Phase 1: architecture, design system, themes, navigation
Done (written, not yet run in a browser by the author):
- [x] Monorepo with npm workspaces
- [x] Design tokens as CSS variables, 7 themes plus System, no-flash theme bootstrap, persisted choice
- [x] Tailwind mapped to tokens (no raw colours in components)
- [x] Player navigation (bottom bar on mobile, sidebar on desktop) and admin navigation (sidebar and mobile drawer)
- [x] Shared scoring engine, tie-break ranking and week/month keys, with tests (assertions verified in Node)

## Phase 2: layout foundations
- [x] Button, Card, StatCard, Badge, Input, Tabs, Dialog, ConfirmDialog, Toast, Skeleton, EmptyState, ErrorState, CopyField, PageHeader
- [x] Route map for player, event tabs, auth and admin sections
- [x] Settings page with theme selector; component gallery at `/dev/components`
- [ ] Contrast audit of all 7 themes (to do when first run in browser)
- [ ] Table component, Select, Pagination, Charts (added when first needed)

Every unfinished screen shows a "Not connected yet" notice naming the phase that wires it.

## Phase 3: Firebase and authentication
Written, not yet run (follow docs/SETUP_PHASE3.md):
- [x] Express API on Railway layout: env validation, helmet, CORS allow-list, rate limits, pino logging, central errors
- [x] Token verification with revocation check; role only from custom claims
- [x] `POST /auth/bootstrap` (profile + Free Fire UID lock in one transaction, role always player), `GET /auth/me`
- [x] `POST /admin/users/:id/role` (superadmin only, audited, revokes tokens)
- [x] First-admin script
- [x] Web: Firebase client, AuthProvider, real register/login/forgot forms, route guards, header sign in/out
- [x] Emulator-based Firestore rules tests
- [ ] Manual verification of the checklist in docs/SETUP_PHASE3.md

## Phase 4: profiles and teams
Written, not yet run:
- [x] `PATCH /users/me` (displayName, theme only), avatar upload with server-verified path, public profile read
- [x] Teams: create (unique name lock), rename, logo (captain only), invite by Free Fire UID, accept/decline, remove/leave, transfer captaincy, disband
- [x] Roster lock while a team has an active registration; max 4 players; one team per player
- [x] Web: editable profile with avatar, team page for every state (no team, invited, member, captain)

## Phase 5: tournaments and registration
Written, not yet run:
- [x] Public list with search (name prefix), status and mode filters, cursor pagination; drafts and archived hidden from players
- [x] Admin create/edit, banner upload, lifecycle transitions with a validated state machine, audit logged
- [x] Registration in one transaction: window, status, capacity, captain check, exact roster size, banned players, one registration per player per event
- [x] Cancel registration (frees locks, capacity and roster lock); participants list shows approved only
- [x] Web: event cards, filters, overview with live register/cancel state, register dialog for solo/duo/squad, admin event list and form
- [x] Rejected registrations release their locks (done in Phase 6)
- [ ] Deploy new indexes: `firebase deploy --only firestore:indexes` (first query may show an index-building error for a few minutes)

## Phase 6: registration management and slots
Written, not yet run:
- [x] Admin registration list (event and status filters, search, cursor pagination), approve / reject / cancel with optional note, all in transactions that keep counts, locks, roster lock and slots consistent
- [x] CSV export with spreadsheet-formula protection, audit logged
- [x] Slots: doc ID = slot number (double assignment impossible), manual assign, remove, auto-fill (in order or random) that never moves existing assignments
- [x] Player slot list with search and your own slot highlighted
- [x] Admin logs viewer and real overview counts (count() aggregations)
- [ ] Manual checklist below

Phase 6 checklist: approve a pending registration (counts change); reject one and register the same players again (allowed); assign slot 1 twice from two tabs (second refused); auto-fill; cancel an approved registration and see its slot free up; export CSV and open it; check Activity logs shows every action with your name.

## Phase 7: matches and secure room credentials
Written, not yet run:
- [x] Admin matches: create/edit (number within event's match count, map must be one of the event's maps, unique number), status state machine, audit logged
- [x] Credentials live only in `roomCredentials/{matchId}` (no client access in rules). Match docs hold flags only (`hasRoom`, `roomPublished`, `roomPublishAt`)
- [x] Player read path: signed in, not banned, approved registration for that event, match not finished, room published or its scheduled time passed. Per-user rate limit, no-store, every read logged to `roomAccessLogs`
- [x] Admin: save/edit credentials, publish now, auto-publish at a time, hide (cancels auto-publish). Credentials are never written to audit logs
- [x] Player match room tab with live countdown and separate Room ID / password copy buttons; credentials fetched only on tap
- [ ] Manual checklist below

Phase 7 checklist: as admin, create a match and save a room; as an approved player, room says "not published"; publish, player taps Show room details and sees both values; as a non-registered user or a pending registration, the same call is refused (403); hide, player is refused again; set auto-publish 2 minutes ahead and confirm it appears without any admin action; check `roomAccessLogs` has an entry per read; confirm DevTools Network on the matches list never contains credentials.

## Phase 8: results, scoring, MVP
Written, not yet run. The calculation and "no double counting on correction" logic is covered by passing assertions in `packages/shared`.
- [x] Per-event scoring: kill points, placement table, Booyah bonus, extra bonuses, ordered tie-breakers. Editable until results are published, then locked
- [x] Results entry per team (placement) and per player (kills). Team kills and all points are calculated on the server; client values for points are never accepted
- [x] Draft, publish, correct (reason required). Before/after kept in `resultHistory`, every action in the audit log
- [x] Publishing applies one transaction per entry: weekly, monthly and overall rows (players and teams), event standings, lifetime stats. Each entry remembers what it contributed, so a correction applies only the difference and re-running a failed publish is safe
- [x] Player results tab: per-team points breakdown, per-player kills, MVP
- [ ] Manual checklist below

Decisions made (please confirm or change):
- Player points = own kills x kill points + their team's placement and bonus points (so each member gets the team's placement credit).
- MVP = most kills in the match; tie goes to the better placement; nobody with kills means no MVP. "Highest-kill player" is therefore the same person.
- The `lastBestPlacement` tie-breaker was dropped because it cannot be kept correct when results are corrected. Tie-breakers available: total points, wins, kills, average placement.

Phase 8 checklist: set scoring, enter results for 2 teams, save draft (players see nothing), publish (results appear, rankings update), correct one team's kills (rankings change by the difference; MVP moves if needed), publish again does nothing extra, try editing scoring after publish (refused), check `resultHistory` and Activity logs.

## Phase 9: standings and leaderboards
Written, not yet run:
- [x] `GET /leaderboards`: weekly, monthly, overall; players and teams; this/last periods; cursor pagination; one query on a precomputed collection
- [x] `GET /tournaments/:id/standings`: overall (uses the event's tie-breakers), by match, by map. Published results only
- [x] Rankings page with highlight of your own row, standings tab with match and map filters
- [x] Admin recalculate (drift repair) rebuilds everything from published results
- [ ] Checklist: publish results in two different weeks and confirm each week's board has only its own points; correct a result and confirm no duplication; run Recalculate and confirm numbers are unchanged

## Phase 10: announcements, notifications, history, certificates
Written, not yet run:
- [x] Announcements: admin create/edit/publish/archive; players see published only
- [x] Notifications (registration decisions, slot assigned, results published, team invite, dispute outcome, certificate) with unread badge and a page. Failures never block the action
- [x] Real home dashboard (next match countdown, registrations, open events, recent results, announcements, top players, your stats) from one API call
- [x] History page with winner, runner-up and MVP snapshotted when an event is marked completed
- [x] Disputes: participants report a result, admins review and resolve, player is notified
- [x] Certificates: admin issues (one per player per type per event, no duplicates); player opens and prints or saves as PDF from the browser
- [x] Admin Users (search, make/remove admin for superadmin, ban/unban) and Teams (search)

## Phase 11: security and deployment
Written, not yet run:
- [x] `docs/SECURITY.md` (what is enforced, pre-launch checklist, attack tests, known limits)
- [x] `docs/DEPLOY.md`, `apps/web/vercel.json` with CSP (inline theme script allowed by hash), CI workflow (typecheck, tests, rules tests)
- [x] API compression, graceful shutdown, unhandled rejection logging
- [ ] Run everything for the first time and fix what it finds
- [ ] Contrast audit of the 7 themes in a browser
- [ ] Lighthouse pass on a real mobile network profile

## First verification run (automated, no Firebase)
- [x] `npm install` succeeds; `npm run typecheck` clean for shared, web and api; shared tests 9/9 pass
- [x] `npm run build:web` succeeds (main bundle about 125 KB gzipped, every page lazy-loaded)
- [x] API boots with env validation; unauthenticated calls to protected and admin routes return 401; unknown routes 404; disallowed CORS origin 403
- [ ] Everything that needs a real Firebase project (sign-up, rules tests, transactions, uploads) is still unverified

## Known gaps
- Route guards are UX only; the API and rules are the enforcement.
- GitHub Pages preview has no Firebase keys unless you add them to the workflow, so sign-in shows as not configured there.
- Dependencies were not installed in the authoring environment (no network), so `npm install`, `typecheck` and `build` are the first thing to run.

## Next
First real run: install, typecheck, rules tests, then work through the manual checklists phase by phase and fix issues.
