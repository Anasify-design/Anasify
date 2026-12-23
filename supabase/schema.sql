-- ============================================================
-- ANASIFY — complete database setup
-- Run this WHOLE file once in Supabase Dashboard > SQL Editor.
-- It creates tables, security (Row Level Security), triggers,
-- categories and the two image storage buckets.
-- Safe to run again: it will not delete your data.
-- ============================================================
create extension if not exists pgcrypto;

-- ---------- Tables ----------
create table if not exists public.categories (
  slug text primary key, name text not null, sort int not null default 0);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text, bio text check (char_length(bio) <= 240),
  avatar_url text, cover_url text, website text,
  is_premium boolean not null default false,
  is_business boolean not null default false,
  created_at timestamptz not null default now());

create table if not exists public.boards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  description text, is_public boolean not null default true,
  created_at timestamptz not null default now());

create table if not exists public.pins (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text, image_url text not null, image_path text,
  category text references public.categories(slug),
  tags text[] not null default '{}',
  is_public boolean not null default true,
  is_sponsored boolean not null default false,
  affiliate_url text, affiliate_price text, affiliate_merchant text,
  created_at timestamptz not null default now());

create table if not exists public.board_pins (
  board_id uuid not null references public.boards(id) on delete cascade,
  pin_id uuid not null references public.pins(id) on delete cascade,
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (board_id, pin_id));

create table if not exists public.likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  pin_id uuid not null references public.pins(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (user_id, pin_id));

create table if not exists public.saves (
  user_id uuid not null references public.profiles(id) on delete cascade,
  pin_id uuid not null references public.pins(id) on delete cascade,
  board_id uuid references public.boards(id) on delete set null,
  created_at timestamptz not null default now(), primary key (user_id, pin_id));

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  pin_id uuid not null references public.pins(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now());

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id), check (follower_id <> following_id));

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete cascade,
  type text not null, pin_id uuid references public.pins(id) on delete cascade,
  message text not null, is_read boolean not null default false,
  created_at timestamptz not null default now());

create table if not exists public.affiliate_clicks (
  id uuid primary key default gen_random_uuid(),
  pin_id uuid not null references public.pins(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now());

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  pin_id uuid not null references public.pins(id) on delete cascade,
  goal text not null default 'views', budget_pkr numeric not null check (budget_pkr >= 0),
  audience text, duration_days int not null default 7,
  status text not null default 'pending_payment',
  created_at timestamptz not null default now());

-- ---------- Indexes ----------
create index if not exists pins_feed_idx on public.pins (is_public, created_at desc);
create index if not exists pins_category_idx on public.pins (category, created_at desc);
create index if not exists pins_author_idx on public.pins (author_id, created_at desc);
create index if not exists pins_tags_idx on public.pins using gin (tags);
create index if not exists comments_pin_idx on public.comments (pin_id, created_at);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists follows_following_idx on public.follows (following_id);

-- ---------- Categories (the 16 Anasify worlds) ----------
insert into public.categories (slug,name,sort) values
('nature','Nature',1),('fashion','Fashion',2),('travel','Travel',3),('food','Food',4),
('technology','Technology',5),('animals','Animals',6),('art','Art',7),('lifestyle','Lifestyle',8),
('home-decor','Home Decor',9),('diy-crafts','DIY & Crafts',10),('beauty','Beauty',11),('fitness','Fitness',12),
('cars','Cars',13),('architecture','Architecture',14),('wedding','Wedding',15),('photography','Photography',16)
on conflict (slug) do update set name=excluded.name, sort=excluded.sort;

-- ---------- Auto-create a profile on signup ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
declare base text; final text; n int := 0;
begin
  base := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username',
          split_part(new.email,'@',1), 'user'), '[^a-z0-9_]', '', 'g'));
  if char_length(base) < 3 then base := 'user' || substr(new.id::text,1,6); end if;
  base := substr(base,1,24); final := base;
  while exists (select 1 from public.profiles where username=final) loop
    n := n+1; final := base || n::text;
  end loop;
  insert into public.profiles (id, username, display_name, avatar_url, bio)
  values (new.id, final,
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name', final),
    new.raw_user_meta_data->>'avatar_url', 'Discover. Create. Inspire.')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Users cannot give themselves Premium / Sponsored ----------
