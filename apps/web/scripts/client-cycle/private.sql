-- Isolated pilot database only. Never add to production migrations.
begin;
create table public.cycle_pilot(
 founder_id uuid primary key references auth.users(id),
 revision integer not null default 1 check(revision>0),
 payload jsonb not null check(jsonb_typeof(payload->'runs')='array'),
 alerts_enabled boolean not null default false,
 authority text check(authority='UNI-3981/14-12-2026/founder-failure-only/v1'),
 singleton boolean unique not null default true check(singleton),
 check(payload ? 'runs' and jsonb_array_length(payload->'runs')=2 and
 payload->'runs'->0->>'kind'='mid' and payload->'runs'->1->>'kind'='end')
);
alter table public.cycle_pilot enable row level security;
revoke all on public.cycle_pilot from public, anon, authenticated, service_role;
grant select, update(payload,revision) on public.cycle_pilot to service_role;

-- This is the only route allowed to reach the internal notification insert.
create function public.cycle_delivery_allowed(enabled boolean,route text,state text)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(enabled and route='founder_failure' and state in ('failed','missing'),false);
$$;
revoke execute on function public.cycle_delivery_allowed(boolean,text,text) from public,anon,authenticated,service_role;

-- Existing founder bell reads founder_notifications. No fan-out via notify().
create function public.cycle_pilot_failure(p_founder uuid,p_kind text,p_revision integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
 doc jsonb;
 n uuid;
 enabled boolean;
 idx integer;
begin
 select payload,alerts_enabled into doc,enabled from public.cycle_pilot
 where founder_id=p_founder and revision=p_revision and alerts_enabled is true and authority='UNI-3981/14-12-2026/founder-failure-only/v1' for update;
 if not found or p_kind not in ('mid','end') then return null; end if;
 select (pos-1)::int into idx from jsonb_array_elements(doc->'runs') with ordinality as r(item,pos)
 where item->>'kind'=p_kind and public.cycle_delivery_allowed(enabled,'founder_failure',item->>'status') and not (item ? 'notified');
 if idx is null then return null; end if;
 insert into public.founder_notifications(founder_id,type,payload)
 values(p_founder,'monthly_draft_failure',jsonb_build_object('message','A scheduled monthly draft is missing or failed. Check the private review queue.'))
 returning id into n;
 update public.cycle_pilot set revision=revision+1,alerts_enabled=false,
 payload=jsonb_set(doc,array['runs',idx::text,'notified'],to_jsonb(n))
 where founder_id=p_founder;
 return n;
end; $$;
revoke execute on function public.cycle_pilot_failure(uuid,text,integer) from public,anon,authenticated;
revoke execute on function public.cycle_pilot_failure(uuid,text,integer) from service_role;


-- The scheduler executes as the isolated database owner. It never calls a web endpoint.
-- The jobs and their deadlines survive restarts. Only the first authorised failure is delivered.
create function public.cycle_pilot_tick()
returns void language plpgsql security invoker set search_path='' as $$
declare
 row_data public.cycle_pilot%rowtype;
 doc jsonb;
 job jsonb;
 candidate jsonb;
 stamp bigint;
 i integer;
begin
 select * into row_data from public.cycle_pilot where singleton for update;
 if not found then return; end if;
 doc:=row_data.payload;
 for i in 0..1 loop
   job:=doc->'runs'->i;
   stamp:=floor(extract(epoch from clock_timestamp())*1000);
   if job->>'status' in ('expected','failed') and stamp >= (job->>'start')::bigint then
     candidate:=doc->'prepared'->(job->>'kind');
     if stamp >= (job->>'due')::bigint then
       if job->>'status'='expected' then
         job:=job||'{"status":"missing"}'::jsonb;
       end if;
     elsif candidate->>'kind'=job->>'kind' and jsonb_typeof(candidate->'lines')='array'
        and jsonb_array_length(candidate->'lines')>0 then
       job:=job||jsonb_build_object('draft',candidate,'status','ready');
     else
       job:=job||'{"status":"failed"}'::jsonb;
     end if;
     doc:=jsonb_set(doc,array['runs',i::text],job);
   end if;
 end loop;
 if doc is distinct from row_data.payload then
   update public.cycle_pilot set revision=revision+1,payload=doc where founder_id=row_data.founder_id
     returning revision into row_data.revision;
 end if;
 if row_data.alerts_enabled then
   for i in 0..1 loop
     perform public.cycle_pilot_failure(row_data.founder_id,doc->'runs'->i->>'kind',row_data.revision);
   end loop;
 end if;
end; $$;
revoke execute on function public.cycle_pilot_tick() from public,anon,authenticated,service_role;

commit;
