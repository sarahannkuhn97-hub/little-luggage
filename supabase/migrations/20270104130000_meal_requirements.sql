begin;
create or replace function ll_private.shop_visible(x jsonb,scope text) returns boolean language sql immutable set search_path='' as $$
 select scope='all' or (scope='food' and coalesce(x->>'kind','')<>'supply' and (x->'food'='true' or x ? 'mealKey' or lower(trim(x->>'heading'))='groceries'))
$$;

create or replace function ll_private.guest_trips() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'revision',t.revision||':'||coalesce(l.revision,0),
 'content',jsonb_build_object('items','[]'::jsonb)||coalesce(l.content,'{}')||
 jsonb_build_object('id',t.id,'name',c->'name','departure',c->'departure','returnDate',c->'returnDate',
 'type',c->'type','cover',case when c->>'cover' in ('Beach','Mountains','Family') then c->>'cover' else 'Suitcase' end,
 'travellers',jsonb_build_array(m.user_id),'guestAccess',g,
 'meals',case when g->'meals'='true' then coalesce(c->'meals','[]') else '[]' end,
 'mealGroups',case when g->'meals'='true' then coalesce(c->'mealGroups','[]') else '[]' end,
 'sharedShopping',coalesce((select jsonb_agg(jsonb_build_object('id',x->'id','name',x->'name','quantity',x->'quantity','measured',x->'measured','unit',x->'unit','doneQuantity',x->'doneQuantity','bought',x->'bought'))
 from (select value x from jsonb_array_elements(c->'items') where value->'needsBuying'='true'
 union all select value from jsonb_array_elements(c->'shopping')) s
 where ll_private.shop_visible(x,g->>'shopping')),'[]')))),'[]')
 from public.ll_trips t join public.ll_members m on m.family_id=t.family_id and m.user_id=auth.uid()
 left join ll_private.guest_lists l on l.trip_id=t.id and l.user_id=m.user_id
 cross join lateral (select t.content c,t.content->'guests'->(m.user_id::text) g) a
 where g is not null
$$;