create or replace function public.guard_profile() returns trigger
language plpgsql as $$ begin
  if auth.uid() is not null then new.is_premium := old.is_premium; end if; return new; end $$;
drop trigger if exists guard_profile_t on public.profiles;
create trigger guard_profile_t before update on public.profiles
  for each row execute function public.guard_profile();

create or replace function public.guard_pin() returns trigger
language plpgsql as $$ begin
  if auth.uid() is not null then
    if tg_op='INSERT' then new.is_sponsored := false; else new.is_sponsored := old.is_sponsored; end if;
  end if; return new; end $$;
drop trigger if exists guard_pin_t on public.pins;
create trigger guard_pin_t before insert or update on public.pins
  for each row execute function public.guard_pin();

-- ---------- Notifications (created only by the database) ----------
create or replace function public.notify_pin() returns trigger
language plpgsql security definer set search_path=public as $$
declare owner uuid; actor uuid; kind text; msg text;
begin
  select author_id into owner from public.pins where id=new.pin_id;
  if tg_table_name='likes' then actor:=new.user_id; kind:='like'; msg:='liked your pin';
  elsif tg_table_name='saves' then actor:=new.user_id; kind:='save'; msg:='saved your pin';
  else actor:=new.author_id; kind:='comment'; msg:='commented on your pin'; end if;
  if owner is not null and owner <> actor then
    insert into public.notifications(user_id,actor_id,type,pin_id,message)
    values (owner,actor,kind,new.pin_id,msg);
  end if; return new; end $$;
drop trigger if exists notify_like on public.likes;
create trigger notify_like after insert on public.likes for each row execute function public.notify_pin();
drop trigger if exists notify_save on public.saves;
create trigger notify_save after insert on public.saves for each row execute function public.notify_pin();
drop trigger if exists notify_comment on public.comments;
create trigger notify_comment after insert on public.comments for each row execute function public.notify_pin();

create or replace function public.notify_follow() returns trigger
language plpgsql security definer set search_path=public as $$ begin
  insert into public.notifications(user_id,actor_id,type,message)
  values (new.following_id,new.follower_id,'follow','started following you');
  return new; end $$;
drop trigger if exists notify_follow_t on public.follows;
create trigger notify_follow_t after insert on public.follows for each row execute function public.notify_follow();

-- ============================================================
-- ROW LEVEL SECURITY
-- Public can READ public content. A user can only create,
-- change or delete THEIR OWN rows. Private = owner only.
-- ============================================================
alter table public.categories enable row level security;
alter table public.profiles enable row level security;
alter table public.boards enable row level security;
alter table public.pins enable row level security;
alter table public.board_pins enable row level security;
alter table public.likes enable row level security;
alter table public.saves enable row level security;
alter table public.comments enable row level security;
alter table public.follows enable row level security;
alter table public.notifications enable row level security;
alter table public.affiliate_clicks enable row level security;
alter table public.campaigns enable row level security;

drop policy if exists "categories read" on public.categories;
create policy "categories read" on public.categories for select using (true);

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (true);
drop policy if exists "profiles own update" on public.profiles;
create policy "profiles own update" on public.profiles for update
  using (auth.uid()=id) with check (auth.uid()=id);

drop policy if exists "pins read" on public.pins;
create policy "pins read" on public.pins for select using (is_public or auth.uid()=author_id);
drop policy if exists "pins own insert" on public.pins;
create policy "pins own insert" on public.pins for insert with check (auth.uid()=author_id);
drop policy if exists "pins own update" on public.pins;
create policy "pins own update" on public.pins for update using (auth.uid()=author_id) with check (auth.uid()=author_id);
drop policy if exists "pins own delete" on public.pins;
create policy "pins own delete" on public.pins for delete using (auth.uid()=author_id);

