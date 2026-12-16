# Rating Feedback, Developer Announcements, Thread Drop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a cut-and-drop animation when your thread lets go, optional written feedback with app ratings, and a developer account that sends announcements to every user (bell + push).

**Architecture:** The thread drop is client-only: `ThreadPanel` keeps a snapshot of my last thread and plays a `released` mode of `ThreadLine` when it leaves the list. Feedback is a column on `app_ratings`, written through `save_app_rating`. Announcements live in `public.announcements`, writable only through developer-checked RPCs; a new push kind `announcement` reuses the existing queue, Edge Function and devices.

**Tech Stack:** React 19, TanStack Query, Vitest + Testing Library, Tailwind 4, Supabase Postgres + pgTAP, Deno Edge Function (unchanged).

**Spec:** `docs/superpowers/specs/2026-12-16-feedback-announcements-thread-drop-design.md`

## Global Constraints

- Release animation ~1.2 s total; reduced motion: fade only, ~300 ms. Status text: "Thread let go. You're safe."
- Feedback: optional, max 500 characters, trimmed, empty → null; requires a star rating; only the developer can read it; never in `app_ratings_public`.
- Announcement: title ≤ 80, message ≤ 500, url optional and `https://` only; max 3 per hour; bell shows newest from last 30 days; push tag `announcement`, not urgent.
- Non-developer calling any developer RPC → error code `AX403`. Not signed in → `AX401`. Bad input → `AX422`.
- Developers are only added by SQL into `private.developers`; nothing in the API can write it.
- Use curly apostrophes (’) in UI copy, matching existing strings.
- Database checks: `npm run test:db` needs Linux Postgres 16 (use WSL on Windows) or run `npx supabase test db`. Client checks: `npm run check`.

## Review Focus

- **Let-go fails (network/RPC error):** no animation; the thread and the error notice stay. → test in Task 1.
- **Panel opens with no thread of mine / I switch circles:** no animation plays on first load or circle change, only when a thread I was looking at disappears. → test in Task 1.
- **Feedback typed but stars not chosen:** Send disabled with "Pick a star rating first." → test in Task 2.
- **Announcement deleted before push is sent:** no push goes out (`push_message` returns null). → test in Task 3.
- **Announcement link not https (e.g. `javascript:`):** refused with `AX422` and never rendered as a link. → tests in Task 3 and Task 4.

---

### Task 1: Thread cut-and-drop animation

**Files:**
- Modify: `src/components/thread/ThreadLine.tsx`
- Modify: `src/components/thread/ThreadPanel.tsx`
- Modify: `src/index.css` (or wherever the Tailwind theme/keyframes live — check with `grep -rn "@keyframes\|@theme" src`)
- Test: `src/components/thread/thread.test.tsx`

