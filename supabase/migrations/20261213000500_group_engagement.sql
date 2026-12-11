alter table public.group_messages
  add column kind text not null default 'text' check (kind in ('text','icebreaker')),
  add column card_id uuid,
  add constraint group_messages_card_kind_check
    check ((kind = 'text' and card_id is null) or (kind = 'icebreaker' and card_id is not null));
create unique index group_messages_icebreaker_once
  on public.group_messages(room_id,member_id,card_id) where kind = 'icebreaker';

alter table public.group_rooms
  add column icebreaker_cards jsonb not null default '[]'::jsonb,
  add column icebreaker_at timestamptz,
  add column icebreaker_reserved_at timestamptz,
  add column icebreaker_history text[] not null default '{}';

create table public.group_daily_quest_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  quest_date date not null,
  room_id uuid not null references public.group_rooms(id) on delete cascade,
  own_message boolean not null default false,
  primary key (user_id,quest_date,room_id)
);
create index group_daily_quest_room_day on public.group_daily_quest_progress(room_id,quest_date);

-- Claims are retained after short-lived room rows are cleaned up, enforcing one reward per account/day.
create table public.group_daily_quest_claims (
  user_id uuid not null references public.profiles(id) on delete cascade,
  quest_date date not null,
  room_id uuid not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id,quest_date)
);

alter table public.group_daily_quest_progress enable row level security;
alter table public.group_daily_quest_claims enable row level security;
revoke all on public.group_daily_quest_progress,public.group_daily_quest_claims from public,anon,authenticated;
grant all on public.group_daily_quest_progress,public.group_daily_quest_claims to service_role;

create function public.record_group_daily_quest_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  sender_id uuid;
  local_day date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if new.kind <> 'text' then return new; end if;
  select user_id into sender_id from public.group_members
    where id=new.member_id and room_id=new.room_id and left_at is null;
  if sender_id is null then return new; end if;
  insert into public.group_daily_quest_progress(user_id,quest_date,room_id,own_message)
    values(sender_id,local_day,new.room_id,true)
    on conflict(user_id,quest_date,room_id) do update set own_message=true;
  return new;
end
$$;
revoke all on function public.record_group_daily_quest_message() from public,anon,authenticated;
create trigger group_daily_quest_message_progress after insert on public.group_messages
  for each row execute function public.record_group_daily_quest_message();

