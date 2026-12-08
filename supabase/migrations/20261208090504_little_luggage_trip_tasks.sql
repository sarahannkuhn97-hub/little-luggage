begin;

alter table public.ll_members add unique (family_id, user_id);
alter table public.ll_trips add unique (family_id, id);

create table public.ll_trip_tasks (
  id uuid primary key,
  family_id uuid not null,
  trip_id uuid not null,
  assigned_to uuid not null,
  created_by uuid not null default auth.uid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  due_on date,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (family_id, trip_id) references public.ll_trips (family_id, id) on delete cascade,
  foreign key (family_id, assigned_to) references public.ll_members (family_id, user_id) on delete cascade
);

create index ll_trip_tasks_recipient on public.ll_trip_tasks (family_id, assigned_to);
create index ll_trip_tasks_trip on public.ll_trip_tasks (family_id, trip_id);
alter table public.ll_trip_tasks enable row level security;
revoke all on public.ll_trip_tasks from public, anon, authenticated;
grant select on public.ll_trip_tasks to authenticated;
grant insert (id, family_id, trip_id, assigned_to, title, due_on) on public.ll_trip_tasks to authenticated;
grant update (completed) on public.ll_trip_tasks to authenticated;

create policy ll_read_trip_tasks on public.ll_trip_tasks for select to authenticated using (
  exists (
    select 1 from public.ll_members m
    where m.user_id = (select auth.uid()) and m.family_id = ll_trip_tasks.family_id
      and (m.role = 'owner' or m.user_id = ll_trip_tasks.assigned_to)
  )
);

create policy ll_assign_trip_tasks on public.ll_trip_tasks for insert to authenticated with check (
  created_by = (select auth.uid()) and assigned_to <> created_by
  and family_id in (
    select m.family_id from public.ll_members m
    where m.user_id = (select auth.uid()) and m.role = 'owner'
  )
);

create policy ll_complete_trip_tasks on public.ll_trip_tasks for update to authenticated using (
  assigned_to = (select auth.uid())
  and family_id in (select m.family_id from public.ll_members m where m.user_id = (select auth.uid()))
) with check (
  assigned_to = (select auth.uid())
  and family_id in (select m.family_id from public.ll_members m where m.user_id = (select auth.uid()))
);

create function ll_private.task_assignees()
returns table (user_id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select partner.user_id, u.email::text
  from public.ll_members owner
  join public.ll_members partner on partner.family_id = owner.family_id and partner.user_id <> owner.user_id
  join auth.users u on u.id = partner.user_id
  where owner.user_id = (select auth.uid()) and owner.role = 'owner'
    and u.email_confirmed_at is not null and u.email is not null
  order by u.email
$$;

create function public.ll_task_assignees()
returns table (user_id uuid, email text)
language sql stable security invoker set search_path = '' as $$
  select * from ll_private.task_assignees()
$$;

revoke all on function ll_private.task_assignees(), public.ll_task_assignees() from public, anon, authenticated;
grant execute on function ll_private.task_assignees(), public.ll_task_assignees() to authenticated;
notify pgrst, 'reload schema';

commit;