**Interfaces:**
- Produces: `ThreadLine` props become `{ progress: number; snapped: boolean; released?: boolean; onDone?: () => void }`. With `released`, it draws the cut ends and the dropping spider, and calls `onDone` once when the animation ends (on `animationend` of the spider group; in reduced motion, on the fade's end). Root SVG gets `data-released="true"` for tests.

- [ ] **Step 1: Write the failing tests** in `describe('ThreadPanel')`:

```tsx
it('plays the drop when my thread lets go, then shows the form', async () => {
  given(thread({ ownerId: 'me', dueAt: inMinutes(30) }))
  vi.mocked(service.releaseThread).mockImplementation(async () => { given() })
  show(panel)
  await userEvent.click(await screen.findByRole('button', { name: /I’m safe, let go/ }))
  expect(await screen.findByRole('status')).toHaveTextContent('Thread let go. You’re safe.')
  expect(document.querySelector('svg[data-released="true"]')).not.toBeNull()
  fireEvent.animationEnd(document.querySelector('[data-spider-drop]')!)
  expect(await screen.findByRole('button', { name: 'Tie a thread' })).toBeInTheDocument()
})

it('does not animate when letting go fails', async () => {
  given(thread({ ownerId: 'me', dueAt: inMinutes(30) }))
  vi.mocked(service.releaseThread).mockRejectedValue(new Error('offline'))
  show(panel)
  await userEvent.click(await screen.findByRole('button', { name: /I’m safe, let go/ }))
  expect(await screen.findByText(/offline/)).toBeInTheDocument()
  expect(document.querySelector('svg[data-released="true"]')).toBeNull()
})

it('does not animate on first load without a thread', async () => {
  show(panel)
  await screen.findByRole('button', { name: 'Tie a thread' })
  expect(document.querySelector('svg[data-released="true"]')).toBeNull()
})
```

- [ ] **Step 2: Run** `npx vitest run src/components/thread/thread.test.tsx` — expect the first test FAIL (no status / no released svg); the others may pass already.

- [ ] **Step 3: Implement `released` in `ThreadLine`.** The cut ends reuse the two `snapped` paths. The spider group starts at the position `at` for `progress` and gets `data-spider-drop` and class `animate-spider-drop` (translateY 0→60px, opacity 1→0, ~900 ms, ease-in, 250 ms delay after the cut). A thin silk `<line>` from the cut point to the spider grows with it (`animate-silk`). Under `@media (prefers-reduced-motion: reduce)`, both classes become a 300 ms opacity fade with no transform. Fire `onDone` from `onAnimationEnd` on the spider group.

- [ ] **Step 4: Implement the snapshot in `ThreadPanel`.** Keep `lastMine = useRef<SafetyThread | null>(null)` updated while `mine` exists, plus `released` state. Set `released` to the snapshot only when `mine` goes from present to absent **and** the release didn't end in an error (`useReleaseThread` `onSuccess` sets a "released ok" flag; the auto-arrival case has no mutation, so also treat disappearance with no pending/failed mutation as success). Reset the ref when `circleId` changes so switching circles doesn't animate. While `released` is set, render the `Line` drawing with `released` and `<p role="status">Thread let go. You’re safe.</p>` instead of the form; `onDone` clears it.

- [ ] **Step 5: Run** `npx vitest run src/components/thread/thread.test.tsx` — all PASS. Then check by eye with `npm run dev`: tie a thread, let go, watch the drop; again with "reduce motion" turned on in the OS.

- [ ] **Step 6: Commit**

```bash
git add src/components/thread src/index.css
git commit -m "feat: thread cuts and the spider drops when you let go"
```

---

### Task 2: Feedback with ratings

**Files:**
- Create: `supabase/migrations/20261216000019_app_feedback.sql`
- Modify: `supabase/tests/app_ratings.test.sql`
- Modify: `src/services/appRating.ts`, `src/components/profile/AppRatingEditor.tsx`, `src/types/database.ts`
- Create: `src/components/profile/AppRatingEditor.test.tsx`

**Interfaces:**
- Produces (SQL): `app_ratings.feedback text null` (check `char_length(feedback) <= 500`); `public.save_app_rating(p_rating integer, p_feedback text default null) returns void` (drop the one-arg version first; trims; `''` → null; >500 → `AX422`). Authenticated may `select` own `feedback`.
- Produces (TS): `AppRatingRow.feedback: string | null`; `saveOwnAppRating(userId: string, rating: number, feedback?: string | null): Promise<void>` calling `rpc('save_app_rating', { p_rating, p_feedback })`. Task 3 reads `app_ratings.feedback`.

- [ ] **Step 1: Add failing pgTAP tests** to `app_ratings.test.sql` (raise `plan(4)` to `plan(9)`):

```sql
select tests.as_user(:'mira');
select public.save_app_rating(4, '  Add dark map tiles  ');
select is((select feedback from public.app_ratings where user_id = :'mira'), 'Add dark map tiles', 'feedback is saved trimmed');
select public.save_app_rating(4, '');
select is((select feedback from public.app_ratings where user_id = :'mira'), null, 'empty feedback clears it');
select throws_ok($$ select public.save_app_rating(4, repeat('x', 501)) $$, 'AX422', null, 'feedback over 500 is refused');
select public.save_app_rating(3, 'secret note');
reset role;
select is((select count(*)::int from information_schema.columns where table_name = 'app_ratings_public' and column_name = 'feedback'), 0, 'public view has no feedback');
select tests.as_user(:'noah');
select is((select count(*)::int from public.app_ratings where user_id = :'mira'), 0, 'another user cannot read it');
reset role;
```

- [ ] **Step 2: Run** `npm run test:db` — FAIL (function does not accept two arguments).

- [ ] **Step 3: Write migration `20261216000019_app_feedback.sql`** per the Interfaces block. Keep `security definer`, `set search_path = ''`, `auth.uid()` and the errcodes of `20261215000018_app_ratings_rpc.sql`; grant execute on the new signature to `authenticated` only.

- [ ] **Step 4: Run** `npm run test:db` — PASS.

- [ ] **Step 5: Write failing UI tests** in `AppRatingEditor.test.tsx` (mock `@/services/appRating`):
  - `'sends feedback with the chosen rating'`: own rating 4 loaded; type "More themes" in the box labelled "Feedback or suggestions (optional)"; click "Send" → `saveOwnAppRating` called with `('u1', 4, 'More themes')`; "Your feedback is sent." shown.
  - `'needs stars before feedback'`: no own rating; type text → "Send" is disabled and "Pick a star rating first." is visible.
  - `'shows a counter up to 500'`: textarea has `maxLength` 500 and "0/500" turns into "11/500" after typing "More themes".
  - `'loads existing feedback'`: own row has `feedback: 'Old'` → the box shows "Old".

- [ ] **Step 6: Run** `npx vitest run src/components/profile/AppRatingEditor.test.tsx` — FAIL.

- [ ] **Step 7: Update** types, `saveOwnAppRating`, `fetchOwnAppRating` (select `feedback`) and `AppRatingEditor`. Tapping a star still saves at once, and sends the feedback already saved, so a star tap never wipes feedback. Replace the hint with: "Your stars appear on the landing page with your username partly hidden. Feedback is only seen by the ARACHNEX developer."

- [ ] **Step 8: Run** `npm run check` — PASS.

- [ ] **Step 9: Commit**

```bash
git add supabase/migrations/20261216000019_app_feedback.sql supabase/tests/app_ratings.test.sql src/services/appRating.ts src/components/profile/AppRatingEditor.tsx src/components/profile/AppRatingEditor.test.tsx src/types/database.ts
git commit -m "feat: optional feedback with app ratings, readable only by the developer"
```

---

### Task 3: Developer account, announcements and push (database)

**Files:**
- Create: `supabase/migrations/20261216000020_announcements.sql`
- Create: `supabase/tests/announcements.test.sql`
- Modify: `scripts/test-db.sh` only if it lists test files explicitly (check first)

**Interfaces:**
- Consumes: `app_ratings.feedback` (Task 2); `private.queue_push`, `private.push_message`, `public.claim_push` from `20261214000014_push.sql`.
- Produces:
  - `private.developers (user_id uuid primary key references public.profiles on delete cascade)`; no grants.
  - `public.am_i_developer() returns boolean` — `authenticated` only.
  - `public.announcements (id uuid pk default gen_random_uuid(), title text not null, message text not null, url text null, created_by uuid references profiles on delete set null, created_at timestamptz default now())`, with checks for the lengths and `url ~ '^https://'`. RLS: `select` for `authenticated`; no insert/update/delete grants.
  - `public.send_announcement(p_title text, p_message text, p_url text default null) returns uuid` — `AX401` / `AX403` / `AX422` (trim; empty title or message, over length, non-https url); `AX429` "You can send 3 announcements an hour" when ≥ 3 by anyone in the last hour.
  - `public.delete_announcement(p_id uuid) returns void` — developer only.
  - `public.list_app_feedback() returns table (username text, rating smallint, feedback text, updated_at timestamptz)` — developer only; rows with non-null feedback, newest first, limit 200.
  - Push: `private.push_queue.circle_id` drop not null; kind check adds `'announcement'`; an after-insert trigger on `announcements` calls `private.queue_push('announcement', null, new.created_by, new.id)`; `queue_push` keeps its signature. `push_message` for `announcement` returns `{title, body: message, url: coalesce(url, '/'), tag: 'announcement', key: id::text}` or null if the row is gone. `claim_push` for `announcement` selects **all** `push_subscriptions` (no circle join, no subject filter, honours `only_to`), with `urgent` false. Re-create both functions with `create or replace`, copying their current bodies from `0014` and adding the branch.

- [ ] **Step 1: Write `announcements.test.sql`** following the header of `app_ratings.test.sql` (pgTAP, `tests.as_user`, `tests.as_anon`) and the push setup in `push.test.sql` (insert a `private.push_config` row; two users with one `push_subscriptions` row each, in **no shared circle**). Tests:
  - non-developer: `send_announcement`, `delete_announcement`, `list_app_feedback` each `throws_ok(..., 'AX403')`; `am_i_developer()` is false
  - anon: `send_announcement` throws `42501`
  - developer (insert into `private.developers` as postgres): `am_i_developer()` true; send returns an id; both users can `select` it
  - `send_announcement('Hi', 'x', 'javascript:alert(1)')` throws `AX422`; title of 81 chars throws `AX422`
  - fourth send within the hour throws `AX429`
  - one `announcement` row in `private.push_queue`; `claim_push()` (as postgres) returns one job whose `to` has 2 devices, `urgent` false, `message->>'tag'` = `'announcement'`
  - after `delete_announcement` on a queued one, `claim_push()` returns no job for it
  - `list_app_feedback()` returns the feedback saved via `save_app_rating(5, 'Great')` by the other user

- [ ] **Step 2: Run** `npm run test:db` — FAIL (functions missing).

- [ ] **Step 3: Write the migration** per the Interfaces block. All functions `security definer`, `set search_path = ''`; revoke from `public, anon`; grant execute to `authenticated`. Existing push tests must keep passing (kinds other than `announcement` unchanged).

- [ ] **Step 4: Run** `npm run test:db` — all suites PASS, including `push.test.sql`.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261216000020_announcements.sql supabase/tests/announcements.test.sql
git commit -m "feat: developer announcements sent to every device"
```

---

### Task 4: Developer section and announcements in the bell (client)

**Files:**
- Create: `src/services/announcements.ts`, `src/hooks/useAnnouncements.ts`, `src/components/profile/DeveloperSection.tsx`
- Create: `src/components/profile/DeveloperSection.test.tsx`, `src/services/announcements.test.ts`
- Modify: `src/pages/Profile.tsx`, `src/services/appUpdate.ts`, `src/services/appUpdate.test.ts`, `src/components/app/AppUpdateProvider.tsx`, `src/types/database.ts`, `public/app-version.json`
- Modify: `README.md`, `docs/IMPLEMENTATION_STATUS.md`

**Interfaces:**
- Consumes: the Task 3 RPCs and table.
- Produces:
  - `announcements.ts`: `amIDeveloper(): Promise<boolean>`; `latestAnnouncement(): Promise<DeveloperAnnouncement | null>` (newest with `created_at` within 30 days; maps `url` null → `''`); `listAnnouncements(): Promise<AnnouncementRow[]>` (20 newest); `sendAnnouncement(input: { title: string; message: string; url?: string }): Promise<string>`; `deleteAnnouncement(id: string): Promise<void>`; `listFeedback(): Promise<FeedbackRow[]>`.
  - `DeveloperAnnouncement.url` becomes optional-empty: `url: string` where `''` means no link. The bell renders a link only when `url.startsWith('https://')`.
  - `useAnnouncements.ts`: `useIsDeveloper()`, `useSentAnnouncements()`, `useSendAnnouncement()`, `useDeleteAnnouncement()`, `useAppFeedback()` (TanStack Query, key prefix `['announcements']`).

- [ ] **Step 1: Write failing tests.**
  - `announcements.test.ts`: `latestAnnouncement` ignores rows older than 30 days; maps a null url to `''`.
  - `appUpdate.test.ts`: `checkDeveloperAnnouncement` now comes from `latestAnnouncement` (mock `@/services/announcements`); a `javascript:` url is returned as `''`.
  - `DeveloperSection.test.tsx`:
    - `'is hidden for normal users'`: `amIDeveloper` → false; `Profile` renders no "Developer" heading.
    - `'sends after confirming'`: fill Title, Message, Link; click "Send to everyone"; dialog text "This notifies every ARACHNEX user."; confirm → `sendAnnouncement` called with `{ title, message, url }`; form clears; list refetched.
    - `'limits lengths'`: Title `maxLength` 80, Message `maxLength` 500.
    - `'shows the hourly limit error'`: `sendAnnouncement` rejects with `{ code: 'AX429', message: 'You can send 3 announcements an hour' }` → that text appears.
    - `'deletes a sent announcement'` and `'lists feedback with username, stars and text'`.

- [ ] **Step 2: Run** `npx vitest run src/services src/components/profile` — FAIL.

- [ ] **Step 3: Implement** the service, hooks and `DeveloperSection` (same section style as `AppRatingEditor`: `border-b border-line py-8`, `h2 text-xl`). Use the app's existing confirm pattern (look at `DeleteAccount.tsx`). Render it in `Profile.tsx` after `AppRatingEditor` when `useIsDeveloper().data` is true. Switch `checkDeveloperAnnouncement` to `latestAnnouncement`, keep the localStorage read/notified keys, and refetch it when the app comes back to the foreground. Remove `announcement` from `public/app-version.json`. Add the database types.

- [ ] **Step 4: Run** `npm run check` — PASS.

- [ ] **Step 5: Docs.** README: section "Developer account" with
  `insert into private.developers (user_id) select id from auth.users where email = '<your email>';`
  and a note that announcements push to every device. Update `docs/IMPLEMENTATION_STATUS.md`.

- [ ] **Step 6: Commit**

```bash
git add src public/app-version.json README.md docs/IMPLEMENTATION_STATUS.md
git commit -m "feat: developer section to send announcements and read feedback"
```

---

### Task 5: Final check

- [ ] **Step 1:** `npm run check` and `npm run test:db` — both PASS.
- [ ] **Step 2:** By hand in `npm run dev`, with your account added as developer on a dev database: send an announcement, see it in the bell on a second account, and the push on the Android build; rate with feedback and read it in the Developer section; let go of a thread and watch the drop.
- [ ] **Step 3:** Apply both migrations to the real project (`npx supabase db push`) only after the user agrees.
