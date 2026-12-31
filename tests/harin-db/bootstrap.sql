-- TEST ONLY. Isolated disposable PostgreSQL database, never production.
\set ON_ERROR_STOP on
create schema if not exists auth;
create schema if not exists storage;
do $$ begin
 if not exists(select from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
create table if not exists auth.users(id uuid primary key,email text unique,raw_user_meta_data jsonb not null default '{}');
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth,public,storage to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;
create table if not exists storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint);
create table if not exists storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text not null references storage.buckets(id),name text not null,owner_id text,unique(bucket_id,name));
alter table storage.objects enable row level security;
grant select,insert,update,delete on storage.objects to anon,authenticated;
-- Deliberately unsafe legacy policies prove Harin's restrictive fences cannot be bypassed.
create policy legacy_everything on storage.objects for all to anon,authenticated using(true) with check(true);
create schema if not exists harin_test;
create or replace function harin_test.ok(condition boolean,label text) returns void language plpgsql as $$
begin if condition is distinct from true then raise exception 'ASSERTION FAILED: %',label; end if; raise notice 'PASS: %',label; end $$;
create or replace function harin_test.denied(statement text,label text) returns void language plpgsql as $$
begin
 begin execute statement;
 exception when insufficient_privilege or check_violation or foreign_key_violation or invalid_parameter_value or not_null_violation then raise notice 'PASS denied: %',label; return;
 end;
 raise exception 'ASSERTION FAILED (unexpected success): %',label;
end $$;
grant usage on schema harin_test to anon,authenticated;
grant execute on all functions in schema harin_test to anon,authenticated;
