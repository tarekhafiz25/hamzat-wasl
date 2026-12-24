-- همزة وصل — Supabase backend for all 20 proposals. Idempotent.
-- Run order: supabase-link-platform.sql, supabase-deposit-orders.sql,
-- supabase-storage.sql, then THIS file last. Re-running an older file after
-- this one can revert shared RPCs (link_create_order, link_track_event,
-- link_public_json, link_get_profile, link_stats); re-run this file after.
--
-- Coverage: 7-day trial + watermark flag, owner coupons, order status by
-- code+phone, expiry dates + alert data, paused status/message, branches,
-- campaign sources on events, dated temporary offers, appointment requests,
-- catalog items, menu/order-status fields (NO keys are
-- stored anywhere), monthly report RPCs, custom domain + short slug,
-- review-click tracking via events (button_key='review'/'google_review'),
-- anti-spam rate limits on orders/appointments (phone + time window + slug;
-- no raw IP is stored), owner backup export/import, owner dashboard RPC
-- (clients/deposit/balance/expiry/status), WhatsApp templates stored as
-- profile data for the frontend to render/send.
--
-- Security model (unchanged): RLS on every table, no anon/authenticated
-- table grants at all, everything goes through SECURITY DEFINER RPCs.
-- Owner RPCs require the owner password; client RPCs require the profile
-- edit password (owner password also accepted). Public profile RPC returns
-- only a polite minimal payload for paused/expired profiles and null for
-- pending/disabled ones.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
alter table public.link_profiles add column if not exists logo_path text;
alter table public.link_profiles add column if not exists background_path text;
alter table public.link_profiles add column if not exists short_slug text;
alter table public.link_profiles add column if not exists domain_status text not null default 'pending';
alter table public.link_profiles add column if not exists domain_verified_at timestamptz;
alter table public.link_profiles add column if not exists trial_started_at timestamptz;
alter table public.link_profiles add column if not exists trial_expires_at timestamptz;
alter table public.link_profiles add column if not exists subscription_started_at timestamptz;
alter table public.link_profiles add column if not exists expires_at timestamptz;
alter table public.link_profiles add column if not exists paused_at timestamptz;
alter table public.link_profiles add column if not exists paused_message text;
-- Money (EGP): total_amount = full price, deposit_amount = initial deposit
-- taken, paid_amount = everything paid so far (including the deposit).
-- Balance shown to owner = greatest(total_amount - paid_amount, 0).
alter table public.link_profiles add column if not exists total_amount numeric(12,2) not null default 0;
alter table public.link_profiles add column if not exists deposit_amount numeric(12,2) not null default 0;
alter table public.link_profiles add column if not exists paid_amount numeric(12,2) not null default 0;
alter table public.link_profiles add column if not exists currency text not null default 'EGP';
-- Menu/order-status link only, never API keys.
alter table public.link_profiles add column if not exists menu_url text;
alter table public.link_profiles add column if not exists integration_status text not null default 'not_connected';
alter table public.link_profiles add column if not exists integration_meta jsonb not null default '{}'::jsonb;
alter table public.link_profiles add column if not exists integration_updated_at timestamptz;
-- WhatsApp message templates rendered/sent by the frontend, e.g.
-- {"greeting":"...","appointment_confirm":"...","order_ready":"..."}
alter table public.link_profiles add column if not exists whatsapp_templates jsonb not null default '{}'::jsonb;

alter table public.link_profiles drop constraint if exists link_profiles_status_check;
alter table public.link_profiles add constraint link_profiles_status_check
  check (status in ('pending','trial','active','paused','expired','disabled'));
