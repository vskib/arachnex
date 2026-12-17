-- ARACHNEX 0032: no limit on how many announcements the developer can send.
-- Needs 0030 (announcement length). Safe to run more than once.
--
-- As in 0030, without the check for 3 sends an hour and the log it counted.

create or replace function public.send_announcement(
  p_title text, p_message text, p_url text default null, p_more_urls text[] default '{}')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := private.require_developer();
  v_title   text := btrim(coalesce(p_title, ''));
  v_message text := btrim(coalesce(p_message, ''));
  v_url     text := nullif(btrim(coalesce(p_url, '')), '');
  v_more    text[] := coalesce(p_more_urls, '{}');
  v_id      uuid;
begin
  if char_length(v_title) not between 1 and 80 then
    raise exception 'Give it a title of up to 80 characters' using errcode = 'AX422';
  end if;
  if char_length(v_message) not between 1 and 5000 then
    raise exception 'Write a message of up to 5000 characters' using errcode = 'AX422';
  end if;
  if cardinality(v_more) > 4 then
    raise exception 'You can add up to 5 links' using errcode = 'AX422';
  end if;
  if (v_url is not null and (char_length(v_url) > 500 or v_url !~ '^https://[^\s]+$'))
     or exists (select 1 from unnest(v_more) u
                 where u is null or char_length(u) > 500 or u !~ '^https://[^\s]+$') then
    raise exception 'The link must start with https://' using errcode = 'AX422';
  end if;

  insert into public.announcements (title, message, url, more_urls, created_by)
  values (v_title, v_message, v_url, v_more, v_uid)
  returning id into v_id;
  return v_id;
end;
$$;

drop table if exists private.announcement_sends;
