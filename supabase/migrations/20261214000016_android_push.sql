-- ARACHNEX 0016: push to the Android app. Needs 0014. Safe to run more than
-- once. Deploy the "push" Edge Function first: the older one can't send to
-- these devices, and would remove them.
--
-- Android apps get messages through Firebase, which knows a device by a token
-- and has no keys. It's stored as 'fcm:<token>', next to the browsers'
-- addresses, so queueing, retries, limits and sign-out work the same.

alter table public.push_subscriptions alter column p256dh drop not null;
alter table public.push_subscriptions alter column auth drop not null;
alter table public.push_subscriptions drop constraint if exists push_subscriptions_endpoint_known;
alter table public.push_subscriptions add constraint push_subscriptions_endpoint_known check (
  char_length(endpoint) <= 1000
  and case when endpoint like 'fcm:%'
    then endpoint ~ '^fcm:[A-Za-z0-9_:-]{32,}$' and p256dh is null and auth is null
    else p256dh is not null and auth is not null
      and endpoint ~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[!-~]+$'
  end
);

create or replace function public.save_native_push(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.save_push_subscription('fcm:' || p_token, null, null);
end;
$$;

revoke all on function public.save_native_push(text) from public, anon, authenticated;
grant execute on function public.save_native_push(text) to authenticated;
