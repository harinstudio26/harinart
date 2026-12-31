-- Harin board extension. Additive and replay-safe; never resets existing rows.
-- Run as postgres (Supabase SQL editor / migrations). Existing public tables are untouched.
begin;
create table if not exists public.harin_boards (
 id uuid primary key default gen_random_uuid(), slug text not null unique check(slug ~ '^[a-z0-9-]+$'),
 title text not null check(length(btrim(title)) between 1 and 200), description text not null default '',
 kind text not null check(kind in ('notice','recruitment','application','inquiry','resource','activity','studentwork','review','story','faq')),
 nav_group text not null check(nav_group in ('education','resources','gallery','story','support')),
 sort_order integer not null default 0, enabled boolean not null default true, menu_visible boolean not null default true,
 read_access text not null default 'public' check(read_access in ('public','member','student','purchaser','admin','owner')),
 write_access text not null default 'admin' check(write_access in ('member','student','admin'))
);
create table if not exists public.harin_categories (
 id uuid primary key default gen_random_uuid(), board_id uuid not null references public.harin_boards(id) on delete restrict,
 name text not null check(length(btrim(name)) between 1 and 100), sort_order integer not null default 0,
 unique(board_id,name), unique(id,board_id)
);
create table if not exists public.harin_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '회원' check(length(btrim(display_name)) between 1 and 80),
 created_at timestamptz not null default now()
);
create table if not exists public.harin_roles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null default 'member' check(role in ('member','student','admin')), updated_at timestamptz not null default now()
);
create table if not exists public.harin_posts (
 id uuid primary key default gen_random_uuid(), board_id uuid not null references public.harin_boards(id) on delete restrict,
 author_id uuid not null references auth.users(id) on delete restrict, author_name text not null check(length(btrim(author_name)) between 1 and 80),
 title text not null check(length(btrim(title)) between 1 and 300), body text not null default '' check(length(body)<=200000),
 category_id uuid, access text not null default 'public' check(access in ('public','member','student','purchaser','owner','admin')),
 published boolean not null default false, pinned boolean not null default false, status text not null default '',
 details jsonb not null default '{}'::jsonb check(jsonb_typeof(details)='object'),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(category_id,board_id) references public.harin_categories(id,board_id) on delete restrict
);
create table if not exists public.harin_attachments (
 id uuid primary key default gen_random_uuid(), post_id uuid not null references public.harin_posts(id) on delete cascade,
 uploader_id uuid not null references auth.users(id) on delete restrict,
 filename text not null check(length(btrim(filename)) between 1 and 255), storage_path text not null unique,
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp','image/gif','application/pdf','application/zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation')),
 byte_size bigint not null check(byte_size between 1 and 3145728), alt_text text not null default '' check(length(alt_text)<=1000),
 created_at timestamptz not null default now(),
 check(storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|gif|pdf|zip|docx|pptx)$'),
 check(case mime_type when 'image/jpeg' then storage_path ~ '\.(jpg|jpeg)$' when 'image/png' then storage_path ~ '\.png$' when 'image/webp' then storage_path ~ '\.webp$' when 'image/gif' then storage_path ~ '\.gif$' when 'application/pdf' then storage_path ~ '\.pdf$' when 'application/zip' then storage_path ~ '\.zip$' when 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' then storage_path ~ '\.docx$' when 'application/vnd.openxmlformats-officedocument.presentationml.presentation' then storage_path ~ '\.pptx$' else false end),
 check(split_part(split_part(storage_path,'/',3),'.',1)=id::text), check(split_part(storage_path,'/',1)=uploader_id::text), check(split_part(storage_path,'/',2)=post_id::text)
);
create table if not exists public.harin_replies (
 id uuid primary key default gen_random_uuid(), post_id uuid not null references public.harin_posts(id) on delete cascade,
 admin_id uuid not null references auth.users(id) on delete restrict,
 body text not null check(length(btrim(body)) between 1 and 200000), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.harin_entitlements (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 post_id uuid not null references public.harin_posts(id) on delete cascade,
 order_reference text not null check(length(btrim(order_reference)) between 1 and 300),
 verification_note text not null check(length(btrim(verification_note)) between 1 and 2000),
 verified_by uuid not null references auth.users(id) on delete restrict,
 expires_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.harin_events (
 id bigint generated always as identity primary key, post_id uuid not null references public.harin_posts(id) on delete cascade,
 event_type text not null check(event_type in ('view','download')),
 attachment_id uuid references public.harin_attachments(id) on delete cascade,
 visitor_key text not null check(length(visitor_key) between 1 and 128), day date not null default (now() at time zone 'UTC')::date,
 created_at timestamptz not null default now(), check(event_type<>'download' or attachment_id is not null)
);
create table if not exists public.harin_rate_limits (
 user_id uuid not null references auth.users(id) on delete cascade, action text not null check(action in ('write','upload')),
 window_start timestamptz not null, hits integer not null check(hits>0), primary key(user_id,action,window_start)
);
create index if not exists harin_posts_board_created_idx on public.harin_posts(board_id,created_at desc);
create index if not exists harin_posts_author_idx on public.harin_posts(author_id);
create index if not exists harin_attachments_post_idx on public.harin_attachments(post_id);
create index if not exists harin_replies_post_idx on public.harin_replies(post_id);
create index if not exists harin_entitlements_lookup_idx on public.harin_entitlements(user_id,post_id,expires_at);
create unique index if not exists harin_events_view_dedupe on public.harin_events(post_id,visitor_key,day) where event_type='view';
create index if not exists harin_events_post_idx on public.harin_events(post_id,event_type);

-- These narrow helpers are owned by postgres to bypass RLS without recursive policy calls.
-- Never trust user-editable JWT metadata; roles come exclusively from harin_roles.
create or replace function public.harin_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.harin_roles where user_id=auth.uid() and role='admin');
$$;
create or replace function public.harin_is_student() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.harin_roles where user_id=auth.uid() and role in ('student','admin'));
$$;
create or replace function public.harin_can_read_board(p_board_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.harin_boards b where b.id=p_board_id and (
 public.harin_is_admin() or (b.enabled and b.menu_visible and case b.read_access
 when 'public' then true when 'member' then auth.uid() is not null when 'student' then public.harin_is_student()
 when 'owner' then auth.uid() is not null when 'purchaser' then exists(
 select 1 from public.harin_entitlements e join public.harin_posts p on p.id=e.post_id
 where p.board_id=b.id and e.user_id=auth.uid() and (e.expires_at is null or e.expires_at>now()))
 else false end)));
$$;
create or replace function public.harin_can_write_board(p_board_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.harin_boards b where b.id=p_board_id and (
 public.harin_is_admin() or (public.harin_can_read_board(b.id) and case b.write_access
 when 'member' then true when 'student' then public.harin_is_student() else false end)));
$$;
create or replace function public.harin_can_read_post(p_post_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.harin_posts p join public.harin_boards b on b.id=p.board_id where p.id=p_post_id and (
 public.harin_is_admin() or (public.harin_can_read_board(b.id)
 and (b.read_access<>'owner' or p.author_id=auth.uid())
 and (b.kind not in ('application','inquiry') or p.author_id=auth.uid())
 and (p.author_id=auth.uid() or (p.published and case p.access
 when 'public' then true when 'member' then auth.uid() is not null when 'student' then public.harin_is_student()
 when 'purchaser' then exists(select 1 from public.harin_entitlements e where e.post_id=p.id and e.user_id=auth.uid() and (e.expires_at is null or e.expires_at>now()))
 else false end)))));
$$;
create or replace function public.harin_can_edit_post(p_post_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.harin_posts p where p.id=p_post_id and (public.harin_is_admin() or
 (p.author_id=auth.uid() and not p.published and public.harin_can_write_board(p.board_id))));
$$;
create or replace function public.harin_can_delete_post(p_post_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.harin_posts p where p.id=p_post_id and (public.harin_is_admin() or
 (p.author_id=auth.uid() and public.harin_can_write_board(p.board_id))));
$$;

create or replace function public.harin_signup_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.harin_profiles(id,display_name) values(new.id,coalesce(nullif(left(btrim(new.raw_user_meta_data->>'display_name'),80),''),'회원')) on conflict(id) do nothing;
 insert into public.harin_roles(user_id,role) values(new.id,'member') on conflict(user_id) do nothing;
 return new;
end $$;
drop trigger if exists harin_signup on auth.users;
create trigger harin_signup after insert on auth.users for each row execute function public.harin_signup_profile();
-- Existing accounts get an additive member/profile row, never an automatic admin.
insert into public.harin_profiles(id,display_name) select id,coalesce(nullif(left(btrim(raw_user_meta_data->>'display_name'),80),''),'회원') from auth.users on conflict(id) do nothing;
insert into public.harin_roles(user_id,role) select id,'member' from auth.users on conflict(user_id) do nothing;

create or replace function public.harin_guard_post() returns trigger language plpgsql security definer set search_path='' as $$
declare k text; is_admin boolean := public.harin_is_admin();
begin
 select kind into strict k from public.harin_boards where id=new.board_id;
 if tg_op='INSERT' and new.status='' then
  if k='recruitment' then new.status:='scheduled'; elsif k in ('application','inquiry') then new.status:='received'; end if;
 end if;
 if tg_op='UPDATE' then
  if new.author_id is distinct from old.author_id then raise exception 'author_id is immutable' using errcode='42501'; end if;
  if not is_admin and (new.board_id is distinct from old.board_id or new.author_name is distinct from old.author_name or new.access is distinct from old.access or new.status is distinct from old.status or new.published is distinct from old.published or new.pinned is distinct from old.pinned) then
   raise exception 'Only administrators can change moderation fields' using errcode='42501';
  end if;
  new.created_at:=old.created_at;
 else
  if not is_admin then
   if new.author_id is distinct from auth.uid() or not public.harin_can_write_board(new.board_id) then raise exception 'Not allowed to submit' using errcode='42501'; end if;
   if new.published or new.pinned then raise exception 'Administrator approval required' using errcode='42501'; end if;
   if k not in ('application','inquiry') and new.access<>'public' then raise exception 'Submission access must be public' using errcode='42501'; end if;
   if k in ('application','inquiry') then new.status:='received';
   elsif k='recruitment' then new.status:='scheduled';
   elsif new.status<>'' then raise exception 'Submission cannot set status' using errcode='42501'; end if;
   select display_name into new.author_name from public.harin_profiles where id=auth.uid();
   new.author_name:=coalesce(new.author_name,'회원');
  end if;
  new.created_at:=now();
 end if;
 if k in ('application','inquiry') then
  new.access:='owner';
  if new.details->'consent' is distinct from 'true'::jsonb then raise exception 'Personal information consent is required' using errcode='23514'; end if;
 end if;
 if (k='recruitment' and new.status not in ('scheduled','open','closed','completed')) or
 (k='application' and new.status not in ('received','consulting','confirmed','completed','cancelled')) or
 (k='inquiry' and new.status not in ('received','answered','closed')) or
 (k not in ('recruitment','application','inquiry') and new.status<>'') then
  raise exception 'Invalid board status' using errcode='23514';
 end if;
 new.updated_at:=now(); return new;
end $$;
drop trigger if exists harin_post_guard on public.harin_posts;
create trigger harin_post_guard before insert or update on public.harin_posts for each row execute function public.harin_guard_post();

create or replace function public.harin_guard_child() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='harin_attachments' then
  if tg_op='INSERT' then
   perform 1 from public.harin_posts where id=new.post_id for update;
   if (select count(*) from public.harin_attachments where post_id=new.post_id)>=5 then raise exception 'Maximum five attachments per post' using errcode='23514'; end if;
  end if;
  if tg_op='UPDATE' and (new.post_id is distinct from old.post_id or new.uploader_id is distinct from old.uploader_id or new.storage_path is distinct from old.storage_path or new.byte_size is distinct from old.byte_size or new.mime_type is distinct from old.mime_type) then raise exception 'Attachment identity is immutable' using errcode='42501'; end if;
  if tg_op='INSERT' and new.uploader_id is distinct from auth.uid() then raise exception 'Uploader must be current user' using errcode='42501'; end if;
 elsif tg_table_name='harin_replies' then
  if not public.harin_is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if tg_op='UPDATE' and (new.post_id is distinct from old.post_id or new.admin_id is distinct from old.admin_id) then raise exception 'Reply identity is immutable' using errcode='42501'; end if;
  if tg_op='INSERT' then new.admin_id:=auth.uid(); end if;
  new.updated_at:=now();
 elsif tg_table_name='harin_entitlements' then
  if not public.harin_is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if not exists(select 1 from public.harin_posts p join public.harin_boards b on b.id=p.board_id where p.id=new.post_id and b.kind='resource') then raise exception 'Only resources support verified purchase access' using errcode='23514'; end if;
  new.verified_by:=auth.uid();
 end if;
 if tg_op='UPDATE' then new.created_at:=old.created_at; else new.created_at:=now(); end if;
 return new;
end $$;
drop trigger if exists harin_attachment_guard on public.harin_attachments;
create trigger harin_attachment_guard before insert or update on public.harin_attachments for each row execute function public.harin_guard_child();
drop trigger if exists harin_reply_guard on public.harin_replies;
create trigger harin_reply_guard before insert or update on public.harin_replies for each row execute function public.harin_guard_child();
drop trigger if exists harin_entitlement_guard on public.harin_entitlements;
create trigger harin_entitlement_guard before insert or update on public.harin_entitlements for each row execute function public.harin_guard_child();

-- Prevent changing board kind beneath existing posts to bypass private consent/status constraints.
create or replace function public.harin_guard_board() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.kind is distinct from old.kind and exists(select 1 from public.harin_posts where board_id=old.id) then raise exception 'Cannot change kind of a populated board' using errcode='23514'; end if;
 return new;
end $$;
drop trigger if exists harin_board_guard on public.harin_boards;
create trigger harin_board_guard before update on public.harin_boards for each row execute function public.harin_guard_board();

-- Serialize role mutations and retain at least one existing administrator.
create or replace function public.harin_guard_role() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(20261230,110);
 if tg_op='UPDATE' and new.user_id is distinct from old.user_id then raise exception 'Role identity is immutable' using errcode='42501'; end if;
 if tg_op in ('UPDATE','DELETE') and old.role='admin' then
  if tg_op='DELETE' or new.role<>'admin' then
   perform 1 from public.harin_roles where role='admin' and user_id<>old.user_id for update;
   if not exists(select 1 from public.harin_roles where role='admin' and user_id<>old.user_id) then raise exception 'Cannot remove the last administrator' using errcode='23514'; end if;
  end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 new.updated_at:=now(); return new;
end $$;
drop trigger if exists harin_role_guard on public.harin_roles;
create trigger harin_role_guard before insert or update or delete on public.harin_roles for each row execute function public.harin_guard_role();

-- All application tables use RLS. No client can access rate counters or raw events.
alter table public.harin_boards enable row level security;
alter table public.harin_categories enable row level security;
alter table public.harin_profiles enable row level security;
alter table public.harin_roles enable row level security;
alter table public.harin_posts enable row level security;
alter table public.harin_attachments enable row level security;
alter table public.harin_replies enable row level security;
alter table public.harin_entitlements enable row level security;
alter table public.harin_events enable row level security;
alter table public.harin_rate_limits enable row level security;

-- Deterministic policy replacement makes replay safe without disabling RLS.
drop policy if exists harin_boards_read on public.harin_boards;
create policy harin_boards_read on public.harin_boards for select to anon,authenticated using(public.harin_is_admin() or (enabled and menu_visible));
drop policy if exists harin_boards_admin on public.harin_boards;
create policy harin_boards_admin on public.harin_boards for all to authenticated using(public.harin_is_admin()) with check(public.harin_is_admin());
drop policy if exists harin_categories_read on public.harin_categories;
create policy harin_categories_read on public.harin_categories for select to anon,authenticated using(public.harin_can_read_board(board_id));
drop policy if exists harin_categories_admin on public.harin_categories;
create policy harin_categories_admin on public.harin_categories for all to authenticated using(public.harin_is_admin()) with check(public.harin_is_admin());
drop policy if exists harin_profiles_read on public.harin_profiles;
create policy harin_profiles_read on public.harin_profiles for select to authenticated using(id=auth.uid() or public.harin_is_admin());
drop policy if exists harin_profiles_insert on public.harin_profiles;
create policy harin_profiles_insert on public.harin_profiles for insert to authenticated with check(id=auth.uid() or public.harin_is_admin());
drop policy if exists harin_profiles_update on public.harin_profiles;
create policy harin_profiles_update on public.harin_profiles for update to authenticated using(id=auth.uid() or public.harin_is_admin()) with check(id=auth.uid() or public.harin_is_admin());
drop policy if exists harin_roles_read on public.harin_roles;
create policy harin_roles_read on public.harin_roles for select to authenticated using(user_id=auth.uid() or public.harin_is_admin());
drop policy if exists harin_roles_admin on public.harin_roles;
create policy harin_roles_admin on public.harin_roles for all to authenticated using(public.harin_is_admin()) with check(public.harin_is_admin());
drop policy if exists harin_posts_read on public.harin_posts;
create policy harin_posts_read on public.harin_posts for select to anon,authenticated using(public.harin_can_read_post(id));
drop policy if exists harin_posts_insert on public.harin_posts;
create policy harin_posts_insert on public.harin_posts for insert to authenticated with check(public.harin_can_write_board(board_id) and (author_id=auth.uid() or public.harin_is_admin()));
drop policy if exists harin_posts_update on public.harin_posts;
create policy harin_posts_update on public.harin_posts for update to authenticated using(public.harin_can_edit_post(id)) with check(public.harin_can_write_board(board_id) and (author_id=auth.uid() or public.harin_is_admin()));
drop policy if exists harin_posts_delete on public.harin_posts;
create policy harin_posts_delete on public.harin_posts for delete to authenticated using(public.harin_can_delete_post(id));
drop policy if exists harin_attachments_read on public.harin_attachments;
create policy harin_attachments_read on public.harin_attachments for select to anon,authenticated using(public.harin_can_read_post(post_id));
drop policy if exists harin_attachments_insert on public.harin_attachments;
create policy harin_attachments_insert on public.harin_attachments for insert to authenticated with check(uploader_id=auth.uid() and public.harin_can_edit_post(post_id));
drop policy if exists harin_attachments_update on public.harin_attachments;
create policy harin_attachments_update on public.harin_attachments for update to authenticated using(public.harin_is_admin() or (uploader_id=auth.uid() and public.harin_can_edit_post(post_id))) with check(public.harin_is_admin() or (uploader_id=auth.uid() and public.harin_can_edit_post(post_id)));
drop policy if exists harin_attachments_delete on public.harin_attachments;
create policy harin_attachments_delete on public.harin_attachments for delete to authenticated using(public.harin_is_admin() or (uploader_id=auth.uid() and public.harin_can_read_post(post_id)));
drop policy if exists harin_replies_read on public.harin_replies;
create policy harin_replies_read on public.harin_replies for select to anon,authenticated using(public.harin_can_read_post(post_id));
drop policy if exists harin_replies_admin on public.harin_replies;
create policy harin_replies_admin on public.harin_replies for all to authenticated using(public.harin_is_admin()) with check(public.harin_is_admin());
drop policy if exists harin_entitlements_read on public.harin_entitlements;
create policy harin_entitlements_read on public.harin_entitlements for select to authenticated using(user_id=auth.uid() or public.harin_is_admin());
drop policy if exists harin_entitlements_admin on public.harin_entitlements;
create policy harin_entitlements_admin on public.harin_entitlements for all to authenticated using(public.harin_is_admin()) with check(public.harin_is_admin());
drop policy if exists harin_events_admin on public.harin_events;
create policy harin_events_admin on public.harin_events for select to authenticated using(public.harin_is_admin());

create or replace function public.harin_record_event(p_post_id uuid,p_event_type text,p_attachment_id uuid default null,p_visitor_key text default '') returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.harin_can_read_post(p_post_id) then raise exception 'Post not readable' using errcode='42501'; end if;
 if p_event_type not in ('view','download') or p_event_type is null then raise exception 'Invalid event' using errcode='22023'; end if;
 if p_visitor_key is null or length(btrim(p_visitor_key))=0 or length(p_visitor_key)>128 then raise exception 'Visitor key must contain 1-128 characters' using errcode='22023'; end if;
 if p_event_type='download' and (p_attachment_id is null or not exists(select 1 from public.harin_attachments where id=p_attachment_id and post_id=p_post_id)) then raise exception 'Invalid attachment' using errcode='22023'; end if;
 if p_event_type='view' and p_attachment_id is not null then raise exception 'Views cannot reference attachments' using errcode='22023'; end if;
 insert into public.harin_events(post_id,event_type,attachment_id,visitor_key) values(p_post_id,p_event_type,p_attachment_id,p_visitor_key) on conflict do nothing;
end $$;
create or replace function public.harin_stats() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.harin_is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 select jsonb_build_object('totals',jsonb_build_object('views',(select count(*) from public.harin_events where event_type='view'),'downloads',(select count(*) from public.harin_events where event_type='download')),
 'per_post',coalesce((select jsonb_agg(x order by x.title) from (select p.id as post_id,p.title,count(e.id) filter(where e.event_type='view') as views,count(e.id) filter(where e.event_type='download') as downloads from public.harin_posts p left join public.harin_events e on e.post_id=p.id group by p.id,p.title) x),'[]'::jsonb)) into result;
 return result;
end $$;
create or replace function public.harin_rate_limit(p_action text) returns boolean language plpgsql security definer set search_path='' as $$
declare n integer; cap integer; bucket timestamptz:=date_trunc('hour',now());
begin
 if auth.uid() is null then return false; end if;
 if p_action='write' then cap:=30; elsif p_action='upload' then cap:=60; else raise exception 'Unknown rate-limit action' using errcode='22023'; end if;
 insert into public.harin_rate_limits(user_id,action,window_start,hits) values(auth.uid(),p_action,bucket,1)
 on conflict(user_id,action,window_start) do update set hits=least(public.harin_rate_limits.hits+1,cap+1) returning hits into n;
 return n<=cap;
end $$;

-- Private Storage: insert metadata first, then upload with this same user JWT.
insert into storage.buckets(id,name,public,file_size_limit) values('harin-board-files','harin-board-files',false,3145728)
on conflict(id) do update set public=false,file_size_limit=3145728;
create or replace function public.harin_can_read_file(p_name text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.harin_attachments a where a.storage_path=p_name and public.harin_can_read_post(a.post_id));
$$;
create or replace function public.harin_can_upload_file(p_name text) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.harin_attachments a where a.storage_path=p_name and a.uploader_id=auth.uid() and public.harin_can_edit_post(a.post_id));
$$;
create or replace function public.harin_can_delete_file(p_name text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.harin_attachments a where a.storage_path=p_name and (public.harin_is_admin() or (a.uploader_id=auth.uid() and public.harin_can_read_post(a.post_id))));
$$;
drop policy if exists harin_files_read on storage.objects;
create policy harin_files_read on storage.objects for select to anon,authenticated using(bucket_id='harin-board-files' and public.harin_can_read_file(name));
-- Remove former permissive write policies on replay; all client writes are server-only.
drop policy if exists harin_files_insert on storage.objects;
drop policy if exists harin_files_delete on storage.objects;
drop policy if exists harin_files_fence on storage.objects;
create policy harin_files_fence on storage.objects as restrictive for select to anon,authenticated
 using(bucket_id<>'harin-board-files' or public.harin_can_read_file(name));
