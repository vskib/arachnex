# ARACHNEX — implementation status

_Last updated: 2026-12-14 · Phases 1–5 implemented. **Not yet deployed**, and the migrations have not been applied to the hosted Supabase project._

## Decisions taken

| Decision | Choice | Why |
|---|---|---|
| Server-side logic | Postgres `SECURITY DEFINER` functions over RPC; `delete_account()` deletes the auth user from SQL. One Edge Function, `push`, only delivers notifications: Postgres can't encrypt them | Atomic transactions, one place to validate, no extra runtime |
| Authorization helpers | `private` schema | Not exposed through the Supabase API, so can't be used to probe membership |
| Client writes | Only own profile (username, display name, avatar) and circle name/description (owner/admin) | Everything else is function-only, so it's easy to audit |
| Realtime | Private channels `circle:{id}:locations` (joining authorized by RLS on `realtime.messages`), carrying **Postgres Changes** for `member_locations` and `location_shares` | Changed in Phase 3 from Broadcast: Postgres Changes re-checks each row against RLS for every subscriber, so someone who leaves or stops sharing stops receiving immediately, not on their next reconnect. The scale cost doesn't matter for small groups |
| Location retention | 24 hours (`private.location_retention()`) | User did not choose; recommended default. One-line change |
| Stale threshold (UI) | 5 minutes (`STALE_AFTER_MS`) | After this a marker reads "Last seen …" rather than live |
| Invitation links | `/invite#<token>` | Token in the URL fragment never reaches server logs |
| Invitation codes | 8 characters (40 random bits), hashed like the link, shown once | A second key to the same invitation, so expiry, uses and cancelling are shared. Entered under My circle or at `/invite`, and only once signed in |
| Map tiles | OpenFreeMap `styles/dark`, recoloured to the ARACHNEX palette at load (`applyArachnexTheme`) | Free and keyless; override with `VITE_MAP_STYLE_URL` |
| Location writes | `submit_location()` only; owner from `auth.uid()`; written only to circles that are sharing; never older over newer; ≤1 accepted write per user per 5 s (serialized with an advisory lock) | Integrity and abuse limits on the server, whatever the client does |
| Sending policy | First fix immediately; then on movement ≥ max(15 m, ½ × accuracy) but not more than every 10 s; a 60 s keep-alive asks for a **fresh** fix | Fewer writes; GPS jitter doesn't cause traffic; never re-sends old data |
| Offline | Keep only the latest fix and send it on reconnect; nothing is replayed | No backlog, and no history is created |
| Background | Status says "Background updates limited" when the app is hidden; fetches a fresh fix on return | PWAs can't promise background GPS; the UI says so |
| Live vs last seen | Judged on the **server receipt time**, with a 5-minute threshold | A wrong device clock can't make someone look live |
| Own marker | Your device's latest fix, shown only while you share with that circle | "You are here" without implying sharing when you're not |
| Clustering | Not implemented | Circles are capped at 50 and are usually a handful; avatars stay readable. Revisit if needed |
| Fonts | Sora (display), Inter (body), Saira (wordmark), bundled | No third-party font requests; works offline |
| Creator deletion | `circles.created_by` is nullable, `on delete set null` | Deleting one account must not delete a circle for everyone |
| Sharing states | `location_shares.paused_at` added: on = enabled; paused = disabled with `paused_at` set (location kept but hidden); off = disabled, location deleted | Pause and Stop need to mean different things |
| Owner leaving | Blocked while others are in the circle; as the last member, leaving deletes the circle after confirmation | There's no ownership transfer yet |
| Rejoining | Someone who was removed needs an invitation made after that; someone who left can reuse an open one. Comes back as a plain member with sharing **off** | Consent never carries over |
| Leaving or removal | Turns sharing off, deletes the stored location, and cancels that person's open invitations | No access or links left behind |
| Error contract | SQL functions raise `AX4xx` codes; `services/errors.ts` turns them into plain messages | One stable place for wording |
| Limits | 10 owned circles per user, 50 members per circle, 20 open invitations per circle (`private.limits`) | A small private app; one place to change them |
| SOS location | Only a location already shared with that circle; erased when the alert closes | Data minimisation; a paused location must never leak through an alert |
| Closing an SOS | Sender: resolve or cancel. Owner/admin: resolve only | The sender's phone may be dead, but only the sender can call it a false alarm |
| SOS while offline | Fails at once with "Your SOS was not sent"; never queued | A delayed SOS is worse than a clear failure |
| Account deletion | Owned circles pass to the longest-standing admin, else member; alone means the circle is deleted; the person's activity entries are deleted | Others keep their circle; nothing still names the deleted person |
| Profile photos | Public bucket, random file names, resized to 320 px in the browser (which strips GPS metadata) | Simple and cacheable. Anyone given a photo's exact address can open it; the Profile page says so |
| Notification settings | `user_settings`, readable only by its owner; SOS has no off switch | Follows the user across devices |
| Pending invitation | Token kept in localStorage for up to 24 h, then cleared on accept, decline or sign-out | Survives sign-up plus email confirmation in another tab |

