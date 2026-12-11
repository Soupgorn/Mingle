create table public.group_rooms (
  id uuid primary key default gen_random_uuid(),
  location text not null,
  target_size integer not null check (target_size between 3 and 5),
  ended_at timestamptz
);

create table public.group_queue (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  location text not null,
  target_size integer not null check (target_size between 3 and 5),
  interests text[] not null,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index group_queue_pool on public.group_queue(location, target_size, joined_at);

create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.group_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  alias text not null,
  avatar jsonb not null,
  last_seen timestamptz not null default now(),
  last_active timestamptz not null default now(),
  left_at timestamptz,
  unique(room_id,user_id)
);
create unique index group_members_one_active on public.group_members(user_id) where left_at is null;

create table public.group_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.group_rooms(id) on delete cascade,
  member_id uuid not null,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);
create index group_messages_room_id on public.group_messages(room_id,id);

alter table public.group_rooms enable row level security;
alter table public.group_queue enable row level security;
alter table public.group_members enable row level security;
alter table public.group_messages enable row level security;
revoke all on public.group_rooms,public.group_queue,public.group_members,public.group_messages
  from public,anon,authenticated;

-- Both matchmakers share this lock, including mode switches and block operations.
alter function public.find_match(uuid,text,text[]) rename to find_pair_match;
revoke execute on function public.find_pair_match(uuid,text,text[]) from service_role;

create function public.end_group_if_small(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.group_members where room_id=p_room and left_at is null) < 2 then
    update public.group_rooms set ended_at=now() where id=p_room and ended_at is null;
    update public.group_members set left_at=now() where room_id=p_room and left_at is null;
  end if;
end
$$;