drop policy if exists harin_files_no_update on storage.objects;
create policy harin_files_no_update on storage.objects as restrictive for update to anon,authenticated
 using(bucket_id<>'harin-board-files') with check(bucket_id<>'harin-board-files');
drop policy if exists harin_files_delete_fence on storage.objects;
create policy harin_files_delete_fence on storage.objects as restrictive for delete to anon,authenticated
 using(bucket_id<>'harin-board-files');
drop policy if exists harin_files_insert_fence on storage.objects;
create policy harin_files_insert_fence on storage.objects as restrictive for insert to anon,authenticated
 with check(bucket_id<>'harin-board-files');
-- Validated server uploads/deletes use a private service-role key only for Storage.

create or replace function public.harin_post_counts(p_post_ids uuid[]) returns table(post_id uuid,views bigint,downloads bigint) language plpgsql stable security definer set search_path='' as $$
begin
 if p_post_ids is null then return; end if;
 if cardinality(p_post_ids)>100 then raise exception 'Maximum 100 post ids' using errcode='22023'; end if;
 return query select p.id,count(e.id) filter(where e.event_type='view'),count(e.id) filter(where e.event_type='download')
 from public.harin_posts p left join public.harin_events e on e.post_id=p.id
 where p.id=any(p_post_ids) and public.harin_can_read_post(p.id) group by p.id;