## Completed (Phase 1)

- Vite + React 19 + TypeScript (strict, `noUncheckedIndexedAccess`), Tailwind v4, React Router, Zustand, TanStack Query, React Hook Form + Zod, Lucide
- ARACHNEX design tokens (`src/styles/tokens.css`) from the official palette
- Original logo: a polygonal web with sagging ring threads, a radar sweep and member nodes. One geometry module drives the React component, favicon, PWA icons (192, 512, maskable 512) and Apple touch icon
- PWA: manifest, standalone display, offline app shell (Latin fonts only, 20 files / ~658 KB precached), an update prompt the user controls, no caching of API responses
- Layouts: desktop sidebar (nav, circles section, profile); mobile header plus bottom tab bar with safe-area handling
- Auth: register (display name, username, email, password ≥10), email confirmation by code (also offered when an unconfirmed person signs in), sign in, protected routes with a safe return path (keeps invitation hashes; only in-app paths allowed), sign-out that clears query cache, stores and sessionStorage
- Public pages: landing page with a drawn town map (no map tiles are loaded before sign-in), `/terms` and `/privacy`. Both cite Philippine law from `src/legal/laws.ts`; sign-up requires agreeing and records the version (`agreed_to`). **Not reviewed by a lawyer.** Set `VITE_LEGAL_NAME` and `VITE_LEGAL_EMAIL`
- Forgot password: emailed link to `/reset-password`, used up only when the new password is saved. Also works with Supabase's default email
- Several accounts on one device: add, switch without a password, remove. Their refresh tokens are in localStorage next to the active session; signing out removes only that account
- Landing page: signed-out visitors at `/` see `Landing.tsx`; signed-in people go straight to the tracker. Other addresses still lead to `/login`. The names on the web are illustrative
- Borders: eight to choose from under Profile, drawn around the photo or initials on the map and in lists. On the map the live / last-seen ring stays visible inside the border, and an open SOS removes it. Without migration 0008 everyone is shown plain and saving a border explains why it failed
- Phones: the signed-in app is a fixed shell (only its content scrolls), fields are 16 px so iPhones don't zoom in, and the tab bar uses under half of the home-bar inset. `apple-mobile-web-app-status-bar-style` must stay `black`: with `black-translucent` iOS draws the page 48 px short of the screen, and sizing to 100vh then cuts off the tabs
- Layout: the tracker's side panel needs 1024 px; below that members are in the bottom sheet. Checked at 320, 390, 768, 1280 and 1920 px wide, and phone landscape
- Staying signed in: an expired token that can't be renewed for lack of signal no longer shows the login page. The saved session is used until the server renews or rejects it. Sign-out applies to the current device only
- Profile page: shows the real profile and email; sign-out
- Setup screen when Supabase env vars are missing; refuses to build or start with a service-role or `sb_secret_` key
- Database migrations: extensions, all 8 tables with CHECKs, FKs, partial unique indexes and `updated_at` triggers; profile created automatically at signup
- RLS on every table plus `realtime.messages` channel policies; table privileges trimmed

## Completed (Phase 2)