create function public.expire_group_members(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.group_members set left_at=now() where room_id=p_room and left_at is null
    and (last_seen <= now()-interval '60 seconds' or last_active <= now()-interval '10 minutes');
  perform public.end_group_if_small(p_room);
end
$$;

create function public.find_match(p_user uuid,p_location text,p_interests text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current_group uuid;
begin
  perform pg_advisory_xact_lock(723104116);
  select room_id into current_group from public.group_members where user_id=p_user and left_at is null;
  if found then
    perform public.expire_group_members(current_group);
    if exists(select 1 from public.group_members where room_id=current_group and user_id=p_user and left_at is null)
      then raise exception 'in-room'; end if;
  end if;
  delete from public.group_queue where user_id=p_user;
  return public.find_pair_match(p_user,p_location,p_interests);
end
$$;

create function public.group_state(p_user uuid,p_cancel boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  active_room uuid;
  selection public.group_queue;
begin
  perform pg_advisory_xact_lock(723104116);
  select room_id into active_room from public.group_members where user_id=p_user and left_at is null;
  if found then
    perform public.expire_group_members(active_room);
    if exists(select 1 from public.group_members where room_id=active_room and user_id=p_user and left_at is null)
      then return jsonb_build_object('status','matched','roomId',active_room); end if;
  end if;
  if p_cancel then delete from public.group_queue where user_id=p_user;
  else
    update public.group_queue set last_seen=now() where user_id=p_user and last_seen > now()-interval '20 seconds'
      returning * into selection;
    if found then return jsonb_build_object('status','waiting','size',selection.target_size,'location',selection.location); end if;
  end if;
  return '{"status":"idle"}';
end
$$;

create function public.find_group(p_user uuid,p_location text,p_interests text[],p_size integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current_state jsonb;
  new_room uuid;
  chosen uuid[];
  pair_room record;
begin
  perform pg_advisory_xact_lock(723104116);
  if p_size is null or p_size not between 3 and 5 or p_location is null
    or p_location not in ('cafe','beach','library','rooftop')
    or p_interests is null or cardinality(p_interests) not between 1 and 3
    or not (p_interests <@ array['music','movies','games','sports','food','travel','tech','art'])
    or cardinality(p_interests) <> (select count(distinct i) from unnest(p_interests) i)
    then raise exception 'bad-selection'; end if;
  if not exists(select 1 from public.profiles where id=p_user and age_confirmed_at is not null)
    then raise exception 'age-required'; end if;
  current_state := public.group_state(p_user);
  if current_state->>'status'='matched' then return current_state; end if;
  select r.id,r.status into pair_room from public.room_members m join public.rooms r on r.id=m.room_id
    where m.user_id=p_user and m.left_at is null;
  if found then
    if pair_room.status='active' then raise exception 'in-room'; end if;
    perform public.leave_room(p_user,pair_room.id);
  end if;
  delete from public.queue where user_id=p_user;

  -- Search a bounded queue window for a compatible group, ranked by shared interests then wait order.
  with recursive queue_window as materialized (
    select q.user_id,row_number() over(order by q.joined_at,q.user_id) as position,
      (select count(*)::integer from unnest(q.interests) i where i=any(p_interests)) as score
    from public.group_queue q where q.user_id<>p_user and q.location=p_location and q.target_size=p_size
      and q.last_seen > now()-interval '20 seconds' and public.can_pair(p_user,q.user_id)
    order by q.joined_at,q.user_id limit 24
  ), candidates as materialized (
    select q.*,array(select peer.user_id from queue_window peer
      where peer.position<q.position and not public.can_pair(peer.user_id,q.user_id)) as incompatible
    from queue_window q
  ), combinations(ids,positions,last_position,score) as (
    select array[p_user],array[]::bigint[],0::bigint,0
    union all
    select g.ids||c.user_id,g.positions||c.position,c.position,g.score+c.score
      from combinations g join candidates c on c.position>g.last_position
      where cardinality(g.ids)<p_size and not (g.ids && c.incompatible)
  )
  select ids into chosen from combinations where cardinality(ids)=p_size order by score desc,positions limit 1;

  if chosen is null then
    insert into public.group_queue(user_id,location,target_size,interests) values(p_user,p_location,p_size,p_interests)
    on conflict(user_id) do update set location=excluded.location,target_size=excluded.target_size,
      interests=excluded.interests,last_seen=now(),
      joined_at=case when (group_queue.location,group_queue.target_size)=(excluded.location,excluded.target_size)
        and group_queue.last_seen > now()-interval '20 seconds' then group_queue.joined_at else now() end;
    return jsonb_build_object('status','waiting','size',p_size,'location',p_location);
  end if;
  insert into public.group_rooms(location,target_size) values(p_location,p_size) returning id into new_room;
  insert into public.group_members(room_id,user_id,alias,avatar)
    select new_room,id,alias,avatar from public.profiles where id=any(chosen);
  delete from public.group_queue where user_id=any(chosen);
  return jsonb_build_object('status','matched','roomId',new_room);
end
$$;

create function public.group_room_action(
  p_user uuid,p_room uuid,p_action text,p_after bigint default 0,p_text text default null,
  p_target uuid default null,p_reason text default null,p_detail text default null,
  p_reporter_hash text default null,p_reported_hash text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  own public.group_members;
  peer public.group_members;
  room public.group_rooms;
  message_list jsonb;
  member_list jsonb;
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

  if p_action in ('block','report') then
    select * into peer from public.group_members where id=p_target and room_id=p_room and user_id<>p_user;
    if not found then raise exception 'not-member'; end if;
    if p_action='block' then
      insert into public.blocks(blocker,blocked) values(p_user,peer.user_id) on conflict do nothing;
    else
      select coalesce(jsonb_agg(to_jsonb(m) order by m.id),'[]'::jsonb) into message_list from (
        select id,member_id,text,created_at from public.group_messages where room_id=p_room order by id desc limit 50
      ) m;
      insert into public.report_snapshots(id,room_id,reporter_hash,reported_hash,reason,detail,location,messages)
        values(p_room::text||':'||p_reporter_hash||':'||p_reported_hash,p_room,p_reporter_hash,
          p_reported_hash,p_reason,p_detail,room.location,message_list) on conflict(id) do nothing;
    end if;
  end if;

  if p_action in ('leave','block') then
    update public.group_members set left_at=now() where id=own.id;
    perform public.end_group_if_small(p_room);
    return '{"ok":true}';
  elsif p_action='send' then
    if (select count(*) from public.group_messages where room_id=p_room and member_id=own.id
      and created_at>now()-interval '10 seconds') >= 5 then raise exception 'rate-limited'; end if;
    if exists(select 1 from public.group_messages where room_id=p_room and member_id=own.id and text=p_text
      and created_at>now()-interval '30 seconds') then raise exception 'spam'; end if;
    insert into public.group_messages(room_id,member_id,text) values(p_room,own.id,p_text);
    update public.group_members set last_seen=now(),last_active=now() where id=own.id;
    return '{"ok":true}';
  elsif p_action='heartbeat' then
    update public.group_members set last_seen=now() where id=own.id;
    return '{"ok":true}';
  elsif p_action='report' then
    return '{"ok":true}';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',id,'alias',alias,'avatar',avatar,'active',left_at is null)
    order by id),'[]'::jsonb) into member_list from public.group_members where room_id=p_room;
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'userId',m.member_id,'text',m.text,'createdAt',m.created_at)
    order by m.id),'[]'::jsonb) into message_list from (
      select id,member_id,text,created_at from public.group_messages where room_id=p_room and id>p_after
        order by id limit 100
    ) m;
  return jsonb_build_object('status','active','members',member_list,'messages',message_list,'selfId',own.id);