end $$;

-- Explicit least privileges; PUBLIC receives no accidental future/default grants here.
revoke all on public.harin_boards,public.harin_categories,public.harin_profiles,public.harin_roles,public.harin_posts,public.harin_attachments,public.harin_replies,public.harin_entitlements,public.harin_events,public.harin_rate_limits from public,anon,authenticated;
grant select on public.harin_boards,public.harin_categories,public.harin_posts,public.harin_attachments,public.harin_replies to anon;
grant select,insert,update,delete on public.harin_boards,public.harin_categories,public.harin_roles,public.harin_posts,public.harin_attachments,public.harin_replies,public.harin_entitlements to authenticated;
grant select,insert on public.harin_profiles to authenticated;
grant update(display_name) on public.harin_profiles to authenticated;
grant select on public.harin_events to authenticated;
revoke all on sequence public.harin_events_id_seq from public,anon,authenticated;

-- Reassign before grants. postgres bypasses table RLS and is not a client-settable role.
do $$ declare f record; begin
 for f in select p.oid::regprocedure as sig,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in (
 'harin_guard_role','harin_post_counts','harin_is_admin','harin_is_student','harin_can_read_board','harin_can_write_board','harin_can_read_post','harin_can_edit_post','harin_can_delete_post','harin_signup_profile','harin_guard_post','harin_guard_child','harin_guard_board','harin_record_event','harin_stats','harin_rate_limit','harin_can_read_file','harin_can_upload_file','harin_can_delete_file') loop
 execute format('alter function %s owner to postgres',f.sig);
 execute format('revoke all on function %s from public,anon,authenticated',f.sig);
 if f.proname not in ('harin_signup_profile','harin_guard_post','harin_guard_child','harin_guard_board','harin_guard_role') then
 execute format('grant execute on function %s to authenticated',f.sig);
 if f.proname not in ('harin_stats','harin_rate_limit') then execute format('grant execute on function %s to anon',f.sig); end if;
 end if;
 end loop;