drop policy if exists "boards read" on public.boards;
create policy "boards read" on public.boards for select using (is_public or auth.uid()=owner_id);
drop policy if exists "boards own write" on public.boards;
create policy "boards own write" on public.boards for all
  using (auth.uid()=owner_id) with check (auth.uid()=owner_id);

drop policy if exists "board_pins read" on public.board_pins;
create policy "board_pins read" on public.board_pins for select using (
  exists (select 1 from public.boards b where b.id=board_id and (b.is_public or b.owner_id=auth.uid())));
drop policy if exists "board_pins owner write" on public.board_pins;
create policy "board_pins owner write" on public.board_pins for all using (
  exists (select 1 from public.boards b where b.id=board_id and b.owner_id=auth.uid()))
  with check (exists (select 1 from public.boards b where b.id=board_id and b.owner_id=auth.uid()));

drop policy if exists "likes read" on public.likes;
create policy "likes read" on public.likes for select using (true);
drop policy if exists "likes own write" on public.likes;
create policy "likes own write" on public.likes for all using (auth.uid()=user_id) with check (auth.uid()=user_id);

drop policy if exists "saves read" on public.saves;
create policy "saves read" on public.saves for select using (true);
drop policy if exists "saves own write" on public.saves;
create policy "saves own write" on public.saves for all using (auth.uid()=user_id) with check (auth.uid()=user_id);

drop policy if exists "comments read" on public.comments;
create policy "comments read" on public.comments for select using (
  exists (select 1 from public.pins p where p.id=pin_id and (p.is_public or p.author_id=auth.uid())));
drop policy if exists "comments own insert" on public.comments;
create policy "comments own insert" on public.comments for insert with check (auth.uid()=author_id);
drop policy if exists "comments own delete" on public.comments;
create policy "comments own delete" on public.comments for delete using (auth.uid()=author_id);

drop policy if exists "follows read" on public.follows;
create policy "follows read" on public.follows for select using (true);
drop policy if exists "follows own write" on public.follows;
create policy "follows own write" on public.follows for all
  using (auth.uid()=follower_id) with check (auth.uid()=follower_id);

-- No insert policy: only database triggers create notifications.
drop policy if exists "notifications own read" on public.notifications;
create policy "notifications own read" on public.notifications for select using (auth.uid()=user_id);
drop policy if exists "notifications own update" on public.notifications;
create policy "notifications own update" on public.notifications for update
  using (auth.uid()=user_id) with check (auth.uid()=user_id);

drop policy if exists "clicks insert" on public.affiliate_clicks;
create policy "clicks insert" on public.affiliate_clicks for insert
  with check (user_id is null or auth.uid()=user_id);
drop policy if exists "clicks pin owner read" on public.affiliate_clicks;
create policy "clicks pin owner read" on public.affiliate_clicks for select using (
  exists (select 1 from public.pins p where p.id=pin_id and p.author_id=auth.uid()));

drop policy if exists "campaigns own" on public.campaigns;
create policy "campaigns own" on public.campaigns for all
  using (auth.uid()=owner_id) with check (auth.uid()=owner_id);

-- ---------- Image storage: public read, owner-folder write ----------
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
 ('pins','pins',true,10485760,array['image/jpeg','image/png','image/webp','image/gif','image/avif']),
 ('avatars','avatars',true,5242880,array['image/jpeg','image/png','image/webp','image/gif','image/avif'])
on conflict (id) do update set public=true;

drop policy if exists "anasify images public read" on storage.objects;
create policy "anasify images public read" on storage.objects for select
  using (bucket_id in ('pins','avatars'));
