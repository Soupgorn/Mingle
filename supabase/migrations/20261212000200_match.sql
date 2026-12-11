create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  location text not null check (location in ('cafe','beach','library','rooftop')),
  interests text[] not null,
  status text not null default 'active' check (status in ('active','ended')),
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  a_alias text not null,
  a_avatar jsonb not null,
  b_alias text not null,
  b_avatar jsonb not null,
  a_last_seen timestamptz not null default now(),
  b_last_seen timestamptz not null default now(),
  a_last_active timestamptz not null default now(),
  b_last_active timestamptz not null default now(),
  a_left_at timestamptz,
  b_left_at timestamptz,
  a_afk boolean not null default false,
  b_afk boolean not null default false,
  a_exit_reason text,
  b_exit_reason text,
  ai_allowed boolean not null,
  icebreaker jsonb,
  icebreaker_at timestamptz,
  icebreaker_history jsonb not null default '[]'::jsonb
);

create table public.room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  slot text not null check (slot in ('a','b')),
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_seen timestamptz not null default now(),
  last_active timestamptz not null default now(),
  left_at timestamptz,
  exit_reason text check (exit_reason in ('left','blocked','disconnected','afk')),
  primary key (room_id, slot),
  unique (room_id,user_id)
);
create unique index room_members_one_active on public.room_members(user_id) where left_at is null;

create table public.sessions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  tab_id text not null,
  updated_at timestamptz not null default now()
);

create table public.queue (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  location text not null check (location in ('cafe','beach','library','rooftop')),
  interests text[] not null,
  alias text not null,
  avatar jsonb not null,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index queue_location_wait on public.queue(location, joined_at);

create table public.blocks (
  blocker uuid not null references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(blocker,blocked),
  check (blocker <> blocked)
);

create table public.recent_pairs (
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  until timestamptz not null,
  primary key(user_a,user_b),
  check (user_a < user_b)
);

alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.sessions enable row level security;
alter table public.queue enable row level security;
alter table public.blocks enable row level security;
alter table public.recent_pairs enable row level security;
revoke all on public.rooms, public.room_members, public.sessions, public.queue, public.blocks, public.recent_pairs
  from public, anon, authenticated;
grant all on public.rooms, public.room_members, public.sessions, public.queue, public.blocks, public.recent_pairs to service_role;
grant select on public.rooms, public.room_members, public.sessions to authenticated;

create policy room_members_read_self on public.room_members for select to authenticated
using ((select auth.uid()) = user_id);
create policy sessions_read_self on public.sessions for select to authenticated
using ((select auth.uid()) = user_id);
create policy rooms_read_member on public.rooms for select to authenticated using (
  exists (select 1 from public.room_members m
    where m.room_id = rooms.id and m.user_id = (select auth.uid()) and m.left_at is null)
);

alter publication supabase_realtime add table public.rooms, public.room_members, public.sessions;

-- Room operations always lock the room before touching membership. The room's
-- public projection carries slot state only, with no auth IDs.
create function public.sync_room_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.slot = 'a' then
    update public.rooms set a_last_seen = new.last_seen, a_last_active = new.last_active,
      a_left_at = new.left_at, a_exit_reason = new.exit_reason,
      a_afk = new.left_at is null and new.last_active <= now() - interval '3 minutes',
      status = case when new.left_at is not null then 'ended' else status end
    where id = new.room_id;
  else
    update public.rooms set b_last_seen = new.last_seen, b_last_active = new.last_active,
      b_left_at = new.left_at, b_exit_reason = new.exit_reason,
      b_afk = new.left_at is null and new.last_active <= now() - interval '3 minutes',
      status = case when new.left_at is not null then 'ended' else status end
    where id = new.room_id;
  end if;
  return new;
end
$$;
revoke all on function public.sync_room_member() from public, anon, authenticated;
create trigger sync_room_member after update on public.room_members
for each row execute function public.sync_room_member();

create function public.leave_room(p_user uuid, p_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.rooms where id = p_room for update;
  update public.room_members set left_at = now(), exit_reason = 'left'
    where room_id = p_room and user_id = p_user and left_at is null;
  delete from public.rooms r where r.id = p_room and not exists (
    select 1 from public.room_members m where m.room_id = r.id and m.left_at is null);
  return '{"ok":true}'::jsonb;
end
$$;

create function public.can_pair(p_user uuid, p_peer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user <> p_peer and not exists (
    select 1 from public.recent_pairs p
    where p.user_a = least(p_user,p_peer) and p.user_b = greatest(p_user,p_peer) and p.until > now()
  ) and not exists (
    select 1 from public.blocks b where (b.blocker,b.blocked) in ((p_user,p_peer),(p_peer,p_user))
  );
$$;
revoke all on function public.can_pair(uuid,uuid) from public, anon, authenticated;

create function public.find_match(p_user uuid, p_location text, p_interests text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller public.profiles;
  partner public.queue;
  active_room record;
  new_room uuid;
begin
  if p_location is null or p_location not in ('cafe','beach','library','rooftop')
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

create function public.move_and_match(p_user uuid, p_location text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  selection public.queue;
  active_room record;
begin
  perform pg_advisory_xact_lock(723104116);
  select r.id,m.slot into active_room from public.rooms r
    join public.room_members m on m.room_id = r.id
    where m.user_id = p_user and m.left_at is null and r.status = 'active';
  if found then
    return jsonb_build_object('status','matched','roomId',active_room.id,'slot',active_room.slot);
  end if;
  select * into selection from public.queue where user_id = p_user and last_seen > now()-interval '20 seconds';
  if not found then raise exception 'not-waiting'; end if;
  if selection.joined_at > now() - interval '15 seconds' then raise exception 'too-early'; end if;
  return public.find_match(p_user,p_location,selection.interests);
end
$$;

create function public.queue_counts(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(location,total),'{}'::jsonb) from (
    select q.location,count(*) as total from public.queue q
    where q.last_seen > now() - interval '20 seconds' and public.can_pair(p_user,q.user_id)
    group by q.location
  ) counts;
$$;

create function public.leave_queue(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(723104116);
  delete from public.queue where user_id = p_user;
  return '{"ok":true}'::jsonb;
end
$$;

revoke all on function public.leave_room(uuid,uuid), public.find_match(uuid,text,text[]),
  public.move_and_match(uuid,text), public.queue_counts(uuid), public.leave_queue(uuid)
  from public, anon, authenticated;
grant execute on function public.leave_room(uuid,uuid), public.find_match(uuid,text,text[]),
  public.move_and_match(uuid,text), public.queue_counts(uuid), public.leave_queue(uuid)
  to service_role;
