begin;

alter table public.ll_members
  add column task_access boolean not null default false,
  add column display_name text check (char_length(display_name) between 1 and 50);
alter table ll_private.invites
  add column task_access boolean not null default false,
  add column display_name text check (char_length(display_name) between 1 and 50);

alter policy ll_read_trip_tasks on public.ll_trip_tasks using (
  exists (
    select 1 from public.ll_members m
    where m.user_id = (select auth.uid()) and m.family_id = ll_trip_tasks.family_id
      and (m.role = 'owner' or m.task_access or m.user_id = ll_trip_tasks.assigned_to)
  )
);
alter policy ll_assign_trip_tasks on public.ll_trip_tasks with check (
  created_by = (select auth.uid()) and assigned_to <> created_by
  and family_id in (
    select m.family_id from public.ll_members m
    where m.user_id = (select auth.uid()) and (m.role = 'owner' or m.task_access)
  )
);

create function ll_private.family_people()
returns table (user_id uuid, email text, display_name text, role text, task_access boolean)
language sql stable security definer set search_path = '' as $$
  select person.user_id, u.email::text, person.display_name, person.role, person.task_access
  from public.ll_members caller
  join public.ll_members person on person.family_id = caller.family_id
  join auth.users u on u.id = person.user_id and u.email_confirmed_at is not null and u.email is not null
  where caller.user_id = (select auth.uid())
    and (caller.role = 'owner' or caller.task_access or person.user_id = caller.user_id)
  order by coalesce(person.display_name, u.email)
$$;

create or replace function ll_private.task_assignees()
returns table (user_id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select person.user_id, person.email from ll_private.family_people() person
  where person.user_id <> (select auth.uid())
$$;

create function ll_private.edit_family_person(person_id uuid, member_name text, allow_tasks boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.ll_members person
  set display_name = nullif(btrim(member_name), ''), task_access = allow_tasks
  from public.ll_members caller
  where caller.user_id = (select auth.uid()) and caller.role = 'owner'
    and person.user_id = person_id and person.role = 'member' and person.family_id = caller.family_id;
  if not found then raise exception 'Only the family owner can edit a member of this family.' using errcode = '42501'; end if;
end
$$;

create function ll_private.reset_reissued_invite()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.digest is distinct from old.digest then
    new.task_access := false;
    new.display_name := null;
  end if;
  return new;
end
$$;

create trigger ll_reset_reissued_invite before update of digest on ll_private.invites
for each row execute function ll_private.reset_reissued_invite();

create function ll_private.set_invite_options(invite_code text, member_name text, allow_tasks boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update ll_private.invites invite
  set display_name = nullif(btrim(member_name), ''), task_access = allow_tasks
  from public.ll_members caller
  where caller.user_id = (select auth.uid()) and caller.role = 'owner'
    and invite.family_id = caller.family_id and invite.expires_at > now()
    and invite_code ~ '^[0-9a-f]{64}$' and invite.digest = sha256(convert_to(invite_code, 'UTF8'));
  if not found then raise exception 'This family invite is no longer available.' using errcode = '42501'; end if;
end
$$;

create or replace function ll_private.join_family(invite_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  account_email text := ll_private.verified_email();
  invitation ll_private.invites;
  invite_hash bytea;
begin
  if account is null or account_email is null then raise exception 'Confirm your email before joining.'; end if;
  if invite_code is null or invite_code !~ '^[0-9a-f]{64}$' then raise exception 'This invite is invalid or expired.'; end if;
  invite_hash := sha256(convert_to(invite_code, 'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended(account::text, 0));
  select * into invitation from ll_private.invites
  where digest = invite_hash and recipient = account_email and expires_at > now() for update;
  if not found then raise exception 'This invite expired or is for a different email address.'; end if;
  if exists (select 1 from public.ll_members where user_id = account and family_id <> invitation.family_id) then
    raise exception 'You already belong to a different family.';
  end if;
  insert into public.ll_members (user_id, family_id, role, task_access, display_name)
  values (account, invitation.family_id, 'member', invitation.task_access, invitation.display_name)
  on conflict (user_id) do nothing;
  delete from ll_private.invites where digest = invite_hash;
  return invitation.family_id;
end
$$;

create function public.ll_family_people()
returns table (user_id uuid, email text, display_name text, role text, task_access boolean)
language sql stable set search_path = '' as $$ select * from ll_private.family_people() $$;
create function public.ll_edit_family_person(person_id uuid, member_name text, allow_tasks boolean)
returns void language sql set search_path = '' as $$ select ll_private.edit_family_person(person_id, member_name, allow_tasks) $$;
create function public.ll_set_invite_options(invite_code text, member_name text, allow_tasks boolean)
returns void language sql set search_path = '' as $$ select ll_private.set_invite_options(invite_code, member_name, allow_tasks) $$;

revoke all on function ll_private.family_people(), ll_private.edit_family_person(uuid,text,boolean),
  ll_private.reset_reissued_invite(), ll_private.set_invite_options(text,text,boolean),
  public.ll_family_people(), public.ll_edit_family_person(uuid,text,boolean), public.ll_set_invite_options(text,text,boolean)
from public, anon, authenticated;
grant execute on function ll_private.family_people(), ll_private.edit_family_person(uuid,text,boolean),
  ll_private.set_invite_options(text,text,boolean), public.ll_family_people(),
  public.ll_edit_family_person(uuid,text,boolean), public.ll_set_invite_options(text,text,boolean)
to authenticated;
notify pgrst, 'reload schema';

commit;