drop policy if exists "anasify images owner insert" on storage.objects;
create policy "anasify images owner insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('pins','avatars') and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "anasify images owner update" on storage.objects;
create policy "anasify images owner update" on storage.objects for update to authenticated
  using (bucket_id in ('pins','avatars') and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "anasify images owner delete" on storage.objects;
create policy "anasify images owner delete" on storage.objects for delete to authenticated
  using (bucket_id in ('pins','avatars') and (storage.foldername(name))[1]=auth.uid()::text);

-- Done. Check Table Editor: you should see 12 tables and 16 categories.


-- ============================================================
-- AUDIT UPDATE 22 Dec 2026 (same as migration-2026-12-22.sql)
-- Fresh installs: running this whole file applies everything.
-- Existing installs: run ONLY supabase/migration-2026-12-22.sql.
-- ============================================================
-- ============================================================
-- ANASIFY — security & features migration, 22 Dec 2026
-- RUN THIS FIRST, before uploading the new website code to GitHub.
-- (New code writes pins.image_bucket and uses the pins-private
--  bucket; without this migration pin creation will fail.)
--
-- HOW: Supabase Dashboard > SQL Editor > New query > paste ALL
-- of this file > Run. Expect "Success. No rows returned".
--
-- SAFE: non-destructive. No table, user, pin, board or record is
-- deleted. Safe to run again. What it does:
--  1. Adds pins.image_bucket + a PRIVATE storage bucket
--     (pins-private) so private pin images are no longer public
--     by URL; the app serves them with short-lived signed URLs.
--  2. Folds in the table GRANTs (fix-permissions.sql) and then
--     tightens them with column-level privileges, so users can
--     never set is_premium / is_business / is_sponsored or a
--     campaign status (e.g. "paid") themselves.
--  3. Rewrites RLS policies: saves are owner-only, likes only
--     visible on public pins, comments only on pins you may see
--     (replies must belong to the same pin), board_pins cannot
--     pull in someone else's private pin, affiliate clicks only
--     on public pins, notifications recipient-only and only
--     is_read can be changed.
--  4. Hardens trigger functions (fixed search_path, execute
--     revoked from API roles), guards reserved usernames,
--     campaign ownership/status, https-only links.
--  5. Adds support_messages (Contact page), extra indexes,
--     storage file-size / mime limits.
--
-- NOTE on old private pins: images uploaded before this fix sit
-- in the PUBLIC pins bucket. This migration cannot move storage
-- files. The new website shows the owner a warning on such a pin
-- with a one-tap "Move image to private storage" button. To list
-- them:  select id,title,image_path from public.pins
--        where not is_public and image_bucket='pins';
-- ============================================================
create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------- 1. New column / table (additive only) ----------
alter table public.pins add column if not exists image_bucket text not null default 'pins';
do $$ begin
  alter table public.pins add constraint pins_image_bucket_chk
    check (image_bucket in ('pins','pins-private'));
exception when duplicate_object then null; end $$;

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  email text not null check (char_length(email) between 3 and 200),
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now());
alter table public.support_messages enable row level security;
-- Anyone may send a message; nobody can read them through the API.
-- The owner reads them in Supabase Dashboard > Table Editor.
drop policy if exists "support insert" on public.support_messages;
create policy "support insert" on public.support_messages for insert
  with check (user_id is null or auth.uid()=user_id);

