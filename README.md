# ARACHNEX

**One thread between you and home.**

A private, invitation-only location-sharing web app for friends and family. Installable as a PWA, built on React + Vite + TypeScript with Supabase (Auth, Postgres + PostGIS, Realtime).

> All five build phases are implemented. See [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) for how each part was tested and what is still unverified.

## Requirements

- Node.js 20.19 or newer
- A Supabase project (free tier is fine)
- For local database tests only: PostgreSQL 16 with PostGIS 3 and pgTAP (`pg_prove`)

## Getting started

```bash
npm install
cp .env.example .env.local     # then fill in the two Supabase values
npm run dev                    # http://localhost:5173
```

Without `.env.local`, the app shows a setup screen instead of crashing.

### Connecting Supabase

1. Create a project at supabase.com, in the region nearest to you.
2. Copy the **Project URL** and the **anon / publishable key** from *Project Settings → API* into `.env.local`.
3. Apply the migrations. Nothing works until this is done. Either:
   - **CLI:** `npx supabase init`, then `npx supabase link --project-ref <ref>`, then `npx supabase db push`; or
   - **SQL editor:** paste and run each file in `supabase/migrations/`, one at a time, in filename order.
4. *Authentication → URL Configuration*: set the Site URL to your app's address (`http://localhost:5173` in development) and add `<address>/login` and `<address>/reset-password` to the redirect URLs, so the app's address is right in emails. Under *Authentication → Emails → Confirm sign up*, paste `supabase/templates/confirm-signup.html`: sign-up asks for the code it contains, which Supabase's default email doesn't show. Under *Reset password*, paste `supabase/templates/reset-password.html`.
5. *Authentication → Sign In / Providers → Email*: keep **Confirm email** on, set the minimum password length to **10** (the app's own check can be bypassed by calling the API directly) and the email code to 8 digits with an expiry of 10 to 60 minutes. Turn on leaked password protection if your plan has it. Under *Authentication → Rate Limits*, keep the limits on sign-ins, code checks and emails. Bot protection (*Attack Protection → CAPTCHA*) needs a widget the app doesn't have yet: turning it on now would block every sign-in.
6. *Realtime → Settings*: turn **off** "Allow public access". The app only uses private channels.
7. *Integrations → Cron*: enable **pg_cron** (see [Location retention](#location-retention)).

Never put the **service-role** key in any `VITE_*` variable. The build stops if it finds one (old `service_role` or new `sb_secret_` keys), and so does the app.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Typecheck + production build (with service worker) |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | oxlint |
| `npm test` | Unit and component tests (Vitest) |
| `npx supabase init` (once), `npx supabase start`, `npx supabase test db` | Database tests on a real local Supabase (needs Docker; works on Windows) |
| `npm run test:db` | Linux only. Applies all migrations to a throwaway local Postgres + PostGIS, runs the pgTAP suites, and runs a two-connection invitation race test |
| `npm run check` | typecheck, lint, test and build in one go |
| `npm run push:keys` | Prints new keys for [push notifications](#push-notifications) |
| `npm run icons` | Regenerates favicon and PWA icons from the logo geometry |

## Architecture in brief

- **Reads** are protected by Row Level Security. Policies use helpers in a `private` schema, which the Supabase API doesn't expose, so they can't be called directly to probe membership.
- **Writes** go through `SECURITY DEFINER` Postgres functions (`create_circle`, `create_invitation`, `accept_invitation`, `set_location_sharing`, …), which take the caller from `auth.uid()` and validate membership, role and consent in one transaction. The only direct client writes are your own profile fields and a circle's name/description (owner/admin).
- **Table privileges fail closed:** `anon` has no access to any table; `authenticated` only has the specific grants each feature needs.
- **Invitation codes** can't be guessed at speed: after 10 wrong ones a person has to wait 15 minutes. Someone who was removed needs an invitation made after that.
- **Realtime** uses private channels `circle:{id}:locations|activity|alerts|places`. Joining is authorized by RLS on `realtime.messages`, and they carry Postgres Changes, which Supabase checks against each table's RLS for every subscriber. It can't check deletes, so those aren't published (don't turn them on in the publication). Polling runs behind it as a safety net (every 20 s for SOS alerts).
- **SOS alerts** carry the sender's location only if they share with that circle, and the location is erased when the alert closes. An SOS that can't be sent fails visibly; it is never queued and sent later.
- **Locations** are kept as the latest point per user per circle (no history). They are visible only while the viewer and owner are both active members, the owner's sharing for that circle is on, and the point is under 24 hours old. After 5 minutes the UI labels a point "Last seen" instead of live.
- **Places** are saved per circle. The database compares each incoming location with them, only for people who turned on "Tell this circle when I arrive or leave" (off by default, and separate from sharing). Only each person's latest arrival or departure is kept, so this is not a history: the next one replaces it, it is hidden after 24 hours, and pausing or stopping erases it.
- **Safety threads** can be headed for a saved place. The database then lets go of the thread on arrival, if the person shares with that circle and has ARACHNEX open. The circle's feed says it happened by itself, not where.
- **The service worker** caches only the static app shell. API responses (locations, circles, alerts) are never cached, and sign-out clears all in-memory and cached private data.

## Map

The map uses [OpenFreeMap](https://openfreemap.org)'s free dark style by default, recoloured to the ARACHNEX palette, with attribution to OpenFreeMap, OpenMapTiles and OpenStreetMap. To use another MapLibre-compatible provider, set `VITE_MAP_STYLE_URL` and allow its host in the Content-Security-Policy in `vercel.json`; the recolouring adapts by layer type.

## Location retention

Locations are hidden after 24 hours by RLS. To also delete them, enable **pg_cron** in Supabase (*Integrations → Cron*). If you enable it after running the migrations, schedule the purge once in the SQL editor:

```sql
select cron.schedule('arachnex-purge-locations', '17 * * * *', 'select private.purge_expired_locations()');
```

## Background location

ARACHNEX is a web app. Browsers, iOS in particular, may pause location updates while the app isn't on screen or the phone is locked. The app shows "Background updates limited" in that case and never shows someone as live without a fresh update.

## SOS and notifications: what they can't do

An SOS reaches people **through ARACHNEX only**. It doesn't contact emergency services. Someone whose app is closed gets it only if push is set up (below) and they turned on notifications under Profile on that device.

Even then, delivery isn't guaranteed. A phone that is off, offline or saving battery gets it late or not at all, and after an hour it is dropped. On an iPhone, push needs iOS 16.4 or newer and ARACHNEX added to the Home Screen.

Push doesn't help to *notice* an arrival: the traveller's phone still has to have ARACHNEX open, or it's noticed when they next open it.

## Push notifications

Optional. Without it everything works, but alerts only show while ARACHNEX is open or running in the background. With it, SOS alerts, snapped threads, a reminder about your own thread, and arrivals reach closed apps.

1. Apply migration `20261214000014_push.sql`. Enable **pg_net** (*Database → Extensions*) and **pg_cron** (*Integrations → Cron*) first. If pg_cron came later, run this once in the SQL editor; without it, snapped threads are never pushed and failed sends are not retried:
   ```sql
   select cron.schedule('arachnex-push', '* * * * *', 'select private.push_tick()');
   ```
2. Run `npm run push:keys` once and keep the output somewhere safe, such as a password manager.
3. Deploy the function that sends them. `<ref>` is the project's id, in its dashboard address. `--no-verify-jwt` is right here: the function checks `PUSH_SECRET` itself.
   ```bash
   npx supabase login
   npx supabase functions deploy push --no-verify-jwt --project-ref <ref>
   ```
4. In the Supabase dashboard, under *Edge Functions → Secrets*, add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `PUSH_SECRET` from step 2, and `VAPID_SUBJECT`: `mailto:` and an address where the push services can reach you.
5. Tell the database where the function is, in the SQL editor:
   ```sql
   insert into private.push_config (function_url, secret)
   values ('https://<ref>.supabase.co/functions/v1/push', '<PUSH_SECRET>')
   on conflict (only_row) do update set function_url = excluded.function_url, secret = excluded.secret;
   ```
6. Set `VITE_VAPID_PUBLIC_KEY` in Vercel (and `.env.local`) and deploy again.
7. Everyone turns on notifications under *Profile*. Devices that already had them on connect by themselves the next time the app opens.

### In the Android app

Browser push doesn't work inside the app, so it uses Firebase. Do the steps above first, except that the app doesn't need the VAPID keys itself.

1. In the [Firebase console](https://console.firebase.google.com), create a project and add an Android app with the package name `com.arachnex.app`. Put the `google-services.json` it gives you in `android/app/`. Git ignores it. A build without this file works, but has no notifications. For the APKs that GitHub builds, also add the file's contents as a repository secret named `GOOGLE_SERVICES_JSON` (*Settings → Secrets and variables → Actions*).
2. *Project settings → Service accounts → Generate new private key*. **This file is a secret:** keep it out of this folder. In Supabase, under *Edge Functions → Secrets*, add its whole content as `FIREBASE_SERVICE_ACCOUNT`.
3. Deploy the `push` function again (step 3 above), and only then apply migration `20261214000016_android_push.sql`.
4. `npm run build`, `npx cap sync android`, and build the app again.
5. Everyone turns on notifications under *Profile* in the app. Some phones (Vivo, Oppo, Xiaomi) also need *Autostart* allowed for ARACHNEX.

**To test:** close the app on one phone and send an SOS from another person's. If nothing arrives, look at *Edge Functions → push → Logs*, and at what the function answered: `select status_code, error_msg, created from net._http_response order by id desc limit 5;` (401 means the two secrets differ).

**To stop it:** `delete from private.push_config;`

### Android and PWA app updates

PWA updates are detected automatically by the service worker and show a reload notice.

For Android APK releases:

1. Increase `versionCode` and `versionName` in `android/app/build.gradle` for every release.
2. Update `public/app-version.json` with the matching `versionName` and download URL. To tell everyone about it, send an announcement from the Developer section (below).
3. Commit and push the changes, then publish a `v*` tag, for example `git tag v1.2 && git push origin v1.2`.
4. The `Build and publish Android APK` GitHub Actions workflow builds `ARACHNEX.apk` and attaches it to the GitHub Release.
5. Deploy the web app so both PWA users and native Android users receive the latest version information.

The Android app checks the manifest on startup and offers a download. Dismissing the notice for a version keeps it hidden until a newer version is published.

APK files are release assets and are not stored or committed in the repository.

### Developer account and announcements

One account can be the ARACHNEX developer. It gets a **Developer** section in Profile to send an announcement to every user, see what was sent, delete it, and read the feedback people write with their ratings. An announcement appears in everyone's bell (the newest from the last 30 days) and is pushed once to every device with notifications on. At most 3 can be sent an hour.

Nothing in the app can make an account the developer. After migration `0020`, run this once in the Supabase SQL editor with your own email:

```sql
insert into private.developers (user_id)
select id from auth.users where email = 'you@example.com';
```

To remove it: `delete from private.developers;`

### Android release signing

The release workflow requires these GitHub Actions secrets so every APK uses the same signing certificate:

- `ANDROID_RELEASE_STORE_FILE`: Base64-encoded `.jks` or `.keystore` file.
- `ANDROID_RELEASE_STORE_PASSWORD`: Keystore password.
- `ANDROID_RELEASE_KEY_ALIAS`: Signing key alias.
- `ANDROID_RELEASE_KEY_PASSWORD`: Signing key password.

The keystore must be the certificate used to sign the installed 1.x app. A new certificate cannot update an app signed with the previous certificate.

To configure signing for a repository release:

1. Open **GitHub repository > Settings > Secrets and variables > Actions**.
2. Add each of the four secrets above.
3. Encode the existing keystore with `base64 -w0 release.keystore`, then paste the complete Base64 text into `ANDROID_RELEASE_STORE_FILE`.
4. Re-run the failed `v1.3` run from **Actions > Build and publish Android APK**, or run `git push origin v1.3 --force` only after confirming the tag points to the intended commit.
5. Verify the release at `https://github.com/vskib/arachnex/releases/tag/v1.3` and confirm that it contains `ARACHNEX.apk`.

## Deployment

1. Connect Supabase as above, using your real project.
2. Push this folder to a private Git repository and import it in Vercel. It detects Vite; no build settings are needed.
3. In Vercel, add `VITE_LEGAL_NAME` and `VITE_LEGAL_EMAIL`, who people can contact about their data (shown on `/terms` and `/privacy`), and `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (and `VITE_MAP_STYLE_URL` only if you use another map), then deploy. For alerts that reach closed apps, set up [push notifications](#push-notifications).
4. In Supabase, set the Site URL to the Vercel address and add `https://<address>/login` and `https://<address>/reset-password` to the redirect URLs.
5. Supabase's built-in email sender only allows a few messages an hour. To invite several people at once, set up your own SMTP under *Authentication → Emails*.
6. Check on a real phone: install it, share a location, lock the screen, and send a test SOS.

`vercel.json` sets the single-page rewrite, caching and security headers. Its Content-Security-Policy allows `*.supabase.co` and OpenFreeMap; a custom Supabase domain must be added there.

**Installing:** Android Chrome: menu → *Install app*. iPhone Safari: Share → *Add to Home Screen*. Location and installation need HTTPS (or `localhost`).
