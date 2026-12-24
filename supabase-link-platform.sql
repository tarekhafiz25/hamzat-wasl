-- Links-page platform schema. Idempotent. QR/NFC encodes only stable slug URL.
create extension if not exists pgcrypto;

create table if not exists public.link_platform_config (
  id int primary key check (id=1),
  owner_secret_hash text,
  updated_at timestamptz not null default now()
);
insert into public.link_platform_config(id) values(1) on conflict(id) do nothing;

create table if not exists public.link_profiles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'),
  business_name text not null check (char_length(business_name) between 1 and 120),
  template text not null default 'shop' check (template in ('restaurant','cafe','shop','library','clinic','salon','company','personal')),
  plan text not null default 'basic' check (plan in ('basic','pro','vip')),
  status text not null default 'active' check (status in ('pending','active','disabled')),
  colors jsonb not null default '{"primary":"#0e7c3e","accent":"#c9a227","bg":"#f7fbf5"}'::jsonb,
  logo_url text,
  data jsonb not null default '{}'::jsonb,
  buttons jsonb not null default '[]'::jsonb,
  custom_domain text,
  edit_secret_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.link_events (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.link_profiles(id) on delete cascade,
  event_type text not null check (event_type in ('view','click')),
  button_key text check (button_key is null or char_length(button_key)<=40),
  created_at timestamptz not null default now()
);
create index if not exists link_events_profile_time_idx on public.link_events(profile_id, created_at desc);