-- Only called under the existing authenticated, revision-checked guest write.
-- Recompute from meals on the server. Never trust a guest's packing rows.
create or replace function ll_private.guest_menu(c jsonb,menu jsonb) returns jsonb language plpgsql set search_path='' as $$
declare result jsonb; prior jsonb; r record; completed numeric; done text;
begin
 if jsonb_typeof(menu)<>'array' or octet_length(menu::text)>256000 or exists(
   select from jsonb_array_elements(menu) m
   where coalesce(m->>'group','') not in ('family','baby')
      or coalesce(m->>'slot','') not in ('breakfast','lunch','supper')
      or coalesce(m->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or coalesce(m->>'id','') !~ '^[a-zA-Z0-9/-]{1,100}$'
      or jsonb_typeof(m->'name') is distinct from 'string'
      or jsonb_typeof(m->'ingredients') is distinct from 'array'
      or jsonb_typeof(coalesce(m->'supplies','[]'))<>'array'
      or jsonb_typeof(m->'prepared')<>'boolean'
      or exists(select from jsonb_array_elements(m->'ingredients'||coalesce(m->'supplies','[]')) i
        where jsonb_typeof(i->'name') is distinct from 'string'
        or jsonb_typeof(i->'unit')<>'string'
        or jsonb_typeof(i->'extra')<>'boolean'
        or jsonb_typeof(i->'share')<>'string'
        or i->>'sourceGroup' not in ('family','baby')
        or jsonb_typeof(i->'buy')<>'boolean' or jsonb_typeof(i->'reusable')<>'boolean'
        or (i->>'quantity' is not null and (jsonb_typeof(i->'quantity')<>'number'
          or (i->>'quantity')::numeric not between 0.001 and 999999 or scale((i->>'quantity')::numeric)>3))))
 or jsonb_array_length(menu)<>(select count(distinct m->>'id') from jsonb_array_elements(menu) m)
 then raise exception 'Check the meal details and amounts.'; end if;
 select coalesce(jsonb_agg(x order by n),'[]') into result
 from jsonb_array_elements(c->'items') with ordinality a(x,n) where not (x ? 'mealKey');
 for r in
 with dishes as (
   select m,d from jsonb_array_elements(menu) with ordinality a(m,d)
 ), entries as (
   select m,d,k.kind,i,n from dishes
   cross join lateral (values
    ('ingredient',case when m->'prepared'='true' then jsonb_build_array(jsonb_build_object('id','prepared','name',m->'name')) else m->'ingredients' end),
    ('supply',coalesce(m->'supplies','[]'))) k(kind,parts)
   cross join lateral jsonb_array_elements(k.parts) with ordinality a(i,n)
 ), parts as (
   select *,case when coalesce(i->>'sourceGroup',m->>'group')='baby' then 'baby' else 'parent' end category,
    regexp_replace(lower(trim(i->>'name')),'\s+',' ','g') label,
    regexp_replace(lower(trim(coalesce(i->>'unit',''))),'\s+',' ','g') unit,
    coalesce(i->'buy'='true',false) buy,coalesce(i->'reusable'='true',false) reusable,
    i->>'quantity' is not null measured,coalesce((i->>'quantity')::numeric,1) amount
   from entries
 ), ranked as (
   select *,row_number() over(partition by category,kind,label,unit,buy,reusable,measured,
     case when kind='ingredient' and coalesce(i->>'share','')<>'' then i->>'share'
       when reusable or (not measured and coalesce(i->>'extra','false')<>'true') then 'common'
       else (m->>'id')||':'||coalesce(i->>'id',kind||'-'||(n-1)) end
     order by amount desc,d,n) share_rank
   from parts
 )
 select category,kind,label,unit,buy,reusable,measured,
   concat_ws('|',category,kind,buy::int,reusable::int,measured::int,replace(replace(unit,'%','%25'),'|','%7C'),label) token,
   (array_agg(trim(i->>'name') order by d,n))[1] as name,
   sum(amount) filter(where share_rank=1) qty,
   jsonb_agg(jsonb_build_object('meal',m->>'id','item',coalesce(i->>'id',kind||'-'||(n-1)),'quantity',amount) order by d,n) sources
 from ranked group by category,kind,label,unit,buy,reusable,measured order by min(d),min(n)
 loop
   select x into prior from jsonb_array_elements(c->'items') x where x->>'mealKey'=r.token
     or (r.kind='ingredient' and x->>'mealKey'=r.category||':'||r.label and x->'mealBuy'=to_jsonb(r.buy))
     order by (x->>'mealKey'=r.token) desc limit 1;
   prior:=coalesce(prior,jsonb_build_object('id',gen_random_uuid(),'packed',false,'bought',false,
     'returnable',false,'timing','day','note',''));
   done:=case when r.buy then 'bought' else 'packed' end;
   completed:=least(r.qty,case when prior->done='true' then coalesce((prior->>'quantity')::numeric,1)
     else coalesce((prior->>'doneQuantity')::numeric,0) end);
   result:=result||jsonb_build_array(prior||jsonb_build_object('name',r.name,'category',r.category,
    'heading',case when r.kind='ingredient' then 'Groceries' else 'Extra supplies' end,'kind',r.kind,
    'quantity',r.qty,'unit',r.unit,'measured',r.measured,'reusable',r.reusable,'sources',r.sources,
    'mealKey',r.token,'mealBuy',r.buy,'needsBuying',r.buy,'doneQuantity',completed,done,completed>=r.qty));
 end loop;
 return c||jsonb_build_object('items',result,'meals',menu);
end $$;

create or replace function ll_private.save_guest(trip uuid,expected text,payload jsonb)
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
 then x||jsonb_build_object('bought',b.bought)||case when x ? 'sources' then jsonb_build_object('doneQuantity',case when b.bought='true' then x->'quantity' else '0'::jsonb end) else '{}'::jsonb end else x end order by n),'[]') into a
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
commit;