create function public.group_daily_quest_progress_for(p_user uuid,p_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  local_day date := (now() at time zone 'Asia/Bangkok')::date;
  total_members integer;
  completed_members integer;
  own_complete boolean;
  has_claimed boolean;
begin
  if not exists(select 1 from public.group_members m join public.group_rooms r on r.id=m.room_id
    where m.room_id=p_room and m.user_id=p_user and m.left_at is null and r.ended_at is null)
    then raise exception 'not-member'; end if;

  select count(*)::integer into total_members from public.group_members
    where room_id=p_room and left_at is null;
  select count(*)::integer into completed_members
    from public.group_members m join public.group_daily_quest_progress q
      on q.user_id=m.user_id and q.room_id=m.room_id and q.quest_date=local_day and q.own_message
    where m.room_id=p_room and m.left_at is null;
  select coalesce(own_message,false) into own_complete from public.group_daily_quest_progress
    where user_id=p_user and room_id=p_room and quest_date=local_day;
  own_complete := coalesce(own_complete,false);
  select exists(select 1 from public.group_daily_quest_claims where user_id=p_user and quest_date=local_day)
    into has_claimed;
  return jsonb_build_object('roomId',p_room,'ownProgress',own_complete,'ownTarget',1,
    'completedMembers',completed_members,'totalMembers',total_members,
    'canClaim',own_complete and total_members >= 2 and completed_members=total_members and not has_claimed,
    'claimed',has_claimed,'reward',300);
end
$$;

create function public.claim_group_daily_quest(p_user uuid,p_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  local_day date := (now() at time zone 'Asia/Bangkok')::date;
  total_members integer;
  completed_members integer;
  own_complete boolean;
  current_balance integer;
begin
  if not exists(select 1 from public.group_members m join public.group_rooms r on r.id=m.room_id
    where m.room_id=p_room and m.user_id=p_user and m.left_at is null and r.ended_at is null)
    then raise exception 'not-member'; end if;

  select coalesce(own_message,false) into own_complete from public.group_daily_quest_progress
    where user_id=p_user and room_id=p_room and quest_date=local_day;
  select count(*)::integer into total_members from public.group_members
    where room_id=p_room and left_at is null;
  select count(*)::integer into completed_members
    from public.group_members m join public.group_daily_quest_progress q
      on q.user_id=m.user_id and q.room_id=m.room_id and q.quest_date=local_day and q.own_message
    where m.room_id=p_room and m.left_at is null;
  if not coalesce(own_complete,false) or total_members < 2 or completed_members <> total_members
    then raise exception 'quest-not-ready'; end if;

  insert into public.group_daily_quest_claims(user_id,quest_date,room_id)
    values(p_user,local_day,p_room) on conflict(user_id,quest_date) do nothing;
  if not found then raise exception 'quest-already-claimed'; end if;

  insert into public.wallets(user_id) values(p_user) on conflict(user_id) do nothing;
  update public.wallets set balance=balance+300,updated_at=now()
    where user_id=p_user returning balance into current_balance;
  insert into public.coin_ledger(user_id,delta,reason,ref)
    values(p_user,300,'quest','quest:group:'||p_user::text||':'||local_day::text);
  return jsonb_build_object('balance',current_balance,'reward',300);
end
$$;

create function public.reserve_group_icebreaker(p_user uuid,p_room uuid,p_refresh boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  room public.group_rooms;
begin
  if not exists(select 1 from public.group_members m where m.room_id=p_room and m.user_id=p_user and m.left_at is null)
    then raise exception 'not-member'; end if;
  select * into room from public.group_rooms where id=p_room and ended_at is null for update;
  if not found then raise exception 'peer-left'; end if;

  if not p_refresh and jsonb_array_length(room.icebreaker_cards) > 0 then
    return jsonb_build_object('cards',room.icebreaker_cards,'generatedAt',room.icebreaker_at,
      'shouldGenerate',false,'pending',false);
  end if;
  if room.icebreaker_reserved_at is not null and room.icebreaker_reserved_at > now()-interval '20 seconds' then
    return jsonb_build_object('cards',room.icebreaker_cards,'generatedAt',room.icebreaker_at,
      'shouldGenerate',false,'pending',true,'retryAfter',3);
  end if;
  if p_refresh and room.icebreaker_at is not null and room.icebreaker_at > now()-interval '30 seconds' then
    return jsonb_build_object('error','group-icebreaker-cooldown',
      'retryAfter',greatest(1,ceil(extract(epoch from room.icebreaker_at+interval '30 seconds'-now()))::integer));
  end if;

  update public.group_rooms set icebreaker_reserved_at=now() where id=p_room returning * into room;
  return jsonb_build_object('location',room.location,'history',room.icebreaker_history,
    'cards',room.icebreaker_cards,'generatedAt',room.icebreaker_at,
    'reservedAt',room.icebreaker_reserved_at,'shouldGenerate',true,'pending',false);
end
$$;

create function public.set_group_icebreaker(p_user uuid,p_room uuid,p_reserved_at timestamptz,p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  room public.group_rooms;
  old_texts text[];
begin
  if not exists(select 1 from public.group_members m where m.room_id=p_room and m.user_id=p_user and m.left_at is null)
    then raise exception 'not-member'; end if;
  if p_cards is null or jsonb_typeof(p_cards) <> 'array' or jsonb_array_length(p_cards) not between 1 and 6
    then raise exception 'invalid-card'; end if;
  select * into room from public.group_rooms where id=p_room and ended_at is null for update;
  if not found then raise exception 'peer-left'; end if;
  if room.icebreaker_reserved_at is distinct from p_reserved_at then
    return jsonb_build_object('cards',room.icebreaker_cards,'generatedAt',room.icebreaker_at,'changed',true);
  end if;
  select coalesce(array_agg(item->>'text'),'{}') into old_texts
    from jsonb_array_elements(room.icebreaker_cards) as cards(item);
  update public.group_rooms set icebreaker_cards=p_cards,icebreaker_at=now(),icebreaker_reserved_at=null,
    icebreaker_history=icebreaker_history||old_texts where id=p_room returning * into room;
  return jsonb_build_object('cards',room.icebreaker_cards,'generatedAt',room.icebreaker_at,'changed',false);
end
$$;

create function public.send_group_icebreaker(p_user uuid,p_room uuid,p_card_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  own public.group_members;
  room public.group_rooms;
  chosen_text text;
  sent_id bigint;
  sent_at timestamptz;
begin
  select * into own from public.group_members where room_id=p_room and user_id=p_user and left_at is null;
  if not found then raise exception 'not-member'; end if;
  select * into room from public.group_rooms where id=p_room and ended_at is null;
  if not found then raise exception 'peer-left'; end if;
  select item->>'text' into chosen_text from jsonb_array_elements(room.icebreaker_cards) as cards(item)
    where item->>'id'=p_card_id::text and item->>'source' in ('ai','mock') limit 1;
  if chosen_text is null then raise exception 'invalid-card'; end if;
  if (select count(*) from public.group_messages where room_id=p_room and member_id=own.id
      and created_at>now()-interval '10 seconds') >= 5 then raise exception 'rate-limited'; end if;
  if exists(select 1 from public.group_messages where room_id=p_room and member_id=own.id and card_id=p_card_id)
    then return jsonb_build_object('error','card-already-sent'); end if;

  insert into public.group_messages(room_id,member_id,text,kind,card_id)
    values(p_room,own.id,chosen_text,'icebreaker',p_card_id) returning id,created_at into sent_id,sent_at;
  update public.group_members set last_seen=now(),last_active=now() where id=own.id;
  return jsonb_build_object('id',sent_id,'userId',p_user,'text',chosen_text,'createdAt',sent_at,'kind','icebreaker');
end
$$;

create function public.group_room_read_with_kind(p_user uuid,p_room uuid,p_after bigint default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  own public.group_members;
  room public.group_rooms;
  member_list jsonb;
  message_list jsonb;
begin
  perform pg_advisory_xact_lock(723104116);
  select * into own from public.group_members where room_id=p_room and user_id=p_user;
  if not found then raise exception 'not-member'; end if;
  perform public.expire_group_members(p_room);
  select * into room from public.group_rooms where id=p_room;
  select * into own from public.group_members where id=own.id;
  if own.left_at is not null then
    return jsonb_build_object('status',case when room.ended_at is null then 'left' else 'ended' end,
      'members','[]'::jsonb,'messages','[]'::jsonb,'selfId',own.id);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'alias',alias,'avatar',avatar,'active',left_at is null)
    order by id),'[]'::jsonb) into member_list from public.group_members where room_id=p_room;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'userId',member_id,'text',text,
    'createdAt',created_at,'kind',kind) order by id),'[]'::jsonb) into message_list from (
      select id,member_id,text,created_at,kind from public.group_messages
      where room_id=p_room and id>p_after order by id limit 100
    ) m;
  return jsonb_build_object('status','active','members',member_list,'messages',message_list,'selfId',own.id);