do $$ begin
  alter table public.link_profiles add constraint link_profiles_domain_status_check
    check (domain_status in ('pending','verified','disabled'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.link_profiles add constraint link_profiles_integration_status_check
    check (integration_status in ('not_connected','connected','error','disabled'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.link_profiles add constraint link_profiles_short_slug_check
    check (short_slug is null or short_slug ~ '^[a-z0-9][a-z0-9-]{1,18}[a-z0-9]$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.link_profiles add constraint link_profiles_custom_domain_check
    check (custom_domain is null or custom_domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.link_profiles add constraint link_profiles_amounts_check
    check (total_amount >= 0 and deposit_amount >= 0 and paid_amount >= 0);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.link_profiles add constraint link_profiles_whatsapp_templates_check
    check (jsonb_typeof(whatsapp_templates) = 'object' and pg_column_size(whatsapp_templates) <= 20000);
exception when duplicate_object then null; end $$;
create unique index if not exists link_profiles_short_slug_uidx
  on public.link_profiles(short_slug) where short_slug is not null;
create unique index if not exists link_profiles_custom_domain_uidx
  on public.link_profiles(custom_domain) where custom_domain is not null;
create index if not exists link_profiles_expiry_idx
  on public.link_profiles(status, expires_at, trial_expires_at);

create or replace function public.link_slug_available(p_slug text) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v_slug text := nullif(trim(both '-' from regexp_replace(lower(trim(coalesce(p_slug,''))),'[^a-z0-9-]+','-','g')),'');
begin
  if v_slug is null or char_length(v_slug) < 3 then
    return jsonb_build_object('available',false,'slug',v_slug,'reason','invalid slug');
  end if;
  return jsonb_build_object('available',
    not exists (select 1 from public.link_profiles where slug=v_slug or short_slug=v_slug)
    and not exists (select 1 from public.link_orders where requested_slug=v_slug and status='pending'),
    'slug',v_slug);
end $$;

-- ------------------------------------------------------------------ orders
alter table public.link_orders add column if not exists coupon_code text;
alter table public.link_orders add column if not exists discount_amount numeric(12,2) not null default 0;
alter table public.link_orders add column if not exists total_amount numeric(12,2);
alter table public.link_orders add column if not exists paid_amount numeric(12,2) not null default 0;
alter table public.link_orders add column if not exists phone_digits text
  generated always as (regexp_replace(phone, '[^0-9]', '', 'g')) stored;
alter table public.link_orders drop constraint if exists link_orders_status_check;
alter table public.link_orders add constraint link_orders_status_check
  check (status in ('pending','paid','activated','rejected','cancelled'));
create index if not exists link_orders_phone_time_idx
  on public.link_orders(phone_digits, created_at desc);
create index if not exists link_orders_slug_time_idx
  on public.link_orders(requested_slug, created_at desc);
create index if not exists link_orders_status_time_idx
  on public.link_orders(status, created_at desc);

-- ------------------------------------------------------------------ events
alter table public.link_events add column if not exists campaign_source text;
do $$ begin
  alter table public.link_events add constraint link_events_campaign_source_check
    check (campaign_source is null or campaign_source ~ '^[a-z0-9][a-z0-9_-]{0,39}$');
exception when duplicate_object then null; end $$;
create index if not exists link_events_campaign_idx
  on public.link_events(profile_id, campaign_source, created_at desc);

-- ------------------------------------------------------------- new tables
create table if not exists public.link_branches (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.link_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  address text check (address is null or char_length(address) <= 300),
  phone text check (phone is null or char_length(phone) <= 24),
  whatsapp text check (whatsapp is null or char_length(whatsapp) <= 24),
  maps_url text check (maps_url is null or maps_url ~ '^https://'),
  hours jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists link_branches_profile_idx on public.link_branches(profile_id, sort_order);

create table if not exists public.link_offers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.link_profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  description text check (description is null or char_length(description) <= 1000),
  image_url text check (image_url is null or image_url ~ '^https://'),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (starts_at is null or ends_at is null or ends_at > starts_at)
);
create index if not exists link_offers_profile_window_idx
  on public.link_offers(profile_id, is_active, starts_at, ends_at);

create table if not exists public.link_catalog_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.link_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  description text check (description is null or char_length(description) <= 1000),
  category text check (category is null or char_length(category) <= 80),
  price numeric(12,2) check (price is null or price >= 0),
  compare_price numeric(12,2) check (compare_price is null or compare_price >= 0),
  image_url text check (image_url is null or image_url ~ '^https://'),
  is_available boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists link_catalog_profile_idx
  on public.link_catalog_items(profile_id, sort_order);

create table if not exists public.link_appointment_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.link_profiles(id) on delete cascade,
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  phone text not null check (char_length(phone) between 7 and 24),
  phone_digits text generated always as (regexp_replace(phone, '[^0-9]', '', 'g')) stored,
  service text check (service is null or char_length(service) <= 160),
  preferred_at timestamptz,
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'pending'
    check (status in ('pending','confirmed','rejected','cancelled','done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists link_appointments_profile_idx
  on public.link_appointment_requests(profile_id, status, created_at desc);
create index if not exists link_appointments_phone_idx
  on public.link_appointment_requests(phone_digits, created_at desc);

create table if not exists public.link_coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'),
  discount_type text not null check (discount_type in ('percent','fixed')),
  discount_value numeric(12,2) not null check (discount_value > 0),
  plan text check (plan is null or plan in ('basic','pro','vip')),
  max_uses int check (max_uses is null or max_uses > 0),
  used_count int not null default 0 check (used_count >= 0),
  starts_at timestamptz,
  expires_at timestamptz,
  is_active boolean not null default true,
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (discount_type <> 'percent' or discount_value <= 100),
  check (starts_at is null or expires_at is null or expires_at > starts_at)
);

alter table public.link_branches enable row level security;
alter table public.link_offers enable row level security;
alter table public.link_catalog_items enable row level security;
alter table public.link_appointment_requests enable row level security;
alter table public.link_coupons enable row level security;
revoke all on public.link_platform_config, public.link_profiles, public.link_events,
  public.link_orders, public.link_audit, public.link_branches, public.link_offers,
  public.link_catalog_items, public.link_appointment_requests, public.link_coupons
  from anon, authenticated;

-- Storage: trial (not yet expired) profiles' logos/backgrounds readable too;
-- paused/expired/disabled are not. No anon write policy is created.
do $$ begin
  if exists (select 1 from information_schema.tables
             where table_schema='storage' and table_name='objects') then
    execute 'drop policy if exists link_assets_active_select on storage.objects';
    execute $pol$create policy link_assets_active_select on storage.objects
      for select to anon, authenticated
      using (
        bucket_id='link-assets'
        and exists (
          select 1 from public.link_profiles p
          where storage.objects.name in (p.logo_path, p.background_path)
            and (
              (p.status='active' and (p.expires_at is null or p.expires_at > now()))
              or (p.status='trial' and (p.trial_expires_at is null or p.trial_expires_at > now())
                  and (p.expires_at is null or p.expires_at > now()))
            )
        )
      )$pol$;
  end if;
end $$;

-- ----------------------------------------------------------------- helpers
-- Effective public status: paused wins; trial/active past expiry => expired.
create or replace function public.link_effective_status(p public.link_profiles)
returns text language sql stable as $$
  select case
    when p.status = 'paused' then 'paused'
    when p.status = 'trial' and p.trial_expires_at is not null and p.trial_expires_at <= now() then 'expired'
    when p.status in ('trial','active') and p.expires_at is not null and p.expires_at <= now() then 'expired'
    else p.status end
$$;

create or replace function public.link_clean_campaign(p_source text)
returns text language sql immutable as $$
  select nullif(left(regexp_replace(lower(coalesce(p_source,'')), '[^a-z0-9_-]', '', 'g'), 40), '')
$$;

-- Compare phones by their last 10 digits (handles +20 / 0 prefixes).
create or replace function public.link_phone_key(p_phone text)
returns text language sql immutable as $$
  select right(regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g'), 10)
$$;

create or replace function public.link_assert_https(p_url text, p_label text)
returns text language plpgsql immutable as $$
begin
  if p_url is null or trim(p_url) = '' then return null; end if;
  if trim(p_url) !~ '^https://[^[:space:]]+$' or char_length(trim(p_url)) > 500 then
    raise exception '% must be a valid https URL', p_label;
  end if;
  return trim(p_url);
end $$;

-- Integration meta must never carry secrets.
create or replace function public.link_assert_no_secrets(p_meta jsonb)
returns jsonb language plpgsql immutable as $$
declare k text;
begin
  if p_meta is null then return '{}'::jsonb; end if;
  if jsonb_typeof(p_meta) <> 'object' or pg_column_size(p_meta) > 5000 then
    raise exception 'integration_meta must be a small object';
  end if;
  for k in select jsonb_object_keys(p_meta) loop
    if lower(k) ~ '(key|token|secret|password|passwd|auth|credential)' then
      raise exception 'integration_meta must not contain keys/tokens/secrets (%)', k;
    end if;
  end loop;
  return p_meta;
end $$;

create or replace function public.link_owner_ok(p_owner_secret text) returns boolean
language sql security definer set search_path=public,extensions as $$
  select coalesce((select owner_secret_hash is not null
                     and owner_secret_hash = extensions.crypt(coalesce(p_owner_secret,''), owner_secret_hash)
                   from public.link_platform_config where id=1), false)
$$;

create or replace function public.link_require_owner(p_owner_secret text)
returns void language plpgsql security definer set search_path=public,extensions as $$
begin
  if not public.link_owner_ok(p_owner_secret) then
    raise exception 'owner secret not configured or incorrect';
  end if;
end $$;

-- Client edit password OR owner password, by slug / short slug.
create or replace function public.link_auth_profile(p_slug text, p_secret text)
returns public.link_profiles language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles;
begin
  select * into v from public.link_profiles
  where slug = lower(trim(coalesce(p_slug,'')))
     or short_slug = lower(trim(coalesce(p_slug,'')));
  if v.id is null then raise exception 'incorrect slug or edit password'; end if;
  if public.link_owner_ok(p_secret) then return v; end if;
  if v.edit_secret_hash = extensions.crypt(coalesce(p_secret,''), v.edit_secret_hash) then return v; end if;
  raise exception 'incorrect slug or edit password';
end $$;

create or replace function public.link_branches_json(p_id uuid, p_public boolean)
returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',b.id,'name',b.name,'address',b.address,'phone',b.phone,'whatsapp',b.whatsapp,
    'maps_url',b.maps_url,'hours',b.hours,'is_active',b.is_active,'sort_order',b.sort_order)
    order by b.sort_order, b.created_at), '[]'::jsonb)
  from public.link_branches b
  where b.profile_id = p_id and (not p_public or b.is_active)
$$;

create or replace function public.link_offers_json(p_id uuid, p_public boolean)
returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',o.id,'title',o.title,'description',o.description,'image_url',o.image_url,
    'starts_at',o.starts_at,'ends_at',o.ends_at,'is_active',o.is_active,'sort_order',o.sort_order)
    order by o.sort_order, o.created_at), '[]'::jsonb)
  from public.link_offers o
  where o.profile_id = p_id
    and (not p_public or (o.is_active
      and (o.starts_at is null or o.starts_at <= now())
      and (o.ends_at is null or o.ends_at > now())))
$$;

create or replace function public.link_catalog_json(p_id uuid, p_public boolean)
returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'name',c.name,'description',c.description,'category',c.category,
    'price',c.price,'compare_price',c.compare_price,'image_url',c.image_url,
    'is_available',c.is_available,'sort_order',c.sort_order)
    order by c.sort_order, c.created_at), '[]'::jsonb)
  from public.link_catalog_items c
  where c.profile_id = p_id and (not p_public or c.is_available)
$$;

-- Full public payload (gating is done in link_get_profile).
create or replace function public.link_public_json(p public.link_profiles) returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'slug',p.slug,'short_slug',p.short_slug,'business_name',p.business_name,
    'template',p.template,'plan',p.plan,'status',public.link_effective_status(p),
    'stored_status',p.status,
    'is_trial', public.link_effective_status(p) = 'trial',
    'watermark', public.link_effective_status(p) = 'trial',
    'trial_expires_at',p.trial_expires_at,'expires_at',p.expires_at,
    'paused', public.link_effective_status(p) = 'paused',
    'paused_message',p.paused_message,
    'colors',p.colors,'logo_url',p.logo_url,'logo_path',p.logo_path,
    'background_path',p.background_path,'data',p.data,'buttons',p.buttons,
    'custom_domain',p.custom_domain,'domain_status',p.domain_status,
    'menu_url',p.menu_url,
    'integration_status',p.integration_status,
    'whatsapp_templates',p.whatsapp_templates,
    'branches',public.link_branches_json(p.id,true),
    'offers',public.link_offers_json(p.id,true),
    'catalog',public.link_catalog_json(p.id,true),
    'updated_at',p.updated_at)
$$;

-- ------------------------------------------------------------ public read
-- Accepts slug, short slug, or custom domain. Paused/expired => polite
-- minimal payload (no data/buttons/branches). Pending/disabled => null.
create or replace function public.link_get_profile(p_slug text) returns jsonb
language plpgsql stable security definer set search_path=public,extensions as $$
declare v public.link_profiles; v_eff text; v_key text := lower(trim(coalesce(p_slug,'')));
begin
  select * into v from public.link_profiles
  where slug = v_key or short_slug = v_key or custom_domain = v_key;
  if v.id is null then return null; end if;
  v_eff := public.link_effective_status(v);
  if v_eff in ('pending','disabled') then return null; end if;
  if v_eff = 'paused' then
    return jsonb_build_object('slug',v.slug,'business_name',v.business_name,
      'status','paused','paused',true,'watermark',false,
      'paused_message',coalesce(nullif(v.paused_message,''),
        'الصفحة متوقفة مؤقتًا، برجاء المحاولة لاحقًا أو التواصل مع النشاط مباشرة.'),
      'logo_url',v.logo_url,'logo_path',v.logo_path,'colors',v.colors);
  end if;
  if v_eff = 'expired' then
    return jsonb_build_object('slug',v.slug,'business_name',v.business_name,
      'status','expired','paused',true,'watermark',false,
      'paused_message',coalesce(nullif(v.paused_message,''),
        'انتهت مدة اشتراك هذه الصفحة مؤقتًا، برجاء التواصل مع النشاط مباشرة.'),
      'trial_expires_at',v.trial_expires_at,'expires_at',v.expires_at,
      'logo_url',v.logo_url,'logo_path',v.logo_path,'colors',v.colors);
  end if;
  return public.link_public_json(v);
