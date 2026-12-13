# Automatic thread release: design and plan

Approved 2026-12-14. First of five: thread release, "Are you OK?" request, meet-up pin, low battery note, Filipino.

## Intent
People forget to let go of a safety thread once they're safe, and their circle worries for nothing. If the thread is headed for a saved place, reaching it lets go.

**Goals:** pick a saved place as the destination; the thread closes on arrival; the circle can tell that from a tap on "I'm safe".
**Non-goals:** noticing arrivals while ARACHNEX is closed (a browser can't), routes or ETAs.
**Must never happen:** saying someone arrived when they didn't; a history of where people have been.

## Approaches
1. **In the database, as each location arrives (chosen).** Works whatever the app does next, and has one set of rules.
2. On the phone: the request can be lost if the app closes halfway.
3. Reuse arrival alerts: forces people to announce every arrival, not just this trip.

## Behaviour
- "Where to?" lists the circle's places, or takes free text. "Let go by itself when I get there" is on by default for a place and needs sharing on with that circle. It doesn't need arrival alerts.
- Refused if a location from the last 5 minutes is already inside the place.
- Ignored: locations vaguer than the place, over 30 km/h, or recorded before the thread was tied.
- Also works after the thread snapped. Letting go by hand always works.
- The feed says "Ana's thread let go by itself on arrival", without the place. The place shows only on the open thread.
- If the place is removed, or sharing is paused or stopped, the thread stays tied, and its owner is told to let go by hand.

## Plan
1. `supabase/tests/threads.test.sql`, then migration `20261214000015_thread_arrival.sql`: `safety_threads.place_id` (on delete set null), `tie_thread(uuid, int, text, uuid default null)`, trigger `private.release_thread_on_arrival()` on `member_locations`.
2. Client, tests first: `SafetyThread.place`, `tieThread({ placeId })`, form and wording in `ThreadPanel`, feed text, refetch threads on `place_removed`.
3. Privacy page, README, `IMPLEMENTATION_STATUS.md`.
4. `npm run check`, and all database suites on Postgres 16.