-- ---------- 2. Extra indexes ----------
create index if not exists likes_pin_idx on public.likes (pin_id);
create index if not exists saves_user_idx on public.saves (user_id, created_at desc);
create index if not exists comments_parent_idx on public.comments (parent_id);
create index if not exists board_pins_pin_idx on public.board_pins (pin_id);
create index if not exists campaigns_owner_idx on public.campaigns (owner_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (user_id) where not is_read;
create index if not exists pins_title_trgm_idx on public.pins using gin (title gin_trgm_ops);
create index if not exists pins_desc_trgm_idx on public.pins using gin (description gin_trgm_ops);

-- ---------- 3. Value constraints (NOT VALID: old rows are never
-- rejected, new/updated rows must comply) ----------
do $$ begin
  alter table public.pins add constraint pins_affiliate_https_chk
    check (affiliate_url is null or affiliate_url like 'https://%') not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.pins add constraint pins_desc_len_chk
    check (description is null or char_length(description) <= 2000) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.pins add constraint pins_tags_chk
    check (cardinality(tags) <= 20) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_website_https_chk
    check (website is null or website like 'https://%') not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.campaigns add constraint campaigns_sane_chk
    check (goal in ('views','saves','clicks') and duration_days between 1 and 90
           and budget_pkr between 0 and 10000000) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.notifications add constraint notifications_type_chk
    check (type in ('like','save','comment','follow')) not valid;
exception when duplicate_object then null; end $$;

-- ---------- 4. Guard triggers (hardened) ----------
create or replace function public.guard_profile() returns trigger
language plpgsql set search_path=public as $$ begin
  if auth.uid() is not null then
    new.is_premium := old.is_premium;      -- only the owner (dashboard) grants Premium
    new.is_business := old.is_business;
    new.username := old.username;          -- usernames are permanent profile URLs
    new.id := old.id; new.created_at := old.created_at;
  end if; return new; end $$;
drop trigger if exists guard_profile_t on public.profiles;
create trigger guard_profile_t before update on public.profiles
  for each row execute function public.guard_profile();

create or replace function public.guard_username() returns trigger
language plpgsql set search_path=public as $$ begin
  if new.username in ('login','signup','explore','search','create','boards','premium',
      'business','monetization','notifications','settings','about','privacy','terms',
      'help','contact','auth','forgot-password','pin','admin','anasify','support','api') then
    raise exception 'username % is reserved', new.username;
  end if; return new; end $$;
drop trigger if exists guard_username_t on public.profiles;
create trigger guard_username_t before insert on public.profiles
  for each row execute function public.guard_username();

create or replace function public.guard_pin() returns trigger
language plpgsql set search_path=public as $$ begin
  if auth.uid() is not null then
    if tg_op='INSERT' then new.is_sponsored := false;
    else new.is_sponsored := old.is_sponsored; new.author_id := old.author_id;
         new.created_at := old.created_at; end if;
  end if; return new; end $$;
drop trigger if exists guard_pin_t on public.pins;
create trigger guard_pin_t before insert or update on public.pins
  for each row execute function public.guard_pin();

-- Campaigns: a user can never mark their own campaign paid/active.
create or replace function public.guard_campaign() returns trigger
language plpgsql set search_path=public as $$ begin
  if auth.uid() is not null then
    if tg_op='INSERT' then new.status := 'pending_payment';
    else new.status := old.status; new.owner_id := old.owner_id;
         new.pin_id := old.pin_id; new.created_at := old.created_at; end if;
  end if; return new; end $$;
drop trigger if exists guard_campaign_t on public.campaigns;
create trigger guard_campaign_t before insert or update on public.campaigns
  for each row execute function public.guard_campaign();

-- Notification content is immutable; only is_read may change.
create or replace function public.guard_notification() returns trigger
language plpgsql set search_path=public as $$ begin
  if auth.uid() is not null then
    new.user_id:=old.user_id; new.actor_id:=old.actor_id; new.type:=old.type;
    new.pin_id:=old.pin_id; new.message:=old.message; new.created_at:=old.created_at;
  end if; return new; end $$;
drop trigger if exists guard_notification_t on public.notifications;
create trigger guard_notification_t before update on public.notifications
  for each row execute function public.guard_notification();

-- Trigger-only functions must not be callable through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.notify_pin() from public, anon, authenticated;
revoke execute on function public.notify_follow() from public, anon, authenticated;
revoke execute on function public.guard_profile() from public, anon, authenticated;
revoke execute on function public.guard_pin() from public, anon, authenticated;
revoke execute on function public.guard_campaign() from public, anon, authenticated;
revoke execute on function public.guard_notification() from public, anon, authenticated;
revoke execute on function public.guard_username() from public, anon, authenticated;

-- Signup trigger: never hand out a reserved username.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
declare base text; final text; n int := 0;
begin
  base := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username',
          split_part(new.email,'@',1), 'user'), '[^a-z0-9_]', '', 'g'));
  if char_length(base) < 3 then base := 'user' || substr(new.id::text,1,6); end if;
  base := substr(base,1,24); final := base;
  while exists (select 1 from public.profiles where username=final)
     or final in ('login','signup','explore','search','create','boards','premium',
      'business','monetization','notifications','settings','about','privacy','terms',
      'help','contact','auth','forgot-password','pin','admin','anasify','support','api') loop
    n := n+1; final := base || n::text;
  end loop;
  insert into public.profiles (id, username, display_name, avatar_url, bio)
  values (new.id, final,
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name', final),
    new.raw_user_meta_data->>'avatar_url', 'Discover. Create. Inspire.')
  on conflict (id) do nothing;
  return new;