end
$$;

create function public.sweep_group_rooms() returns void
language plpgsql security definer set search_path = '' as $$
declare
  room_id uuid;
begin
  perform pg_advisory_xact_lock(723104116);
  delete from public.group_queue where last_seen <= now()-interval '20 seconds';
  for room_id in select distinct m.room_id from public.group_members m where m.left_at is null
    and (m.last_seen <= now()-interval '60 seconds' or m.last_active <= now()-interval '10 minutes')
  loop
    perform public.expire_group_members(room_id);
  end loop;
  delete from public.group_rooms where ended_at < now()-interval '5 minutes';
end
$$;
select cron.schedule('mingle-group-sweep','10 seconds','select public.sweep_group_rooms()');

revoke all on function public.find_match(uuid,text,text[]),public.group_state(uuid,boolean),
  public.find_group(uuid,text,text[],integer),
  public.group_room_action(uuid,uuid,text,bigint,text,uuid,text,text,text,text),
  public.sweep_group_rooms(),public.end_group_if_small(uuid),public.expire_group_members(uuid)
  from public,anon,authenticated;
grant execute on function public.find_match(uuid,text,text[]),public.group_state(uuid,boolean),
  public.find_group(uuid,text,text[],integer),
  public.group_room_action(uuid,uuid,text,bigint,text,uuid,text,text,text,text)
  to service_role;
grant select on public.group_members to service_role;

create function public.can_read_group_topic(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.group_members m where m.user_id=(select auth.uid())
    and m.left_at is null and p_topic='group-room:'||m.room_id::text);
$$;
revoke all on function public.can_read_group_topic(text) from public,anon;
grant execute on function public.can_read_group_topic(text) to authenticated;

create policy mingle_group_realtime_read on realtime.messages for select to authenticated
using (extension='broadcast' and topic=(select realtime.topic())
  and public.can_read_group_topic((select realtime.topic())));

-- Send only an invalidation signal. The client still reads room data through the
-- membership-checked API, even if its Realtime authorization was cached.
create function public.notify_group_room() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb,'changed','group-room:'||new.room_id::text,true);
  return new;
end
$$;
revoke all on function public.notify_group_room() from public,anon,authenticated;
create trigger notify_group_message after insert on public.group_messages
  for each row execute function public.notify_group_room();
create trigger notify_group_leave after update of left_at on public.group_members
  for each row when (old.left_at is distinct from new.left_at) execute function public.notify_group_room();