end $$;

create or replace function public.link_get_profile_by_domain(p_domain text) returns jsonb
language sql stable security definer set search_path=public,extensions as $$
  select public.link_get_profile(lower(trim(coalesce(p_domain,''))))
$$;

-- ------------------------------------------------------------- tracking
drop function if exists public.link_track_event(text,text,text);
create or replace function public.link_track_event(
  p_slug text, p_event_type text, p_button_key text default null,
  p_campaign_source text default null)
returns void language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles;
begin
  if p_event_type not in ('view','click') then raise exception 'invalid event'; end if;
  select * into v from public.link_profiles
  where slug = lower(trim(coalesce(p_slug,'')))
     or short_slug = lower(trim(coalesce(p_slug,'')));
  if v.id is null or public.link_effective_status(v) not in ('active','trial') then return; end if;
  insert into public.link_events(profile_id,event_type,button_key,campaign_source)
  values(v.id, p_event_type,
         nullif(left(regexp_replace(lower(coalesce(p_button_key,'')), '[^a-z0-9_-]', '', 'g'), 40), ''),
         public.link_clean_campaign(p_campaign_source));
end $$;

create or replace function public.link_stats(p_slug text, p_edit_secret text) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; result jsonb;
begin
  v := public.link_auth_profile(p_slug, p_edit_secret);
  select jsonb_build_object(
    'slug',v.slug,'status',public.link_effective_status(v),
    'trial_expires_at',v.trial_expires_at,'expires_at',v.expires_at,
    'days_remaining', case
      when public.link_effective_status(v)='trial' and v.trial_expires_at is not null
        then greatest(ceil(extract(epoch from v.trial_expires_at-now())/86400)::int,0)
      when v.expires_at is not null
        then greatest(ceil(extract(epoch from v.expires_at-now())/86400)::int,0) end,
    'views',count(*) filter(where event_type='view'),
    'clicks',count(*) filter(where event_type='click'),
    'review_clicks',count(*) filter(where event_type='click'
      and button_key in ('review','google_review','reviews')),
    'by_button',coalesce((select jsonb_object_agg(button_key,c) from
      (select button_key,count(*) c from public.link_events
       where profile_id=v.id and event_type='click' and button_key is not null
       group by button_key) s),'{}'::jsonb),
    'by_campaign',coalesce((select jsonb_object_agg(coalesce(campaign_source,'direct'),c) from
      (select campaign_source,count(*) c from public.link_events
       where profile_id=v.id group by campaign_source) s),'{}'::jsonb),
    'pending_appointments',(select count(*) from public.link_appointment_requests
      where profile_id=v.id and status='pending')
  ) into result from public.link_events where profile_id=v.id;
  return result;
end $$;

-- Monthly report (Africa/Cairo month). p_month any date inside the month.
create or replace function public.link_monthly_report(
  p_slug text, p_edit_secret text, p_month date default null) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; v_from timestamptz; v_to timestamptz; result jsonb;
begin
  v := public.link_auth_profile(p_slug, p_edit_secret);
  v_from := (date_trunc('month', coalesce(p_month, (now() at time zone 'Africa/Cairo')::date))::timestamp
             at time zone 'Africa/Cairo');
  v_to := v_from + interval '1 month';
  select jsonb_build_object(
    'slug',v.slug,'month',to_char(v_from at time zone 'Africa/Cairo','YYYY-MM'),
    'from',v_from,'to',v_to,
    'views',count(*) filter(where event_type='view'),
    'clicks',count(*) filter(where event_type='click'),
    'review_clicks',count(*) filter(where event_type='click'
      and button_key in ('review','google_review','reviews')),
    'by_button',coalesce((select jsonb_object_agg(button_key,c) from
      (select button_key,count(*) c from public.link_events
       where profile_id=v.id and event_type='click' and button_key is not null
         and created_at>=v_from and created_at<v_to group by button_key) s),'{}'::jsonb),
    'by_campaign',coalesce((select jsonb_object_agg(coalesce(campaign_source,'direct'),c) from
      (select campaign_source,count(*) c from public.link_events
       where profile_id=v.id and created_at>=v_from and created_at<v_to
       group by campaign_source) s),'{}'::jsonb),
    'by_day',coalesce((select jsonb_agg(jsonb_build_object('day',d,'views',vw,'clicks',cl) order by d) from
      (select (created_at at time zone 'Africa/Cairo')::date d,
              count(*) filter(where event_type='view') vw,
              count(*) filter(where event_type='click') cl
       from public.link_events where profile_id=v.id and created_at>=v_from and created_at<v_to
       group by 1) s),'[]'::jsonb),
    'appointments',(select count(*) from public.link_appointment_requests
      where profile_id=v.id and created_at>=v_from and created_at<v_to),
    'appointments_confirmed',(select count(*) from public.link_appointment_requests
      where profile_id=v.id and status in ('confirmed','done')
        and created_at>=v_from and created_at<v_to),
    'orders',(select count(*) from public.link_orders
      where requested_slug=v.slug and created_at>=v_from and created_at<v_to)
  ) into result
  from public.link_events
  where profile_id=v.id and created_at>=v_from and created_at<v_to;
  return result;
end $$;

create or replace function public.link_owner_monthly_report(
  p_owner_secret text, p_month date default null) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v_from timestamptz; v_to timestamptz;
begin
  perform public.link_require_owner(p_owner_secret);
  v_from := (date_trunc('month', coalesce(p_month, (now() at time zone 'Africa/Cairo')::date))::timestamp
             at time zone 'Africa/Cairo');
  v_to := v_from + interval '1 month';
  return jsonb_build_object(
    'month',to_char(v_from at time zone 'Africa/Cairo','YYYY-MM'),'from',v_from,'to',v_to,
    'views',(select count(*) from public.link_events where event_type='view' and created_at>=v_from and created_at<v_to),
    'clicks',(select count(*) from public.link_events where event_type='click' and created_at>=v_from and created_at<v_to),
    'review_clicks',(select count(*) from public.link_events where event_type='click'
      and button_key in ('review','google_review','reviews') and created_at>=v_from and created_at<v_to),
    'new_orders',(select count(*) from public.link_orders where created_at>=v_from and created_at<v_to),
    'deposits_total',(select coalesce(sum(deposit_amount),0) from public.link_orders
      where created_at>=v_from and created_at<v_to),
    'appointments',(select count(*) from public.link_appointment_requests
      where created_at>=v_from and created_at<v_to),
    'by_campaign',coalesce((select jsonb_object_agg(coalesce(campaign_source,'direct'),c) from
      (select campaign_source,count(*) c from public.link_events
       where created_at>=v_from and created_at<v_to group by campaign_source) s),'{}'::jsonb),
    'top_profiles',coalesce((select jsonb_agg(x order by (x->>'views')::int desc) from
      (select jsonb_build_object('slug',p.slug,'business_name',p.business_name,
        'views',count(*) filter(where e.event_type='view'),
        'clicks',count(*) filter(where e.event_type='click')) x
       from public.link_events e join public.link_profiles p on p.id=e.profile_id
       where e.created_at>=v_from and e.created_at<v_to
       group by p.slug,p.business_name order by 1 desc limit 20) s),'[]'::jsonb));
end $$;

