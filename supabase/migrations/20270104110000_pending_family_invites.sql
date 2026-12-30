begin;

-- Existing links keep their original deadline. Only invitations made by the
-- new, atomic creation function get a persistent, owner-retrievable link.
alter table ll_private.invites add column share_code text
 check (share_code is null or (share_code ~ '^[0-9a-f]{64}$' and digest=sha256(convert_to(share_code,'UTF8'))));
alter table ll_private.invites enable row level security;
revoke all on ll_private.invites from public,anon,authenticated;

create or replace function ll_private.reset_reissued_invite()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.digest is distinct from old.digest then
    new.share_code:=null;
    new.guest_trip:=null;
    new.guest_options:=null;
    new.task_access:=false;
    new.display_name:=null;
  end if;
  return new;
end $$;

create function ll_private.create_invitation(invite_email text,member_name text,allow_tasks boolean,trip uuid,shopping text,meals boolean)
returns text language plpgsql security definer set search_path='' as $$
declare code text;
begin
  -- Reuse the existing verified-owner, recipient and rate checks.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  if exists(select from ll_private.invites i join public.ll_members m using(family_id)
      where m.user_id=auth.uid() and m.role='owner' and i.recipient=lower(btrim(invite_email))
      and i.share_code is not null and i.expires_at>now()) then
    raise exception 'An invitation is already waiting. Share it below or cancel it to change access.';
  end if;
  code:=ll_private.invite_email(invite_email);
  perform ll_private.set_invite_options(code,member_name,allow_tasks);
  if trip is not null then
    perform ll_private.link_guest(code,trip,shopping,meals);
  end if;
  update ll_private.invites set share_code=code,expires_at='infinity' where digest=sha256(convert_to(code,'UTF8'));
  return code;
end $$;

create function ll_private.pending_invitations()
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('email',i.recipient,'code',i.share_code,
     'name',i.display_name,'trip',i.guest_trip,'access',i.guest_options,'tasks',i.task_access)
     order by i.issued_at desc),'[]')
  from ll_private.invites i join public.ll_members m using(family_id)
  where m.user_id=auth.uid() and m.role='owner' and ll_private.verified_email() is not null
    and i.expires_at>now() and i.share_code is not null
$$;

create function ll_private.cancel_invitation(invite_code text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  delete from ll_private.invites i using public.ll_members m
    where i.family_id=m.family_id and m.user_id=auth.uid() and m.role='owner'
      and ll_private.verified_email() is not null and i.share_code=invite_code;
  return found;
end $$;

-- Keep a bounded per-owner send history even if an invite is cancelled.
create table ll_private.invite_deliveries (
  owner_id uuid references public.ll_members(user_id) on delete cascade,
  invite_hash bytea not null,
  attempted_at timestamptz not null default now()
);
alter table ll_private.invite_deliveries enable row level security;
revoke all on ll_private.invite_deliveries from public,anon,authenticated;
create index ll_invite_attempts on ll_private.invite_deliveries(owner_id,attempted_at);

create function ll_private.claim_invite_email(invite_code text) returns text
language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); destination text; fingerprint bytea:=sha256(convert_to(invite_code,'UTF8'));
begin
  perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
  select i.recipient into destination from ll_private.invites i join public.ll_members m using(family_id)
    where m.user_id=caller and m.role='owner' and ll_private.verified_email() is not null
      and i.share_code=invite_code and i.expires_at>now() for update of i;
  if destination is null then raise exception 'This invitation is no longer available.'; end if;
  delete from ll_private.invite_deliveries where owner_id=caller and attempted_at<now()-interval '1 hour';
  if exists(select from ll_private.invite_deliveries where owner_id=caller and invite_hash=fingerprint
    and attempted_at>now()-interval '1 minute') then raise exception 'Wait a minute before resending.'; end if;
  if (select count(*) from ll_private.invite_deliveries where owner_id=caller)>=10 then
    raise exception 'Please try again in an hour.'; end if;
  insert into ll_private.invite_deliveries(owner_id,invite_hash) values(caller,fingerprint);
  return destination;
end $$;
create function public.ll_claim_invite_email(invite_code text) returns text language sql set search_path='' as $$
  select ll_private.claim_invite_email(invite_code)
$$;
revoke all on function ll_private.claim_invite_email(text),public.ll_claim_invite_email(text) from public,anon,authenticated;
grant execute on function ll_private.claim_invite_email(text),public.ll_claim_invite_email(text) to authenticated;

create function public.ll_create_invitation(invite_email text,member_name text,allow_tasks boolean,trip uuid,shopping text,meals boolean)
returns text language sql set search_path='' as $$
  select ll_private.create_invitation(invite_email,member_name,allow_tasks,trip,shopping,meals)
$$;
create function public.ll_pending_invitations() returns jsonb language sql stable set search_path='' as $$
  select ll_private.pending_invitations()
$$;
create function public.ll_cancel_invitation(invite_code text) returns boolean language sql set search_path='' as $$
  select ll_private.cancel_invitation(invite_code)
$$;
revoke all on function ll_private.create_invitation(text,text,boolean,uuid,text,boolean),
 ll_private.pending_invitations(),ll_private.cancel_invitation(text),
 public.ll_create_invitation(text,text,boolean,uuid,text,boolean),
 public.ll_pending_invitations(),public.ll_cancel_invitation(text) from public,anon,authenticated;
grant execute on function ll_private.create_invitation(text,text,boolean,uuid,text,boolean),
 ll_private.pending_invitations(),ll_private.cancel_invitation(text),
 public.ll_create_invitation(text,text,boolean,uuid,text,boolean),
 public.ll_pending_invitations(),public.ll_cancel_invitation(text) to authenticated;
commit;