end $$;

-- ---------- 5. RLS policies (rewritten, least privilege) ----------
alter table public.categories enable row level security;
alter table public.profiles enable row level security;
alter table public.boards enable row level security;
alter table public.pins enable row level security;
alter table public.board_pins enable row level security;
alter table public.likes enable row level security;
alter table public.saves enable row level security;
alter table public.comments enable row level security;
alter table public.follows enable row level security;
alter table public.notifications enable row level security;
alter table public.affiliate_clicks enable row level security;
alter table public.campaigns enable row level security;

drop policy if exists "categories read" on public.categories;
create policy "categories read" on public.categories for select using (true);

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (true);
drop policy if exists "profiles own update" on public.profiles;
create policy "profiles own update" on public.profiles for update
  using (auth.uid()=id) with check (auth.uid()=id);
-- No insert/delete policy: profiles are created by the signup
-- trigger and removed only with the auth account.

drop policy if exists "pins read" on public.pins;
create policy "pins read" on public.pins for select using (is_public or auth.uid()=author_id);
drop policy if exists "pins own insert" on public.pins;
create policy "pins own insert" on public.pins for insert with check (auth.uid()=author_id);
drop policy if exists "pins own update" on public.pins;
create policy "pins own update" on public.pins for update
  using (auth.uid()=author_id) with check (auth.uid()=author_id);
drop policy if exists "pins own delete" on public.pins;
create policy "pins own delete" on public.pins for delete using (auth.uid()=author_id);

drop policy if exists "boards read" on public.boards;
create policy "boards read" on public.boards for select using (is_public or auth.uid()=owner_id);
drop policy if exists "boards own write" on public.boards;
create policy "boards own write" on public.boards for all
  using (auth.uid()=owner_id) with check (auth.uid()=owner_id);

-- Board contents: visible with the board, but a pin row is only
-- exposed if the pin itself is public or yours; you can only add
-- public pins (or your own) to your own board, as yourself.
drop policy if exists "board_pins read" on public.board_pins;
create policy "board_pins read" on public.board_pins for select using (
  exists (select 1 from public.boards b where b.id=board_id and (b.is_public or b.owner_id=auth.uid()))
  and exists (select 1 from public.pins p where p.id=pin_id and (p.is_public or p.author_id=auth.uid())));
drop policy if exists "board_pins owner write" on public.board_pins;
create policy "board_pins owner write" on public.board_pins for all using (
  exists (select 1 from public.boards b where b.id=board_id and b.owner_id=auth.uid()))
  with check (
  exists (select 1 from public.boards b where b.id=board_id and b.owner_id=auth.uid())
  and exists (select 1 from public.pins p where p.id=pin_id and (p.is_public or p.author_id=auth.uid()))
  and (added_by is null or added_by=auth.uid()));

-- Likes are public only on public pins; your own likes always visible to you.
drop policy if exists "likes read" on public.likes;
create policy "likes read" on public.likes for select using (
  auth.uid()=user_id
  or exists (select 1 from public.pins p where p.id=pin_id and p.is_public));
