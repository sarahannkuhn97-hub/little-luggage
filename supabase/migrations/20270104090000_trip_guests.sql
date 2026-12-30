begin;

-- Guests never enter travellers, which grants full trip and task access.
create table ll_private.guest_lists (
 trip_id uuid references public.ll_trips on delete cascade,
 user_id uuid references public.ll_members on delete cascade,
 revision integer not null default 1,
 content jsonb not null check (octet_length(content::text)<=256000),
 primary key(trip_id,user_id)
);
alter table ll_private.guest_lists enable row level security;
revoke all on ll_private.guest_lists from public,anon,authenticated;
alter table ll_private.invites add column guest_trip uuid references public.ll_trips on delete set null,
 add column guest_options jsonb;

create function ll_private.check_guests() returns trigger language plpgsql security definer set search_path='' as $$
declare g jsonb:=coalesce(new.content->'guests','{}'); prior jsonb:='{}'; u text:=auth.uid()::text;
begin
 if tg_op='UPDATE' then prior:=coalesce(old.content->'guests','{}'); end if;
 if new.content ? 'guestAccess' or jsonb_typeof(g)<>'object' then raise exception 'Invalid sharing settings'; end if;
 if g<>prior and new.content->>'organiser' is distinct from u then
   if not exists(select from ll_private.invites i where i.guest_trip=new.id and i.family_id=new.family_id
     and i.recipient=ll_private.verified_email() and i.expires_at>now() and not (prior ? u)
     and g=prior||jsonb_build_object(u,i.guest_options)) then
     raise exception 'Only the organiser can change guests';
   end if;
 end if;
 if exists(select from jsonb_each(g) x where new.content->'travellers' ? x.key
    or not exists(select from public.ll_members m where m.user_id::text=x.key and m.family_id=new.family_id)
    or coalesce(x.value->>'shopping','') not in ('food','all','none')
    or jsonb_typeof(x.value->'meals') is distinct from 'boolean')
 then raise exception 'Check the selected family members and guest access'; end if;
 return new;
end $$;
create trigger ll_verify_guests before insert or update of content on public.ll_trips
 for each row execute function ll_private.check_guests();

create function ll_private.link_guest(invite_code text,trip uuid,shopping text,meals boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 update ll_private.invites i set guest_trip=t.id,guest_options=jsonb_build_object('shopping',shopping,'meals',meals)
 from public.ll_trips t join public.ll_members m on t.family_id=m.family_id
 where i.family_id=t.family_id and m.user_id=auth.uid() and m.role='owner'
 and t.id=trip and t.content->>'organiser'=auth.uid()::text
 and i.digest=sha256(convert_to(invite_code,'UTF8')) and i.expires_at>now()
 and shopping in ('food','all','none') and meals is not null;
 if not found then raise exception 'Check the trip and invite again'; end if;
end $$;

-- A packing item shares only its shopping fields, never its note or packing state.
create function ll_private.shop_visible(x jsonb,scope text) returns boolean language sql immutable set search_path='' as $$
 select scope='all' or (scope='food' and (x->'food'='true' or x ? 'mealKey' or lower(trim(x->>'heading'))='groceries'))
$$;

create function ll_private.guest_trips() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'revision',t.revision||':'||coalesce(l.revision,0),
 'content',jsonb_build_object('items','[]'::jsonb)||coalesce(l.content,'{}')||
 jsonb_build_object('id',t.id,'name',c->'name','departure',c->'departure','returnDate',c->'returnDate',
 'type',c->'type','cover',case when c->>'cover' in ('Beach','Mountains','Family') then c->>'cover' else 'Suitcase' end,
 'travellers',jsonb_build_array(m.user_id),'guestAccess',g,
 'meals',case when g->'meals'='true' then coalesce(c->'meals','[]') else '[]' end,
 'mealGroups',case when g->'meals'='true' then coalesce(c->'mealGroups','[]') else '[]' end,
 'sharedShopping',coalesce((select jsonb_agg(jsonb_build_object('id',x->'id','name',x->'name','quantity',x->'quantity','bought',x->'bought'))
 from (select value x from jsonb_array_elements(c->'items') where value->'needsBuying'='true'
 union all select value from jsonb_array_elements(c->'shopping')) s
 where ll_private.shop_visible(x,g->>'shopping')),'[]')))),'[]')
 from public.ll_trips t join public.ll_members m on m.family_id=t.family_id and m.user_id=auth.uid()
 left join ll_private.guest_lists l on l.trip_id=t.id and l.user_id=m.user_id
 cross join lateral (select t.content c,t.content->'guests'->(m.user_id::text) g) a
 where g is not null
$$;

