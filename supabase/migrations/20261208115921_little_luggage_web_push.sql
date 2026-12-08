begin;

create extension if not exists pg_net;
create extension if not exists pg_cron;
create extension if not exists supabase_vault with schema vault;

create table ll_private.push_devices (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null
);
create index ll_push_user on ll_private.push_devices (user_id);

create table ll_private.push_jobs (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references ll_private.push_devices on delete cascade,
  task_id uuid not null references public.ll_trip_tasks on delete cascade,
  ticket uuid,
  claimed boolean not null default false,
  attempts integer not null default 0,
  next_attempt timestamptz not null default now()
);
create index ll_push_due on ll_private.push_jobs (next_attempt);
create index ll_push_device_jobs on ll_private.push_jobs (device_id);
create index ll_push_task_jobs on ll_private.push_jobs (task_id);
alter table ll_private.push_devices enable row level security;
alter table ll_private.push_jobs enable row level security;

create function ll_private.push_enable(device uuid, url text, public_key text, secret text)
returns void language plpgsql security definer set search_path = '' as $$
declare account uuid := auth.uid();
begin
  if account is null or not exists(select 1 from public.ll_members where user_id = account) then
    raise exception 'Join your family first.' using errcode = '42501';
  end if;
  if url is null or length(url) > 2048 or url !~
    '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|([a-z0-9-]+[.])*push[.]apple[.]com)/[A-Za-z0-9_~./:%?=&+-]+$'
    or public_key is null or public_key !~ '^[A-Za-z0-9_-]{87}$'
    or secret is null or secret !~ '^[A-Za-z0-9_-]{22}$' then
    raise exception 'This browser did not provide a supported notification subscription.' using errcode = '22023';
  end if;
  insert into ll_private.push_devices (id, user_id, endpoint, p256dh, auth_key)
  values (device, account, url, public_key, secret)
  on conflict (id) do update set endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth_key = excluded.auth_key
    where push_devices.user_id = account;
  if not found then raise exception 'This notification subscription is already in use.' using errcode = '42501'; end if;
end
$$;

create function ll_private.push_disable(device uuid)
returns void language sql security definer set search_path = '' as $$
  delete from ll_private.push_devices where id = device and user_id = auth.uid()
$$;

create function public.ll_push_enable(device uuid, url text, public_key text, secret text)
returns void language sql set search_path = '' as $$
  select ll_private.push_enable(device, url, public_key, secret)
$$;

create function public.ll_push_disable(device uuid)
returns void language sql set search_path = '' as $$
  select ll_private.push_disable(device)
$$;

create function ll_private.push_key(candidate jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare stored jsonb;
begin
  select decrypted_secret::jsonb into stored from vault.decrypted_secrets where name = 'little_luggage_vapid';
  if stored is null and candidate is not null then
    perform pg_advisory_xact_lock(hashtext('little_luggage_vapid'));
    select decrypted_secret::jsonb into stored from vault.decrypted_secrets where name = 'little_luggage_vapid';
    if stored is null then
      perform vault.create_secret(candidate::text, 'little_luggage_vapid');
      stored := candidate;
    end if;
  end if;
  return stored;
end
$$;

create function ll_private.dispatch_push(new_task uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare job record;
begin
  if new_task is null then
    delete from ll_private.push_jobs where attempts >= 5 and next_attempt <= now();
  end if;
  for job in
    with due as (
      select id from ll_private.push_jobs j
      where j.next_attempt <= now() and j.attempts < 5 and (new_task is null or j.task_id = new_task)
      order by j.next_attempt limit 40 for update skip locked
    )
    update ll_private.push_jobs j set
      ticket = gen_random_uuid(), claimed = false, attempts = attempts + 1,
      next_attempt = now() + (j.attempts + 1) * interval '1 minute'
    from due where j.id = due.id returning j.id, j.ticket
  loop
    perform net.http_post(
      url := 'https://nwzjnghywwotikmbtcma.supabase.co/functions/v1/task-push',
      body := jsonb_build_object('job', job.id, 'ticket', job.ticket),
      timeout_milliseconds := 15000
    );
  end loop;
end
$$;

create function ll_private.queue_task_push()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into ll_private.push_jobs (device_id, task_id)
    select id, new.id from ll_private.push_devices where user_id = new.assigned_to;
  if found then
    begin
      perform ll_private.dispatch_push(new.id);
    exception when others then
      -- Cron retries delivery if the immediate request could not be queued.
      raise warning 'Little Luggage could not queue the immediate push request';
    end;
  end if;
  return new;
end
$$;

create function ll_private.claim_push(job uuid, delivery_ticket uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare claimed_job ll_private.push_jobs;
begin
  update ll_private.push_jobs set claimed = true
  where id = job and ticket = delivery_ticket and not claimed
  returning * into claimed_job;
  if not found then return null; end if;
  return coalesce((
    select jsonb_build_object('task', t.id, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth_key)
    from ll_private.push_devices d
    join public.ll_trip_tasks t on t.id = claimed_job.task_id and t.assigned_to = d.user_id and not t.completed
    join public.ll_members m on m.user_id = d.user_id and m.family_id = t.family_id
    where d.id = claimed_job.device_id
  ), '{"skip":true}'::jsonb);
end
$$;

create function ll_private.finish_push(job uuid, delivery_ticket uuid, expired boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare device uuid;
begin
  delete from ll_private.push_jobs where id = job and ticket = delivery_ticket and claimed returning device_id into device;
  if expired and device is not null then delete from ll_private.push_devices where id = device; end if;
end
$$;

create function public.ll_push_key(candidate jsonb default null)
returns jsonb language sql set search_path = '' as $$ select ll_private.push_key(candidate) $$;
create function public.ll_claim_push(job uuid, delivery_ticket uuid)
returns jsonb language sql set search_path = '' as $$ select ll_private.claim_push(job, delivery_ticket) $$;
create function public.ll_finish_push(job uuid, delivery_ticket uuid, expired boolean)
returns void language sql set search_path = '' as $$ select ll_private.finish_push(job, delivery_ticket, expired) $$;

revoke all on function
  ll_private.push_enable(uuid,text,text,text), ll_private.push_disable(uuid),
  public.ll_push_enable(uuid,text,text,text), public.ll_push_disable(uuid),
  ll_private.push_key(jsonb), ll_private.dispatch_push(uuid), ll_private.queue_task_push(),
  ll_private.claim_push(uuid,uuid), ll_private.finish_push(uuid,uuid,boolean),
  public.ll_push_key(jsonb), public.ll_claim_push(uuid,uuid), public.ll_finish_push(uuid,uuid,boolean)
from public, anon, authenticated;

grant execute on function ll_private.push_enable(uuid,text,text,text), ll_private.push_disable(uuid),
  public.ll_push_enable(uuid,text,text,text), public.ll_push_disable(uuid) to authenticated;
grant usage on schema ll_private to service_role;
grant execute on function ll_private.push_key(jsonb), ll_private.claim_push(uuid,uuid),
  ll_private.finish_push(uuid,uuid,boolean), public.ll_push_key(jsonb),
  public.ll_claim_push(uuid,uuid), public.ll_finish_push(uuid,uuid,boolean) to service_role;

create trigger ll_task_push_after_assignment after insert on public.ll_trip_tasks
for each row execute function ll_private.queue_task_push();

select cron.schedule('little-luggage-task-push', '* * * * *', 'select ll_private.dispatch_push()');
notify pgrst, 'reload schema';

commit;