-- -------------------------------------------------------- profile create
create or replace function public.link_create_profile(
  p_owner_secret text, p_profile jsonb, p_edit_secret text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; v_status text := coalesce(p_profile->>'status','active');
begin
  perform public.link_require_owner(p_owner_secret);
  if char_length(coalesce(p_edit_secret,'')) < 8 then
    raise exception 'client edit password must be at least 8 characters';
  end if;
  if v_status not in ('pending','trial','active','paused','expired','disabled') then
    raise exception 'invalid status';
  end if;
  insert into public.link_profiles(
    slug,short_slug,business_name,template,plan,status,colors,logo_url,logo_path,
    background_path,data,buttons,custom_domain,domain_status,edit_secret_hash,
    trial_started_at,trial_expires_at,subscription_started_at,expires_at,
    paused_at,paused_message,total_amount,deposit_amount,paid_amount,currency,
    menu_url,integration_status,integration_meta,whatsapp_templates)
  values(
    lower(trim(p_profile->>'slug')),
    nullif(lower(trim(coalesce(p_profile->>'short_slug',''))),''),
    p_profile->>'business_name',
    coalesce(p_profile->>'template','shop'),
    coalesce(p_profile->>'plan','basic'), v_status,
    coalesce(p_profile->'colors','{}'::jsonb),
    nullif(p_profile->>'logo_url',''), nullif(p_profile->>'logo_path',''),
    nullif(p_profile->>'background_path',''),
    coalesce(p_profile->'data','{}'::jsonb), coalesce(p_profile->'buttons','[]'::jsonb),
    nullif(lower(trim(coalesce(p_profile->>'custom_domain',''))),''),
    coalesce(p_profile->>'domain_status','pending'),
    extensions.crypt(p_edit_secret, extensions.gen_salt('bf')),
    case when v_status='trial' then coalesce((p_profile->>'trial_started_at')::timestamptz, now()) end,
    case when v_status='trial' then coalesce((p_profile->>'trial_expires_at')::timestamptz, now()+interval '7 days') end,
    (p_profile->>'subscription_started_at')::timestamptz,
    (p_profile->>'expires_at')::timestamptz,
    case when v_status='paused' then now() end,
    nullif(p_profile->>'paused_message',''),
    coalesce((p_profile->>'total_amount')::numeric,0),
    coalesce((p_profile->>'deposit_amount')::numeric,0),
    coalesce((p_profile->>'paid_amount')::numeric,0),
    coalesce(nullif(p_profile->>'currency',''),'EGP'),
    public.link_assert_https(p_profile->>'menu_url','menu_url'),
    coalesce(p_profile->>'integration_status','not_connected'),
    public.link_assert_no_secrets(p_profile->'integration_meta'),
    coalesce(p_profile->'whatsapp_templates','{}'::jsonb))
  returning * into v;
  insert into public.link_audit(profile_id,action,actor,details)
  values(v.id,'create','owner',jsonb_build_object('slug',v.slug,'status',v.status));
  return public.link_public_json(v);
end $$;

-- Client edit: content only. Slug/plan/status/expiry/domain/short slug/
-- integration status stay owner-controlled.
create or replace function public.link_update_profile(
  p_slug text, p_edit_secret text, p_patch jsonb)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles;
begin
  v := public.link_auth_profile(p_slug, p_edit_secret);
  if p_patch is null or pg_column_size(p_patch) > 60000 then raise exception 'invalid patch'; end if;
  update public.link_profiles set
    business_name=coalesce(nullif(p_patch->>'business_name',''),business_name),
    template=coalesce(nullif(p_patch->>'template',''),template),
    colors=coalesce(p_patch->'colors',colors),
    logo_url=case when p_patch ? 'logo_url' then nullif(p_patch->>'logo_url','') else logo_url end,
    data=coalesce(p_patch->'data',data),
    buttons=coalesce(p_patch->'buttons',buttons),
    paused_message=case when p_patch ? 'paused_message'
                        then nullif(left(p_patch->>'paused_message',500),'') else paused_message end,
    menu_url=case when p_patch ? 'menu_url'
                  then public.link_assert_https(p_patch->>'menu_url','menu_url') else menu_url end,
    whatsapp_templates=coalesce(p_patch->'whatsapp_templates',whatsapp_templates)
  where id=v.id
  returning * into v;
  insert into public.link_audit(profile_id,action,actor,details)
  values(v.id,'update','client',jsonb_build_object('slug',v.slug));
  return public.link_public_json(v);
end $$;

-- Owner edit: everything except slug (immutable, QR/NFC) and edit password.
create or replace function public.link_owner_update_profile(
  p_owner_secret text, p_slug text, p_patch jsonb)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; v_status text := nullif(p_patch->>'status','');
begin
  perform public.link_require_owner(p_owner_secret);
  select * into v from public.link_profiles where slug=lower(trim(coalesce(p_slug,'')));
  if v.id is null then raise exception 'profile not found'; end if;
  if p_patch is null or pg_column_size(p_patch) > 60000 then raise exception 'invalid patch'; end if;
  if v_status is not null and v_status not in ('pending','trial','active','paused','expired','disabled') then
    raise exception 'invalid status';
  end if;
  update public.link_profiles set
    business_name=coalesce(nullif(p_patch->>'business_name',''),business_name),
    template=coalesce(nullif(p_patch->>'template',''),template),
    plan=coalesce(nullif(p_patch->>'plan',''),plan),
    status=coalesce(v_status,status),
    short_slug=case when p_patch ? 'short_slug'
                    then nullif(lower(trim(coalesce(p_patch->>'short_slug',''))),'') else short_slug end,
    custom_domain=case when p_patch ? 'custom_domain'
                    then nullif(lower(trim(coalesce(p_patch->>'custom_domain',''))),'') else custom_domain end,
    domain_status=coalesce(nullif(p_patch->>'domain_status',''),domain_status),
    domain_verified_at=case
      when nullif(p_patch->>'domain_status','')='verified' and domain_verified_at is null then now()
      when p_patch ? 'domain_verified_at' then (p_patch->>'domain_verified_at')::timestamptz
      else domain_verified_at end,
    colors=coalesce(p_patch->'colors',colors),
    logo_url=case when p_patch ? 'logo_url' then nullif(p_patch->>'logo_url','') else logo_url end,
    logo_path=case when p_patch ? 'logo_path' then nullif(p_patch->>'logo_path','') else logo_path end,
    background_path=case when p_patch ? 'background_path'
                         then nullif(p_patch->>'background_path','') else background_path end,
    data=coalesce(p_patch->'data',data),
    buttons=coalesce(p_patch->'buttons',buttons),
    trial_started_at=case
      when p_patch ? 'trial_started_at' then (p_patch->>'trial_started_at')::timestamptz
      when v_status='trial' and status<>'trial' then now() else trial_started_at end,
    trial_expires_at=case
      when p_patch ? 'trial_expires_at' then (p_patch->>'trial_expires_at')::timestamptz
      when v_status='trial' and status<>'trial' then now()+interval '7 days'
      else trial_expires_at end,
    subscription_started_at=case when p_patch ? 'subscription_started_at'
      then (p_patch->>'subscription_started_at')::timestamptz else subscription_started_at end,
    expires_at=case when p_patch ? 'expires_at'
      then (p_patch->>'expires_at')::timestamptz else expires_at end,
    paused_at=case when v_status='paused' and status<>'paused' then now()
                   when v_status is not null and v_status<>'paused' then null
                   else paused_at end,
    paused_message=case when p_patch ? 'paused_message'
                        then nullif(left(p_patch->>'paused_message',500),'') else paused_message end,
    total_amount=coalesce((p_patch->>'total_amount')::numeric,total_amount),
    deposit_amount=coalesce((p_patch->>'deposit_amount')::numeric,deposit_amount),
    paid_amount=coalesce((p_patch->>'paid_amount')::numeric,paid_amount),
    currency=coalesce(nullif(p_patch->>'currency',''),currency),
    menu_url=case when p_patch ? 'menu_url'
                  then public.link_assert_https(p_patch->>'menu_url','menu_url') else menu_url end,
    integration_status=coalesce(nullif(p_patch->>'integration_status',''),integration_status),
    integration_meta=case when p_patch ? 'integration_meta'
                          then public.link_assert_no_secrets(p_patch->'integration_meta')
                          else integration_meta end,
    integration_updated_at=case when p_patch ? 'integration_status'
                                 or p_patch ? 'menu_url'
                                then now() else integration_updated_at end,
    whatsapp_templates=coalesce(p_patch->'whatsapp_templates',whatsapp_templates)
  where id=v.id
  returning * into v;
  insert into public.link_audit(profile_id,action,actor,details)
  values(v.id,'owner_update','owner',
         jsonb_build_object('slug',v.slug,'status',v.status,'keys',
           coalesce((select jsonb_agg(k) from jsonb_object_keys(p_patch) k),'[]'::jsonb)));
  return public.link_public_json(v)
    || jsonb_build_object('total_amount',v.total_amount,'deposit_amount',v.deposit_amount,
         'paid_amount',v.paid_amount,
         'balance',greatest(v.total_amount-v.paid_amount,0),'currency',v.currency,
         'integration_meta',v.integration_meta);
end $$;

-- Full admin view for client (edit password) or owner: includes inactive
-- offers/catalog/branches and money/expiry fields. Never the password hash.
create or replace function public.link_get_profile_admin(p_slug text, p_secret text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles;
begin
  v := public.link_auth_profile(p_slug, p_secret);
  return public.link_public_json(v) || jsonb_build_object(
    'branches',public.link_branches_json(v.id,false),
    'offers',public.link_offers_json(v.id,false),
    'catalog',public.link_catalog_json(v.id,false),
    'total_amount',v.total_amount,'deposit_amount',v.deposit_amount,
    'paid_amount',v.paid_amount,'balance',greatest(v.total_amount-v.paid_amount,0),
    'currency',v.currency,'paused_at',v.paused_at,
    'subscription_started_at',v.subscription_started_at,
    'domain_verified_at',v.domain_verified_at,
    'integration_meta',v.integration_meta,
    'integration_updated_at',v.integration_updated_at,
    'created_at',v.created_at);
end $$;

-- ------------------------------------------- branches / offers / catalog
create or replace function public.link_upsert_branch(
  p_slug text, p_secret text, p_branch jsonb) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; r public.link_branches;
begin
  v := public.link_auth_profile(p_slug, p_secret);
  if char_length(trim(coalesce(p_branch->>'name',''))) < 1 then raise exception 'branch name is required'; end if;
  if nullif(p_branch->>'id','') is not null then
    update public.link_branches set
      name=trim(p_branch->>'name'),
      address=nullif(left(p_branch->>'address',300),''),
      phone=nullif(left(p_branch->>'phone',24),''),
      whatsapp=nullif(left(p_branch->>'whatsapp',24),''),
      maps_url=public.link_assert_https(p_branch->>'maps_url','maps_url'),
      hours=coalesce(p_branch->'hours','{}'::jsonb),
      is_active=coalesce((p_branch->>'is_active')::boolean,true),
      sort_order=coalesce((p_branch->>'sort_order')::int,0),
      updated_at=now()
    where id=(p_branch->>'id')::uuid and profile_id=v.id
    returning * into r;
    if r.id is null then raise exception 'branch not found'; end if;
  else
    insert into public.link_branches(profile_id,name,address,phone,whatsapp,maps_url,hours,is_active,sort_order)
    values(v.id,trim(p_branch->>'name'),nullif(left(p_branch->>'address',300),''),
      nullif(left(p_branch->>'phone',24),''),nullif(left(p_branch->>'whatsapp',24),''),
      public.link_assert_https(p_branch->>'maps_url','maps_url'),
      coalesce(p_branch->'hours','{}'::jsonb),
      coalesce((p_branch->>'is_active')::boolean,true),
      coalesce((p_branch->>'sort_order')::int,0))
    returning * into r;
  end if;
  return to_jsonb(r) - 'profile_id';
end $$;

create or replace function public.link_delete_branch(
  p_slug text, p_secret text, p_branch_id uuid) returns boolean
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; n int;
begin
  v := public.link_auth_profile(p_slug, p_secret);
  delete from public.link_branches where id=p_branch_id and profile_id=v.id;
  get diagnostics n = row_count; return n > 0;
end $$;

create or replace function public.link_upsert_offer(
  p_slug text, p_secret text, p_offer jsonb) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; r public.link_offers;
begin
  v := public.link_auth_profile(p_slug, p_secret);
  if char_length(trim(coalesce(p_offer->>'title',''))) < 1 then raise exception 'offer title is required'; end if;
  if nullif(p_offer->>'id','') is not null then
    update public.link_offers set
      title=trim(p_offer->>'title'),
      description=nullif(left(p_offer->>'description',1000),''),
      image_url=public.link_assert_https(p_offer->>'image_url','image_url'),
      starts_at=(p_offer->>'starts_at')::timestamptz,
      ends_at=(p_offer->>'ends_at')::timestamptz,
      is_active=coalesce((p_offer->>'is_active')::boolean,true),
      sort_order=coalesce((p_offer->>'sort_order')::int,0),
      updated_at=now()
    where id=(p_offer->>'id')::uuid and profile_id=v.id
    returning * into r;
    if r.id is null then raise exception 'offer not found'; end if;
  else
    insert into public.link_offers(profile_id,title,description,image_url,starts_at,ends_at,is_active,sort_order)
    values(v.id,trim(p_offer->>'title'),nullif(left(p_offer->>'description',1000),''),
      public.link_assert_https(p_offer->>'image_url','image_url'),
      (p_offer->>'starts_at')::timestamptz,(p_offer->>'ends_at')::timestamptz,
      coalesce((p_offer->>'is_active')::boolean,true),
      coalesce((p_offer->>'sort_order')::int,0))
    returning * into r;
  end if;
  return to_jsonb(r) - 'profile_id';
end $$;

create or replace function public.link_delete_offer(
  p_slug text, p_secret text, p_offer_id uuid) returns boolean
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; n int;
begin
  v := public.link_auth_profile(p_slug, p_secret);
  delete from public.link_offers where id=p_offer_id and profile_id=v.id;
  get diagnostics n = row_count; return n > 0;
end $$;

create or replace function public.link_upsert_catalog_item(
  p_slug text, p_secret text, p_item jsonb) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; r public.link_catalog_items;
begin
  v := public.link_auth_profile(p_slug, p_secret);
  if char_length(trim(coalesce(p_item->>'name',''))) < 1 then raise exception 'item name is required'; end if;
  if nullif(p_item->>'id','') is not null then
    update public.link_catalog_items set
      name=trim(p_item->>'name'),
      description=nullif(left(p_item->>'description',1000),''),
      category=nullif(left(p_item->>'category',80),''),
      price=(p_item->>'price')::numeric,
      compare_price=(p_item->>'compare_price')::numeric,
      image_url=public.link_assert_https(p_item->>'image_url','image_url'),
      is_available=coalesce((p_item->>'is_available')::boolean,true),
      sort_order=coalesce((p_item->>'sort_order')::int,0),
      updated_at=now()
    where id=(p_item->>'id')::uuid and profile_id=v.id
    returning * into r;
    if r.id is null then raise exception 'catalog item not found'; end if;
  else
    insert into public.link_catalog_items(profile_id,name,description,category,price,compare_price,image_url,is_available,sort_order)
    values(v.id,trim(p_item->>'name'),nullif(left(p_item->>'description',1000),''),
      nullif(left(p_item->>'category',80),''),
      (p_item->>'price')::numeric,(p_item->>'compare_price')::numeric,
      public.link_assert_https(p_item->>'image_url','image_url'),
      coalesce((p_item->>'is_available')::boolean,true),
      coalesce((p_item->>'sort_order')::int,0))
    returning * into r;
  end if;
  return to_jsonb(r) - 'profile_id';
end $$;

create or replace function public.link_delete_catalog_item(
  p_slug text, p_secret text, p_item_id uuid) returns boolean
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; n int;
begin
  v := public.link_auth_profile(p_slug, p_secret);
  delete from public.link_catalog_items where id=p_item_id and profile_id=v.id;
  get diagnostics n = row_count; return n > 0;
end $$;

-- ------------------------------------------------------------ appointments
create or replace function public.link_request_appointment(
  p_slug text, p_request jsonb) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; r public.link_appointment_requests; v_phone text;
begin
  select * into v from public.link_profiles
  where slug=lower(trim(coalesce(p_slug,''))) or short_slug=lower(trim(coalesce(p_slug,'')));
  if v.id is null or public.link_effective_status(v) not in ('active','trial') then
    raise exception 'page is not accepting appointment requests';
  end if;
  if p_request is null or pg_column_size(p_request) > 5000 then raise exception 'invalid request'; end if;
  if char_length(trim(coalesce(p_request->>'customer_name',''))) < 1 then raise exception 'name is required'; end if;
  v_phone := trim(coalesce(p_request->>'phone',''));
  if char_length(public.link_phone_key(v_phone)) < 10 then raise exception 'valid phone is required'; end if;
  if (p_request->>'preferred_at')::timestamptz is not null
     and ((p_request->>'preferred_at')::timestamptz < now() - interval '1 hour'
          or (p_request->>'preferred_at')::timestamptz > now() + interval '90 days') then
    raise exception 'preferred time must be within the next 90 days';
  end if;
  -- Anti-spam: max 3/hour for same phone on this page, 10/day overall.
  if (select count(*) from public.link_appointment_requests
      where profile_id=v.id and public.link_phone_key(phone)=public.link_phone_key(v_phone)
        and created_at > now()-interval '1 hour') >= 3 then
    raise exception 'too many appointment requests, please try again later';
  end if;
  if (select count(*) from public.link_appointment_requests
      where public.link_phone_key(phone)=public.link_phone_key(v_phone)
        and created_at > now()-interval '1 day') >= 10 then
    raise exception 'too many appointment requests, please try again later';
  end if;
  insert into public.link_appointment_requests(profile_id,customer_name,phone,service,preferred_at,notes)
  values(v.id,trim(p_request->>'customer_name'),left(v_phone,24),
    nullif(left(p_request->>'service',160),''),
    (p_request->>'preferred_at')::timestamptz,
    nullif(left(p_request->>'notes',1000),''))
  returning * into r;
  return jsonb_build_object('id',r.id,'status',r.status,'created_at',r.created_at);
end $$;

create or replace function public.link_list_appointments(
  p_slug text, p_secret text, p_status text default null, p_limit int default 100)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles;
begin
  v := public.link_auth_profile(p_slug, p_secret);
  return coalesce((select jsonb_agg(to_jsonb(a) - 'profile_id' - 'phone_digits'
                                     order by a.created_at desc)
    from (select * from public.link_appointment_requests
          where profile_id=v.id and (p_status is null or status=p_status)
          order by created_at desc limit least(greatest(coalesce(p_limit,100),1),500)) a),
    '[]'::jsonb);
end $$;

create or replace function public.link_update_appointment(
  p_slug text, p_secret text, p_appointment_id uuid, p_status text) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; r public.link_appointment_requests;
begin
  v := public.link_auth_profile(p_slug, p_secret);
  if p_status not in ('pending','confirmed','rejected','cancelled','done') then
    raise exception 'invalid appointment status';
  end if;
  update public.link_appointment_requests
  set status=p_status, updated_at=now()
  where id=p_appointment_id and profile_id=v.id
  returning * into r;
  if r.id is null then raise exception 'appointment not found'; end if;
  return to_jsonb(r) - 'profile_id' - 'phone_digits';
end $$;

-- ---------------------------------------------------------------- coupons
create or replace function public.link_owner_upsert_coupon(
  p_owner_secret text, p_coupon jsonb) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare r public.link_coupons; v_code text := upper(trim(coalesce(p_coupon->>'code','')));
begin
  perform public.link_require_owner(p_owner_secret);
  if v_code !~ '^[A-Z0-9][A-Z0-9_-]{2,39}$' then raise exception 'invalid coupon code'; end if;
  insert into public.link_coupons(code,discount_type,discount_value,plan,max_uses,starts_at,expires_at,is_active,notes)
  values(v_code,p_coupon->>'discount_type',(p_coupon->>'discount_value')::numeric,
    nullif(p_coupon->>'plan',''),(p_coupon->>'max_uses')::int,
    (p_coupon->>'starts_at')::timestamptz,(p_coupon->>'expires_at')::timestamptz,
    coalesce((p_coupon->>'is_active')::boolean,true),
    nullif(left(p_coupon->>'notes',500),''))
  on conflict(code) do update set
    discount_type=excluded.discount_type, discount_value=excluded.discount_value,
    plan=excluded.plan, max_uses=excluded.max_uses, starts_at=excluded.starts_at,
    expires_at=excluded.expires_at, is_active=excluded.is_active, notes=excluded.notes,
    updated_at=now()
  returning * into r;
  return to_jsonb(r);
end $$;

create or replace function public.link_owner_list_coupons(p_owner_secret text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
begin
  perform public.link_require_owner(p_owner_secret);
  return coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at desc)
                   from public.link_coupons c), '[]'::jsonb);
