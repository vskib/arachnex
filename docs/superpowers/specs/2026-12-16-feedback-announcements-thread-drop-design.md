# Rating feedback, developer announcements, thread drop: design

Approved 2026-12-16. Three independent features, built in this order: thread drop, rating feedback, developer announcements.

---

## 1. Thread drop animation

### Intent
Letting go of your thread should feel like an ending. Today the thread simply vanishes when the list refreshes. Instead: the thread is cut, and the spider drops away on its silk.

**Goals:** a short, clear "you're done" moment when your own thread closes.
**Non-goals:** sound, haptics, animating other people's threads.
**Must never happen:** the animation hides an error (a failed let-go must not look like a success); it delays or blocks the tie form for more than ~1.5 s.

### Approaches
1. **Hold a snapshot of the released thread in `ThreadPanel` and play a one-off animation over it (chosen).** No server change; the list can refresh underneath.
2. Delay the query invalidation until the animation ends: couples data freshness to a visual, and other tabs/devices would still see it vanish.
3. Animate on every disappearance of any thread: also fires for other people's threads and on errors.

### Behaviour
- Plays when **your own** thread in this circle goes away while the panel is on screen, after a successful let-go: by tapping "I'm safe, let go", or when it lets go by itself on arrival.
- Sequence (~1.2 s): the thread cuts in the middle and both ends fall slack (reuse the existing "snapped" path shapes); the spider drops straight down from where it was, on a thin silk line, and fades out. Then the panel shows "Heading out?" with the tie form.
- Text for screen readers: a polite status, "Thread let go. You're safe." (the drawing stays `aria-hidden`).
- `prefers-reduced-motion: reduce`: no movement; the thread fades out over ~300 ms.
- If the let-go fails, no animation; the existing error notice shows.

### Where it goes
- `src/components/thread/ThreadLine.tsx`: a `released` mode (the cut and drop), CSS/SVG animation, with `onDone`.
- `src/components/thread/ThreadPanel.tsx`: remember the last thread of mine that was showing; when it's gone from the list (and wasn't an error), render the released drawing until `onDone`, then the form.
- Tests in `src/components/thread/thread.test.tsx`: shows the release state after let-go, then the form; reduced motion path; no animation on error.

---

## 2. Feedback with ratings

### Intent
Stars alone don't tell the developer *why*. People can add written feedback or a suggestion when they rate.

**Goals:** optional text with a rating; only the developer can read it.
**Non-goals:** replies, threads of conversation, attachments, public reviews.
**Must never happen:** feedback text appears on the landing page or is readable by other users.

### Approaches
1. **A `feedback` column on `app_ratings`, saved through `save_app_rating` (chosen).** One row per person, as today; the public view never selects it.
2. A separate `app_feedback` table allowing many submissions: more spam surface, and it's not what was asked.