-- Keep meal-generated groceries in sync without exposing the organiser's items.
create function ll_private.guest_menu(c jsonb,menu jsonb) returns jsonb language plpgsql set search_path='' as $$
declare result jsonb; prior jsonb; ingredient record; token text;
begin
 if jsonb_typeof(menu)<>'array' or exists(select from jsonb_array_elements(menu) m
 where coalesce(m->>'group','') not in ('family','baby') or coalesce(m->>'slot','') not in ('breakfast','lunch','supper')
 or coalesce(m->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 or m->>'id' is distinct from concat_ws('/',m->>'date',m->>'group',m->>'slot')
 or jsonb_typeof(m->'name') is distinct from 'string' or jsonb_typeof(m->'ingredients') is distinct from 'array'
 or exists(select from jsonb_array_elements(m->'ingredients') i where jsonb_typeof(i->'name') is distinct from 'string'))
 then raise exception 'Invalid meal'; end if;
 select coalesce(jsonb_agg(x),'[]') into result from jsonb_array_elements(c->'items') x where not (x ? 'mealKey');
 for ingredient in
 select case when m->>'group'='baby' then 'baby' else 'parent' end category,
 regexp_replace(lower(trim(i->>'name')),'\s+',' ','g') label,min(i->>'name') as name,
 bool_or(coalesce(i->'buy'='true',false)) as buy
 from jsonb_array_elements(menu) m cross join lateral jsonb_array_elements(
 case when m->'prepared'='true' then jsonb_build_array(jsonb_build_object('name',m->'name')) else m->'ingredients' end) i
 group by 1,2
 loop
 token:=ingredient.category||':'||ingredient.label;
 select x into prior from jsonb_array_elements(c->'items') x where x->>'mealKey'=token limit 1;
 if prior is null then
   prior:=jsonb_build_object('id',gen_random_uuid(),'name',ingredient.name,'category',ingredient.category,'heading','Groceries',
    'quantity',1,'mealKey',token,'packed',false,'returnable',false,'timing','day','note','');
 end if;
 if prior->'mealBuy' is distinct from to_jsonb(ingredient.buy) then
   prior:=prior||jsonb_build_object('mealBuy',ingredient.buy,'needsBuying',ingredient.buy,'bought',false);
 end if;
 result:=result||jsonb_build_array(prior);
 end loop;
 return c||jsonb_build_object('items',result,'meals',menu);
end $$;

create function ll_private.save_guest(trip uuid,expected text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t public.ll_trips; g jsonb; c jsonb; personal jsonb; k text; a jsonb;
begin
 select * into t from public.ll_trips where id=trip and content->'guests' ? u::text
 and family_id in (select family_id from public.ll_members where user_id=u) for update;
 if not found then return null; end if;
 c:=t.content;
 g:=c->'guests'->(u::text);
 if expected is distinct from (t.revision||':'||coalesce((select revision from ll_private.guest_lists where trip_id=trip and user_id=u),0))
 or payload->'guestAccess' is distinct from g then return null; end if;
 select jsonb_object_agg(key,value) into personal from jsonb_each(payload)
 where key in ('items','shopping','returning','returnExcluded','savedChecklist','withBaby');
 if jsonb_typeof(personal->'items') is distinct from 'array' then raise exception 'Missing list'; end if;
 insert into ll_private.guest_lists as l(trip_id,user_id,content) values(trip,u,personal)
 on conflict(trip_id,user_id) do update set content=excluded.content,revision=l.revision+1;

 if g->>'shopping' in ('food','all') then
 foreach k in array array['items','shopping'] loop
 if jsonb_typeof(c->k)='array' then
 select coalesce(jsonb_agg(case when b.bought is not null and (k='shopping' or x->'needsBuying'='true')
 and ll_private.shop_visible(x,g->>'shopping') and b.bought<>coalesce(x->'bought','false')
 then x||jsonb_build_object('bought',b.bought) else x end order by n),'[]') into a
 from jsonb_array_elements(c->k) with ordinality as entries(x,n)
 left join lateral (select y->'bought' bought from jsonb_array_elements(payload->'sharedShopping') y
 where y->'id'=x->'id' and jsonb_typeof(y->'bought')='boolean' limit 1) b on true;
 c:=jsonb_set(c,array[k],a);
 end if;
 end loop;
 end if;
 if g->'meals'='true' and payload->'meals'<>coalesce(c->'meals','[]') then
   c:=ll_private.guest_menu(c,payload->'meals');
 end if;
 if c<>t.content then update public.ll_trips set content=c,revision=revision+1 where id=t.id; end if;
 return (select x from jsonb_array_elements(ll_private.guest_trips()) x where x->>'id'=trip::text);
end $$;

create function public.ll_guest_trips() returns jsonb language sql stable set search_path='' as $$ select ll_private.guest_trips() $$;
create function public.ll_save_guest(trip uuid,expected text,payload jsonb) returns jsonb language sql set search_path='' as $$ select ll_private.save_guest(trip,expected,payload) $$;
create function public.ll_link_guest(invite_code text,trip uuid,shopping text,meals boolean) returns void language sql set search_path='' as $$ select ll_private.link_guest(invite_code,trip,shopping,meals) $$;
revoke all on function ll_private.check_guests(),ll_private.shop_visible(jsonb,text),ll_private.guest_menu(jsonb,jsonb),
 ll_private.guest_trips(),ll_private.save_guest(uuid,text,jsonb),ll_private.link_guest(text,uuid,text,boolean),
 public.ll_guest_trips(),public.ll_save_guest(uuid,text,jsonb),public.ll_link_guest(text,uuid,text,boolean) from public,anon,authenticated;
grant execute on function ll_private.guest_trips(),ll_private.save_guest(uuid,text,jsonb),ll_private.link_guest(text,uuid,text,boolean),
 public.ll_guest_trips(),public.ll_save_guest(uuid,text,jsonb),public.ll_link_guest(text,uuid,text,boolean) to authenticated;
create or replace function ll_private.reset_reissued_invite()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.digest is distinct from old.digest then
    new.guest_trip:=null;
    new.guest_options:=null;
    new.task_access := false;
    new.display_name := null;
  end if;
  return new;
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
  if invitation.guest_trip is not null then
    update public.ll_trips set revision=revision+1,
      content=jsonb_set(content,'{guests}',coalesce(content->'guests','{}')||jsonb_build_object(account::text,invitation.guest_options))
    where id=invitation.guest_trip and family_id=invitation.family_id and not (content->'travellers' ? account::text)
      and not (coalesce(content->'guests','{}') ? account::text);
  end if;
  delete from ll_private.invites where digest = invite_hash;
  return invitation.family_id;
end
$$;
commit;
