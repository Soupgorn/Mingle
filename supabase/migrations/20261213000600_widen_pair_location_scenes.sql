alter table public.rooms drop constraint if exists rooms_location_check;
alter table public.rooms add constraint rooms_location_check
  check (location in ('cafe','garden','football','sea','beach','library','rooftop'));

alter table public.queue drop constraint if exists queue_location_check;
alter table public.queue add constraint queue_location_check
  check (location in ('cafe','garden','football','sea','beach','library','rooftop'));

-- Keep the existing group matcher and its queue/room behavior. Only widen its scene allowlist.
create or replace function public.find_group(p_user uuid,p_location text,p_interests text[],p_size integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current_state jsonb;
  new_room uuid;
  chosen uuid[];
  pair_room record;
begin
  perform pg_advisory_xact_lock(723104116);
  if p_size is null or p_size not between 3 and 5 or p_location is null
    or p_location not in ('cafe','garden','football','sea','beach','library','rooftop')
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

-- The pair matcher validates its own location input before touching the queue.
-- Keep its behavior and permissions while accepting the new selectable scenes.
create or replace function public.find_match(p_user uuid, p_location text, p_interests text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller public.profiles;
  partner public.queue;
  active_room record;
  new_room uuid;
begin
  if p_location is null or p_location not in ('cafe','garden','football','sea','beach','library','rooftop')
    or p_interests is null or cardinality(p_interests) not between 1 and 3
    or not (p_interests <@ array['music','movies','games','sports','food','travel','tech','art'])
    or cardinality(p_interests) <> (select count(distinct i) from unnest(p_interests) as i) then
    raise exception 'bad-selection';
  end if;
  select * into caller from public.profiles where id = p_user;
  if caller.age_confirmed_at is null then raise exception 'age-required'; end if;

  -- Moves and matching share one short transaction lock so a user's old queue
  -- row cannot be picked concurrently while they switch scenes.
  perform pg_advisory_xact_lock(723104116);
  select r.id,r.status,m.slot into active_room
    from public.room_members m join public.rooms r on r.id = m.room_id
    where m.user_id = p_user and m.left_at is null;
  if found then
    if active_room.status = 'active' then
      return jsonb_build_object('status','matched','roomId',active_room.id,'slot',active_room.slot);
    end if;
    perform public.leave_room(p_user,active_room.id);
  end if;

  select q.* into partner from public.queue q
    where q.location = p_location and q.last_seen > now() - interval '20 seconds'
      and public.can_pair(p_user,q.user_id)
    order by q.interests && p_interests desc, q.joined_at, q.user_id limit 1
    for update;

  if not found then
    insert into public.queue(user_id,location,interests,alias,avatar)
      values (p_user,p_location,p_interests,caller.alias,caller.avatar)
    on conflict(user_id) do update
      set location = excluded.location, interests = excluded.interests, alias = excluded.alias,
        avatar = excluded.avatar, last_seen = now(),
        joined_at = case when public.queue.location = excluded.location
          and public.queue.last_seen > now() - interval '20 seconds' then public.queue.joined_at else now() end;
    return '{"status":"waiting"}'::jsonb;
  end if;

  insert into public.rooms(location,interests,a_alias,a_avatar,b_alias,b_avatar,ai_allowed)
    values (p_location,array(select distinct i from unnest(partner.interests || p_interests) i order by i),partner.alias,partner.avatar,caller.alias,caller.avatar,
      caller.ai_enabled and (select ai_enabled from public.profiles where id = partner.user_id))
    returning id into new_room;
  insert into public.room_members(room_id,slot,user_id)
    values (new_room,'a',partner.user_id),(new_room,'b',p_user);
  delete from public.queue where user_id in (p_user,partner.user_id);
  insert into public.recent_pairs(user_a,user_b,until)
    values (least(p_user,partner.user_id),greatest(p_user,partner.user_id),now()+interval '1 hour')
    on conflict (user_a,user_b) do update set until = excluded.until;
  return jsonb_build_object('status','matched','roomId',new_room,'slot','b');
end
$$;
