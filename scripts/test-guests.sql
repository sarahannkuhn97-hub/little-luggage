-- Use in an isolated test database with the Little Luggage migrations.
begin;
insert into auth.users(id,email,email_confirmed_at)
select ('00000000-0000-4000-8000-00000000000'||n)::uuid,n||'@example.invalid',now() from generate_series(1,4)n;
set local role authenticated;
do $$
declare
 owner_id uuid:='00000000-0000-4000-8000-000000000001';
 guest uuid:='00000000-0000-4000-8000-000000000002';
 other_person uuid:='00000000-0000-4000-8000-000000000003';
 full_member uuid:='00000000-0000-4000-8000-000000000004';
 f uuid; tid uuid:=gen_random_uuid(); hidden uuid:=gen_random_uuid(); code text; r jsonb; p jsonb;
begin
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 f:=public.ll_create_family();
 code:=public.ll_invite_email('4@example.invalid');
 perform set_config('request.jwt.claim.sub',full_member::text,true);
 perform public.ll_join(code);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 insert into public.ll_trips(id,family_id,content) values(tid,f,jsonb_build_object(
 'id',tid,'name','Coast','organiser',owner_id,'travellers',jsonb_build_array(owner_id,full_member),
 'items','[{"id":"a","name":"secret","category":"todo"},{"id":"b","name":"Milk","needsBuying":true,"heading":"Groceries","note":"secret"}]'::jsonb,
 'shopping','[{"id":"c","name":"other","bought":false}]'::jsonb,'mealGroups','["family"]'::jsonb)),
 (hidden,f,jsonb_build_object('id',hidden,'items','[]'::jsonb));
 insert into public.ll_trip_tasks(id,family_id,trip_id,assigned_to,title) values(gen_random_uuid(),f,tid,full_member,'Private task');
 code:=public.ll_invite_email('3@example.invalid');
 perform set_config('request.jwt.claim.sub',other_person::text,true);
 perform public.ll_join(code);
 assert public.ll_guest_trips()='[]' and not exists(select from public.ll_trips);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 code:=public.ll_invite_email('2@example.invalid');
 perform public.ll_set_invite_options(code,'Test guest',true);
 perform public.ll_link_guest(code,tid,'food',true);
 perform set_config('request.jwt.claim.sub',guest::text,true);
 perform public.ll_join(code);
 assert not exists(select from public.ll_trips) and not exists(select from public.ll_trip_tasks);
 assert jsonb_array_length(public.ll_guest_trips())=1;
 r:=public.ll_guest_trips()->0;
 assert r::text not like '%secret%' and r::text not like '%other%' and r::text like '%Milk%';
 p:=r->'content'||'{"items":[{"name":"private"}],"sharedShopping":[{"id":"b","bought":true},{"id":"c","bought":true}],"meals":[{"name":"Porridge","date":"2027-01-03","id":"2027-01-03/family/breakfast","group":"family","slot":"breakfast","ingredients":[{"name":"Oats","buy":true}]}]}'::jsonb;
 assert public.ll_save_guest(hidden,r->>'revision',p) is null;
 assert public.ll_save_guest(tid,r->>'revision',p)::text like '%Oats%';
 assert public.ll_save_guest(tid,r->>'revision',p) is null;
 assert public.ll_guest_trips()::text like '%private%';
 r:=public.ll_guest_trips()->0;
 p:=jsonb_set(r->'content','{meals}',(r#>'{content,meals}')||'[
 {"id":"dish-2","name":"Toast","date":"2027-01-03","group":"family","slot":"breakfast",
 "ingredients":[{"id":"egg","name":"Eggs","quantity":2,"unit":"each","buy":true}],
 "supplies":[{"id":"pan","name":"Pan","buy":true,"reusable":true}]},
 {"id":"dish-3","name":"Omelette","date":"2027-01-03","group":"family","slot":"breakfast",
 "ingredients":[{"id":"egg","name":"Eggs","quantity":3,"unit":"each","buy":true}],
 "supplies":[{"id":"pan","name":"Pan","buy":true,"reusable":true}]}]'::jsonb);
 r:=public.ll_save_guest(tid,r->>'revision',p);
 assert (r#>'{content,sharedShopping}') @> '[{"name":"Eggs","quantity":5,"unit":"each"}]';
 assert (r#>'{content,sharedShopping}')::text not like '%Pan%';
 assert jsonb_array_length(r#>'{content,meals}')=3;
 p:=jsonb_set(r->'content','{meals}',(r#>'{content,meals}')||'[
 {"id":"dish-4","name":"Egg sandwich","date":"2027-01-04","group":"family","slot":"lunch",
 "ingredients":[{"id":"egg","name":"Eggs","quantity":2,"unit":"each","buy":true,"share":"dish-2:egg"},
 {"id":"oats","name":"Oats","buy":true,"extra":true}]}]'::jsonb);
 r:=public.ll_save_guest(tid,r->>'revision',p);
 assert (r#>'{content,sharedShopping}') @> '[{"name":"Eggs","quantity":5},{"name":"Oats","quantity":2}]';
 perform set_config('request.jwt.claim.sub',full_member::text,true);
 assert (select count(*) from public.ll_trips)=1 and (select count(*) from public.ll_trip_tasks)=1;
 select content into p from public.ll_trips where id=tid;
 assert (p->'items') @> '[{"name":"Pan","quantity":1,"kind":"supply"}]';
 assert p::text like '%secret%' and p::text not like '%private%' and p::text like '%Porridge%';
 assert p#>>'{items,1,bought}'='true' and p#>>'{shopping,0,bought}'='false';
 begin
 update public.ll_trips set content=content-'guests' where id=tid;
 raise exception 'Guest change allowed';
 exception when raise_exception then if sqlerrm<>'Only the organiser can change guests' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 update public.ll_trips set content=jsonb_set(content,array['guests',guest::text],'{"shopping":"all","meals":false}') where id=tid;
 perform set_config('request.jwt.claim.sub',guest::text,true);
 r:=public.ll_guest_trips()->0;
 assert r::text like '%other%' and r::text not like '%Porridge%';
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 update public.ll_trips set content=content-'guests' where id=tid;
 perform set_config('request.jwt.claim.sub',guest::text,true);
 assert public.ll_guest_trips()='[]' and public.ll_save_guest(tid,r->>'revision',r->'content') is null;
end $$;
rollback;