### Behaviour
- Under the stars in "Rate ARACHNEX": a text box "Feedback or suggestions (optional)", 500 characters max, with a counter and a "Send" button. Stars still save on tap as today.
- Feedback needs a star rating (it's stored on the rating). *Builder's call, made here:* if no stars are chosen, the Send button is disabled with the hint "Pick a star rating first."
- Saving again replaces the earlier feedback. Clearing the box and sending removes it.
- The hint text changes to say: "Your stars appear on the landing page with your username partly hidden. Feedback is only seen by the ARACHNEX developer."
- The developer reads all feedback in the Developer section (part 3), with the full username, the stars, the text and the date, newest first.

### Where it goes
- Migration `20261216000019_app_feedback.sql`: `app_ratings.feedback text` (null, `char_length <= 500`, trimmed; empty → null); `save_app_rating(p_rating integer, p_feedback text default null)` replacing the one-argument version; column grant for own select. `app_ratings_public` unchanged.
- `src/services/appRating.ts`, `src/components/profile/AppRatingEditor.tsx`, `src/types/database.ts`.
- `supabase/tests/app_ratings.test.sql`: feedback saved and replaced; too long refused; not in the public view; not readable by another user.

---

## 3. Developer account and announcements

### Intent
The developer needs one place to tell every ARACHNEX user something, such as "a new APK is out". Today that means editing `public/app-version.json` on GitHub. Instead: a Developer section in the app; write it once, everyone gets it.

**Goals:** the developer sends an announcement from inside the app; every signed-in user sees it in the bell, and phones with notifications on get a push notification. The developer also reads rating feedback there.
**Non-goals:** several developer accounts with roles, scheduling, targeting groups, editing a sent announcement (it can be deleted).
**Must never happen:** a normal user can make themselves a developer or send an announcement; an announcement push wakes every phone repeatedly.

### Approaches
1. **Developer flag in the database, announcements table, new push kind `announcement` sent to every device (chosen).** Reuses the push pipeline and Edge Function as they are.
2. Keep the GitHub JSON and add an in-app editor that commits to GitHub: needs a GitHub token in the app, which is unsafe.
3. Supabase dashboard only, no in-app screen: not what was asked.

### Who is the developer
- A table `private.developers (user_id)`, not reachable through the API. The owner adds their account once with SQL (documented in the README): `insert into private.developers values ('<user id>');`
- `public.am_i_developer()` returns true/false for the signed-in user; the UI uses it only to show the section. Every developer RPC checks the table itself.

### Behaviour
- **Profile → Developer** (only for the developer):
  - *New announcement:* title (≤ 80), message (≤ 500), optional link (`https://` only). "Send to everyone" asks for confirmation ("This notifies every ARACHNEX user."), then sends.
  - *Sent:* the last 20 announcements with date and a Delete button.
  - *Feedback:* everyone's rating feedback (username, stars, text, date), newest first.
- **Everyone:** the newest announcement from the last 30 days shows in the bell with the megaphone, as now: unread dot until the bell is opened; the link opens in the browser. Read state stays on the device as now.
- **Push:** one notification per device, tag `announcement`, so a newer one replaces an older one. Not urgent. Goes to every device that has push on, including the developer's.
- Limit: at most 3 announcements per hour, so a mistake can't spam everyone.
- The APK version check (the "update available" item) stays on `app-version.json`. Only the `announcement` part moves; the client stops reading it from the file.

### Where it goes
- Migration `20261216000020_announcements.sql`:
  - `private.developers`, `public.am_i_developer()`.
  - `public.announcements (id, title, message, url, created_by, created_at)`; select for `authenticated`, no direct writes.
  - `public.send_announcement(p_title, p_message, p_url)`, `public.delete_announcement(p_id)`, `public.list_app_feedback()`; each refuses non-developers (`AX403`).
  - Push: `push_queue.circle_id` becomes nullable; `kind` allows `'announcement'`; `push_message` builds `{title, body, url, tag: 'announcement', key: id}` and returns null if the announcement was deleted; `claim_push` sends an `announcement` job to all `push_subscriptions` rows (no circle join), urgent false. Queued by a trigger on insert.
- `supabase/tests/announcements.test.sql`: non-developer refused for all three RPCs; developer can send; rate limit; everyone can read; push job reaches every device; deleted announcement sends nothing.
- Client: `src/services/announcements.ts`, `src/hooks/useAnnouncements.ts`, `src/components/profile/DeveloperSection.tsx` (shown in `src/pages/Profile.tsx` when `am_i_developer`), `AppUpdateProvider` / `appUpdate.ts` read the announcement from Supabase instead of the JSON file. Remove `announcement` from `public/app-version.json`.
- README: how to make an account the developer. `IMPLEMENTATION_STATUS.md`.

---

## Left to the builder
- Exact animation timings and easing, within ~1.2 s total.
- Component structure inside the Developer section.
- Whether feedback list paginates (fine to cap at 200 newest).

## Done when
`npm run check` passes, and all database suites pass (`npm run test:db`).