end $$;

create or replace function public.link_owner_delete_coupon(
  p_owner_secret text, p_code text) returns boolean
language plpgsql security definer set search_path=public,extensions as $$
declare n int;
begin
  perform public.link_require_owner(p_owner_secret);
  delete from public.link_coupons where code=upper(trim(coalesce(p_code,'')));
  get diagnostics n = row_count; return n > 0;
end $$;

-- Public validation only (does not consume a use; consumption happens
-- atomically inside link_create_order).
create or replace function public.link_validate_coupon(
  p_code text, p_plan text default null, p_total_amount numeric default null)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare c public.link_coupons; v_discount numeric;
begin
  select * into c from public.link_coupons
  where code=upper(trim(coalesce(p_code,''))) and is_active
    and (starts_at is null or starts_at <= now())
    and (expires_at is null or expires_at > now())
    and (max_uses is null or used_count < max_uses)
    and (plan is null or p_plan is null or plan = p_plan);
  if c.id is null then
    return jsonb_build_object('valid',false,'message','الكوبون غير صالح أو منتهي');
  end if;
  if p_total_amount is not null and p_total_amount > 0 then
    v_discount := case when c.discount_type='percent'
                       then round(p_total_amount*c.discount_value/100,2)
                       else least(c.discount_value,p_total_amount) end;
  end if;
  return jsonb_build_object('valid',true,'code',c.code,'discount_type',c.discount_type,
    'discount_value',c.discount_value,'discount_amount',v_discount,
    'final_amount',case when v_discount is not null then p_total_amount-v_discount end,
    'expires_at',c.expires_at);
