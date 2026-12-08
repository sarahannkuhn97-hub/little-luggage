begin;

alter table ll_private.invites rename column phone to recipient;
alter table ll_private.invites add column issued_at timestamptz not null default now();

create table ll_private.release_publishers (
  email text primary key check (email = lower(email))
);
alter table ll_private.release_publishers enable row level security;

create function ll_private.verified_email() returns text
language sql stable set search_path = ''
as $$
  select lower(u.email) from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
$$;

create or replace function ll_private.create_family() returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  family uuid;
begin
  if account is null or ll_private.verified_email() is null then
    raise exception 'Confirm your email before creating a family.';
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

create function ll_private.invite_email(invite_email text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  family uuid;
  code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  destination text := lower(btrim(invite_email));
begin
  select family_id into family from public.ll_members where user_id = account and role = 'owner';
  if family is null or ll_private.verified_email() is null then raise exception 'Only the verified family owner can make an invite.'; end if;
  if destination is null or length(destination) > 254 or destination !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Enter a valid email address.'; end if;
  if destination = ll_private.verified_email() then raise exception 'Use your partner’s email address.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(account::text, 0));
  if exists (select 1 from ll_private.invites where family_id = family and recipient = destination and issued_at > now() - interval '20 seconds') then
    raise exception 'Please wait 20 seconds before making another link for this email.';
  end if;
  if (select count(*) from ll_private.invites where family_id = family and issued_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many invitations. Try again later.';
  end if;
  insert into ll_private.invites (digest, family_id, recipient, expires_at)
  values (sha256(convert_to(code, 'UTF8')), family, destination, now() + interval '1 hour')
  on conflict (family_id, recipient) do update
    set digest = excluded.digest, expires_at = excluded.expires_at, issued_at = excluded.issued_at;
  return code;
end
$$;

create or replace function ll_private.join_family(invite_code text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  account_email text := ll_private.verified_email();
  family uuid;
  invite_hash bytea;
begin
  if account is null or account_email is null then raise exception 'Confirm your email before joining.'; end if;
  if invite_code is null or invite_code !~ '^[0-9a-f]{64}$' then raise exception 'This invite is invalid or expired.'; end if;
  invite_hash := sha256(convert_to(invite_code, 'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended(account::text, 0));
  select family_id into family from ll_private.invites
  where digest = invite_hash and recipient = account_email and expires_at > now() for update;
  if family is null then raise exception 'This invite expired or is for a different email address.'; end if;
  if exists (select 1 from public.ll_members where user_id = account and family_id <> family) then
    raise exception 'You already belong to a different family.';
  end if;
  insert into public.ll_members values (account, family, 'member') on conflict (user_id) do nothing;
  delete from ll_private.invites where digest = invite_hash;
  return family;
end
$$;

drop function public.ll_invite(text);
drop function ll_private.invite(text);
drop function ll_private.verified_phone();

create function public.ll_invite_email(invite_email text) returns text
language sql set search_path = '' as $$ select ll_private.invite_email(invite_email) $$;

create function ll_private.can_download_family_build() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.ll_members membership
    join public.ll_members owner on owner.family_id = membership.family_id and owner.role = 'owner'
    join auth.users u on u.id = owner.user_id and u.email_confirmed_at is not null
    join ll_private.release_publishers p on p.email = lower(u.email)
    where membership.user_id = (select auth.uid())
  )
$$;

revoke execute on function ll_private.verified_email(), ll_private.invite_email(text), ll_private.can_download_family_build(), public.ll_invite_email(text)
  from public, anon, authenticated;
grant execute on function ll_private.invite_email(text), ll_private.can_download_family_build(), public.ll_invite_email(text) to authenticated;

create policy ll_read_approved_build on storage.objects for select to authenticated
  using (bucket_id = 'little-luggage-builds' and name = 'Little-Luggage.apk' and (select ll_private.can_download_family_build()));

commit;
