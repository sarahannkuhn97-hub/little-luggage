begin;

-- Keep the checklist item and assignment in the same transaction. This also
-- creates the notification through the existing AFTER INSERT task trigger.
create function ll_private.assign_checklist_todos()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  prior_items jsonb := '[]'::jsonb;
  entry jsonb;
begin
  if tg_op = 'UPDATE' then
    prior_items := old.content->'items';
    if exists (
      select 1 from jsonb_array_elements(prior_items) old_item
      where old_item->>'assignedTo' is not null and not exists (
        select 1 from jsonb_array_elements(new.content->'items') new_item
        where new_item->>'id' = old_item->>'id'
          and new_item->>'assignedTo' = old_item->>'assignedTo'
          and new_item->>'name' = old_item->>'name'
          and new_item->>'category' = 'todo'
      )
    ) then
      raise exception 'An assigned to-do must keep its name and assignee.' using errcode = '23514';
    end if;
  end if;

  for entry in
    select item from jsonb_array_elements(new.content->'items') item
    where item->>'assignedTo' is not null and not exists (
      select 1 from jsonb_array_elements(prior_items) previous_item
      where previous_item->>'id' = item->>'id' and previous_item->>'assignedTo' = item->>'assignedTo'
    )
  loop
    if entry->>'category' is distinct from 'todo' then
      raise exception 'Only to-dos can be assigned.' using errcode = '23514';
    end if;
    -- Invoker privileges apply the existing owner-only policy and same-family
    -- foreign keys, just as they do when the owner assigns from Tasks.
    insert into public.ll_trip_tasks (id, family_id, trip_id, assigned_to, title, due_on)
    values ((entry->>'id')::uuid, new.family_id, new.id, (entry->>'assignedTo')::uuid,
      entry->>'name', nullif(new.content->>'departure', '')::date);
  end loop;
  return new;
end;
$$;

revoke all on function ll_private.assign_checklist_todos() from public, anon, authenticated;
create trigger ll_create_checklist_assignments
after insert or update of content on public.ll_trips
for each row execute function ll_private.assign_checklist_todos();

commit;
