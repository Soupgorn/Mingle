create table public.bans (
  user_hash text primary key,
  reason text not null,
  until timestamptz
);

create table public.report_snapshots (
  id text primary key,
  room_id uuid not null,
  reporter_hash text not null,
  reported_hash text not null,
  reason text not null check (reason in ('abusive','sexual','spam','underage','other')),
  detail text check (char_length(detail) <= 500),
  location text not null,
  messages jsonb not null,
  created_at timestamptz not null default now(),
  expire_at timestamptz not null default (now() + interval '7 days')
);
create index report_snapshots_expiry on public.report_snapshots(expire_at);

alter table public.bans enable row level security;
alter table public.report_snapshots enable row level security;
revoke all on public.bans, public.report_snapshots from public, anon, authenticated;
grant all on public.bans, public.report_snapshots to service_role;

create function public.block_peer(p_user uuid,p_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  partner uuid;
begin
  perform pg_advisory_xact_lock(723104116);
  perform 1 from public.rooms where id = p_room for update;
  if not exists (select 1 from public.room_members
    where room_id = p_room and user_id = p_user and left_at is null) then
    raise exception 'not-member';
  end if;
  select user_id into partner from public.room_members where room_id = p_room and user_id <> p_user;
  if partner is null then raise exception 'not-member'; end if;
  insert into public.blocks(blocker,blocked) values (p_user,partner) on conflict do nothing;
  update public.room_members set left_at = now(), exit_reason = 'blocked'
    where room_id = p_room and user_id = p_user and left_at is null;
  delete from public.rooms r where r.id = p_room and not exists (
    select 1 from public.room_members m where m.room_id = r.id and m.left_at is null);
  return '{"ok":true}'::jsonb;
end
$$;

create function public.report_peer(p_user uuid,p_room uuid,p_reporter_hash text,p_reported_hash text,
  p_reason text,p_detail text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  scene text;
  snapshot jsonb;
begin
  select location into scene from public.rooms where id = p_room for update;
  if not exists (select 1 from public.room_members
      where room_id = p_room and user_id = p_user and left_at is null)
    or not exists (select 1 from public.room_members where room_id = p_room and user_id <> p_user)
  then raise exception 'not-member'; end if;

  select coalesce(jsonb_agg(to_jsonb(m) order by m.id),'[]'::jsonb) into snapshot from (
    select id,sender,text,kind,created_at from public.messages
      where room_id = p_room order by id desc limit 50
  ) m;

  insert into public.report_snapshots(id,room_id,reporter_hash,reported_hash,reason,detail,location,messages)
    values (p_room::text || ':' || p_reporter_hash,p_room,p_reporter_hash,p_reported_hash,
      p_reason,p_detail,scene,snapshot)
    on conflict (id) do nothing;
  return '{"ok":true}'::jsonb;
end
$$;

revoke all on function public.block_peer(uuid,uuid), public.report_peer(uuid,uuid,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.block_peer(uuid,uuid), public.report_peer(uuid,uuid,text,text,text,text)
  to service_role;
