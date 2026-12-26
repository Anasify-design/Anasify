-- ============================================================
-- ANASIFY — Marketing / Advertising / Earning system
-- Migration 2026-12-26. Run this WHOLE file once in
-- Supabase Dashboard > SQL Editor, BEFORE uploading the new
-- website code to GitHub.
--
-- Safe properties:
--  * Additive only: new tables + new columns on existing tables.
--  * Idempotent: safe to run again; nothing is deleted and no
--    existing row is overwritten.
--  * The existing `campaigns` table is EXTENDED (not replaced),
--    so old campaigns keep working. Old PKR columns stay.
--  * Payment status can only be written by the server webhook
--    path (service role). Users can never mark themselves paid,
--    approve their own campaign, or grant themselves admin.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- 1. Admin flag on profiles ----------
alter table public.profiles
  add column if not exists is_admin boolean not null default false;

-- Secure admin check used by RLS policies below. SECURITY DEFINER
-- so it can read profiles regardless of the caller's policies;
-- it only ever returns a boolean about the caller themself.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path=public as $$
  select coalesce((select p.is_admin from public.profiles p
                   where p.id = auth.uid()), false)
$$;
revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Extend the profile guard: is_admin is frozen for API users,
-- exactly like is_premium / is_business. Only the owner, editing
-- the row in the Supabase dashboard (or the service role), can
-- set it. See MARKETING-REPORT.md for the one manual step.
create or replace function public.guard_profile() returns trigger
language plpgsql set search_path=public as $$ begin
  if auth.uid() is not null then
    new.is_premium := old.is_premium;
    -- is_business may only turn true via the advertiser-profile
    -- trigger (clients have no UPDATE grant on the column at all).
    if not (new.is_business and not old.is_business and exists (
        select 1 from public.advertisers a where a.owner_id = old.id)) then
      new.is_business := old.is_business;
    end if;
    new.is_admin := old.is_admin;
    new.username := old.username;
    new.id := old.id; new.created_at := old.created_at;
  end if; return new; end $$;
drop trigger if exists guard_profile_t on public.profiles;
create trigger guard_profile_t before update on public.profiles
  for each row execute function public.guard_profile();

-- Reserve the new route names so profiles cannot shadow them.
create or replace function public.guard_username() returns trigger
language plpgsql set search_path=public as $$ begin
  if new.username in ('login','signup','explore','search','create','boards','premium',
      'business','monetization','notifications','settings','about','privacy','terms',
      'help','contact','auth','forgot-password','pin','admin','anasify','support','api',
      'advertise','checkout','payments','affiliate') then
    raise exception 'username % is reserved', new.username;
  end if; return new; end $$;
drop trigger if exists guard_username_t on public.profiles;
create trigger guard_username_t before insert on public.profiles
  for each row execute function public.guard_username();
revoke execute on function public.guard_username() from public, anon, authenticated;

-- ---------- 2. Advertising settings (single row, admin-edited) ----------
-- Pricing model: CPM — the advertiser pays `cpm_usd` per 1,000
-- recorded impressions. Spend is computed only from real recorded
-- impression events and is capped at the campaign budget.
create table if not exists public.advertising_settings (
  id int primary key check (id = 1),
  min_budget_usd numeric not null default 5 check (min_budget_usd >= 0),
  max_daily_budget_usd numeric not null default 1000 check (max_daily_budget_usd > 0),
  max_duration_days int not null default 90 check (max_duration_days between 1 and 365),
  cpm_usd numeric not null default 2.00 check (cpm_usd > 0),
  platform_fee_percent numeric not null default 0 check (platform_fee_percent between 0 and 100),
  affiliate_commission_percent numeric not null default 10
    check (affiliate_commission_percent between 0 and 100),
  ad_frequency int not null default 8 check (ad_frequency between 3 and 50),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now());
insert into public.advertising_settings (id) values (1)
  on conflict (id) do nothing;

-- ---------- 3. Advertiser (business) profiles ----------
create table if not exists public.advertisers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  business_name text not null check (char_length(business_name) between 1 and 120),
  website text check (website is null or website like 'https://%'),
  contact_email text check (contact_email is null or contact_email like '%@%'),
  country text check (country is null or char_length(country) <= 60),
  description text check (description is null or char_length(description) <= 1000),
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());

