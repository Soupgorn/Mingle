alter table public.coin_ledger drop constraint coin_ledger_reason_check;
alter table public.coin_ledger add constraint coin_ledger_reason_check
  check (reason in ('topup','purchase','quest'));

create table public.daily_quest_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  quest_date date not null,
  own_message boolean not null default false,
  peer_message boolean not null default false,
  claimed_at timestamptz,
  primary key (user_id,quest_date)
);
alter table public.daily_quest_progress enable row level security;
revoke all on public.daily_quest_progress from public,anon,authenticated;
grant select on public.daily_quest_progress to authenticated;
grant all on public.daily_quest_progress to service_role;
create policy daily_quest_read_self on public.daily_quest_progress for select to authenticated
  using ((select auth.uid()) = user_id);

create function public.record_daily_quest_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  sender_id uuid;
  peer_id uuid;
  local_day date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if new.kind <> 'text' then return new; end if;
  select user_id into sender_id from public.room_members where room_id=new.room_id and slot=new.sender;
  select user_id into peer_id from public.room_members where room_id=new.room_id and slot<>new.sender;
  if sender_id is null or peer_id is null then return new; end if;
  insert into public.daily_quest_progress(user_id,quest_date,own_message)
    values(sender_id,local_day,true)
    on conflict(user_id,quest_date) do update set own_message=true;
  insert into public.daily_quest_progress(user_id,quest_date,peer_message)
    values(peer_id,local_day,true)
    on conflict(user_id,quest_date) do update set peer_message=true;
  return new;
end
$$;
revoke all on function public.record_daily_quest_message() from public,anon,authenticated;
create trigger daily_quest_message_progress after insert on public.messages
  for each row execute function public.record_daily_quest_message();

create function public.claim_daily_quest(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  local_day date := (now() at time zone 'Asia/Bangkok')::date;
  current_balance integer;
begin
  perform 1 from public.daily_quest_progress
    where user_id=p_user and quest_date=local_day and own_message and peer_message and claimed_at is null
    for update;
  if not found then raise exception 'quest-not-ready'; end if;
  update public.daily_quest_progress set claimed_at=now()
    where user_id=p_user and quest_date=local_day and claimed_at is null;
  if not found then raise exception 'quest-already-claimed'; end if;
  insert into public.wallets(user_id) values(p_user) on conflict(user_id) do nothing;
  update public.wallets set balance=balance+300,updated_at=now()
    where user_id=p_user returning balance into current_balance;
  insert into public.coin_ledger(user_id,delta,reason,ref)
    values(p_user,300,'quest','quest:daily:'||p_user::text||':'||local_day::text);
  return jsonb_build_object('balance',current_balance,'reward',300);
end
$$;
revoke all on function public.claim_daily_quest(uuid) from public,anon,authenticated;
grant execute on function public.claim_daily_quest(uuid) to service_role;