drop policy if exists "likes own write" on public.likes;
create policy "likes own write" on public.likes for all
  using (auth.uid()=user_id)
  with check (auth.uid()=user_id
    and exists (select 1 from public.pins p where p.id=pin_id and (p.is_public or p.author_id=auth.uid())));

-- Saves are private: only the saver can see or change them.
drop policy if exists "saves read" on public.saves;
create policy "saves read" on public.saves for select using (auth.uid()=user_id);
drop policy if exists "saves own write" on public.saves;
create policy "saves own write" on public.saves for all
  using (auth.uid()=user_id)
  with check (auth.uid()=user_id
    and exists (select 1 from public.pins p where p.id=pin_id and (p.is_public or p.author_id=auth.uid()))
    and (board_id is null or exists (select 1 from public.boards b
           where b.id=board_id and b.owner_id=auth.uid())));

-- Comments: read/write only on pins you may see; a reply's parent
-- must be a comment on the same pin. Authors can edit/delete own.
drop policy if exists "comments read" on public.comments;
create policy "comments read" on public.comments for select using (
  exists (select 1 from public.pins p where p.id=pin_id and (p.is_public or p.author_id=auth.uid())));
drop policy if exists "comments own insert" on public.comments;
create policy "comments own insert" on public.comments for insert with check (
  auth.uid()=author_id
  and exists (select 1 from public.pins p where p.id=pin_id and (p.is_public or p.author_id=auth.uid()))
  and (parent_id is null or exists (select 1 from public.comments c
         where c.id=parent_id and c.pin_id=comments.pin_id)));
drop policy if exists "comments own update" on public.comments;
create policy "comments own update" on public.comments for update
  using (auth.uid()=author_id) with check (auth.uid()=author_id);
drop policy if exists "comments own delete" on public.comments;
create policy "comments own delete" on public.comments for delete using (auth.uid()=author_id);

drop policy if exists "follows read" on public.follows;
create policy "follows read" on public.follows for select using (true);
drop policy if exists "follows own write" on public.follows;
create policy "follows own write" on public.follows for all
  using (auth.uid()=follower_id) with check (auth.uid()=follower_id);

-- Notifications: recipient only. No insert policy (triggers only).
drop policy if exists "notifications own read" on public.notifications;
create policy "notifications own read" on public.notifications for select using (auth.uid()=user_id);
drop policy if exists "notifications own update" on public.notifications;
create policy "notifications own update" on public.notifications for update
  using (auth.uid()=user_id) with check (auth.uid()=user_id);
drop policy if exists "notifications own delete" on public.notifications;
create policy "notifications own delete" on public.notifications for delete using (auth.uid()=user_id);

-- Affiliate clicks: only on public pins, never spoofed as another user.
drop policy if exists "clicks insert" on public.affiliate_clicks;
create policy "clicks insert" on public.affiliate_clicks for insert with check (
  (user_id is null or auth.uid()=user_id)
  and exists (select 1 from public.pins p where p.id=pin_id and p.is_public));
drop policy if exists "clicks pin owner read" on public.affiliate_clicks;
create policy "clicks pin owner read" on public.affiliate_clicks for select using (
  exists (select 1 from public.pins p where p.id=pin_id and p.author_id=auth.uid()));

-- Campaigns: owner only, and only for your own public pins.
drop policy if exists "campaigns own" on public.campaigns;
create policy "campaigns own" on public.campaigns for all
  using (auth.uid()=owner_id)
  with check (auth.uid()=owner_id
    and exists (select 1 from public.pins p
                where p.id=pin_id and p.author_id=auth.uid() and p.is_public));

-- ---------- 6. Grants (folded fix-permissions + column tightening) ----------
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.profiles, public.pins, public.boards,
  public.board_pins, public.likes, public.saves, public.comments, public.follows
  to anon, authenticated;
