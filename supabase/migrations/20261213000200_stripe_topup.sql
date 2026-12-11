create function public.credit_topup(
  p_session_id text,
  p_user uuid,
  p_pack text,
  p_coins integer,
  p_amount_thb integer
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  expected_coins integer;
  expected_amount integer;
  current_balance integer;
begin
  if p_pack = 'pack-100' then expected_coins := 100; expected_amount := 35;
  elsif p_pack = 'pack-330' then expected_coins := 330; expected_amount := 99;
  elsif p_pack = 'pack-700' then expected_coins := 700; expected_amount := 199;
  else raise exception 'invalid-pack';
  end if;

  if p_session_id is null or p_session_id !~ '^cs_(test|live)_[A-Za-z0-9]+$' or
      p_coins <> expected_coins or p_amount_thb <> expected_amount then
    raise exception 'invalid-topup';
  end if;

  insert into public.topups(stripe_session_id,user_id,pack,coins,amount_thb,status)
    values(p_session_id,p_user,p_pack,p_coins,p_amount_thb,'paid')
    on conflict(stripe_session_id) do nothing;
  if not found then
    return jsonb_build_object('credited',false);
  end if;

  insert into public.wallets(user_id) values(p_user) on conflict(user_id) do nothing;
  update public.wallets set balance=balance+p_coins,updated_at=now()
    where user_id=p_user returning balance into current_balance;
  insert into public.coin_ledger(user_id,delta,reason,ref)
    values(p_user,p_coins,'topup','topup:'||p_session_id);
  return jsonb_build_object('credited',true,'balance',current_balance);
end
$$;
revoke all on function public.credit_topup(text,uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.credit_topup(text,uuid,text,integer,integer) to service_role;
