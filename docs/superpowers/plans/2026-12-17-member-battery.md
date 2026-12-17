# Member Battery Level Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Circle members see each other's battery level and charging state next to "Live" or "Last seen".

**Architecture:** Two nullable columns on `member_locations`, written by `submit_location`, read by the existing select and realtime feed. The client reads `navigator.getBattery()` at send time.

**Tech Stack:** Postgres + pgTAP, React 19, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-17-roles-and-battery-design.md` (section 2)

## Global Constraints

- Battery is an integer percent, 0 to 100, or null. Charging is a boolean or null.
- Red under 20% (19 is red, 20 is not). A bolt while charging. Nothing rendered when null.
- One `submit_location` overload; calls without the new arguments keep working.

## Review Focus

- `getBattery` missing, rejecting or never resolving: the location is still sent, without battery.
- Out-of-range battery from a client: stored as null, the location is still accepted.
- An older APK sends after a newer one: battery becomes null and isn't left stale beside a new time.
- 0% is a real reading and must be shown.
- A row cached offline before this update has no battery fields: nothing is rendered.

---

### Task 1: Columns and `submit_location`

**Files:**
- Create: `supabase/migrations/20261217000025_member_battery.sql`
- Test: `supabase/tests/battery.test.sql`

**Interfaces:**
- Produces: `member_locations.battery_pct smallint null`, `member_locations.charging boolean null`; `public.submit_location(..., p_battery integer default null, p_charging boolean default null) returns jsonb`.

- [ ] **Step 1: Write `battery.test.sql`** (harness from `roles.test.sql`): exactly one `submit_location` in `pg_proc`; anon gets `42501`; a call with `p_battery => 4, p_charging => true` stores both; a later call without them sets both to null; `p_battery => 0` stores 0; `p_battery => 140` is accepted and stores null. Move `received_at` back between calls to clear the 5 s rate limit.
- [ ] **Step 2: Run `npx supabase test db`, expect failure.**
- [ ] **Step 3: Write the migration.** Add the columns with a range check, drop the 6-argument function, recreate the 0005 body with the two parameters in the insert and the `on conflict` set, re-apply revoke/grant.
- [ ] **Step 4: Run all pgTAP suites, expect pass.**
- [ ] **Step 5: Commit** `feat: store battery level with shared locations`

### Task 2: Send and show

**Files:**
- Create: `src/utils/battery.ts`, `src/utils/battery.test.ts`
- Create: `src/components/map/PresenceLine.tsx`, `src/components/map/PresenceLine.test.tsx`
- Modify: `src/services/location.ts`, `src/types/location.ts`, `src/types/database.ts`
- Modify: `src/components/map/MemberPanel.tsx` (both uses of `presenceLine`), `src/pages/Privacy.tsx`, `docs/IMPLEMENTATION_STATUS.md`

**Interfaces:**
- Consumes: the columns and parameters from Task 1.
- Produces: `readBattery(nav?: unknown, timeoutMs?: number): Promise<{ pct: number; charging: boolean } | null>`; `MemberLocation.batteryPct?: number | null`, `MemberLocation.charging?: boolean | null`; `<PresenceLine presence={MemberPresence} now={Date} />` rendering inline content.

- [ ] **Step 1: Write failing tests.** `readBattery`: level `0.043` -> `{pct: 4, charging: false}`; no `getBattery` -> null; rejecting -> null; never-resolving with `timeoutMs` 10 -> null. `toMemberLocation` maps `battery_pct`/`charging`. `PresenceLine`: 4 shows `4%` with `text-alert`; 19 red, 20 not; 0 shows `0%`; charging shows an element labelled `charging`; null and undefined show no `%`; no location shows no `%`.
- [ ] **Step 2: Run them, expect failure.**
- [ ] **Step 3: Implement.** `submitLocation` awaits `readBattery()` and adds `p_battery`/`p_charging` only when it returned a reading. Add both columns to the select in `location.ts`. Privacy page: a row in the data table next to Location, saying battery level and whether the phone is charging, sent with each shared location and visible to the same people for the same time.
- [ ] **Step 4: Run `npm run check`, expect pass.**
- [ ] **Step 5: Look at it in headless Edge at phone width.**
- [ ] **Step 6: Add migration 0025 to the status doc, commit** `feat: show members' battery level`
