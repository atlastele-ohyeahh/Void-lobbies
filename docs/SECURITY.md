# Security checklist

## Built in
| Area | How |
|---|---|
| Identity | Firebase Auth. Tokens verified on every API call with revocation check; disabled (banned) accounts fail verification |
| Roles | Only from custom claims set by the backend. Signup is always `player`. Role changes: superadmin only, audited, tokens revoked. First admin via local script |
| Room credentials | Stored only in `roomCredentials` (no client access in rules). API checks: signed in, not banned, approved registration for that event, match not finished, room published. Rate limited, `no-store`, every read logged, never written to logs |
| Results and points | Computed on the server from the event's scoring rules. Client-sent points are ignored. Published results change only through audited corrections |
| Leaderboards | Server-only writes. Each entry remembers its last contribution so corrections apply only the difference. Admin "Recalculate" repairs drift |
| Duplicate protection | Free Fire UID locks, team name locks, per-event player locks, slot number as document ID |
| Abuse | helmet, CORS allow-list, body size limit, rate limits (general, auth, room), input validation on every write (Zod) |
| Privacy | Public profiles are a separate document; email and UIDs are not exposed in participant, slot or standings views |
| Audit | `adminLogs` for every admin action (who, what, when); `resultHistory` for result changes |
| Frontend | CSP, nosniff, referrer policy and frame blocking via `apps/web/vercel.json`. No secrets in the bundle |

## Before going live (do each, tick it)
- [ ] `npm run test:rules` passes in CI.
- [ ] Firebase service-account JSON is NOT in the repo (`git log -p | grep private_key` finds nothing). Rotate the key if it ever was.
- [ ] Railway `CORS_ORIGINS` contains only your real frontend origins.
- [ ] Firebase Auth > Settings > Authorized domains lists only your domains.
- [ ] Firebase Auth: enable email enumeration protection (Authentication > Settings > User actions).
- [ ] Replace `REPLACE-WITH-YOUR-RAILWAY-DOMAIN` in `apps/web/vercel.json`.
- [ ] Turn on Firestore point-in-time recovery or scheduled exports, and test one restore.
- [ ] Set a Google Cloud budget alert for Firestore reads.
- [ ] Try the attacks below with two normal accounts and one admin.

## Manual attack tests
1. Player calls `POST /api/v1/admin/tournaments` with their token: expect 403.
2. Player edits their own `users/{uid}` role or stats from the browser console with the Firestore SDK: expect permission denied.
3. Player B requests `GET /matches/{id}/room` for an event they are not approved in: expect 403, and nothing in `roomAccessLogs`.
4. Same request before the room is published, after it is hidden, and after the match completes: expect 403 each time.
5. Read `matches` documents and the network tab for the matches list: no room ID or password anywhere.
6. Submit results with a duplicate placement, unknown player, negative kills, or 61 kills: expect 400.
7. Publish the same results twice, and correct then re-correct: leaderboards must not double count (compare with Recalculate).
8. Register the same player in two teams for the same event, and register after the window closes: expect 409.
9. Spam login or room requests: expect 429.
10. Upload a 10 MB or non-image file as avatar, logo or banner: expect rejection.

## Known limits (honest list)
- A participant can still share room details with outsiders. Mitigations: publish late, rotate and republish, and use the access log to find who viewed.
- Free Fire UIDs cannot be verified against the game. Admins should spot-check at approval.
- Client route guards are cosmetic; do not rely on them.
