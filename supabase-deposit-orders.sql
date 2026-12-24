-- Mandatory fixed 200 EGP deposit orders for Hamzat Wasl. Idempotent.
alter table public.link_orders add column if not exists client_data jsonb not null default '{}'::jsonb;
alter table public.link_orders add column if not exists deposit_amount numeric(10,2);
alter table public.link_orders add column if not exists deposit_method text;
alter table public.link_orders add column if not exists deposit_sender text;
alter table public.link_orders add column if not exists deposit_reference text;
alter table public.link_orders add column if not exists deposit_confirmed boolean not null default false;
alter table public.link_orders add column if not exists updated_at timestamptz not null default now();
do $$ begin
  alter table public.link_orders add constraint link_orders_deposit_method_check
    check (deposit_method is null or deposit_method in ('vodafone_cash','instapay'));
exception when duplicate_object then null; end $$;
alter table public.link_orders enable row level security;
revoke all on public.link_orders from anon, authenticated;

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

revoke all on function public.link_create_order(jsonb), public.link_owner_get_order(text,uuid) from public;
grant execute on function public.link_create_order(jsonb), public.link_owner_get_order(text,uuid) to anon, authenticated;
