create or replace function public.require_active_room(p_user uuid, p_room uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  room_status text;
  checked_at timestamptz;
  caller_slot text;
begin
  select status into room_status from public.rooms where id = p_room for update;
  -- Check deadlines after acquiring the room lock, since another request can
  -- hold the lock while a member crosses the disconnect or inactivity limit.
  checked_at := clock_timestamp();
  select slot into caller_slot from public.room_members
    where room_id = p_room and user_id = p_user and left_at is null
      and last_seen >= checked_at - interval '60 seconds'
      and last_active > checked_at - interval '10 minutes';
  if caller_slot is null then raise exception 'not-member'; end if;

  if room_status <> 'active' or not exists (
    select 1 from public.room_members
    where room_id = p_room and slot <> caller_slot and left_at is null
      and last_seen >= checked_at - interval '60 seconds'
      and last_active > checked_at - interval '10 minutes'
  ) then raise exception 'peer-left'; end if;
  return caller_slot;
end
$$;
