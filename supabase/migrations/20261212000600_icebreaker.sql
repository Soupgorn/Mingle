create table public.room_icebreaker_pools (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  pool jsonb not null
);

alter table public.room_icebreaker_pools enable row level security;
revoke all on public.room_icebreaker_pools from public, anon, authenticated;
grant all on public.room_icebreaker_pools to service_role;

create function public.reserve_icebreaker_ai(p_user uuid,p_room uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_active_room(p_user,p_room);
  update public.rooms set icebreaker_at=now()
    where id=p_room and ai_allowed and (icebreaker_at is null or icebreaker_at <= now()-interval '30 seconds');
  return found;
end
$$;

create function public.set_icebreaker(p_user uuid,p_room uuid,p_cards jsonb,p_pool jsonb,
  p_expected_history jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current_room public.rooms;
begin
  perform public.require_active_room(p_user,p_room);
  select * into current_room from public.rooms where id=p_room;
  if p_expected_history is not null and current_room.icebreaker_history <> p_expected_history then
    return jsonb_build_object('cards',current_room.icebreaker);
  end if;
  if p_cards is null or jsonb_typeof(p_cards) <> 'array' then raise exception 'invalid-card'; end if;

  update public.rooms set icebreaker=p_cards where id=p_room;
  if p_pool is not null then
    insert into public.room_icebreaker_pools(room_id,pool) values(p_room,p_pool)
      on conflict(room_id) do update set pool=excluded.pool;
  end if;
  return jsonb_build_object('cards',p_cards);
end
$$;

create function public.send_icebreaker(p_user uuid,p_room uuid,p_card_id text,p_text text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  chosen_text text;
  sent jsonb;
begin
  perform public.require_active_room(p_user,p_room);
  select card.item->>'text' into chosen_text
    from public.rooms r cross join lateral jsonb_array_elements(r.icebreaker) card(item)
    where r.id=p_room and card.item->>'id'=p_card_id and card.item->>'source' in ('ai','mock')
    limit 1;
  if chosen_text is null or chosen_text is distinct from p_text then raise exception 'invalid-card'; end if;

  sent := public.send_message(p_user,p_room,chosen_text,'deck');
  update public.rooms set icebreaker=null,icebreaker_history=icebreaker_history || jsonb_build_array(chosen_text)
    where id=p_room;
  return sent;
end
$$;

revoke all on function public.reserve_icebreaker_ai(uuid,uuid),
  public.set_icebreaker(uuid,uuid,jsonb,jsonb,jsonb),public.send_icebreaker(uuid,uuid,text,text)
  from public, anon, authenticated;
grant execute on function public.reserve_icebreaker_ai(uuid,uuid),
  public.set_icebreaker(uuid,uuid,jsonb,jsonb,jsonb),public.send_icebreaker(uuid,uuid,text,text)
  to service_role;
