create policy mingle_room_realtime_read
on realtime.messages for select to authenticated
using (
  extension in ('broadcast','presence')
  and topic = (select realtime.topic())
  and exists (
    select 1 from public.room_members m where m.user_id = (select auth.uid())
      and m.left_at is null and 'room:' || m.room_id::text = (select realtime.topic())
  )
);

create policy mingle_room_realtime_write
on realtime.messages for insert to authenticated
with check (
  extension in ('broadcast','presence')
  and topic = (select realtime.topic())
  and exists (
    select 1 from public.room_members m where m.user_id = (select auth.uid())
      and m.left_at is null and 'room:' || m.room_id::text = (select realtime.topic())
  )
);
