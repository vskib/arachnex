-- ARACHNEX 0001: extensions and schemas
--
-- Supabase installs extensions into the "extensions" schema. PostGIS goes
-- there too so spatial_ref_sys is not exposed through the public API.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists postgis with schema extensions;

-- Authorization helpers live in "private": PostgREST only exposes "public",
-- so these SECURITY DEFINER functions can be used by RLS policies but can
-- never be called directly over the API (e.g. to probe circle membership).
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;