end $$;

-- ------------------------------------------------------------------ orders
create or replace function public.link_create_order(p_order jsonb) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_orders; v_deposit numeric; v_phone text; v_slug text;
        c public.link_coupons; v_total numeric; v_discount numeric := 0;
begin
  if p_order is null or pg_column_size(p_order) > 120000 then raise exception 'invalid order payload'; end if;
  if char_length(trim(coalesce(p_order->>'customer_name',''))) < 1 then raise exception 'business name is required'; end if;
  v_phone := trim(coalesce(p_order->>'phone',''));
  if char_length(v_phone) < 7 or char_length(public.link_phone_key(v_phone)) < 10 then
    raise exception 'valid WhatsApp phone is required';
  end if;
  if coalesce(p_order->>'plan','') not in ('basic','pro','vip') then raise exception 'invalid plan'; end if;
  if coalesce(p_order->'client_data'->>'template','') not in
     ('restaurant','cafe','shop','library','clinic','salon','company','personal') then
    raise exception 'invalid activity template';
  end if;
  if lower(coalesce(p_order->'client_data'->>'preview_confirmed','false')) not in ('true','t','1','yes') then
    raise exception 'preview confirmation is required before deposit';
  end if;
  begin v_deposit := (p_order->>'deposit_amount')::numeric;
  exception when others then raise exception 'deposit amount must be exactly 200 EGP'; end;
  if v_deposit is distinct from 200 then raise exception 'deposit amount must be exactly 200 EGP'; end if;
  if coalesce(p_order->>'deposit_method','') not in ('vodafone_cash','instapay') then
    raise exception 'deposit method is required';
  end if;
  if char_length(trim(coalesce(p_order->>'deposit_sender',''))) < 7 then
    raise exception 'deposit sender number is required';
  end if;
  if char_length(trim(coalesce(p_order->>'deposit_reference',''))) < 3 then
    raise exception 'deposit reference or transfer time is required';
  end if;
  if lower(coalesce(p_order->>'deposit_confirmed','false')) not in ('true','t','1','yes') then
    raise exception 'deposit confirmation is required';
  end if;
  v_slug := nullif(regexp_replace(lower(trim(coalesce(p_order->>'requested_slug',''))),'[^a-z0-9-]+','-','g'),'');
  v_slug := nullif(trim(both '-' from coalesce(v_slug,'')),'');
  if v_slug is null or char_length(v_slug) < 3 then
    v_slug := 'page-' || right(public.link_phone_key(v_phone),4);
  end if;
  -- Idempotent retry: same phone + slug pending returns the saved order.
  select * into v from public.link_orders
   where public.link_phone_key(phone)=public.link_phone_key(v_phone)
     and requested_slug=v_slug and status='pending'
     and created_at > now()-interval '1 day'
   order by created_at desc limit 1;
  if v.id is not null then
    return jsonb_build_object('id',v.id,'order_code',upper(left(v.id::text,8)),
      'status',v.status,'deposit_amount',v.deposit_amount,'coupon_code',v.coupon_code,
      'discount_amount',v.discount_amount,'total_amount',v.total_amount,
      'balance',case when v.total_amount is not null
                     then greatest(v.total_amount-v.discount_amount-v.paid_amount,0) end,
      'already_saved',true);
  end if;
  -- Auto-suffix a taken slug instead of failing the order.
  declare v_base text := v_slug; v_n int := 2;
  begin
    while exists (select 1 from public.link_profiles where slug=v_slug or short_slug=v_slug)
       or exists (select 1 from public.link_orders where requested_slug=v_slug and status='pending') loop
      v_slug := left(v_base,46) || '-' || v_n; v_n := v_n + 1;
      if v_n > 50 then raise exception 'slug already taken'; end if;
    end loop;
  end;
  -- Anti-spam (phone + window + slug; no IP stored):
  --  max 3 orders/hour per phone, no duplicate pending phone+slug in 24h,
  --  max 5 orders/day per requested slug.
  if (select count(*) from public.link_orders
      where public.link_phone_key(phone)=public.link_phone_key(v_phone)
        and created_at > now()-interval '1 hour') >= 3 then
    raise exception 'too many orders from this phone, please try again later';
  end if;
  if v_slug is not null and (select count(*) from public.link_orders
      where requested_slug=v_slug and created_at > now()-interval '1 day') >= 5 then
    raise exception 'too many orders for this slug today, please try again later';
  end if;
  -- Coupon: validate + consume atomically (row lock).
  begin v_total := nullif(trim(coalesce(p_order->>'total_amount','')),'')::numeric;
  exception when others then v_total := null; end;
  if v_total is not null and (v_total < 0 or v_total > 1000000) then
    raise exception 'invalid total amount';
  end if;
  if nullif(trim(coalesce(p_order->>'coupon_code','')),'') is not null then
    select * into c from public.link_coupons
    where code=upper(trim(p_order->>'coupon_code')) for update;
    if c.id is null or not c.is_active
       or (c.starts_at is not null and c.starts_at > now())
       or (c.expires_at is not null and c.expires_at <= now())
       or (c.max_uses is not null and c.used_count >= c.max_uses)
       or (c.plan is not null and c.plan <> p_order->>'plan') then
      raise exception 'coupon is invalid, expired, or not for this plan';
    end if;
    if v_total is not null and v_total > 0 then
      v_discount := case when c.discount_type='percent'
                         then round(v_total*c.discount_value/100,2)
                         else least(c.discount_value,v_total) end;
    end if;
    update public.link_coupons set used_count=used_count+1, updated_at=now() where id=c.id;
  end if;
  insert into public.link_orders(requested_slug,customer_name,phone,plan,notes,client_data,
    deposit_amount,deposit_method,deposit_sender,deposit_reference,deposit_confirmed,
    coupon_code,discount_amount,total_amount,paid_amount)
  values(v_slug,trim(p_order->>'customer_name'),v_phone,p_order->>'plan',
    nullif(left(p_order->>'notes',1000),''),coalesce(p_order->'client_data','{}'::jsonb),
    200,p_order->>'deposit_method',left(trim(p_order->>'deposit_sender'),64),
    left(trim(p_order->>'deposit_reference'),200),true,
    c.code,v_discount,v_total,200)
  returning * into v;
  return jsonb_build_object('id',v.id,'order_code',upper(left(v.id::text,8)),
    'status',v.status,'deposit_amount',v.deposit_amount,'coupon_code',v.coupon_code,
    'discount_amount',v.discount_amount,'total_amount',v.total_amount,
    'balance',case when v.total_amount is not null
                   then greatest(v.total_amount-v.discount_amount-v.paid_amount,0) end);
