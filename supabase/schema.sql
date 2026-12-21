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
