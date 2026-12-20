/**
 * One-time bootstrap for the first administrator. Run locally with your service-account env vars:
 *   npm run make-superadmin -w @void/api -- you@example.com
 * The user must already have signed up in the app.
 */
import { adminAuth, db } from '../lib/firebaseAdmin.js';
import { FieldValue } from 'firebase-admin/firestore';

const email = process.argv[2];
if (!email) { console.error('Usage: make-superadmin <email>'); process.exit(1); }

const user = await adminAuth.getUserByEmail(email);
await adminAuth.setCustomUserClaims(user.uid, { role: 'superadmin' });
await db.collection('users').doc(user.uid).set({ role: 'superadmin', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
await adminAuth.revokeRefreshTokens(user.uid);
console.log(`${email} is now superadmin. Sign out and back in to pick up the new role.`);
process.exit(0);