- Migration `0004_circles.sql`. Postgres functions (they run with elevated rights; each takes the caller from the session and re-checks permissions): `create_circle`, `create_invitation`, `preview_invitation`, `accept_invitation`, `revoke_invitation`, `remove_member`, `leave_circle`, `set_location_sharing`. Only signed-in users can call them.
- Invitations: 256-bit random tokens, only the SHA-256 hash stored, link shown once, configurable expiry (1 day / 7 days / 30 days in the UI; 1 hour–30 days allowed) and uses (1 / 5 / 10 in the UI; up to 50 allowed), cancellable, single-use by default. Accepting is atomic: the invitation row is locked, so two people can't both use a single-use link.
- `/invite#token` page: shows the circle name, inviter and size, says joining doesn't share your location, and needs an explicit Join or Decline. It removes the token from the address bar and keeps the invite through sign-up and email confirmation.
- Circle page: create, rename (owner/admin), member list with role and sharing status, invite panel with copy and the system share sheet, list of links with cancel, remove member (owner removes admins and members; admin removes members) with confirmation, leave or delete circle.
- Circle selector in the desktop sidebar and the mobile header (native select for the platform picker); the choice is remembered and cleared on sign-out.
- Per-circle sharing controls (Share / Pause / Stop) on the Circle page and as a list on the Profile page.
- Activity entries for every change (with a name snapshot, so the feed in Phase 4 can still name people who left).
- Fixed in passing: the hand-written database types were silently making every query result `never`, so Phase 1's typecheck wasn't checking database results. Row types are now `type` aliases, and `src/types/database.guard.ts` fails the typecheck if it ever happens again.

## Completed (Phase 3)

- Migration `0005_locations.sql`: generated `latitude`/`longitude` columns, `submit_location()`, Realtime publication of `member_locations` and `location_shares`, `private.purge_expired_locations()`, scheduled hourly with pg_cron **if** pg_cron is enabled (see README).
- `LocationTracker` service: watches position, checks the permission state where supported, cleans up readings (drops NaN headings and impossible speeds), applies the adaptive sending policy, handles offline, retries after "too soon", reports background/denied/unavailable/unsupported, and runs a heartbeat. One tracker per tab; it runs only while you share with at least one circle and stops on sign-out.
- Permission UX: if location is already granted, tracking starts on its own. Otherwise it waits for an explicit "Share my location" or "Allow location" tap, rather than prompting on page load.
- Realtime hook: private channel, merges INSERT/UPDATE events (ignoring duplicates and out-of-order rows), refetches on sharing changes and after every reconnect, plus a 60 s polling fallback.
- Tracker page (loaded on demand): MapLibre map with themed style and attribution; avatar markers (live with one slow pulse, dimmed dashed "last seen", blue for you, raised when selected; names inserted as text, never HTML); accuracy circles; zoom / centre on me / show everyone; frames everyone on first load.
- Desktop: right panel with the member list and details (last update, accuracy, coordinates, speed, show on map, directions via OpenStreetMap). Mobile: full-screen map with a two-height bottom sheet.
- Status indicators for your own device: Sharing active / Updating / Background updates limited / Permission required / Location blocked / Paused / Offline / Location unavailable / Not supported. Others show as Live / Last seen / Paused / Not sharing. Also shown in the sidebar and as an icon in the mobile header.
- Loading, error ("map couldn't load", WebGL unavailable) and empty ("No one is sharing right now") states.

### Bugs found and fixed while verifying Phase 3

- **The map would never have loaded in production.** MapLibre 6 looks for its worker script next to its own file, which doesn't exist once Vite bundles the app. Vite now builds the worker as its own asset and the app sets its URL. Verified in the production build.
- **Zero-height map.** MapLibre's unlayered CSS overrode Tailwind's layered positioning utilities, so the map container collapsed. It's now positioned inline.

## Completed (Phase 4)

- Migration `0006_activity_sos.sql`: `check_in`, `create_sos`, `acknowledge_sos`, `close_sos`, the `sos_acknowledgments` table, actor-name snapshots on activity, Realtime publication.
- Activity page: timeline by day with "Show older", one-tap and free-text check-ins (30 s limit, never include a location).
- SOS page: choose a circle, see who will be told and whether a location goes along, then confirm. Active alerts with acknowledge / show on tracker / directions / resolve / false alarm, and past alerts.
- SOS banner on every page, red marker on the map, tab title, 20 s polling behind Realtime.
- Activity and alerts are live for every circle the user is in, not only the selected one.

## Safety threads (after Phase 5)