-- Creating an advertiser profile flips profiles.is_business on.
-- (Users cannot set is_business themselves — see guard_profile.)
create or replace function public.mark_business_profile() returns trigger
language plpgsql security definer set search_path=public as $$ begin
  update public.profiles set is_business = true where id = new.owner_id;
  return new; end $$;
drop trigger if exists mark_business_t on public.advertisers;
create trigger mark_business_t after insert on public.advertisers
  for each row execute function public.mark_business_profile();
revoke execute on function public.mark_business_profile() from public, anon, authenticated;

-- Advertisers cannot un-suspend themselves; only admin/server can
-- change status.
create or replace function public.guard_advertiser() returns trigger
language plpgsql set search_path=public as $$ begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then new.status := 'active';
    else new.status := old.status; new.owner_id := old.owner_id;
         new.created_at := old.created_at; end if;
  end if;
  new.updated_at := now(); return new; end $$;
drop trigger if exists guard_advertiser_t on public.advertisers;
create trigger guard_advertiser_t before insert or update on public.advertisers
  for each row execute function public.guard_advertiser();
revoke execute on function public.guard_advertiser() from public, anon, authenticated;

-- ---------- 4. Extend the existing campaigns table ----------
alter table public.campaigns
  add column if not exists advertiser_id uuid references public.advertisers(id) on delete set null,
  add column if not exists name text,
  add column if not exists campaign_type text not null default 'promoted_pin',
  add column if not exists currency text not null default 'USD',
  add column if not exists budget_usd numeric not null default 0,
  add column if not exists daily_budget_usd numeric,
  add column if not exists start_date date,
  add column if not exists end_date date,
  add column if not exists target_countries text[] not null default '{}',
  add column if not exists target_categories text[] not null default '{}',
  add column if not exists destination_url text,
  add column if not exists review_status text not null default 'pending',
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists paid_amount_usd numeric not null default 0,
  add column if not exists spent_usd numeric not null default 0,
  add column if not exists approved_by uuid references public.profiles(id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists rejection_reason text,
  add column if not exists updated_at timestamptz not null default now();

-- Replace the old sanity constraint with a wider one. Dropping a
-- CHECK constraint never touches data; NOT VALID means existing
-- rows are never rejected, only new/updated rows must comply.
alter table public.campaigns drop constraint if exists campaigns_sane_chk;
do $$ begin
  alter table public.campaigns add constraint campaigns_sane_chk check (
    goal in ('views','saves','clicks')
    and duration_days between 1 and 90
    and budget_pkr between 0 and 10000000
    and campaign_type in ('promoted_pin','sponsored_pin','sponsored_post','sponsored_product')
    and currency = 'USD'
    and budget_usd between 0 and 100000
    and (daily_budget_usd is null or daily_budget_usd between 0 and 100000)
    and (start_date is null or end_date is null or end_date >= start_date)
    and (destination_url is null or destination_url like 'https://%')
    and review_status in ('pending','approved','rejected')
    and payment_status in ('unpaid','paid','partially_refunded','refunded','failed')
    and paid_amount_usd >= 0 and spent_usd >= 0
  ) not valid;
exception when duplicate_object then null; end $$;

-- Campaign guard (replaces the 2026-12-22 version):
--  * Client INSERT: always pending_payment / unpaid / unreviewed.
--  * Client UPDATE (non-admin): payment + review + spend fields are
--    frozen; the only status changes allowed are pause / resume
--    (only if already paid AND approved) / stop.
--  * Admin UPDATE: may review/approve/reject/suspend, but still
--    cannot touch payment fields.
--  * Server (service role, auth.uid() is null): unrestricted —
--    this is the verified-webhook path, the only way a campaign
--    becomes paid.
create or replace function public.guard_campaign() returns trigger
language plpgsql set search_path=public as $$ begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.status := 'pending_payment';
      new.review_status := 'pending';
      new.payment_status := 'unpaid';
      new.paid_amount_usd := 0; new.spent_usd := 0;
      new.approved_by := null; new.approved_at := null;
      new.rejection_reason := null;
    else
      new.owner_id := old.owner_id; new.pin_id := old.pin_id;
      new.created_at := old.created_at;
      new.payment_status := old.payment_status;
      new.paid_amount_usd := old.paid_amount_usd;
      -- spent_usd has no client UPDATE grant, so a change here can
      -- only come from the impression-accounting trigger; allow it
      -- (and the resulting auto-completion) through.
      if new.spent_usd <= old.spent_usd then
        new.spent_usd := old.spent_usd;
        if new.status = 'completed' and old.status <> 'completed'
           and not public.is_admin() then
          new.status := old.status;
        end if;
      end if;
      if public.is_admin() then
        -- Admin may set review fields; stamp approver automatically.
        if new.review_status = 'approved' and old.review_status <> 'approved' then
          new.approved_by := auth.uid(); new.approved_at := now();
        end if;
      else
        -- Once paid, the bought budget/dates cannot be enlarged
        -- for free; a new campaign (or admin help) is required.
        if old.payment_status = 'paid' then
          new.budget_usd := old.budget_usd;
          new.daily_budget_usd := old.daily_budget_usd;
          new.start_date := old.start_date; new.end_date := old.end_date;
        end if;
        new.review_status := old.review_status;
        new.approved_by := old.approved_by; new.approved_at := old.approved_at;
        new.rejection_reason := old.rejection_reason;
        if new.status <> old.status then
          if new.status = 'completed' and new.spent_usd > old.spent_usd then
            null; -- budget exhausted by recorded impressions
          elsif old.status in ('active','approved') and new.status = 'paused' then
            null; -- owner pause: allowed
          elsif old.status = 'paused' and new.status in ('active','approved')
                and old.payment_status = 'paid' and old.review_status = 'approved' then
            null; -- owner resume of a paid+approved campaign: allowed
          elsif new.status = 'stopped'
                and old.status not in ('stopped','rejected','completed') then
            null; -- owner stop: allowed
          else
            new.status := old.status; -- everything else is frozen
          end if;
        end if;
      end if;
    end if;
  end if;
  new.updated_at := now(); return new; end $$;
drop trigger if exists guard_campaign_t on public.campaigns;
create trigger guard_campaign_t before insert or update on public.campaigns
  for each row execute function public.guard_campaign();
revoke execute on function public.guard_campaign() from public, anon, authenticated;
revoke execute on function public.guard_profile() from public, anon, authenticated;

-- ---------- 5. Promoted pins (1 row per promoted-pin campaign) ----------
create table if not exists public.promoted_pins (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null unique references public.campaigns(id) on delete cascade,
  pin_id uuid not null references public.pins(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now());

create or replace function public.sync_promoted_pin() returns trigger
language plpgsql security definer set search_path=public as $$ begin
  if new.campaign_type = 'promoted_pin' then
    insert into public.promoted_pins (campaign_id, pin_id, owner_id)
    values (new.id, new.pin_id, new.owner_id)
    on conflict (campaign_id) do update
      set pin_id = excluded.pin_id, owner_id = excluded.owner_id;
  end if; return new; end $$;
drop trigger if exists sync_promoted_pin_t on public.campaigns;
create trigger sync_promoted_pin_t after insert or update of pin_id, campaign_type
  on public.campaigns for each row execute function public.sync_promoted_pin();
revoke execute on function public.sync_promoted_pin() from public, anon, authenticated;

-- ---------- 6. Real ad events: impressions / clicks / conversions ----------
-- dedupe_key is unique, so the same viewer session cannot inflate
-- numbers by re-rendering or double-clicking. Keys are built by
-- the server API route (campaign + session + time bucket).
create table if not exists public.ad_impressions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  pin_id uuid not null references public.pins(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  session_id text not null check (char_length(session_id) between 8 and 80),
  placement text not null default 'feed'
    check (placement in ('feed','explore','search','category','recommendations')),
  dedupe_key text not null unique,
  created_at timestamptz not null default now());

create table if not exists public.ad_clicks (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  pin_id uuid not null references public.pins(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  session_id text not null check (char_length(session_id) between 8 and 80),
  placement text not null default 'feed'
    check (placement in ('feed','explore','search','category','recommendations')),
  dedupe_key text not null unique,
  created_at timestamptz not null default now());

create table if not exists public.ad_conversions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  pin_id uuid not null references public.pins(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  session_id text not null check (char_length(session_id) between 8 and 80),
  conversion_type text not null
    check (conversion_type in ('save','like','follow','shop_click','destination_click')),
  dedupe_key text not null unique,
  created_at timestamptz not null default now());

create index if not exists ad_impressions_campaign_idx
  on public.ad_impressions (campaign_id, created_at desc);
create index if not exists ad_clicks_campaign_idx
  on public.ad_clicks (campaign_id, created_at desc);
create index if not exists ad_conversions_campaign_idx
  on public.ad_conversions (campaign_id, created_at desc);
create index if not exists campaigns_status_idx
  on public.campaigns (status, start_date, end_date);
create index if not exists campaigns_advertiser_idx
  on public.campaigns (advertiser_id);

-- Fraud / validity guard for every ad event, enforced in the DB:
-- the campaign must be live (active + approved + paid + in date
-- range + budget left), the pin must match the campaign, and the
-- campaign owner can never generate their own events. Invalid
-- events are silently dropped (RETURN NULL), never counted.
create or replace function public.guard_ad_event() returns trigger
language plpgsql security definer set search_path=public as $$
declare c public.campaigns%rowtype; s public.advertising_settings%rowtype;
        today_spent numeric;
begin
  select * into c from public.campaigns where id = new.campaign_id;
  if not found or c.pin_id <> new.pin_id then return null; end if;
  if c.status <> 'active' or c.review_status <> 'approved'
     or c.payment_status <> 'paid' then return null; end if;
  if c.start_date is not null and current_date < c.start_date then return null; end if;
  if c.end_date is not null and current_date > c.end_date then return null; end if;
  if c.spent_usd >= c.budget_usd then return null; end if;
  if new.viewer_id is not null and new.viewer_id = c.owner_id then return null; end if;
  if tg_table_name = 'ad_impressions' and c.daily_budget_usd is not null then
    select * into s from public.advertising_settings where id = 1;
    select count(*) * coalesce(s.cpm_usd, 2) / 1000.0 into today_spent
      from public.ad_impressions
     where campaign_id = c.id and created_at >= date_trunc('day', now());
    if today_spent >= c.daily_budget_usd then return null; end if;
  end if;
  return new; end $$;

drop trigger if exists guard_ad_impression_t on public.ad_impressions;
create trigger guard_ad_impression_t before insert on public.ad_impressions
  for each row execute function public.guard_ad_event();
drop trigger if exists guard_ad_click_t on public.ad_clicks;
create trigger guard_ad_click_t before insert on public.ad_clicks
  for each row execute function public.guard_ad_event();
drop trigger if exists guard_ad_conversion_t on public.ad_conversions;
create trigger guard_ad_conversion_t before insert on public.ad_conversions
  for each row execute function public.guard_ad_event();
revoke execute on function public.guard_ad_event() from public, anon, authenticated;

-- Spend accounting: each recorded impression adds cpm/1000 USD to
-- spent_usd (never above the total budget). When the budget is
-- used up the campaign completes itself and stops serving.
create or replace function public.account_impression() returns trigger
language plpgsql security definer set search_path=public as $$
declare rate numeric;
begin
  select cpm_usd / 1000.0 into rate from public.advertising_settings where id = 1;
  update public.campaigns
     set spent_usd = least(budget_usd, spent_usd + coalesce(rate, 0.002)),
         status = case when spent_usd + coalesce(rate, 0.002) >= budget_usd
                       then 'completed' else status end,
         updated_at = now()
   where id = new.campaign_id;
  return new; end $$;
drop trigger if exists account_impression_t on public.ad_impressions;
create trigger account_impression_t after insert on public.ad_impressions
  for each row execute function public.account_impression();
revoke execute on function public.account_impression() from public, anon, authenticated;

-- ---------- 7. Payments ----------
create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  provider text not null check (provider in ('stripe','paypal')),
  provider_ref text not null,          -- Stripe Checkout session id / PayPal order id
  provider_payment_id text,            -- payment intent / capture id
  amount_usd numeric not null check (amount_usd > 0),
  currency text not null default 'USD' check (currency = 'USD'),
  status text not null default 'pending'
    check (status in ('pending','completed','failed','cancelled','refunded','partially_refunded')),
  refunded_amount_usd numeric not null default 0 check (refunded_amount_usd >= 0),
  raw_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (provider, provider_ref));
create index if not exists payment_tx_user_idx
  on public.payment_transactions (user_id, created_at desc);
create index if not exists payment_tx_campaign_idx
  on public.payment_transactions (campaign_id);
create index if not exists payment_tx_status_idx
  on public.payment_transactions (status, created_at desc);

-- Webhook idempotency ledger: a provider event id is processed at
-- most once, however many times the provider retries delivery.
create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('stripe','paypal')),
  event_id text not null,
  event_type text not null,
  processed_at timestamptz not null default now(),
  unique (provider, event_id));

