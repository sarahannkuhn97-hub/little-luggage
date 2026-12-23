begin;

-- Existing trips without a guest list belong to the family owner.
update public.ll_trips t set revision = revision+1,
 content = content || jsonb_build_object('organiser',m.user_id,'travellers',jsonb_build_array(m.user_id))
from public.ll_members m where m.family_id=t.family_id and m.role='owner'
 and not (t.content ? 'travellers');

-- These restrictions are ANDed with the original membership and task role checks.
create policy ll_selected_only on public.ll_trips as restrictive for all to authenticated
 using (content->'travellers' @> jsonb_build_array((select auth.uid())::text))
 with check (content->'travellers' @> jsonb_build_array((select auth.uid())::text));

create policy ll_selected_tasks on public.ll_trip_tasks as restrictive for all to authenticated
 using (exists (select 1 from public.ll_trips t where t.id=trip_id and t.family_id=ll_trip_tasks.family_id))
 with check (exists (select 1 from public.ll_trips t where t.id=trip_id and t.family_id=ll_trip_tasks.family_id
 and t.content->'travellers' @> jsonb_build_array(assigned_to::text)));

create function ll_private.validate_travellers() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 if actor is null then raise exception 'Sign in first.'; end if;
 if tg_op='UPDATE' then
   if new.content->'organiser' is distinct from old.content->'organiser' then
     raise exception 'Trip organiser cannot change.'; end if;
   if new.content->'travellers' is not distinct from old.content->'travellers' then return new; end if;
 elsif not (new.content ? 'travellers') then
   new.content := new.content || jsonb_build_object('organiser',actor,'travellers',jsonb_build_array(actor));
 end if;
 if new.content->>'organiser' is distinct from actor::text
   or jsonb_typeof(new.content->'travellers') is distinct from 'array'
   or not (new.content->'travellers' ? actor::text)
 then raise exception 'Only the organiser can select travellers.'; end if;
 if exists (select 1 from jsonb_array_elements(new.content->'travellers') x
   where not exists (select 1 from public.ll_members m where m.family_id=new.family_id and to_jsonb(m.user_id)=x))
 then raise exception 'Select members of your own family.'; end if;
 return new;
end $$;
revoke all on function ll_private.validate_travellers() from public,anon,authenticated;
create trigger ll_validate_travellers before insert or update of content on public.ll_trips
for each row execute function ll_private.validate_travellers();

alter table ll_private.push_jobs alter column task_id drop not null,
 add column trip_id uuid references public.ll_trips(id) on delete cascade,
 add constraint ll_one_target check (num_nonnulls(task_id,trip_id)=1);
create unique index ll_pending_trip_device on ll_private.push_jobs(trip_id,device_id) where trip_id is not null;

create function ll_private.queue_trip_push() returns trigger
language plpgsql security definer set search_path='' as $$
declare prior_list jsonb := '[]';
begin
 if auth.uid() is null then return new; end if;
 if tg_op='UPDATE' then prior_list := old.content->'travellers'; end if;
 if prior_list = new.content->'travellers' then return new; end if;
 delete from ll_private.push_jobs j using ll_private.push_devices d
 where j.device_id=d.id and j.trip_id=new.id and not (new.content->'travellers' ? d.user_id::text);
 insert into ll_private.push_jobs(device_id,trip_id)
 select d.id,new.id from ll_private.push_devices d
 join public.ll_members m on m.user_id=d.user_id and m.family_id=new.family_id
 where d.user_id<>auth.uid() and new.content->'travellers' ? d.user_id::text
 and not (prior_list ? d.user_id::text) on conflict do nothing;
 if found then
   begin perform ll_private.dispatch_push();
   exception when others then raise warning 'Trip notification queued for retry'; end;
 end if;
 return new;
end $$;
revoke all on function ll_private.queue_trip_push() from public,anon,authenticated;
create trigger ll_trip_invited after insert or update of content on public.ll_trips
for each row execute function ll_private.queue_trip_push();

-- The existing sender passes through a single opaque identifier. Tasks use
-- canonical UUIDs, trip invites use compact UUIDs. No trip details leave the DB.
create or replace function ll_private.claim_push(job uuid, delivery_ticket uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j ll_private.push_jobs;
begin
 update ll_private.push_jobs set claimed=true where id=job and ticket=delivery_ticket and not claimed returning * into j;
 if not found then return null; end if;
 return coalesce((
   select jsonb_build_object('task',coalesce(a.id::text,replace(t.id::text,'-','')),
     'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth_key)
   from ll_private.push_devices d
   left join public.ll_trip_tasks a on a.id=j.task_id and a.assigned_to=d.user_id and not a.completed
   join public.ll_trips t on t.id=coalesce(j.trip_id,a.trip_id)
   join public.ll_members m on m.family_id=t.family_id and m.user_id=d.user_id
   where d.id=j.device_id and t.content->'travellers' ? d.user_id::text
 ),'{"skip":true}'::jsonb);
end $$;
commit;
