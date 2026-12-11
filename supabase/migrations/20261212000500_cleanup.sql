create function public.expire_partner(p_user uuid,p_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  did_expire boolean;
begin
  perform 1 from public.rooms where id = p_room for update;
  if not exists (select 1 from public.room_members
    where room_id=p_room and user_id=p_user and left_at is null) then
    raise exception 'not-member';
  end if;
  update public.room_members set left_at=now(),exit_reason='disconnected'
    where room_id=p_room and user_id <> p_user and left_at is null
      and last_seen < now()-interval '60 seconds';
  did_expire := found;
  return jsonb_build_object('ok',true,'expired',did_expire);
end
$$;

create function public.sweep() returns void
language plpgsql security definer set search_path = '' as $$
declare
  room uuid;
begin
  -- Match and block acquire the queue lock before room locks. Finish this
  -- queue work first and skip rooms that are in use by an active request.
  delete from public.queue where last_seen <= now()-interval '20 seconds';
  for room in
    select r.id from public.rooms r
    where exists (
      select 1 from public.room_members m where m.room_id = r.id and m.left_at is null
        and (m.last_seen < now()-interval '60 seconds' or m.last_active <= now()-interval '10 minutes')
    ) or not exists (
      select 1 from public.room_members m where m.room_id = r.id and m.left_at is null
    )
    order by r.id for update skip locked
  loop
    update public.room_members
      set left_at=now(), exit_reason=case when last_seen < now()-interval '60 seconds'
        then 'disconnected' else 'afk' end
      where room_id=room and left_at is null and
        (last_seen < now()-interval '60 seconds' or last_active <= now()-interval '10 minutes');
    delete from public.rooms r where r.id=room and not exists (
      select 1 from public.room_members m where m.room_id=r.id and m.left_at is null
    );
  end loop;

  -- Advance idle display even if there are no incoming heartbeats.
  for room in
    select id from public.rooms
      where (a_left_at is null and a_last_active <= now()-interval '3 minutes' and not a_afk)
         or (b_left_at is null and b_last_active <= now()-interval '3 minutes' and not b_afk)
      order by id for update skip locked
  loop
    update public.rooms set
      a_afk = a_left_at is null and a_last_active <= now()-interval '3 minutes',
      b_afk = b_left_at is null and b_last_active <= now()-interval '3 minutes'
      where id=room;
  end loop;
end
$$;

create function public.purge() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.report_snapshots where expire_at <= now();
  delete from public.recent_pairs where until <= now();
end
$$;

revoke all on function public.expire_partner(uuid,uuid),public.sweep(),public.purge()
  from public, anon, authenticated;
grant execute on function public.expire_partner(uuid,uuid),public.sweep(),public.purge()
  to service_role;
