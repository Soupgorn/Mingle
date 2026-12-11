create table public.messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  sender text not null check (sender in ('a','b')),
  text text not null check (char_length(text) between 1 and 500),
  kind text not null default 'text' check (kind in ('text','deck')),
  created_at timestamptz not null default now()
);
create index messages_room_sender_order on public.messages(room_id,sender,id desc);
create index messages_room_order on public.messages(room_id,id desc);

alter table public.messages enable row level security;
revoke all on public.messages from public, anon, authenticated;
grant select on public.messages to authenticated;
grant all on public.messages to service_role;
grant usage, select on sequence public.messages_id_seq to service_role;
create policy messages_read_member on public.messages for select to authenticated using (
  exists (select 1 from public.room_members m
    where m.room_id = messages.room_id and m.user_id = (select auth.uid()) and m.left_at is null)
);
alter publication supabase_realtime add table public.messages;

-- Serialize send, leave and moderation in the room. The TypeScript filter
-- handles text normalization and safety before this service-only call.
create function public.require_active_room(p_user uuid, p_room uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  room_status text;
  caller_slot text;
begin
  select status into room_status from public.rooms where id = p_room for update;
  select slot into caller_slot from public.room_members
    where room_id = p_room and user_id = p_user and left_at is null;
  if caller_slot is null then raise exception 'not-member'; end if;
  if room_status <> 'active' then raise exception 'peer-left'; end if;
  return caller_slot;
end
$$;
revoke all on function public.require_active_room(uuid,uuid) from public, anon, authenticated;

create function public.send_message(p_user uuid, p_room uuid, p_text text, p_kind text default 'text')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  caller_slot text;
  clean_text text := btrim(p_text);
  sent public.messages;
begin
  caller_slot := public.require_active_room(p_user,p_room);
  if clean_text is null or clean_text = '' then raise exception 'empty'; end if;
  if char_length(clean_text) > 500 then raise exception 'too-long'; end if;
  if (select count(*) from public.messages
      where room_id = p_room and sender = caller_slot and created_at > now()-interval '5 seconds') >= 5
    then raise exception 'rate-limited'; end if;
  if (select count(*) from (
      select text from public.messages where room_id = p_room and sender = caller_slot
      order by id desc limit 2
    ) recent where recent.text = clean_text) = 2 then raise exception 'spam'; end if;
  insert into public.messages(room_id,sender,text,kind)
    values (p_room,caller_slot,clean_text,p_kind) returning * into sent;
  update public.rooms set last_message_at = now() where id = p_room;
  update public.room_members set last_active = now(),last_seen = now()
    where room_id = p_room and user_id = p_user;
  return to_jsonb(sent);
end
$$;

create function public.heartbeat(p_user uuid, p_room uuid default null, p_typing boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_room is null then
    update public.queue set last_seen = now() where user_id = p_user and last_seen > now()-interval '20 seconds';
    return jsonb_build_object('ok',found);
  end if;

  perform 1 from public.rooms where id = p_room for update;
  update public.room_members set last_seen = now(),
    last_active = case when p_typing then now() else last_active end
    where room_id = p_room and user_id = p_user and left_at is null
      and last_seen >= now()-interval '60 seconds' and last_active > now()-interval '10 minutes';
  return jsonb_build_object('ok',found);
end
$$;

revoke all on function public.send_message(uuid,uuid,text,text), public.heartbeat(uuid,uuid,boolean)
  from public, anon, authenticated;
grant execute on function public.send_message(uuid,uuid,text,text), public.heartbeat(uuid,uuid,boolean)
  to service_role;