end
$$;

create function public.notify_group_icebreaker() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb,'changed','group-room:'||new.id::text,true);
  return new;
end
$$;
revoke all on function public.notify_group_icebreaker() from public,anon,authenticated;
create trigger notify_group_icebreaker_update after update of icebreaker_cards on public.group_rooms
  for each row when (old.icebreaker_cards is distinct from new.icebreaker_cards)
  execute function public.notify_group_icebreaker();

revoke all on function public.group_daily_quest_progress_for(uuid,uuid),
  public.claim_group_daily_quest(uuid,uuid),public.reserve_group_icebreaker(uuid,uuid,boolean),
  public.set_group_icebreaker(uuid,uuid,timestamptz,jsonb),public.send_group_icebreaker(uuid,uuid,uuid),
  public.group_room_read_with_kind(uuid,uuid,bigint)
  from public,anon,authenticated;
grant execute on function public.group_daily_quest_progress_for(uuid,uuid),
  public.claim_group_daily_quest(uuid,uuid),public.reserve_group_icebreaker(uuid,uuid,boolean),
  public.set_group_icebreaker(uuid,uuid,timestamptz,jsonb),public.send_group_icebreaker(uuid,uuid,uuid),
  public.group_room_read_with_kind(uuid,uuid,bigint)
  to service_role;
