-- Isolated test database only, with a single invented auth user. Always rolls back.
begin;
do $$
declare
 actor uuid='00000000-0000-4000-8000-000000000001';
 doc jsonb;
 route text;
begin
 foreach route in array array['message','export','download','notification','webhook','link','scheduled','other','founder_failure'] loop
   assert not public.cycle_delivery_allowed(false,route,'failed');
   assert public.cycle_delivery_allowed(true,route,'failed')=(route='founder_failure');
 end loop;
 assert not public.cycle_delivery_allowed(true,'founder_failure','ready');
 assert not public.cycle_delivery_allowed(true,'founder_failure',null);
 assert not exists(select from public.cycle_pilot);
 insert into public.cycle_pilot(founder_id,payload)
 values(actor,'{"runs":[{"kind":"mid","status":"expected","start":1,"due":2},{"kind":"end","status":"expected","start":1,"due":9000000000000}]}');
 perform public.cycle_pilot_tick();
 select payload into doc from public.cycle_pilot where founder_id=actor;
 assert doc#>>'{runs,0,status}'='missing';
 assert doc#>>'{runs,1,status}'='failed';
 assert not exists(select from public.founder_notifications where founder_id=actor);
 update public.cycle_pilot set alerts_enabled=true where founder_id=actor;
 perform public.cycle_pilot_tick();
 assert not exists(select from public.founder_notifications where founder_id=actor);
 update public.cycle_pilot set authority='UNI-3981/14-12-2026/founder-failure-only/v1' where founder_id=actor;
 assert public.cycle_pilot_failure(actor,'mid',0) is null;
 perform public.cycle_pilot_tick();
 perform public.cycle_pilot_tick();
 assert (select count(*) from public.founder_notifications where founder_id=actor)=1;
 assert (select not alerts_enabled from public.cycle_pilot where founder_id=actor);
 assert not has_function_privilege('authenticated','public.cycle_pilot_tick()','EXECUTE');
 assert not has_function_privilege('service_role','public.cycle_pilot_failure(uuid,text,integer)','EXECUTE');
 assert not has_table_privilege('authenticated','public.cycle_pilot','SELECT');
 assert not has_column_privilege('service_role','public.cycle_pilot','alerts_enabled','UPDATE');
 assert not has_column_privilege('service_role','public.cycle_pilot','authority','UPDATE');
 assert not has_table_privilege('service_role','public.cycle_pilot','INSERT');
 assert not has_table_privilege('service_role','public.cycle_pilot','DELETE');
 assert has_column_privilege('service_role','public.cycle_pilot','payload','UPDATE');
 assert has_column_privilege('service_role','public.cycle_pilot','revision','UPDATE');
 update public.cycle_pilot set payload=payload||'{"prepared":{"end":{"kind":"end","lines":["Ready."]}}}'::jsonb;
 perform public.cycle_pilot_tick();
 select payload into doc from public.cycle_pilot where founder_id=actor;
 assert doc#>>'{runs,1,status}'='ready';
 assert doc#>>'{runs,0,status}'='missing';
 assert (select count(*) from public.founder_notifications where founder_id=actor)=1;
 raise notice 'PASS: missed, failed, off, unapproved, stale, duplicate, one-shot private delivery and access controls';
end; $$;
rollback;
