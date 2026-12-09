-- Run as the database owner against Little Luggage. All fixtures roll back.
begin;

do $test$
declare
  owner_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  recipient uuid := gen_random_uuid();
  email_a text := owner_a || '@example.invalid';
  email_b text := owner_b || '@example.invalid';
  email_recipient text := recipient || '@example.invalid';
  family_a uuid;
  family_b uuid;
  trip_a uuid := gen_random_uuid();
  trip_b uuid := gen_random_uuid();
  invite text;
  affected integer;
begin
  insert into auth.users (id, email, email_confirmed_at) values
    (owner_a, email_a, now()), (owner_b, email_b, now()), (recipient, email_recipient, null);

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  family_a := public.ll_create_family();
  insert into public.ll_trips (id, family_id, content)
    values (trip_a, family_a, jsonb_build_object('id', trip_a, 'items', jsonb_build_array('family A list')));
  invite := public.ll_invite_email(email_recipient);
  perform public.ll_set_invite_options(invite, 'Test member', true);

  perform set_config('request.jwt.claims', json_build_object('sub', owner_b, 'role', 'authenticated')::text, true);
  family_b := public.ll_create_family();
  insert into public.ll_trips (id, family_id, content)
    values (trip_b, family_b, jsonb_build_object('id', trip_b, 'items', jsonb_build_array('family B list')));
  if (select array_agg(id) from public.ll_trips) is distinct from array[trip_b] then
    raise exception 'Family B cannot read exactly its own checklist';
  end if;
  update public.ll_trips set revision = 2 where id = trip_a;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Family B edited family A’s checklist'; end if;
  begin
    perform public.ll_join(invite);
    raise exception 'A different signed-in email redeemed the invite';
  exception when raise_exception then
    if sqlerrm not like 'This invite expired or is for a different email address.%' then raise; end if;
  end;
  begin
    insert into public.ll_trips (id, family_id, content)
      values (trip_a, family_a, jsonb_build_object('id', trip_a, 'items', '[]'::jsonb));
    raise exception 'Family B could insert a checklist into family A';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  if (select array_agg(id) from public.ll_trips) is distinct from array[trip_a] then
    raise exception 'Family A cannot read exactly its own checklist';
  end if;
  update public.ll_trips set revision = 2 where id = trip_b;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Family A edited family B’s checklist'; end if;
  update public.ll_trips set revision = 2 where id = trip_a;
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'Family A could not edit its own checklist'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', recipient, 'role', 'authenticated')::text, true);
  begin
    perform public.ll_join(invite);
    raise exception 'An unconfirmed email redeemed the invite';
  exception when raise_exception then
    if sqlerrm not like 'Confirm your email before joining.%' then raise; end if;
  end;

  reset role;
  update auth.users set email_confirmed_at = now() where id = recipient;
  set local role authenticated;
  if public.ll_join(invite) is distinct from family_a then raise exception 'Verified recipient could not join family A'; end if;
  if (select array_agg(id) from public.ll_trips) is distinct from array[trip_a] then
    raise exception 'Invited member cannot read exactly their own family’s checklist';
  end if;
  if not exists (select 1 from public.ll_members where user_id = recipient and task_access) then
    raise exception 'Invited member did not inherit the requested task access';
  end if;
  begin
    perform public.ll_join(invite);
    raise exception 'A used invite was redeemed again';
  exception when raise_exception then
    if sqlerrm not like 'This invite expired or is for a different email address.%' then raise; end if;
  end;
  reset role;
end
$test$;

rollback;
select 'Family isolation and invite checks passed' as result;
