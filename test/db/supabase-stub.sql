-- The parts of a Supabase database the migrations rely on, for tests against plain Postgres.
do $$
begin
  create role anon nologin;
-- Test files run in parallel; a concurrent create raises unique_violation.
exception when duplicate_object or unique_violation then null;
end $$;
do $$
begin
  create role authenticated nologin;
-- Test files run in parallel; a concurrent create raises unique_violation.
exception when duplicate_object or unique_violation then null;
end $$;
do $$
begin
  create role service_role nologin bypassrls;
-- Test files run in parallel; a concurrent create raises unique_violation.
exception when duplicate_object or unique_violation then null;
end $$;

create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid
$$;
grant usage on schema auth, public to anon, authenticated, service_role;

-- Supabase grants new tables, views, sequences and functions in public to these roles in full, so a
-- migration that forgets to revoke leaves a table open. Tests run with the same default.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
