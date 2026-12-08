begin;

create schema ll_private;
revoke all on schema ll_private from public;
grant usage on schema ll_private to authenticated;

create table ll_private.families (
  id uuid primary key default gen_random_uuid()
);

create table public.ll_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  family_id uuid not null references ll_private.families(id),
  role text not null check (role in ('owner', 'member'))
);

create index ll_members_family_idx on public.ll_members(family_id);

create table ll_private.invites (
  digest bytea primary key,
  family_id uuid not null references ll_private.families(id),
  phone text not null,
  expires_at timestamptz not null default (now() + interval '2 days'),
  unique (family_id, phone)
);

create table public.ll_trips (
  id uuid primary key,
  family_id uuid not null references ll_private.families(id),
  revision integer not null default 1 check (revision > 0),
  content jsonb not null check (
    jsonb_typeof(content) = 'object'
    and (content->>'id' is not distinct from id::text)
    and (jsonb_typeof(content->'items') is not distinct from 'array')
    and octet_length(content::text) <= 256000
  )
);

create index ll_trips_family_idx on public.ll_trips(family_id);
alter table public.ll_members enable row level security;
alter table public.ll_trips enable row level security;

revoke all on public.ll_members, public.ll_trips from public, anon, authenticated;
grant select on public.ll_members, public.ll_trips to authenticated;
grant insert on public.ll_trips to authenticated;
grant update (revision, content) on public.ll_trips to authenticated;

create policy ll_read_own_membership on public.ll_members for select to authenticated
  using (user_id = (select auth.uid()));

create policy ll_read_family_trips on public.ll_trips for select to authenticated
  using (family_id in (select m.family_id from public.ll_members m where m.user_id = (select auth.uid())));

create policy ll_insert_family_trips on public.ll_trips for insert to authenticated
  with check (family_id in (select m.family_id from public.ll_members m where m.user_id = (select auth.uid())));

create policy ll_edit_family_trips on public.ll_trips for update to authenticated
  using (family_id in (select m.family_id from public.ll_members m where m.user_id = (select auth.uid())))
  with check (family_id in (select m.family_id from public.ll_members m where m.user_id = (select auth.uid())));

create function ll_private.verified_phone() returns text
language sql stable set search_path = ''
as $$
  select ltrim(u.phone, '+') from auth.users u
  where u.id = (select auth.uid()) and u.phone_confirmed_at is not null
$$;

create function ll_private.create_family() returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  family uuid;
begin
  if account is null or ll_private.verified_phone() is null then
    raise exception 'Confirm your mobile number before creating a family.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(account::text, 0));
  select family_id into family from public.ll_members where user_id = account;
  if family is null then
    insert into ll_private.families default values returning id into family;
    insert into public.ll_members values (account, family, 'owner');
  end if;
  return family;
end
$$;

create function ll_private.invite(invite_phone text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  family uuid;
  code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  destination text := ltrim(invite_phone, '+');
begin
  select family_id into family from public.ll_members where user_id = (select auth.uid()) and role = 'owner';
  if family is null then raise exception 'Only the family owner can make an invite.'; end if;
  if destination is null or destination !~ '^[1-9][0-9]{7,14}$' then raise exception 'Enter a valid mobile number.'; end if;
  if destination = ll_private.verified_phone() then raise exception 'Use your partner’s mobile number.'; end if;
  insert into ll_private.invites (digest, family_id, phone)
  values (sha256(convert_to(code, 'UTF8')), family, destination)
  on conflict (family_id, phone) do update
    set digest = excluded.digest, expires_at = excluded.expires_at;
  return code;
end
$$;

create function ll_private.join_family(invite_code text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  phone_number text := ll_private.verified_phone();
  family uuid;
  invite_hash bytea;
begin
  if account is null or phone_number is null then raise exception 'Confirm your mobile number before joining.'; end if;
  if invite_code is null or invite_code !~ '^[0-9a-f]{64}$' then raise exception 'This invite is invalid or expired.'; end if;
  invite_hash := sha256(convert_to(invite_code, 'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended(account::text, 0));
  select family_id into family from ll_private.invites
  where digest = invite_hash and phone = phone_number and expires_at > now() for update;
  if family is null then raise exception 'This invite expired or is for a different mobile number.'; end if;
  if exists (select 1 from public.ll_members where user_id = account and family_id <> family) then
    raise exception 'You already belong to a different family.';
  end if;
  insert into public.ll_members values (account, family, 'member') on conflict (user_id) do nothing;
  delete from ll_private.invites where digest = invite_hash;
  return family;
end
$$;

create function public.ll_create_family() returns uuid
language sql set search_path = '' as $$ select ll_private.create_family() $$;
create function public.ll_invite(invite_phone text) returns text
language sql set search_path = '' as $$ select ll_private.invite(invite_phone) $$;
create function public.ll_join(invite_code text) returns uuid
language sql set search_path = '' as $$ select ll_private.join_family(invite_code) $$;

revoke execute on all functions in schema ll_private from public, anon, authenticated;
grant execute on function ll_private.create_family(), ll_private.invite(text), ll_private.join_family(text) to authenticated;
revoke execute on function public.ll_create_family(), public.ll_invite(text), public.ll_join(text) from public, anon, authenticated;
grant execute on function public.ll_create_family(), public.ll_invite(text), public.ll_join(text) to authenticated;

insert into storage.buckets (id, name, public)
values ('little-luggage-builds', 'little-luggage-builds', false)
on conflict (id) do nothing;

create policy ll_read_own_family_build on storage.objects for select to authenticated
  using (bucket_id = 'little-luggage-builds' and name in (
    select m.family_id::text || '/Little-Luggage.apk' from public.ll_members m where m.user_id = (select auth.uid())
  ));

commit;