- Migration `0011_safety_threads.sql`: `tie_thread`, `extend_thread`, `check_on_thread`, `release_thread`. You tie a thread to a circle with a time and let go when you arrive. If the time passes first it has "snapped", and the circle sees who is late and who is checking on them.
- A thread past its time *is* a snapped thread: no job, cron or message from the sender's phone is needed, so it works when that phone is dead. Each app notices by itself, and only raises the alarm once the server has confirmed the thread was still open after it was due.
- Never holds a location. The row is deleted when the thread is let go; the activity feed keeps what happened.
- Only the person who tied it can extend it. Someone else can close it only after it snaps and after saying they'll check.
- On the Activity page, with a banner on every page. With push set up (0014), it also reaches closed apps.
- **Letting go on arrival** (migration `0015_thread_arrival.sql`): a thread can be headed for a saved place, and the first good location inside it lets go. Needs sharing, not arrival alerts. Ignored: vague locations, over 30 km/h, and anything recorded before the thread was tied. The feed says it let go by itself, and never where: don't add the place there. It can't notice while the app is closed, but opening it from the "Are you there yet?" reminder is enough.

## Completed (Phase 5)

- Migration `0007_account.sql`: `user_settings`, `avatars` bucket and its policies, `delete_account`.
- Profile: edit name and username, add / change / remove photo, notification preferences, privacy summary with "Stop sharing with every circle", account deletion (retype the username).
- Desktop top bar: member search, notifications, profile menu. Mobile header: notifications.
- Optional device notifications for SOS while the app is running in the background. Since 0014 also while it's closed, if push is set up.
- Offline banner, crash / failed-download screen, security headers and Content-Security-Policy in `vercel.json`.

### Bugs found and fixed while verifying

- **Moves lost (Phase 3).** Moving and then stopping within 10 s of the last send left the old position showing for up to a minute. The newest position is now kept and sent when the interval ends.
- **Events missed while connecting (Phase 3).** Changes between the first fetch and the live feed starting were lost until the next poll. The app now refetches when the feed starts.
- **Offline actions were silently queued** by TanStack Query and sent on reconnect. They now fail straight away.
- **Switching circle** didn't move the map to the new circle's members.
- **Map attribution** was shown twice on desktop and hidden behind the bottom sheet on phones.
- Three older access-rule tests only passed on the local shim, not on real Supabase.

## Places (migration 0013)

- Any member can save a place (name, spot, 100 to 1000 m; 20 per circle). Its creator, the owner or an admin can remove it. Both go in the activity feed, so nobody can quietly mark somewhere.
- Being announced is each person's own switch per circle, off by default, and needs sharing on.
- **No history, by design.** `place_alerts` has one row per person and circle; arrivals never go in `activity_logs`. Don't add them there.
- The first location after switching on, resuming or adding a place only sets a starting point. Leaving needs 50 m of margin, vague fixes are ignored, and passing at over 30 km/h isn't an arrival.
- Not included: address search (it would send what people type to another company), editing a place (remove and add it again).

## Push notifications (migration 0014)

- A trigger queues ids only and wakes the `push` Edge Function through pg_net; the function claims the job, encrypts and sends. Text and recipients are worked out when sending, so a closed SOS, an erased arrival or a removed member sends nothing.
- **Queueing can never stop an SOS or a location from being saved:** `private.queue_push()` swallows its own errors. Keep it that way.
- A minute job (pg_cron) finds snapped threads and retries failed devices, up to 5 tries within an hour. Jobs are deleted once sent: no history.
- The database accepts only addresses at Google, Apple, Mozilla and Microsoft push services, because our server calls them. A new browser vendor means changing `push_subscriptions_endpoint_known`.
- A device belongs to whoever is signed in on it. Signing out drops its address; with several accounts saved, only the active one gets alerts.
- After 5 SOS alerts by one person in 10 minutes, further ones still show in the app but aren't pushed.
- `tag` and `key` are the same in `private.push_message()` and in the app's own notifications, so an alert that comes both ways shows once.
- The server's text has no clock times: it doesn't know the reader's time zone.

## Rating feedback and developer announcements (migrations 0019, 0020)

