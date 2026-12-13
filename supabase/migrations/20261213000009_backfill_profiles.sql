-- ARACHNEX 0009: give every account a profile.
-- Safe to run more than once.
-- The signup trigger (0002) only covers accounts created after it existed.
-- Anyone who signed up earlier can sign in but has no profile, and nothing
-- else in the app works for them. Create the missing rows from the same
-- signup details the trigger uses.

do $$
declare
  v_user     record;
  v_username text;
  v_display  text;
begin
  for v_user in
    select u.id, u.raw_user_meta_data as meta, u.created_at
      from auth.users u
     where not exists (select 1 from public.profiles p where p.id = u.id)
     order by u.created_at, u.id
  loop
    v_username := lower(btrim(coalesce(v_user.meta ->> 'username', '')));
    -- Missing, invalid or since taken: a placeholder they can change under Profile.
    if v_username !~ '^[a-z0-9_]{3,24}$'
       or exists (select 1 from public.profiles where username = v_username) then
      v_username := 'user_' || left(replace(v_user.id::text, '-', ''), 16);
    end if;

    v_display := btrim(left(btrim(coalesce(v_user.meta ->> 'display_name', '')), 50));
    if v_display = '' then
      v_display := v_username;
    end if;

    insert into public.profiles (id, username, display_name, created_at)
    values (v_user.id, v_username, v_display, coalesce(v_user.created_at, now()))
    on conflict (id) do nothing;
  end loop;
end;
$$;
