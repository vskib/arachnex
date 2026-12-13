# ARACHNEX

**Stay connected. Stay close.**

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

Arrival alerts have the same limits as everything below, on both ends: the traveller's phone has to have ARACHNEX open to notice an arrival (or it's noticed when they next open it), and the others see it while theirs is open or running in the background.

An SOS reaches people **inside ARACHNEX only**. It doesn't contact emergency services, and someone whose app is closed won't see it until they open it. The optional device notifications come from the running app, not from Web Push, so they stop when the phone suspends it.

## Deployment

1. Connect Supabase as above, using your real project.
2. Push this folder to a private Git repository and import it in Vercel. It detects Vite; no build settings are needed.
3. In Vercel, add `VITE_LEGAL_NAME` and `VITE_LEGAL_EMAIL`, who people can contact about their data (shown on `/terms` and `/privacy`), and `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (and `VITE_MAP_STYLE_URL` only if you use another map), then deploy.
4. In Supabase, set the Site URL to the Vercel address and add `https://<address>/login` and `https://<address>/reset-password` to the redirect URLs.
5. Supabase's built-in email sender only allows a few messages an hour. To invite several people at once, set up your own SMTP under *Authentication → Emails*.
6. Check on a real phone: install it, share a location, lock the screen, and send a test SOS.

`vercel.json` sets the single-page rewrite, caching and security headers. Its Content-Security-Policy allows `*.supabase.co` and OpenFreeMap; a custom Supabase domain must be added there.

**Installing:** Android Chrome: menu → *Install app*. iPhone Safari: Share → *Add to Home Screen*. Location and installation need HTTPS (or `localhost`).