- `app_ratings.feedback`: optional, up to 500 characters, saved through `save_app_rating(rating, feedback)`. Readable by its author and, through `list_app_feedback()`, by the developer. `app_ratings_public` never includes it.
- The developer is listed in `private.developers`, added by SQL only (README, "Developer account"). Every developer function checks it again (`AX403`).
- `send_announcement` writes `public.announcements` (readable by everyone signed in) and queues one `announcement` push to every device, the sender's too, with no circle. The push opens the app; the link is only in the bell, because a push tap only opens in-app paths. At most 3 sends an hour, counted from a log that deleting doesn't change.
- The bell reads the newest announcement from the last 30 days from Supabase; `public/app-version.json` now only carries the APK version. The app no longer raises its own Android notification for announcements, since the push already does.
- Letting go of your own thread plays a short cut-and-drop animation (a fade with reduced motion), at most 1.5 s.

## Security hardening (migration 0012)

- A wrong invitation code answers with a 404 the function sets itself (`response.status`) instead of a raised error, because raising would roll back the count of wrong guesses. Clients see no difference; SQL callers get `{code, message}` back.
- Profile photos must be `{user id}/{uuid}.jpg` in our own bucket, at most 10 files each. The app also refuses to load a photo from any other host.
- **Not checked:** that an uploaded file really is a JPEG. Supabase goes by the declared type. The app re-encodes photos, but someone calling the API directly could store up to 10 other files of 512 KB, served as `image/jpeg`. Checking contents would need an Edge Function.
- **SOS is deliberately not rate limited.** Only one can be open per person and circle.

## Not implemented

- **Notifying someone that they were invited.** Invitations are links, so the app doesn't know who will receive one.
- **Password reset.** Not in the spec, but there is currently no "forgot password" page.

## Known issues

- **Background GPS is best-effort.** Browsers, iOS in particular, suspend location when the app isn't on screen.
- **pg_cron** must be enabled for expired locations to be deleted hourly. Without it they are hidden but stay stored.
- With "Allow public access" left on in Realtime settings, an anonymous listener can tell that *some* location changed (empty row, `401`): no data, but turn the setting off.
- The map code (~1.1 MB, ~307 kB gzipped) loads only on the Tracker, but is part of the offline cache (~2.7 MB in total). Map tiles aren't cached, so the map is blank offline.
- `src/types/database.ts` is hand-written. It can be replaced with `npx supabase gen types typescript`.
- Build-time `minimatch` advisories via `vite-plugin-pwa` (noted in Phase 3). Runtime dependencies: 0 vulnerabilities.

## Required environment variables

