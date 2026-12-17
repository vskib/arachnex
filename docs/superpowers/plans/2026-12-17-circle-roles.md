# Circle Roles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A circle owner can promote and demote admins and transfer ownership.

**Architecture:** Two `SECURITY DEFINER` functions do all the writes, like `remove_member`. `MemberList` gets a per-person actions menu for the owner; the existing remove flow moves into it for the owner and is unchanged for admins.

**Tech Stack:** Postgres + pgTAP, React 19, TanStack Query, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-17-roles-and-battery-design.md` (section 1 only; battery gets its own plan)

## Global Constraints

- Only the owner can change roles or transfer.
- A transfer is immediate; the previous owner becomes `admin`.
- Demoting an admin revokes their `active` invitations for that circle only.
- UI checks only decide what to show; the database enforces the rules.
- Error codes follow the existing set: `AX403`, `AX404`, `AX409`, `AX422`, `AX429`.

## Review Focus

- Recipient left or was removed while the confirm dialog was open: `AX404`, circle keeps its owner (Task 1: transfer to a non-member).
- Previous owner repeats the call from a stale screen: `AX403`, nothing changes (Task 1).
- Transfer to yourself: `AX409`, you stay owner (Task 1).
- Owner of circle A names a member of circle B: `AX404` (Task 1).
- Request fails while the dialog is open: dialog stays open and shows the error (Task 2).

---

### Task 1: Database functions

**Files:**
- Create: `supabase/migrations/20261217000024_circle_roles.sql`
- Test: `supabase/tests/roles.test.sql`

**Interfaces:**
- Produces: `public.set_member_role(p_circle uuid, p_user uuid, p_role text) returns void` (`p_role` in `admin`, `member`), `public.transfer_ownership(p_circle uuid, p_user uuid) returns void`. Executable by `authenticated`, revoked from `public, anon`.

- [ ] **Step 1: Write `roles.test.sql`** using the harness from the top of `circles.test.sql`. Assertions:
  - anon gets `42501` on both functions
  - admin and member get `AX403` on both; an outsider gets `AX404`
  - owner: member -> admin and admin -> member succeed
  - `p_role = 'owner'` gets `AX422`; target being the owner gets `AX409`
  - demotion sets the admin's active invitation in this circle to `revoked`, and leaves their invitation in another circle `active`
  - transfer: target is `owner`, caller is `admin`, exactly one `owner_changed` row with the target's `user_id` in metadata
  - previous owner calling transfer again gets `AX403`
  - self gets `AX409`; non-member, `left` member and member of another circle get `AX404`
  - target who owns 10 circles gets `AX429` and roles are unchanged
- [ ] **Step 2: Run it, expect failure** (functions don't exist). `npx supabase test db`, needs Docker running.
- [ ] **Step 3: Write the migration.** Both functions: lock the roster first (`perform 1 ... where circle_id = p_circle order by id for update`, as in `delete_account`), then read caller and target roles. `transfer_ownership` takes the advisory lock `'arachnex:create_circle:' || p_user` before counting the target's owned circles, so it can't race `create_circle`; it demotes the old owner before promoting (unique index `circle_members_one_owner`); it logs `owner_changed` with `{user_id, display_name}` and no actor, the shape `delete_account` uses.
- [ ] **Step 4: Run `npx supabase test db`, expect all suites to pass.**
- [ ] **Step 5: Commit** `feat: functions to change circle roles and transfer ownership`

### Task 2: Owner actions in My circle

**Files:**
- Modify: `src/types/database.ts` (two entries under `Functions`, next to `remove_member`)
- Modify: `src/services/circle.ts`, `src/hooks/useCircle.ts`
- Create: `src/components/circle/MemberActions.tsx` (the `⋯` menu and its confirm dialogs)
- Modify: `src/components/circle/MemberList.tsx`, `src/components/circle/LeaveCircle.tsx`
- Test: `src/components/circle/MemberList.test.tsx`

**Interfaces:**
- Consumes: the two RPCs from Task 1.
- Produces: `setMemberRole(circleId: string, userId: string, role: 'admin' | 'member'): Promise<void>`, `transferOwnership(circleId: string, userId: string): Promise<void>`; hooks `useSetMemberRole()` taking `{circleId, userId, role}` and `useTransferOwnership()` taking `{circleId, userId}`, both invalidating like `useRemoveMember`.

- [ ] **Step 1: Write failing tests**, mocking `@/services/circle`:
  - owner sees buttons `Manage Adam` and `Manage Mia`, none for self; admin and member see no `Manage` buttons
  - admin still sees `Remove Mia from Family`
  - owner's menu for Mia has `Make admin`, `Make owner`, `Remove`; for Adam `Remove admin` instead of `Make admin`
  - each of the three role actions opens a confirm dialog and calls nothing until confirmed
  - confirming calls `setMemberRole('c1','m','admin')`, `setMemberRole('c1','a','member')`, `transferOwnership('c1','m')` respectively
  - a rejected `transferOwnership` leaves the dialog open with the error text
  - `LeaveCircle` with `myRole="owner"`, `memberCount={3}` shows `Make someone else the owner first`
- [ ] **Step 2: Run `npx vitest run src/components/circle/MemberList.test.tsx`, expect failure.**
- [ ] **Step 3: Implement.** Menu uses `usePopover`; confirmations use `Dialog` (`tone="danger"` for Make owner and Remove). Make owner copy: "{name} will own {circle} and you'll become an admin. Only they can give it back." Remove admin copy says their invite links will be cancelled.
- [ ] **Step 4: Run `npm run check`, expect typecheck, lint, tests and build to pass.**
- [ ] **Step 5: Look at it in a browser** at phone width: the menu must not be clipped by the card on the last row.
- [ ] **Step 6: Commit** `feat: promote admins and transfer circle ownership from My circle`
