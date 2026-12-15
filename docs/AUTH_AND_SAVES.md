# Auth, saves and sync

Everything described here lives in `src/platform/` and is imported from `src/platform/index.ts`.

## Why Supabase rather than Firebase

Supabase Auth sends a 6-digit code and a magic link from one `signInWithOtp` call, which is exactly
the flow the game needs; Firebase's email-link sign-in has no built-in one-time code. Saves and the
leaderboard are relational data with simple ownership rules, which Postgres with Row Level Security
expresses in a short, reviewable SQL file (`supabase/schema.sql`) instead of a separate rules
language. A save is one jsonb row, so there is no document-size ceiling to design around
(Firestore caps a document at 1 MiB). Supabase is open source and can be self-hosted, which suits a
GPL project, and its Edge Functions cover the one piece of server code we need (sending email)
without adding a second vendor.

## Sign-in flow

1. The player enters an email address: `auth.requestCode(email)`.
2. They receive a 6-digit code and a magic link.
3. Either they type the code (`auth.verifyCode(email, code)`), or they open the link and the app
   calls `auth.completeMagicLink(location.href)` once on page load.
4. `auth.currentUser()` restores the session on later visits; `auth.onAuthChange(cb)` reports
   changes (it does not fire on subscribe); `auth.signOut()` ends the session on this device.

`auth.signInAsGuest()` creates a local-only identity whose id starts with `guest-`. Guests can save
and use the local leaderboard; they never sync and are never emailed. The guest identity survives
sign-out so guest saves stay reachable.

`completeMagicLink` never rejects: an expired or invalid link is logged and resolves `null`. When
the URL passed in is the page's current address, the sign-in parameters are removed from the
address bar with `history.replaceState` so a reload cannot replay them.

Errors are `AuthError` with a `code`: `invalid-email`, `invalid-code`, `expired`,
`too-many-attempts`, `rate-limited`, `network`, `unknown`.

## Dev mode (no keys)

When `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is missing (or the URL is not an http(s) URL)
the app runs in dev mode. Nothing leaves the browser:

- No email is sent. The code and link are logged with a `[DEV AUTH]` prefix and returned from
  `requestCode` as `devCode` / `devLink`, so the UI can show a "dev mailbox".
- The link has the form `<baseUrl>#/auth/verify?email=...&token=...`.
- Codes expire after 10 minutes, lock after 5 wrong attempts, and a new request (at most one per
  20 s per address) invalidates the previous code and link.
- Only a hash of the pending code is stored. It is a simple non-cryptographic hash: dev mode is a
  convenience, not a security boundary.
- The same email always maps to the same user id (`dev-<hash of the address>`).
- Cloud saves are simulated in `localStorage` under `plt.cloud/...` (`createDevCloudStore`), so
  sync and conflicts can be exercised without a backend. It shares localStorage's roughly 5 MB quota.
- With emails enabled, messages are logged with `[DEV EMAIL]` and kept in a 20-item outbox.

## Environment variables

App (Vite, safe to expose to the browser):

| Variable | Meaning |
| --- | --- |
| `VITE_SUPABASE_URL` | Project URL. Missing = dev mode. |
| `VITE_SUPABASE_ANON_KEY` | Public anon key. Missing = dev mode. |
| `VITE_FEATURE_EMAILS` | `true` enables transactional email. Anything else = off. |

Edge Function secrets (set with `supabase secrets set`, never prefixed with `VITE_`):

| Variable | Meaning |
| --- | --- |
| `RESEND_API_KEY` | Resend API key. |
| `EMAIL_FROM` | Optional sender, e.g. `Game <game@yourdomain>`. Defaults to Resend's test sender. |

`SUPABASE_URL` and `SUPABASE_ANON_KEY` are supplied to Edge Functions by the runtime. Never commit
any key; `.env` files are git-ignored.

## Enabling real email sign-in

1. Create a Supabase project and run `supabase/schema.sql` in the SQL editor.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Authentication > URL Configuration: set the Site URL and add the app's URL to Redirect URLs.
4. Authentication > Email Templates: edit **both** "Magic Link" and "Confirm signup" (the latter is
   what a first-time address receives) so they contain the code `{{ .Token }}` and the link
   `{{ .ConfirmationURL }}`.
