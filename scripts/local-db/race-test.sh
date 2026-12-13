#!/usr/bin/env bash
# Concurrency test for accept_invitation: two sessions accept the same
# single-use invitation at the same time. Exactly one must succeed; the
# other must wait on the row lock and then fail with AX412.
# Called by scripts/test-db.sh with PSQL connection args in "$@".
set -euo pipefail
PSQL=(psql "$@" -v ON_ERROR_STOP=1 -qtA)

OLGA=1a000000-0000-4000-8000-000000000001
RACER_A=1a000000-0000-4000-8000-000000000002
RACER_B=1a000000-0000-4000-8000-000000000003

as_user() { echo "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"authenticated\"}', false); set role authenticated;"; }

"${PSQL[@]}" <<SQL >/dev/null
insert into auth.users (id, email, raw_user_meta_data) values
  ('$OLGA', 'race-olga@example.test', '{"username":"race_olga","display_name":"Olga"}'),
  ('$RACER_A', 'race-a@example.test', '{"username":"race_a","display_name":"A"}'),
  ('$RACER_B', 'race-b@example.test', '{"username":"race_b","display_name":"B"}');
SQL

CIRCLE=$("${PSQL[@]}" -c "$(as_user $OLGA) select public.create_circle('Race');" | tail -1)
TOKEN=$("${PSQL[@]}" -c "$(as_user $OLGA) select public.create_invitation('$CIRCLE') ->> 'token';" | tail -1)

# Session A: accept, then hold the transaction open for 2 s.
( "${PSQL[@]}" -c "begin; $(as_user $RACER_A) select public.accept_invitation('$TOKEN'); select pg_sleep(2); commit;" \
    >/tmp/arx_race_a.out 2>&1; echo $? >/tmp/arx_race_a.code ) &
sleep 0.5

# Session B: same token while A still holds the lock.
START=$(date +%s.%N)
set +e
"${PSQL[@]}" -c "begin; $(as_user $RACER_B) select public.accept_invitation('$TOKEN'); commit;" >/tmp/arx_race_b.out 2>&1
B_CODE=$?
set -e
END=$(date +%s.%N)
wait

A_CODE=$(cat /tmp/arx_race_a.code)
WAITED=$(echo "$END - $START" | bc)
MEMBERS=$("${PSQL[@]}" -c "select count(*) from public.circle_members where circle_id = '$CIRCLE' and user_id in ('$RACER_A','$RACER_B') and status = 'active';")
USES=$("${PSQL[@]}" -c "select uses || '/' || status from public.circle_invitations where circle_id = '$CIRCLE';")

fail=0
check() { if [ "$1" = "ok" ]; then echo "ok - $2"; else echo "not ok - $2"; fail=1; fi; }
[ "$A_CODE" = "0" ] && r=ok || r=bad; check $r "session A accepted"
[ "$B_CODE" != "0" ] && grep -q "Invitation already used" /tmp/arx_race_b.out && r=ok || r=bad; check $r "session B was refused with AX412 (used up)"
(( $(echo "$WAITED > 1.0" | bc) )) && r=ok || r=bad; check $r "session B waited for A's lock (${WAITED}s)"
[ "$MEMBERS" = "1" ] && r=ok || r=bad; check $r "exactly one racer became a member"
[ "$USES" = "1/exhausted" ] && r=ok || r=bad; check $r "invitation counted one use ($USES)"

"${PSQL[@]}" -c "delete from public.circles where id = '$CIRCLE'; delete from auth.users where id in ('$OLGA','$RACER_A','$RACER_B');" >/dev/null
rm -f /tmp/arx_race_*.out /tmp/arx_race_*.code
exit $fail
