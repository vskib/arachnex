# Circle roles and member battery level

Approved 2026-12-17. Two independent changes, each with its own migration and commits. Roles ships first.

## Why

- Ownership only moves when an owner deletes their account, so an owner can't hand a circle over, or leave it without removing everyone.
- "Last seen 40 min ago" doesn't say whether to worry. "Last seen 40 min ago · 4%" does.

## 1. Transfer and admins

- Only the owner can make a member an admin, make an admin a member, or make someone else the owner.
- UI: on My circle, the owner gets a `⋯` menu on each other person: Make admin / Remove admin, Make owner, Remove.
- Make owner asks for confirmation and takes effect immediately. The previous owner becomes an admin. There is no accept step.
- Make owner is refused if the new owner is already at the owned-circles limit (`private.limits('circles_owned')`).
- Demoting an admin cancels the invitations they created for that circle.
- The owner's message on Leave points to "Make someone else the owner first".
- The database enforces all of it; the UI checks only decide what to show.
- A transfer logs the existing `owner_changed` activity.

## 2. Battery level

- Battery percent and charging state are sent with each location update and stored on `member_locations`, so visibility, pausing and 24-hour expiry are the same as for the location.
- Shown after the presence line for each member. Red under 20%, a bolt while charging. Nothing is shown when the device doesn't report it.
- The privacy page says it is collected and who sees it.
- `submit_location` gains defaulted parameters; the old signature is dropped so there is one overload, and older APKs keep working.

## Approaches

- **Roles:** `SECURITY DEFINER` functions plus UI (picked; matches how every other write works). An accept step for transfers was considered: it adds a pending state to expire and cancel, for little gain in a small circle.
- **Battery:** piggyback on location updates (picked: no new access rules, and the reading is as old as the "last seen" time). Separate reporting would survive GPS failures but needs its own table, RLS, realtime channel and consent rules.

## Non-goals

Accepting or declining a transfer, more roles, low-battery notifications, battery history.

## Constraints

- Each migration must be applied to Supabase before the app build that uses it is deployed.
- What's left to the builder: function names, menu styling, copy not quoted above, test layout.