5. Authentication > Providers > Email: OTP length 6, and set the OTP expiry to 600 s so it matches
   the `expiresAt` the app shows (Supabase's default is 3600 s; `expiresAt` is an estimate here).
6. Configure custom SMTP. The built-in mailer is heavily rate-limited and meant for testing only.

Supabase reports a wrong code and an expired code with the same error, so in Supabase mode both
surface as `invalid-code`; attempt limits and rate limits are enforced by Supabase, not by the app.

## Saves

- `SaveEnvelope` wraps the game `state` with ownership, `schemaVersion`, `rev` and `syncedRev`.
  `state` must be plain JSON data (no Map, Set, typed arrays, NaN or `undefined`).
- Local first: `createIndexedDbStore()` keeps summaries and states in separate object stores, so
  listing never loads a game state.
- `createSaveManager({ local })`: `save`, `autosave`, `load`, `latest`, `list`, `remove`,
  `exportJson`, `importJson`. Each save of an existing id bumps `rev` and `updatedAt`.
- Autosaves use fixed per-user slot ids (`autosave-<userId>-<n>`, 3 by default) and recycle the
  oldest slot rather than deleting, so rotation never creates deletions for sync to undo. Use
  `autosave()` for autosaves, not `save({ kind: 'auto' })`.
- Migrations: bump `CURRENT_SCHEMA_VERSION` and `registerMigration({ from, describe, migrate })`.
  `load` and `importJson` migrate, and reject a save from a newer build with `SaveError('too-new')`.
  Lists read stored summaries without migrating, so a migration that adds a header or `meta` field
  must also give it a default in `readHeader` / `readMeta` (`saves/schema.ts`).
- Export is pretty JSON `{ format: 'powered-land-save', exportedAt, save }`. Import validates,
  migrates, re-owns to the importing user, and assigns a new id if that id already exists locally.

## Sync rules

`createSyncEngine({ local, cloud }).sync(userId)` compares each save id on both sides:

| Situation | Action |
| --- | --- |
| Local only | Push |
| Cloud only | Pull |
| Same `rev` and `updatedAt` | Nothing |
| Local unchanged since last sync (`rev === syncedRev`), cloud differs | Pull |
| Cloud unchanged (`cloud.rev === local.syncedRev`), local moved on | Push |
| Both changed | `SyncConflict`, with `newer` chosen by `updatedAt` |

Conflicts are never resolved automatically. The UI asks the player and calls
`resolve(conflict, choice)`:

- `'local'`: uploads the local version (with a `rev` above both sides).
- `'cloud'`: replaces the local version with the cloud one.
- `'both'`: keeps the cloud version under the original id and keeps the local version as a new
  save named `"<name> (local copy)"`, which is then uploaded.

`sync()` never throws: cloud and network failures are returned in `errors` and the local copy is
left untouched. `resolve()` rejects if the cloud cannot be reached. Guests never sync. A save made
while a sync is in flight is not overwritten.

Known limits: deletions are not propagated (there are no tombstones), so a save removed on one
device comes back from the cloud or from another device unless it is also deleted with
`cloud.delete(userId, id)` everywhere. Two devices syncing at the same instant can race
(last writer wins between the listing and the upload).

## Email and leaderboard

- Email is off unless `VITE_FEATURE_EMAILS=true`. `send()` never throws and returns
  `{ sent: false, reason }` when nothing was sent. In Supabase mode it invokes the `send-email`
  Edge Function (`supabase/functions/send-email`), which verifies the caller's JWT, renders the
  email server-side and only sends to the caller's own address. The function has no rate limiting.
- The leaderboard accepts Fixed Scenario runs only; `submit` rejects Real-World mode with
  `LeaderboardError('real-world-mode-not-eligible')` and the table repeats the rule as a CHECK
  constraint. Ranking is VP descending, net worth descending, then fewer days. Scores are reported
  by the client and are not verified server-side.

## What is untested

Verified by `tests/platform` (Vitest, Node): dev-mode auth, the save system on fake-indexeddb,
sync on the simulated cloud, email rendering and the dev outbox, the leaderboard rules, and the
Edge Function's request handling with a fake `fetch`. The Supabase adapters are tested against a
hand-written fake client, and through the real `@supabase/supabase-js` client against a small
local HTTP server that imitates the Supabase endpoints.

Not verified against anything real:

- No live Supabase project was used. Auth, cloud saves, profiles and the leaderboard have never
  talked to real Supabase; the local stand-in reflects our reading of the API, not its behaviour.
- `supabase/schema.sql` and its Row Level Security policies have not been applied to a database.
- The `send-email` Edge Function has not been deployed, and no email has been delivered through
  Resend or through Supabase's mailer.
- The Supabase dashboard steps above (templates, OTP settings, SMTP) come from documentation.
- Nothing was run in a real browser: real IndexedDB, `localStorage` and the address-bar clean-up
  are exercised only through Node substitutes.