| Variable | Where | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | `.env.local` / Vercel | Public |
| `VITE_SUPABASE_ANON_KEY` | `.env.local` / Vercel | Public anon / publishable key only |
| `VITE_MAP_STYLE_URL` | `.env.local` / Vercel | Optional; empty uses OpenFreeMap |
| `VITE_VAPID_PUBLIC_KEY` | `.env.local` / Vercel | Optional; public. Empty turns push off |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_SECRET` | Supabase → Edge Functions → Secrets | **Secret.** Only for push. `PUSH_SECRET` is also in `private.push_config` |

## Database migrations

| File | Contents |
|---|---|
| `20261211000001_extensions.sql` | pgcrypto, PostGIS (in `extensions`), `private` schema |
| `20261211000002_schema.sql` | Tables, constraints, indexes, triggers, signup → profile trigger |
| `20261211000003_rls.sql` | Helpers, grants, RLS policies, Realtime channel policies |
| `20261211000004_circles.sql` | `location_shares.paused_at`, limits, circle, invitation, membership and sharing functions |
| `20261211000005_locations.sql` | Generated lat/lng, `submit_location`, Realtime publication, retention purge (+ pg_cron schedule if enabled) |
| `20261213000006_activity_sos.sql` | Check-ins, SOS functions, acknowledgments, name snapshots, Realtime publication |
| `20261213000007_account.sql` | User settings, avatars bucket, account deletion |
| `20261213000008_avatar_frame.sql` | `profiles.avatar_frame`: the border people choose for their circle |
| `20261213000009_backfill_profiles.sql` | Creates the missing profile for accounts that signed up before the signup trigger existed |
| `20261213000010_invitation_codes.sql` | A short code for every invitation, next to its link |
| `20261213000011_safety_threads.sql` | Safety threads: table, access rule and functions |
| `20261213000012_hardening.sql` | Limit on wrong invitation codes, old invitations refused after removal, limits that hold under parallel requests, no Realtime deletes, stricter profile photos |
| `20261213000013_places.sql` | Places, arrival and departure alerts. Needs 0012 |
| `20261214000014_push.sql` | Push devices, queue and minute job. Needs 0013 |
| `20261214000015_thread_arrival.sql` | Safety threads that let go on reaching a saved place. Needs 0011 and 0013 |
| `20261214000016_android_push.sql` | Android (FCM) devices for push |
| `20261214000017_app_ratings.sql` | App ratings and the public landing-page view |
| `20261215000018_app_ratings_rpc.sql` | `save_app_rating` |
| `20261216000019_app_feedback.sql` | Optional written feedback with ratings |
| `20261216000020_announcements.sql` | Developer account, announcements, `announcement` push to every device. Needs 0014 and 0019 |
| `20261216000023_more_avatar_frames.sql` | Eight more borders allowed in `profiles.avatar_frame`. Needs 0008 |
| `20261217000024_circle_roles.sql` | Promoting and demoting admins, transferring ownership. Apply before deploying the app build that uses it. Needs 0013 |
| `20261217000025_member_battery.sql` | Battery level and charging state on shared locations. Apply before deploying the app build that uses it: without it, sending and reading locations fails |

## Testing status

Verified on 2026-12-13 unless noted.

| Check | Result |
|---|---|
| `npm run check` (types, lint, unit tests, production build) | ✅ 184 / 184 tests (2026-12-14) |
| Database tests on a **real local Supabase** (Postgres 17, Auth, Realtime, Storage) | ✅ 257 / 257 |
| Same tests on plain Postgres + shim, and the invitation race | ✅ 257 / 257; one winner, one use |
| Browser run: production build with the production headers against local Supabase, two people (desktop and phone size) | ✅ 32 / 32 steps: sign-up, invitation, live join / location / move / pause, check-in, full SOS cycle, search, profile, photo, offline, account deletion, sign-out |
| Separate accounts against the API and Realtime | ✅ Outsiders can't join channels or read any table; removed members stop receiving on an open channel; events can't be forged; photo folders are isolated |
| Map with real OpenFreeMap tiles | ✅ Checked visually, desktop and mobile |
| Hosted Supabase project | ⚠️ **App not run against it.** Migrations 0001–0008 are applied; **0009 to 0014 were not yet applied when last checked, and 0015 is new** |
| Migration 0011 on an in-memory Postgres with every earlier migration | ✅ Limits, who may do what, snapping, leaving, account deletion, run twice. The pgTAP suite covers only letting go on arrival (0015) so far |
| Migration 0012: pgTAP on Postgres 16 + shim with all other suites, and over HTTP through PostgREST 13 on Supabase's Postgres 17 image | ✅ 297 / 297, races, 40 parallel guesses cut off at 10. Not run against Supabase's Storage or Realtime services |
| Migration 0013: pgTAP on Postgres 16 + shim with all other suites | ✅ 341 / 341 |
| Places in Chromium with a simulated server, phone and desktop size | ✅ Switch, map picker, saving, arrival message, place on the map. Not run against a real Supabase or a real phone |
| Migration 0014 (2026-12-14): pgTAP on Postgres 16 + shim with all other suites, and races | ✅ 374 / 374 |
| Push from SOS to device: Supabase's Postgres 17 image with pg_net and pg_cron, PostgREST, the function in Deno, and a stand-in push service that decrypts | ✅ Arrived within a second, signed and encrypted; dead device removed; failed device retried; thread reminder and snap sent by the minute job |
| Push in Chromium, built service worker, with no page open | ✅ Shown, and once when sent twice. **Not tested with Google's or Apple's real push services, or on a phone** |
| Migration 0015 (2026-12-14): pgTAP on Postgres 16 + shim with all other suites, run twice, and races | ✅ 400 / 400. Not run in a browser, against a real Supabase, or on a phone |
| Migration 0008 on an in-memory Postgres with the real profile policies | ✅ Own profile only, known borders only, safe to run twice |
| Landing page and staying signed in, in Chromium with a simulated server | ✅ Three screen sizes, reduced motion, no signal, signal returning, rejected session. The 32-step run above was made before these changes and not repeated |
| Vercel deployment | ⚠️ **Not done** |
| Real iPhone and Android devices (install, GPS, lock screen) | ⚠️ **Not run.** Only Chromium was used; Safari is untested |
| Battery level on the Android app and Chrome for Android | ⚠️ **Not run on a device.** Safari and iOS show no battery by design |