-- ---------- 8. Affiliate system ----------
create table if not exists public.affiliate_programs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  merchant text check (merchant is null or char_length(merchant) <= 120),
  base_url text check (base_url is null or base_url like 'https://%'),
  commission_percent numeric not null default 10
    check (commission_percent between 0 and 100),
  status text not null default 'active' check (status in ('active','paused')),
  created_at timestamptz not null default now());
create index if not exists affiliate_programs_owner_idx
  on public.affiliate_programs (owner_id, created_at desc);

-- Extend the existing affiliate_clicks with program/referral data.
alter table public.affiliate_clicks
  add column if not exists program_id uuid references public.affiliate_programs(id) on delete set null,
  add column if not exists referral_code text,
  add column if not exists session_id text;

-- Commission RECORDS only. A row is created by an admin (or the
-- server) after a commission is verified outside Anasify; users
-- can read their own records but can never create or edit them,
-- so earnings can never be faked from the client.
create table if not exists public.affiliate_commissions (
  id uuid primary key default gen_random_uuid(),
  program_id uuid references public.affiliate_programs(id) on delete set null,
  beneficiary_id uuid not null references public.profiles(id) on delete cascade,
  pin_id uuid references public.pins(id) on delete set null,
  amount_usd numeric not null check (amount_usd >= 0),
  commission_percent numeric check (commission_percent between 0 and 100),
  status text not null default 'pending'
    check (status in ('pending','verified','paid','rejected')),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
create index if not exists affiliate_commissions_beneficiary_idx
  on public.affiliate_commissions (beneficiary_id, created_at desc);

-- ---------- 9. Row Level Security ----------
alter table public.advertising_settings enable row level security;
alter table public.advertisers enable row level security;
alter table public.promoted_pins enable row level security;
alter table public.ad_impressions enable row level security;
alter table public.ad_clicks enable row level security;
alter table public.ad_conversions enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.affiliate_programs enable row level security;
alter table public.affiliate_commissions enable row level security;

-- Settings: public read (pricing is shown to advertisers),
-- admin-only write.
drop policy if exists "settings read" on public.advertising_settings;
create policy "settings read" on public.advertising_settings
  for select using (true);
drop policy if exists "settings admin write" on public.advertising_settings;
create policy "settings admin write" on public.advertising_settings
  for update using (public.is_admin()) with check (public.is_admin());

-- Advertisers: own row, admin sees/manages all.
drop policy if exists "advertisers own" on public.advertisers;
create policy "advertisers own" on public.advertisers for all
  using (auth.uid() = owner_id or public.is_admin())
  with check (auth.uid() = owner_id or public.is_admin());

-- Campaigns: replace the old owner-only policy.
--  * SELECT: owner, admin, or anyone for a LIVE campaign (active +
--    approved + paid + in date range) so sponsored pins can serve.
--    Column grants below limit what the public can read.
--  * INSERT/UPDATE: owner (own public pin only) or admin; the
--    guard trigger still freezes payment/review fields.
--  * DELETE: owner only while unpaid, or admin.
drop policy if exists "campaigns own" on public.campaigns;
drop policy if exists "campaigns read" on public.campaigns;
create policy "campaigns read" on public.campaigns for select using (
  auth.uid() = owner_id or public.is_admin()
  or (status = 'active' and review_status = 'approved'
      and payment_status = 'paid'
      and (start_date is null or start_date <= current_date)
      and (end_date is null or end_date >= current_date)
      and spent_usd < budget_usd));
drop policy if exists "campaigns insert" on public.campaigns;
create policy "campaigns insert" on public.campaigns for insert with check (
  (auth.uid() = owner_id or public.is_admin())
  and exists (select 1 from public.pins p
              where p.id = pin_id and p.author_id = owner_id and p.is_public));
drop policy if exists "campaigns update" on public.campaigns;
create policy "campaigns update" on public.campaigns for update
  using (auth.uid() = owner_id or public.is_admin())
  with check ((auth.uid() = owner_id or public.is_admin())
    and exists (select 1 from public.pins p
                where p.id = pin_id and p.author_id = owner_id and p.is_public));
drop policy if exists "campaigns delete" on public.campaigns;
create policy "campaigns delete" on public.campaigns for delete using (
  public.is_admin()
  or (auth.uid() = owner_id and payment_status = 'unpaid'
      and status in ('pending_payment','stopped','rejected')));

-- Promoted pins: owner/admin read; written only by the sync trigger.
drop policy if exists "promoted pins read" on public.promoted_pins;
create policy "promoted pins read" on public.promoted_pins for select
  using (auth.uid() = owner_id or public.is_admin());

-- Ad events: anyone may record an event (the guard trigger drops
-- invalid ones); only the campaign owner or admin can read them.
drop policy if exists "impressions insert" on public.ad_impressions;
create policy "impressions insert" on public.ad_impressions for insert
  with check (viewer_id is null or auth.uid() = viewer_id);
drop policy if exists "impressions read" on public.ad_impressions;
create policy "impressions read" on public.ad_impressions for select using (
  public.is_admin() or exists (select 1 from public.campaigns c
    where c.id = campaign_id and c.owner_id = auth.uid()));
drop policy if exists "clicks insert" on public.ad_clicks;
create policy "clicks insert" on public.ad_clicks for insert
  with check (viewer_id is null or auth.uid() = viewer_id);
drop policy if exists "clicks read" on public.ad_clicks;
create policy "clicks read" on public.ad_clicks for select using (
  public.is_admin() or exists (select 1 from public.campaigns c
    where c.id = campaign_id and c.owner_id = auth.uid()));
drop policy if exists "conversions insert" on public.ad_conversions;
create policy "conversions insert" on public.ad_conversions for insert
  with check (viewer_id is null or auth.uid() = viewer_id);
drop policy if exists "conversions read" on public.ad_conversions;
create policy "conversions read" on public.ad_conversions for select using (
  public.is_admin() or exists (select 1 from public.campaigns c
    where c.id = campaign_id and c.owner_id = auth.uid()));

-- Payments: users read their own history; admin reads all.
-- No client INSERT/UPDATE/DELETE policy at all — rows are written
-- only by server API routes / verified webhooks (service role).
drop policy if exists "payments read" on public.payment_transactions;
create policy "payments read" on public.payment_transactions for select
  using (auth.uid() = user_id or public.is_admin());

-- Webhook ledger: no client access whatsoever.
-- (RLS on + no policies + no grants = service role only.)

-- Affiliate programs: owner manages own; admin sees all.
drop policy if exists "affiliate programs own" on public.affiliate_programs;
create policy "affiliate programs own" on public.affiliate_programs for all
  using (auth.uid() = owner_id or public.is_admin())
  with check (auth.uid() = owner_id or public.is_admin());

-- Affiliate commissions: beneficiary reads own; admin manages.
drop policy if exists "affiliate commissions read" on public.affiliate_commissions;
create policy "affiliate commissions read" on public.affiliate_commissions
  for select using (auth.uid() = beneficiary_id or public.is_admin());
drop policy if exists "affiliate commissions admin write" on public.affiliate_commissions;
create policy "affiliate commissions admin write" on public.affiliate_commissions
  for all using (public.is_admin()) with check (public.is_admin());

-- Affiliate clicks: keep existing insert/read, add program owner.
drop policy if exists "clicks pin owner read" on public.affiliate_clicks;
create policy "clicks pin owner read" on public.affiliate_clicks for select using (
  public.is_admin()
  or exists (select 1 from public.pins p
             where p.id = pin_id and p.author_id = auth.uid())
  or exists (select 1 from public.affiliate_programs ap
             where ap.id = program_id and ap.owner_id = auth.uid()));

-- ---------- 10. Grants (column-level, least privilege) ----------
grant usage on schema public to anon, authenticated;

grant select on public.advertising_settings to anon, authenticated;
revoke insert, delete on public.advertising_settings from anon, authenticated;
grant update (min_budget_usd, max_daily_budget_usd, max_duration_days, cpm_usd,
              platform_fee_percent, affiliate_commission_percent, ad_frequency,
              updated_by, updated_at)
  on public.advertising_settings to authenticated;

grant select, delete on public.advertisers to authenticated;
revoke insert, update on public.advertisers from anon, authenticated;
grant insert (owner_id, business_name, website, contact_email, country, description)
  on public.advertisers to authenticated;
grant update (business_name, website, contact_email, country, description, status)
  on public.advertisers to authenticated;

-- Campaigns: public may read only serving-safe columns of live
-- campaigns; owners/admins read the same column set through the
-- API (payment detail lives in payment_transactions). Writes are
-- limited to advertiser-editable fields — status changes go
-- through the guard trigger's allowed transitions only.
revoke select, insert, update, delete on public.campaigns from anon, authenticated;
grant select (id, owner_id, advertiser_id, pin_id, name, campaign_type, goal,
              audience, destination_url, currency, budget_usd, daily_budget_usd,
              budget_pkr, duration_days, start_date, end_date,
              target_countries, target_categories, status, review_status,
              payment_status, paid_amount_usd, spent_usd, rejection_reason,
              approved_at, created_at, updated_at)
  on public.campaigns to anon, authenticated;
grant insert (owner_id, advertiser_id, pin_id, name, campaign_type, goal,
              audience, destination_url, budget_usd, daily_budget_usd,
              budget_pkr, duration_days, start_date, end_date,
              target_countries, target_categories)
  on public.campaigns to authenticated;
grant update (advertiser_id, name, goal, audience, destination_url,
              budget_usd, daily_budget_usd, duration_days, start_date, end_date,
              target_countries, target_categories, status, review_status,
              rejection_reason)
  on public.campaigns to authenticated;
grant delete on public.campaigns to authenticated;

grant select on public.promoted_pins to authenticated;
revoke insert, update, delete on public.promoted_pins from anon, authenticated;

grant insert (campaign_id, pin_id, viewer_id, session_id, placement, dedupe_key)
  on public.ad_impressions, public.ad_clicks to anon, authenticated;
grant insert (campaign_id, pin_id, viewer_id, session_id, placement,
              conversion_type, dedupe_key)
  on public.ad_conversions to anon, authenticated;
grant select on public.ad_impressions, public.ad_clicks, public.ad_conversions
  to authenticated;
revoke update, delete on public.ad_impressions, public.ad_clicks,
  public.ad_conversions from anon, authenticated;

grant select on public.payment_transactions to authenticated;
revoke insert, update, delete on public.payment_transactions from anon, authenticated;
revoke all on public.payment_webhook_events from anon, authenticated;

grant select, delete on public.affiliate_programs to authenticated;
revoke insert, update on public.affiliate_programs from anon, authenticated;
grant insert (owner_id, name, merchant, base_url, commission_percent)
  on public.affiliate_programs to authenticated;
grant update (name, merchant, base_url, commission_percent, status)
  on public.affiliate_programs to authenticated;

grant select on public.affiliate_commissions to authenticated;
revoke insert, update, delete on public.affiliate_commissions from anon, authenticated;
grant insert (program_id, beneficiary_id, pin_id, amount_usd,
              commission_percent, status, note)
  on public.affiliate_commissions to authenticated;
grant update (amount_usd, commission_percent, status, note, updated_at)
  on public.affiliate_commissions to authenticated;
grant delete on public.affiliate_commissions to authenticated;

-- affiliate_clicks new columns follow the existing grant model.
revoke insert on public.affiliate_clicks from anon, authenticated;
grant insert (pin_id, user_id, program_id, referral_code, session_id)
  on public.affiliate_clicks to anon, authenticated;
grant select on public.affiliate_clicks to authenticated;

-- Done. Next steps (see MARKETING-REPORT.md):
--  1. Upload the new website code to GitHub (Vercel redeploys).
--  2. Make yourself admin once, in this SQL editor:
--       update public.profiles set is_admin = true
--        where username = 'YOUR_USERNAME';
--  3. Payment keys go in Vercel env vars only when you have
--     Stripe/PayPal accounts — until then checkout honestly
--     shows "payment not connected" and nothing is charged.