end $$;

insert into public.harin_boards(slug,title,description,kind,nav_group,sort_order,read_access,write_access) values
 ('notices','공지사항','하린문화예술 소식과 안내','notice','support',10,'public','admin'),
 ('recruitment','교육 모집','프로그램 일정과 모집 안내','recruitment','education',20,'public','admin'),
 ('group-applications','단체 교육 신청','기관 및 단체 출강 상담 신청','application','education',30,'owner','member'),
 ('inquiries','1:1 문의','개인 문의와 답변','inquiry','support',40,'owner','member'),
 ('resources','교육 자료실','수업 자료와 구매 확인 자료','resource','resources',50,'public','admin'),
 ('activities','활동 갤러리','교육 및 문화예술 활동','activity','gallery',60,'public','admin'),
 ('student-works','수강생 작품','수강생 작품을 나누는 공간','studentwork','gallery',70,'public','member'),
 ('reviews','수강 후기','수강 경험과 후기','review','story',80,'public','member'),
 ('stories','하린 이야기','공예와 문화예술 이야기','story','story',90,'public','admin'),
 ('faq','자주 묻는 질문','자주 묻는 질문과 답변','faq','support',100,'public','admin')
on conflict(slug) do nothing;
insert into public.harin_categories(board_id,name,sort_order)
select b.id,c.name,c.ord from public.harin_boards b cross join (values
 ('전통매듭',10),('칠보공예',20),('슈링클스',30),('창의공예',40),('어반스케치',50),('캘리그래피',60),('문화예술교육',70),('AI교육',80)) c(name,ord)
where b.slug='resources' on conflict(board_id,name) do nothing;
commit;