grant select on public.campaigns, public.notifications, public.affiliate_clicks to authenticated;
grant insert on public.affiliate_clicks, public.support_messages to anon, authenticated;
grant insert, update, delete on public.boards, public.board_pins, public.likes,
  public.saves, public.comments, public.follows to authenticated;
grant delete on public.pins, public.campaigns, public.notifications to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- Column-level: protected fields are simply not writable by users.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name, bio, avatar_url, cover_url, website)
  on public.profiles to authenticated;

revoke insert, update on public.pins from anon, authenticated;
grant insert (author_id, title, description, image_url, image_path, image_bucket,
  category, tags, is_public, affiliate_url, affiliate_price, affiliate_merchant)
  on public.pins to authenticated;
grant update (title, description, image_url, image_path, image_bucket,
  category, tags, is_public, affiliate_url, affiliate_price, affiliate_merchant)
  on public.pins to authenticated;

revoke insert, update on public.campaigns from anon, authenticated;
grant insert (owner_id, pin_id, goal, budget_pkr, audience, duration_days)
  on public.campaigns to authenticated;
grant update (goal, budget_pkr, audience, duration_days)
  on public.campaigns to authenticated;

revoke insert, update on public.notifications from anon, authenticated;
grant update (is_read) on public.notifications to authenticated;

revoke insert, update, delete on public.support_messages from anon, authenticated;
grant insert (user_id, name, email, message) on public.support_messages to anon, authenticated;

revoke insert, update, delete on public.categories from anon, authenticated;
revoke update, delete on public.affiliate_clicks from anon, authenticated;

-- ---------- 7. Storage: public vs private buckets ----------
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
 ('pins','pins',true,10485760,array['image/jpeg','image/png','image/webp','image/gif','image/avif']),
 ('avatars','avatars',true,5242880,array['image/jpeg','image/png','image/webp','image/gif','image/avif']),
 ('pins-private','pins-private',false,10485760,array['image/jpeg','image/png','image/webp','image/gif','image/avif'])
on conflict (id) do update set public=excluded.public,
  file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;

-- Public buckets: anyone reads; only the owner folder writes.
-- UPDATE now has a WITH CHECK so a file cannot be moved into
-- someone else's folder or another bucket.
drop policy if exists "anasify images public read" on storage.objects;
create policy "anasify images public read" on storage.objects for select
  using (bucket_id in ('pins','avatars'));
drop policy if exists "anasify images owner insert" on storage.objects;
create policy "anasify images owner insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('pins','avatars') and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "anasify images owner update" on storage.objects;
create policy "anasify images owner update" on storage.objects for update to authenticated
  using (bucket_id in ('pins','avatars') and (storage.foldername(name))[1]=auth.uid()::text)
  with check (bucket_id in ('pins','avatars') and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "anasify images owner delete" on storage.objects;
create policy "anasify images owner delete" on storage.objects for delete to authenticated
  using (bucket_id in ('pins','avatars') and (storage.foldername(name))[1]=auth.uid()::text);

-- Private bucket: owner folder only, for every operation.
-- Signed URLs are issued by the app only to the logged-in owner.
drop policy if exists "anasify private owner read" on storage.objects;
create policy "anasify private owner read" on storage.objects for select to authenticated
  using (bucket_id='pins-private' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "anasify private owner insert" on storage.objects;
create policy "anasify private owner insert" on storage.objects for insert to authenticated
  with check (bucket_id='pins-private' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "anasify private owner update" on storage.objects;
create policy "anasify private owner update" on storage.objects for update to authenticated
  using (bucket_id='pins-private' and (storage.foldername(name))[1]=auth.uid()::text)
  with check (bucket_id='pins-private' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "anasify private owner delete" on storage.objects;
create policy "anasify private owner delete" on storage.objects for delete to authenticated
  using (bucket_id='pins-private' and (storage.foldername(name))[1]=auth.uid()::text);

-- Done. Next: upload the new website code to GitHub; Vercel redeploys.
