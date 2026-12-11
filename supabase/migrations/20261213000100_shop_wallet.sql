create table public.items (
  id text primary key,
  slot text not null check (slot in ('hat','outfit','frame','bubble')),
  name text not null,
  image text,
  price_coins integer check (price_coins is null or price_coins between 0 and 10000),
  source text not null check (source in ('free','coins','quest')),
  active boolean not null default true,
  check ((source = 'free' and price_coins is null) or
    (source = 'coins' and price_coins is not null) or source = 'quest')
);

insert into public.items (id,slot,name,price_coins,source) values
  ('hat-1','hat','หมวกดอกไม้',null,'free'),
  ('hat-2','hat','หมวกประกาย',null,'free'),
  ('hat-3','hat','หมวกพระจันทร์',null,'free'),
  ('outfit-1','outfit','ชุดม่วง',null,'free'),
  ('outfit-2','outfit','ชุดส้ม',null,'free'),
  ('outfit-3','outfit','ชุดเขียว',null,'free'),
  ('frame-1','frame','กรอบคลาสสิก',null,'free'),
  ('frame-2','frame','กรอบประกาย',null,'free'),
  ('frame-3','frame','กรอบดอกไม้',null,'free'),
  ('bubble-1','bubble','ธีมแชตคลาสสิก',null,'free'),
  ('bubble-2','bubble','ธีมแชตลาเวนเดอร์',null,'free'),
  ('bubble-3','bubble','ธีมแชตส้ม',null,'free'),
  ('hat-star','hat','หมวกดาวตก',100,'coins'),
  ('outfit-cloud','outfit','ชุดเมฆ',150,'coins'),
  ('frame-sunset','frame','กรอบพระอาทิตย์ตก',200,'coins'),
  ('bubble-mint','bubble','ธีมแชตมินต์',100,'coins');

create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table public.coin_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta integer not null check (delta <> 0),
  reason text not null check (reason in ('topup','purchase')),
  ref text not null unique,
  created_at timestamptz not null default now()
);

create table public.inventory (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id text not null references public.items(id),
  acquired_at timestamptz not null default now(),
  primary key (user_id,item_id)
);

create table public.topups (
  stripe_session_id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  pack text not null check (pack in ('pack-100','pack-330','pack-700')),
  coins integer not null check (coins in (100,330,700)),
  amount_thb integer not null check (amount_thb in (35,99,199)),
  status text not null check (status in ('pending','paid','expired')),
  created_at timestamptz not null default now()
);

alter table public.items enable row level security;
alter table public.wallets enable row level security;
alter table public.coin_ledger enable row level security;
alter table public.inventory enable row level security;
alter table public.topups enable row level security;

revoke all on public.items,public.wallets,public.coin_ledger,public.inventory,public.topups
  from public,anon,authenticated;
grant select on public.items to authenticated;
grant select on public.wallets,public.inventory to authenticated;
grant all on public.items,public.wallets,public.coin_ledger,public.inventory,public.topups to service_role;
grant usage,select on sequence public.coin_ledger_id_seq to service_role;

create policy items_read_active on public.items for select to authenticated using (active);
create policy wallets_read_self on public.wallets for select to authenticated using ((select auth.uid()) = user_id);
create policy inventory_read_self on public.inventory for select to authenticated using ((select auth.uid()) = user_id);

alter publication supabase_realtime add table public.wallets;

create function public.buy_item(p_user uuid,p_item text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  item_row public.items;
  current_balance integer;
begin
  select * into item_row from public.items where id=p_item and active and source='coins';
  if not found then raise exception 'item-not-found'; end if;
  insert into public.wallets(user_id) values(p_user) on conflict(user_id) do nothing;
  select balance into current_balance from public.wallets where user_id=p_user for update;
  if exists(select 1 from public.inventory where user_id=p_user and item_id=p_item) then
    raise exception 'already-owned';
  end if;
  if current_balance < item_row.price_coins then raise exception 'insufficient-coins'; end if;

  update public.wallets set balance=balance-item_row.price_coins,updated_at=now()
    where user_id=p_user returning balance into current_balance;
  insert into public.coin_ledger(user_id,delta,reason,ref)
    values(p_user,-item_row.price_coins,'purchase','purchase:'||p_user::text||':'||p_item);
  insert into public.inventory(user_id,item_id) values(p_user,p_item);
  return jsonb_build_object('balance',current_balance,'itemId',p_item);
end
$$;
revoke all on function public.buy_item(uuid,text) from public,anon,authenticated;
grant execute on function public.buy_item(uuid,text) to service_role;