end $$;

-- Customer order tracking: order code + the same phone used in the order.
-- Returns no client_data, deposit sender/reference, or other customers' data.
create or replace function public.link_order_status(p_order_code text, p_phone text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_orders; v_code text := lower(trim(coalesce(p_order_code,'')));
begin
  if v_code !~ '^[0-9a-f]{8}$' or char_length(public.link_phone_key(p_phone)) < 10 then
    raise exception 'order not found for this code and phone';
  end if;
  select * into v from public.link_orders
  where left(id::text,8)=v_code
    and public.link_phone_key(phone)=public.link_phone_key(p_phone);
  if v.id is null then raise exception 'order not found for this code and phone'; end if;
  return jsonb_build_object(
    'order_code',upper(left(v.id::text,8)),'status',v.status,'plan',v.plan,
    'requested_slug',v.requested_slug,'customer_name',v.customer_name,
    'deposit_amount',v.deposit_amount,'coupon_code',v.coupon_code,
    'discount_amount',v.discount_amount,'total_amount',v.total_amount,
    'paid_amount',v.paid_amount,
    'balance',case when v.total_amount is not null
                   then greatest(v.total_amount-v.discount_amount-v.paid_amount,0) end,
    'message',case v.status
      when 'pending' then 'طلبك وصل وجارٍ مراجعة العربون'
      when 'paid' then 'تم تأكيد العربون وجارٍ تجهيز صفحتك'
      when 'activated' then 'صفحتك مفعّلة، بالتوفيق'
      when 'rejected' then 'تعذّر قبول الطلب، برجاء التواصل معنا'
      when 'cancelled' then 'تم إلغاء الطلب'
      else v.status end,
    'created_at',v.created_at,'updated_at',v.updated_at);
end $$;

create or replace function public.link_owner_get_order(p_owner_secret text, p_order_id uuid)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_orders;
begin
  perform public.link_require_owner(p_owner_secret);
  select * into v from public.link_orders where id=p_order_id;
  if v.id is null then raise exception 'order not found'; end if;
  return (to_jsonb(v) - 'phone_digits')
    || jsonb_build_object('order_code',upper(left(v.id::text,8)),
      'balance',case when v.total_amount is not null
                     then greatest(v.total_amount-v.discount_amount-v.paid_amount,0) end);
end $$;

create or replace function public.link_owner_list_orders(
  p_owner_secret text, p_status text default null, p_limit int default 100)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
begin
  perform public.link_require_owner(p_owner_secret);
  return coalesce((select jsonb_agg(x order by (x->>'created_at') desc) from
    (select (to_jsonb(o) - 'phone_digits' - 'client_data')
       || jsonb_build_object('order_code',upper(left(o.id::text,8)),
          'balance',case when o.total_amount is not null
                         then greatest(o.total_amount-o.discount_amount-o.paid_amount,0) end) x
     from public.link_orders o
     where p_status is null or o.status=p_status
     order by o.created_at desc limit least(greatest(coalesce(p_limit,100),1),500)) s),
    '[]'::jsonb);
end $$;

create or replace function public.link_owner_update_order(
  p_owner_secret text, p_order_id uuid, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_orders;
begin
  perform public.link_require_owner(p_owner_secret);
  if nullif(p_patch->>'status','') is not null
     and p_patch->>'status' not in ('pending','paid','activated','rejected','cancelled') then
    raise exception 'invalid order status';
  end if;
  update public.link_orders set
    status=coalesce(nullif(p_patch->>'status',''),status),
    total_amount=case when p_patch ? 'total_amount'
                      then (p_patch->>'total_amount')::numeric else total_amount end,
    paid_amount=coalesce((p_patch->>'paid_amount')::numeric,paid_amount),
    notes=case when p_patch ? 'notes' then nullif(left(p_patch->>'notes',1000),'') else notes end,
    updated_at=now()
  where id=p_order_id
  returning * into v;
  if v.id is null then raise exception 'order not found'; end if;
  insert into public.link_audit(profile_id,action,actor,details)
  values(null,'order_update','owner',
         jsonb_build_object('order_id',v.id,'status',v.status));
  return (to_jsonb(v) - 'phone_digits')
    || jsonb_build_object('order_code',upper(left(v.id::text,8)),
      'balance',case when v.total_amount is not null
                     then greatest(v.total_amount-v.discount_amount-v.paid_amount,0) end);
end $$;

-- ------------------------------------------------------- owner dashboard
create or replace function public.link_owner_expiry_alerts(
  p_owner_secret text, p_days int default 14) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
begin
  perform public.link_require_owner(p_owner_secret);
  return coalesce((select jsonb_agg(x order by (x->>'days_remaining')::int) from
    (select jsonb_build_object(
       'slug',p.slug,'business_name',p.business_name,'plan',p.plan,
       'status',public.link_effective_status(p),
       'trial_expires_at',p.trial_expires_at,'expires_at',p.expires_at,
       'days_remaining',greatest(ceil(extract(epoch from
          coalesce(case when public.link_effective_status(p)='trial'
                        then p.trial_expires_at end, p.expires_at) - now())/86400)::int,0),
       'balance',greatest(p.total_amount-p.paid_amount,0)) x
     from public.link_profiles p
     where public.link_effective_status(p) in ('trial','active','expired')
       and coalesce(case when public.link_effective_status(p)='trial'
                         then p.trial_expires_at end, p.expires_at) is not null
       and coalesce(case when public.link_effective_status(p)='trial'
                         then p.trial_expires_at end, p.expires_at)
           <= now() + make_interval(days => least(greatest(coalesce(p_days,14),0),365))
     order by coalesce(case when public.link_effective_status(p)='trial'
                            then p.trial_expires_at end, p.expires_at)
     limit 200) s), '[]'::jsonb);
end $$;

create or replace function public.link_owner_dashboard(p_owner_secret text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
begin
  perform public.link_require_owner(p_owner_secret);
  return jsonb_build_object(
    'generated_at',now(),
    'clients_total',(select count(*) from public.link_profiles),
    'by_status',coalesce((select jsonb_object_agg(st,c) from
      (select public.link_effective_status(p) st,count(*) c
       from public.link_profiles p group by 1) s),'{}'::jsonb),
    'by_plan',coalesce((select jsonb_object_agg(plan,c) from
      (select plan,count(*) c from public.link_profiles group by plan) s),'{}'::jsonb),
    'money',jsonb_build_object(
      'total_amount',(select coalesce(sum(total_amount),0) from public.link_profiles),
      'deposit_amount',(select coalesce(sum(deposit_amount),0) from public.link_profiles),
      'paid_amount',(select coalesce(sum(paid_amount),0) from public.link_profiles),
      'balance',(select coalesce(sum(greatest(total_amount-paid_amount,0)),0)
                 from public.link_profiles),
      'orders_deposits',(select coalesce(sum(deposit_amount),0) from public.link_orders
                         where status in ('pending','paid','activated'))),
    'orders_by_status',coalesce((select jsonb_object_agg(status,c) from
      (select status,count(*) c from public.link_orders group by status) s),'{}'::jsonb),
    'pending_orders',(select count(*) from public.link_orders where status='pending'),
    'pending_appointments',(select count(*) from public.link_appointment_requests
                            where status='pending'),
    'expiry_alerts',public.link_owner_expiry_alerts(p_owner_secret,14),
    'clients',coalesce((select jsonb_agg(x order by (x->>'created_at') desc) from
      (select jsonb_build_object(
         'slug',p.slug,'short_slug',p.short_slug,'business_name',p.business_name,
         'template',p.template,'plan',p.plan,
         'status',public.link_effective_status(p),'stored_status',p.status,
         'trial_expires_at',p.trial_expires_at,'expires_at',p.expires_at,
         'days_remaining',case
           when public.link_effective_status(p)='trial' and p.trial_expires_at is not null
             then greatest(ceil(extract(epoch from p.trial_expires_at-now())/86400)::int,0)
           when p.expires_at is not null
             then greatest(ceil(extract(epoch from p.expires_at-now())/86400)::int,0) end,
         'total_amount',p.total_amount,'deposit_amount',p.deposit_amount,
         'paid_amount',p.paid_amount,
         'balance',greatest(p.total_amount-p.paid_amount,0),'currency',p.currency,
         'custom_domain',p.custom_domain,'domain_status',p.domain_status,
         'menu_url',p.menu_url,'integration_status',p.integration_status,
         'created_at',p.created_at,'updated_at',p.updated_at) x
       from public.link_profiles p order by p.created_at desc limit 500) s),'[]'::jsonb),
    'recent_orders',public.link_owner_list_orders(p_owner_secret,null,20));
end $$;

-- ---------------------------------------------------------- backup/import
-- Export never includes owner/edit password hashes. Events excluded unless
-- explicitly requested (capped), because they grow unboundedly.
create or replace function public.link_owner_export(
  p_owner_secret text, p_include_events boolean default false) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
begin
  perform public.link_require_owner(p_owner_secret);
  return jsonb_build_object(
    'version',2,'exported_at',now(),
    'profiles',coalesce((select jsonb_agg(x order by (x->>'slug')) from
      (select (to_jsonb(p) - 'edit_secret_hash' - 'id')
         || jsonb_build_object(
              'branches',public.link_branches_json(p.id,false),
              'offers',public.link_offers_json(p.id,false),
              'catalog',public.link_catalog_json(p.id,false)) x
       from public.link_profiles p) s),'[]'::jsonb),
    'coupons',coalesce((select jsonb_agg(to_jsonb(c) - 'id' order by c.code)
                        from public.link_coupons c),'[]'::jsonb),
    'orders',coalesce((select jsonb_agg((to_jsonb(o) - 'phone_digits')
                          order by o.created_at) from public.link_orders o),'[]'::jsonb),
    'appointments',coalesce((select jsonb_agg(
        (to_jsonb(a) - 'phone_digits') || jsonb_build_object('slug',p.slug)
        order by a.created_at)
      from public.link_appointment_requests a
      join public.link_profiles p on p.id=a.profile_id),'[]'::jsonb),
    'events',case when coalesce(p_include_events,false) then
      coalesce((select jsonb_agg(jsonb_build_object('slug',p.slug,
                  'event_type',e.event_type,'button_key',e.button_key,
                  'campaign_source',e.campaign_source,'created_at',e.created_at)
                  order by e.created_at)
        from (select * from public.link_events order by created_at desc limit 50000) e
        join public.link_profiles p on p.id=e.profile_id),'[]'::jsonb)
      else '[]'::jsonb end);
end $$;

-- Import upserts profiles by slug and coupons by code. A brand-new profile
-- needs an "edit_secret" (>=8 chars) in its payload, otherwise it is
-- reported in "skipped" (hashes are never exported/imported). If a profile
-- payload contains branches/offers/catalog keys, those children REPLACE the
-- existing ones for that profile. Orders/appointments/events are exported
-- for records and are NOT re-imported (avoids duplicate deposits).
create or replace function public.link_owner_import(
  p_owner_secret text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare item jsonb; v public.link_profiles; child jsonb;
        v_created int := 0; v_updated int := 0; v_coupons int := 0;
        v_skipped jsonb := '[]'::jsonb;
begin
  perform public.link_require_owner(p_owner_secret);
  if p_payload is null or pg_column_size(p_payload) > 5000000 then
    raise exception 'invalid or too large import payload';
  end if;
  for item in select * from jsonb_array_elements(coalesce(p_payload->'profiles','[]'::jsonb)) loop
    select * into v from public.link_profiles
    where slug=lower(trim(coalesce(item->>'slug','')));
    if v.id is null then
      if char_length(coalesce(item->>'edit_secret','')) < 8 then
        v_skipped := v_skipped || jsonb_build_object('slug',item->>'slug',
          'reason','new profile needs edit_secret >= 8 characters');
        continue;
      end if;
      perform public.link_create_profile(p_owner_secret, item, item->>'edit_secret');
      select * into v from public.link_profiles where slug=lower(trim(item->>'slug'));
      v_created := v_created + 1;
    else
      perform public.link_owner_update_profile(p_owner_secret, v.slug, item - 'slug' - 'edit_secret');
      v_updated := v_updated + 1;
    end if;
    if item ? 'branches' then
      delete from public.link_branches where profile_id=v.id;
      for child in select * from jsonb_array_elements(coalesce(item->'branches','[]'::jsonb)) loop
        perform public.link_upsert_branch(v.slug, p_owner_secret, child - 'id');
      end loop;
    end if;
    if item ? 'offers' then
      delete from public.link_offers where profile_id=v.id;
      for child in select * from jsonb_array_elements(coalesce(item->'offers','[]'::jsonb)) loop
        perform public.link_upsert_offer(v.slug, p_owner_secret, child - 'id');
      end loop;
    end if;
    if item ? 'catalog' then
      delete from public.link_catalog_items where profile_id=v.id;
      for child in select * from jsonb_array_elements(coalesce(item->'catalog','[]'::jsonb)) loop
        perform public.link_upsert_catalog_item(v.slug, p_owner_secret, child - 'id');
      end loop;
    end if;
  end loop;
  for item in select * from jsonb_array_elements(coalesce(p_payload->'coupons','[]'::jsonb)) loop
    perform public.link_owner_upsert_coupon(p_owner_secret, item);
    v_coupons := v_coupons + 1;
  end loop;
  insert into public.link_audit(profile_id,action,actor,details)
  values(null,'import','owner',jsonb_build_object(
    'created',v_created,'updated',v_updated,'coupons',v_coupons,
    'skipped',jsonb_array_length(v_skipped)));
  return jsonb_build_object('profiles_created',v_created,'profiles_updated',v_updated,
    'coupons_upserted',v_coupons,'skipped',v_skipped,
    'orders_not_imported',jsonb_array_length(coalesce(p_payload->'orders','[]'::jsonb)),
    'appointments_not_imported',jsonb_array_length(coalesce(p_payload->'appointments','[]'::jsonb)));
end $$;

-- ------------------------------------------------------------------ grants
-- Helpers: not callable directly by anon/authenticated (SECURITY DEFINER
-- RPCs above still use them internally).
revoke all on function
  public.link_effective_status(public.link_profiles),
  public.link_clean_campaign(text), public.link_phone_key(text),
  public.link_assert_https(text,text), public.link_assert_no_secrets(jsonb),
  public.link_owner_ok(text), public.link_require_owner(text),
  public.link_auth_profile(text,text),
  public.link_branches_json(uuid,boolean), public.link_offers_json(uuid,boolean),
  public.link_catalog_json(uuid,boolean),
  public.link_public_json(public.link_profiles)
  from public, anon, authenticated;

revoke all on function
  public.link_get_profile(text), public.link_get_profile_by_domain(text),
  public.link_track_event(text,text,text,text),
  public.link_stats(text,text), public.link_monthly_report(text,text,date),
  public.link_owner_monthly_report(text,date),
  public.link_create_profile(text,jsonb,text),
  public.link_update_profile(text,text,jsonb),
  public.link_owner_update_profile(text,text,jsonb),
  public.link_get_profile_admin(text,text),
  public.link_upsert_branch(text,text,jsonb), public.link_delete_branch(text,text,uuid),
  public.link_upsert_offer(text,text,jsonb), public.link_delete_offer(text,text,uuid),
  public.link_upsert_catalog_item(text,text,jsonb),
  public.link_delete_catalog_item(text,text,uuid),
  public.link_request_appointment(text,jsonb),
  public.link_list_appointments(text,text,text,int),
  public.link_update_appointment(text,text,uuid,text),
  public.link_owner_upsert_coupon(text,jsonb), public.link_owner_list_coupons(text),
  public.link_owner_delete_coupon(text,text),
  public.link_validate_coupon(text,text,numeric),
  public.link_create_order(jsonb), public.link_slug_available(text), public.link_order_status(text,text),
  public.link_owner_get_order(text,uuid),
  public.link_owner_list_orders(text,text,int),
  public.link_owner_update_order(text,uuid,jsonb),
  public.link_owner_expiry_alerts(text,int), public.link_owner_dashboard(text),
  public.link_owner_export(text,boolean), public.link_owner_import(text,jsonb)
  from public;
grant execute on function
  public.link_get_profile(text), public.link_get_profile_by_domain(text),
  public.link_track_event(text,text,text,text),
  public.link_stats(text,text), public.link_monthly_report(text,text,date),
  public.link_owner_monthly_report(text,date),
  public.link_create_profile(text,jsonb,text),
  public.link_update_profile(text,text,jsonb),
  public.link_owner_update_profile(text,text,jsonb),
  public.link_get_profile_admin(text,text),
  public.link_upsert_branch(text,text,jsonb), public.link_delete_branch(text,text,uuid),
  public.link_upsert_offer(text,text,jsonb), public.link_delete_offer(text,text,uuid),
  public.link_upsert_catalog_item(text,text,jsonb),
  public.link_delete_catalog_item(text,text,uuid),
  public.link_request_appointment(text,jsonb),
  public.link_list_appointments(text,text,text,int),
  public.link_update_appointment(text,text,uuid,text),
  public.link_owner_upsert_coupon(text,jsonb), public.link_owner_list_coupons(text),
  public.link_owner_delete_coupon(text,text),
  public.link_validate_coupon(text,text,numeric),
  public.link_create_order(jsonb), public.link_slug_available(text), public.link_order_status(text,text),
  public.link_owner_get_order(text,uuid),
  public.link_owner_list_orders(text,text,int),
  public.link_owner_update_order(text,uuid,jsonb),
  public.link_owner_expiry_alerts(text,int), public.link_owner_dashboard(text),
  public.link_owner_export(text,boolean), public.link_owner_import(text,jsonb)
  to anon, authenticated;