create table if not exists public.link_orders (
  id uuid primary key default gen_random_uuid(),
  requested_slug text,
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  phone text not null check (char_length(phone) between 7 and 24),
  plan text not null default 'basic' check (plan in ('basic','pro','vip')),
  notes text check (notes is null or char_length(notes)<=1000),
  status text not null default 'pending' check (status in ('pending','paid','activated','rejected')),
  client_data jsonb not null default '{}'::jsonb,
  deposit_amount numeric(10,2),
  deposit_method text check (deposit_method is null or deposit_method in ('vodafone_cash','instapay')),
  deposit_sender text,
  deposit_reference text,
  deposit_confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.link_audit (
  id bigint generated always as identity primary key,
  profile_id uuid references public.link_profiles(id) on delete set null,
  action text not null,
  actor text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.link_prevent_slug_change() returns trigger
language plpgsql as $$
begin
  if new.slug is distinct from old.slug then
    raise exception 'slug is immutable: QR/NFC link must stay fixed';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists link_profiles_slug_immutable on public.link_profiles;
create trigger link_profiles_slug_immutable before update on public.link_profiles
for each row execute function public.link_prevent_slug_change();

alter table public.link_platform_config enable row level security;
alter table public.link_profiles enable row level security;
alter table public.link_events enable row level security;
alter table public.link_orders enable row level security;
alter table public.link_audit enable row level security;
revoke all on public.link_platform_config, public.link_profiles, public.link_events, public.link_orders, public.link_audit from anon, authenticated;

create or replace function public.link_public_json(p public.link_profiles) returns jsonb
language sql stable as $$
  select jsonb_build_object('slug',p.slug,'business_name',p.business_name,'template',p.template,
    'plan',p.plan,'status',p.status,'colors',p.colors,'logo_url',p.logo_url,'data',p.data,
    'buttons',p.buttons,'custom_domain',p.custom_domain,'updated_at',p.updated_at)
$$;

create or replace function public.link_get_profile(p_slug text) returns jsonb
language sql security definer set search_path=public,extensions as $$
  select public.link_public_json(p) from public.link_profiles p
  where p.slug=lower(trim(p_slug)) and p.status='active'
$$;

create or replace function public.link_owner_ok(p_owner_secret text) returns boolean
language sql security definer set search_path=public,extensions as $$
  select coalesce((select owner_secret_hash is not null and owner_secret_hash = extensions.crypt(p_owner_secret, owner_secret_hash)
                   from public.link_platform_config where id=1), false)
$$;

create or replace function public.link_create_profile(p_owner_secret text, p_profile jsonb, p_edit_secret text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles;
begin
  if not public.link_owner_ok(p_owner_secret) then raise exception 'owner secret not configured or incorrect'; end if;
  if char_length(coalesce(p_edit_secret,'')) < 8 then raise exception 'client edit password must be at least 8 characters'; end if;
  insert into public.link_profiles(slug,business_name,template,plan,status,colors,logo_url,data,buttons,custom_domain,edit_secret_hash)
  values(lower(trim(p_profile->>'slug')), p_profile->>'business_name', coalesce(p_profile->>'template','shop'),
    coalesce(p_profile->>'plan','basic'), coalesce(p_profile->>'status','active'),
    coalesce(p_profile->'colors','{}'::jsonb), nullif(p_profile->>'logo_url',''),
    coalesce(p_profile->'data','{}'::jsonb), coalesce(p_profile->'buttons','[]'::jsonb),
    nullif(p_profile->>'custom_domain',''), extensions.crypt(p_edit_secret, extensions.gen_salt('bf')))
  returning * into v;
  insert into public.link_audit(profile_id,action,actor,details) values(v.id,'create','owner',jsonb_build_object('slug',v.slug));
  return public.link_public_json(v);
end $$;

create or replace function public.link_update_profile(p_slug text, p_edit_secret text, p_patch jsonb)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles;
begin
  -- Slug, plan, status and custom_domain are deliberately not client-editable.
  update public.link_profiles set
    business_name=coalesce(nullif(p_patch->>'business_name',''),business_name),
    template=coalesce(nullif(p_patch->>'template',''),template),
    colors=coalesce(p_patch->'colors',colors),
    logo_url=case when p_patch ? 'logo_url' then nullif(p_patch->>'logo_url','') else logo_url end,
    data=coalesce(p_patch->'data',data),
    buttons=coalesce(p_patch->'buttons',buttons)
  where slug=lower(trim(p_slug)) and edit_secret_hash=extensions.crypt(p_edit_secret, edit_secret_hash)
  returning * into v;
  if v.id is null then raise exception 'incorrect slug or edit password'; end if;
  insert into public.link_audit(profile_id,action,actor,details) values(v.id,'update','client',jsonb_build_object('slug',v.slug));
  return public.link_public_json(v);
end $$;

create or replace function public.link_track_event(p_slug text, p_event_type text, p_button_key text default null)
returns void language plpgsql security definer set search_path=public,extensions as $$
declare v_id uuid;
begin
  if p_event_type not in ('view','click') then raise exception 'invalid event'; end if;
  select id into v_id from public.link_profiles where slug=lower(trim(p_slug)) and status='active';
  if v_id is null then return; end if;
  insert into public.link_events(profile_id,event_type,button_key) values(v_id,p_event_type,left(p_button_key,40));
end $$;

create or replace function public.link_stats(p_slug text, p_edit_secret text) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_profiles; result jsonb;
begin
  select * into v from public.link_profiles where slug=lower(trim(p_slug))
    and edit_secret_hash=extensions.crypt(p_edit_secret, edit_secret_hash);
  if v.id is null then raise exception 'incorrect slug or edit password'; end if;
  select jsonb_build_object(
    'views',count(*) filter(where event_type='view'),
    'clicks',count(*) filter(where event_type='click'),
    'by_button',coalesce((select jsonb_object_agg(button_key,c) from
      (select button_key,count(*) c from public.link_events where profile_id=v.id and event_type='click' and button_key is not null group by button_key) s),'{}'::jsonb)
  ) into result from public.link_events where profile_id=v.id;
  return result;
end $$;

drop function if exists public.link_create_order(jsonb);
create or replace function public.link_create_order(p_order jsonb) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_orders; v_deposit numeric;
begin
  if p_order is null or pg_column_size(p_order) > 30000 then raise exception 'invalid order payload'; end if;
  if char_length(trim(coalesce(p_order->>'customer_name',''))) < 1 then raise exception 'business name is required'; end if;
  if char_length(trim(coalesce(p_order->>'phone',''))) < 7 then raise exception 'WhatsApp phone is required'; end if;
  if coalesce(p_order->>'plan','') not in ('basic','pro','vip') then raise exception 'invalid plan'; end if;
  if coalesce(p_order->'client_data'->>'template','') not in ('restaurant','cafe','shop','library','clinic','salon','company','personal') then raise exception 'invalid activity template'; end if;
  if coalesce((p_order->'client_data'->>'preview_confirmed')::boolean,false) is not true then raise exception 'preview confirmation is required before deposit'; end if;
  begin v_deposit := (p_order->>'deposit_amount')::numeric;
  exception when others then raise exception 'deposit amount must be exactly 200 EGP'; end;
  if v_deposit is distinct from 200 then raise exception 'deposit amount must be exactly 200 EGP'; end if;
  if coalesce(p_order->>'deposit_method','') not in ('vodafone_cash','instapay') then raise exception 'deposit method is required'; end if;
  if char_length(trim(coalesce(p_order->>'deposit_sender',''))) < 7 then raise exception 'deposit sender number is required'; end if;
  if char_length(trim(coalesce(p_order->>'deposit_reference',''))) < 3 then raise exception 'deposit reference or transfer time is required'; end if;
  if coalesce((p_order->>'deposit_confirmed')::boolean,false) is not true then raise exception 'deposit confirmation is required'; end if;
  insert into public.link_orders(requested_slug,customer_name,phone,plan,notes,client_data,deposit_amount,deposit_method,deposit_sender,deposit_reference,deposit_confirmed)
  values(nullif(lower(trim(p_order->>'requested_slug')),''),trim(p_order->>'customer_name'),trim(p_order->>'phone'),
         p_order->>'plan',nullif(left(p_order->>'notes',1000),''),coalesce(p_order->'client_data','{}'::jsonb),
         200,p_order->>'deposit_method',left(trim(p_order->>'deposit_sender'),64),left(trim(p_order->>'deposit_reference'),200),true)
  returning * into v;
  return jsonb_build_object('id',v.id,'order_code',upper(left(v.id::text,8)),'status',v.status,'deposit_amount',v.deposit_amount);
end $$;

create or replace function public.link_owner_get_order(p_owner_secret text, p_order_id uuid) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v public.link_orders;
begin
  if not public.link_owner_ok(p_owner_secret) then raise exception 'owner secret incorrect'; end if;
  select * into v from public.link_orders where id=p_order_id;
  if v.id is null then raise exception 'order not found'; end if;
  return jsonb_build_object('id',v.id,'order_code',upper(left(v.id::text,8)),'requested_slug',v.requested_slug,
    'customer_name',v.customer_name,'phone',v.phone,'plan',v.plan,'notes',v.notes,'status',v.status,
    'client_data',v.client_data,'deposit_amount',v.deposit_amount,'deposit_method',v.deposit_method,
    'deposit_sender',v.deposit_sender,'deposit_reference',v.deposit_reference,'deposit_confirmed',v.deposit_confirmed,
    'created_at',v.created_at);
end $$;


revoke all on function public.link_get_profile(text), public.link_create_profile(text,jsonb,text),
  public.link_update_profile(text,text,jsonb), public.link_track_event(text,text,text),
  public.link_stats(text,text), public.link_create_order(jsonb), public.link_owner_get_order(text,uuid) from public;
grant execute on function public.link_get_profile(text), public.link_create_profile(text,jsonb,text),
  public.link_update_profile(text,text,jsonb), public.link_track_event(text,text,text),
  public.link_stats(text,text), public.link_create_order(jsonb), public.link_owner_get_order(text,uuid) to anon, authenticated;
-- Owner activation (run once in SQL editor with a strong password chosen by owner):
-- update public.link_platform_config set owner_secret_hash=extensions.crypt('CHANGE_ME_STRONG_OWNER_PASSWORD',extensions.gen_salt('bf')),updated_at=now() where id=1;
