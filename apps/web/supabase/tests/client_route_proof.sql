-- Client route proof: who may be reached, the switch, true words, limits, alerts and access. Run on a THROWAWAY database after the migrations.
\set ON_ERROR_STOP on
create function pg_temp.ok(p boolean, label text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', label; end if; end $$;
create function pg_temp.refused(q text, why text, label text) returns void language plpgsql as $$ begin
  begin execute q; exception when others then if sqlerrm like '%' || why || '%' then return; end if; raise exception 'FAILED: % (%)', label, sqlerrm; end;
  raise exception 'FAILED: %', label; end $$;
create function pg_temp.mode(m text) returns void language sql as $$ update public.client_route_control set mode = m $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'owner@proof.test');
insert into public.client_route_clients (tenant_slug, business_name, slack_team_id, slack_channel_id, slack_agreed_at, slack_agreed_by) values
  ('tester', 'Tester', 'TPROOF1', 'CTESTER1', now(), 'owner'), ('second', 'Second', 'TPROOF1', 'CSECOND1', now(), 'owner'), ('quiet', 'Quiet', null, null, null, null);
insert into public.portal_projects (tenant_slug, slug, name) select t, 'site', 'Site' from unnest(array['tester', 'second', 'quiet', 'stranger']) t;
insert into public.portal_projects (tenant_slug, slug, name) values ('tester', 'growth', 'Growth');
-- A client's own request, as the portal saves it.
create function pg_temp.ask(t text, ref text, proj text default 'site') returns uuid language plpgsql as $$ declare i uuid; begin
  insert into public.portal_project_items (project_id, tenant_slug, kind, title, client_text, state, waiting_on, source, source_ref, author_kind, submitted_by, idempotency_key)
    select p.id, t, 'requirement', 'Swap the photo', 'Swap the photo', 'proposed', 'unite', 'portal', ref, 'client_human', '00000000-0000-0000-0000-0000000000a1', 'proof-key-' || ref from public.portal_projects p where p.tenant_slug = t and p.slug = proj returning id into i;
  insert into public.portal_project_item_events (item_id, tenant_slug, action, to_state, actor_kind) values (i, t, 'submit', 'proposed', 'owner');
  return i; end $$;
create function pg_temp.move(i uuid, variadic states text[]) returns void language plpgsql as $$ declare t text; begin foreach t in array states loop perform public.portal_team_advance_project_item(i, t, 'checked', '[{"proof":1}]'); end loop; end $$;
-- The client's own answer, as the portal saves it.
create function pg_temp.reply(i uuid, act text, st text) returns void language plpgsql as $$ declare f text; begin
  select state into f from public.portal_project_items where id = i;
  update public.portal_project_items set state = st, waiting_on = 'unite', client_note = 'the note' where id = i;
  insert into public.portal_project_item_events (item_id, tenant_slug, action, from_state, to_state, actor_kind) select i, tenant_slug, act, f, st, 'owner' from public.portal_project_items where id = i; end $$;
-- The team asks from outside the route, as it can for any client.
create function pg_temp.team_ask(i uuid, words text) returns void language sql as $$ update public.portal_project_items set decision_needed = words where id = i; select public.portal_team_advance_project_item(i, 'clarification_required') $$;
-- The team asks through the route, having read where the request stands.
create function pg_temp.asks(i uuid, words text) returns void language sql as $$ select public.client_route_ask(i, words, public.client_route_seen(i)) $$;
-- The signed-in client, through the portal's own function.
create function pg_temp.client(i uuid, verdict text, words text, ask uuid) returns text language plpgsql as $$ declare r text; begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true), set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","aal":"aal2","role":"authenticated"}', true);
  select public.portal_respond_to_project_item(i, verdict, words, ask) into r; return r; end $$;
insert into public.portal_tenant_members (user_id, tenant_slug, role) values ('00000000-0000-0000-0000-0000000000a1', 'tester', 'owner');
create function pg_temp.asking(i uuid) returns uuid language sql as $$ select ask_id from public.portal_project_items where id = i $$;
create function pg_temp.msg() returns jsonb language sql as $$ select public.client_route_claim_message() $$;
create function pg_temp.may(c jsonb) returns boolean language sql as $$ select public.client_route_may_act('message', (c ->> 'id')::uuid, (c ->> 'lease')::uuid) $$;
create function pg_temp.save(c jsonb, st text, went text default 'no', ts text default null) returns boolean language sql as $$ select public.client_route_save_message((c ->> 'id')::uuid, (c ->> 'lease')::uuid, st, ts, 0, 'proof', went, false) $$;
create function pg_temp.clear() returns void language sql as $$ update public.client_route_messages set status = 'cancelled' where status in ('pending', 'sending', 'unsure'); update public.client_route_messages set sent_at = now() - interval '2 days' where status = 'sent' $$;
create function pg_temp.kinds(i uuid) returns text language sql as $$ select coalesce(string_agg(kind, ',' order by seq), '') from public.client_route_messages where item_id = i and status = 'pending' and not superseded $$;

-- ===== Only ever one named client =====
select pg_temp.ok((select mode = 'off' and test_tenant is null from public.client_route_control), 'starts off, with nobody named');
select pg_temp.refused($$select pg_temp.mode('test')$$, 'client_route_test_names_one_client', 'cannot be switched on without naming the client');
select pg_temp.refused($$select pg_temp.mode('on')$$, 'mode_check', 'there is no "everyone" setting');
select pg_temp.refused($$update public.client_route_control set test_tenant = 'nobody'$$, 'foreign key', 'only an enrolled client can be named');
select pg_temp.refused($$update public.client_route_clients set slack_channel_id = 'CTESTER1' where tenant_slug = 'second'$$, 'duplicate key', 'two clients never share a channel');
select pg_temp.refused($$update public.client_route_clients set slack_channel_id = 'CQUIET01' where tenant_slug = 'quiet'$$, 'channel_needs_agreement', 'no channel without a recorded agreement');
update public.client_route_control set test_tenant = 'tester';
select pg_temp.ok(not public.client_route_is_live('tester'), 'named but off reaches nobody');
create temp table early as select pg_temp.ask('tester', 'early') as id;
select pg_temp.ok((select count(*) = 1 from public.client_route_runs) and (select count(*) = 0 from public.client_route_messages) and public.client_route_claim_run() is null, 'off: the request is kept, nothing moves, no message is saved up');
select pg_temp.mode('test');
select pg_temp.ok(public.client_route_is_live('tester') and not public.client_route_is_live('second') and not public.client_route_is_live('stranger') and not public.client_route_is_live(null), 'on reaches the one named client and nobody else');
select pg_temp.ask('second', 's1'); select pg_temp.ask('quiet', 'q1'); select pg_temp.ask('stranger', 'x1');
create temp table t1 as select pg_temp.ask('tester', 't1') as id;
select pg_temp.ok((select array_agg(distinct tenant_slug) = array['tester'] from public.client_route_messages), 'no news is stored for anyone else');
select pg_temp.ok(not exists (select 1 from public.client_route_runs where tenant_slug = 'stranger'), 'a client who is not enrolled gets no work');
create temp table r1 as select public.client_route_claim_run() as c from generate_series(1, 5);
select pg_temp.ok((select count(c) = 2 and bool_and(c ->> 'tenantSlug' = 'tester') filter (where c is not null) from r1), 'work is only ever picked up for the named client');

-- ===== Leases and the switch, half way =====
create temp table run as select (c ->> 'id')::uuid id, (c ->> 'lease')::uuid lease from r1 where c #>> '{item,id}' = (select id::text from t1);
create function pg_temp.saverun(l uuid, st text, status text default 'active', plan jsonb default null, failed boolean default false) returns boolean language sql as $$ select public.client_route_save_run((select id from run), l, st, status, 0, null, plan, 'proof', failed) $$;
create function pg_temp.reclaim() returns void language sql as $$ update public.client_route_runs set lease = (select lease from run), lease_until = now() + interval '1 minute' where id = (select id from run) $$;
select pg_temp.ok((select public.client_route_may_act('run', id, lease) and not public.client_route_may_act('run', id, gen_random_uuid()) from run), 'on: only the holder may call out');
select pg_temp.mode('off');
select pg_temp.ok((select not public.client_route_may_act('run', id, lease) and public.client_route_reserve_plan(id, lease) = 'stopped' from run), 'off: no task, no call to Synthex or Pi');
select pg_temp.ok((select not pg_temp.saverun(lease, 'decide', 'needs_person', '{"summary":"A plan"}') from run), 'off: the result is dropped');
select pg_temp.ok((select r.step = 'task' and r.lease is null and r.attempts = 0 and r.plan is null from public.client_route_runs r join run using (id)), 'off: and the step is done again later');
select pg_temp.mode('test');
select pg_temp.ok(not pg_temp.saverun(null, 'context') and not pg_temp.saverun((select lease from run), 'context') and (select public.client_route_reserve_plan(id, null) = 'stopped' from run), 'unclaimed work cannot be saved by anyone');
select pg_temp.reclaim(); update public.client_route_runs set lease_until = now() - interval '1 second' where id = (select id from run);
select pg_temp.ok(not pg_temp.saverun((select lease from run), 'context') and (select not public.client_route_may_act('run', id, lease) from run), 'a late worker changes nothing');
-- The time counts from after any wait, not from when the save was started.
begin; update public.client_route_runs set lease = (select lease from run), lease_until = clock_timestamp() + interval '50 milliseconds' where id = (select id from run); select pg_sleep(0.1); select pg_temp.ok(not pg_temp.saverun((select lease from run), 'context'), 'a save that waited past its time changes nothing'); commit;
select pg_temp.reclaim(); update public.client_route_runs set attempts = 3 where id = (select id from run);
select pg_temp.ok(pg_temp.saverun((select lease from run), 'context', failed => true), 'a failed try is saved');
select pg_temp.ok((select attempts = 3 from public.client_route_runs join run using (id)), 'a failed try is counted');
select pg_temp.reclaim(); select pg_temp.ok(pg_temp.saverun((select lease from run), 'plan'), 'a good step is saved');
select pg_temp.ok((select attempts = 0 from public.client_route_runs join run using (id)), 'a good step starts the count again');
select pg_temp.reclaim(); select pg_temp.refused($$select pg_temp.saverun((select lease from run), 'task')$$, 'backwards', 'steps only move forward');

-- ===== The daily plan limit =====
update public.client_route_control set max_plans_per_day = 0;
select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'limit' from run), 'at the limit: Pi is not asked');
update public.client_route_control set max_plans_per_day = 1;
select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'ok' and public.client_route_reserve_plan(id, lease) = 'ok' from run), 'one plan is allowed, and asking again for the same work costs nothing');
create temp table run2 as select r.id, gen_random_uuid() lease from public.client_route_runs r where r.item_id = (select id from early);
update public.client_route_runs r set lease = run2.lease, lease_until = now() + interval '1 minute' from run2 where r.id = run2.id;
select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'limit' from run2), 'a second plan in a day is not');
-- A place is only as good as the limit is now.
update public.client_route_control set max_plans_per_day = 0; select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'limit' from run), 'a limit of zero stops one that already had a place');
update public.client_route_control set max_plans_per_day = 2; select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'ok' from run2), 'with room for two, both have a place');
update public.client_route_control set max_plans_per_day = 1; select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'ok' from run) and (select public.client_route_reserve_plan(id, lease) = 'limit' from run2), 'lowered to one, the first keeps its place and the second does not');
update public.client_route_runs set plan_asked_at = null, plan_requested_at = null where id = (select id from run2);
-- The day is counted from the last time Pi was about to be asked, so a place taken long ago and never used is not used later for free.
update public.client_route_runs set plan_requested_at = now() - interval '25 hours' where id = (select id from run);
select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'limit' from run2), 'a plan first asked for yesterday and asked again today still counts today');
select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'ok' from run) and (select plan_requested_at < now() - interval '24 hours' from public.client_route_runs join run using (id)), 'asking again keeps the first time, so waiting too long is still noticed');
update public.client_route_runs set plan_asked_at = now() - interval '23 hours' where id = (select id from run); select public.client_route_reserve_plan(id, lease) from run;
select pg_temp.ok((select plan_asked_at > now() - interval '1 minute' from public.client_route_runs join run using (id)), 'each asking counts from its own time');
update public.client_route_runs set plan_asked_at = now() - interval '25 hours' where id = (select id from run);
-- What the job is told: nothing about a place that is too old to use, so a fresh start is never called "too slow".
create function pg_temp.planned() returns text language plpgsql as $$ declare c jsonb; begin
  update public.client_route_runs set lease = null, lease_until = null, next_attempt_at = now() - interval '9 days' where id = (select id from run); c := public.client_route_claim_run();
  perform pg_temp.ok(c ->> 'id' = (select id::text from run), 'the work picked up is the one meant'); perform pg_temp.reclaim(); return c ->> 'planRequestedAt'; end $$;
update public.client_route_runs set lease_until = now() - interval '1 second' where id = (select id from run); select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'stopped' from run), 'work held too long: Pi is not asked'); select pg_temp.reclaim();
select pg_temp.ok(pg_temp.planned() is null, 'an old place is not mentioned'); update public.client_route_runs set plan_asked_at = now() where id = (select id from run); select pg_temp.ok(pg_temp.planned() is not null, 'a current one is');
update public.client_route_runs set plan_asked_at = now() - interval '25 hours' where id = (select id from run);
select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'ok' from run2), 'and is the next day');
select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'limit' from run), 'an old place needs room again');
update public.client_route_control set max_plans_per_day = 2;
select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'ok' from run), 'and with room it gets one'); select pg_temp.ok((select plan_requested_at > now() - interval '1 minute' from public.client_route_runs join run using (id)), 'and starts afresh');

-- ===== A plan is for a person, and only words a person approved are shown =====
select pg_temp.ok(pg_temp.saverun((select lease from run), 'decide', 'needs_person', '{"summary":"Remove all pages"}'), 'a plan is saved');
select pg_temp.ok((select state = 'proposed' and plain_summary is null from public.portal_project_items where id = (select id from t1)), 'the plan agrees nothing and shows nothing by itself');
select pg_temp.refused($$select public.client_route_agree((select id from run), ' ', 'Owner')$$, 'bad_input', 'no words, no agreement');
select pg_temp.refused($$select public.client_route_agree((select id from run), 'We will swap it.', '')$$, 'bad_input', 'no name, no agreement');
select pg_temp.refused($$select public.client_route_agree((select id from run2), 'We will swap it.', 'Owner')$$, 'out_of_date', 'nothing to agree before there is a plan');
-- Checked again at that moment: the switch, the client, and that nobody has decided it already.
select pg_temp.mode('off'); select pg_temp.refused($$select public.client_route_agree((select id from run), 'We will swap it.', 'Owner')$$, 'client_route_off', 'off: nothing can be agreed'); select pg_temp.mode('test');
update public.client_route_control set test_tenant = 'second'; select pg_temp.refused($$select public.client_route_agree((select id from run), 'We will swap it.', 'Owner')$$, 'client_route_off', 'no longer the named client: nothing can be agreed'); update public.client_route_control set test_tenant = 'tester';
update public.portal_project_items set state = 'approved_scope' where id = (select id from t1); select pg_temp.refused($$select public.client_route_agree((select id from run), 'We will swap it.', 'Owner')$$, 'out_of_date', 'decided already: not agreed again');
-- The words were a computer's until a person agreed to them.
update public.portal_project_items set state = 'proposed', plain_summary = 'An AI wrote this', summary_is_ai_proposal = true where id = (select id from t1);
select public.client_route_agree((select id from run), 'We will swap the photo.', 'Owner');
select pg_temp.ok((select state = 'approved_scope' and plain_summary = 'We will swap the photo.' and not summary_is_ai_proposal from public.portal_project_items where id = (select id from t1)), 'agreed work shows the approved words, never "not yet confirmed"');
select pg_temp.ok((select status = 'done' from public.client_route_runs join run using (id)), 'and leaves the list of things waiting for a person');
select pg_temp.refused($$select public.client_route_agree((select id from run), 'Again', 'Owner')$$, 'out_of_date', 'cannot be agreed twice');
-- The client writes again after the plan was read: agreeing to the old plan is refused.
create temp table t2 as select pg_temp.ask('tester', 't2') as id;
update public.client_route_runs set step = 'decide', status = 'needs_person', plan = '{}' where item_id = (select id from t2);
select pg_temp.asks((select id from t2), 'Which photo?'); select pg_temp.reply((select id from t2), 'answer', 'proposed');
select pg_temp.ok((select count(*) = 2 and count(*) filter (where status = 'active' and round = 2) = 1 from public.client_route_runs where item_id = (select id from t2)), 'an answer starts a new round');
select pg_temp.refused($$select public.client_route_agree((select id from public.client_route_runs where item_id = (select id from t2) and round = 1), 'Old plan', 'Owner')$$, 'out_of_date', 'nobody can agree to a plan from before the answer');
-- A person decides while the work is still running: no plan is asked for.
select pg_temp.move((select id from t2), 'approved_scope');
create temp table t3 as select pg_temp.ask('tester', 't3') as id;
update public.client_route_runs set step = 'plan' where item_id = (select id from t3); select pg_temp.move((select id from t3), 'approved_scope');
select pg_temp.ok((select status = 'done' from public.client_route_runs where item_id = (select id from t3)), 'work already decided asks Pi for nothing');

-- Decided before its first step was finished: the task is still made, then it stops there, and neither Synthex nor Pi is asked.
create temp table t4 as select pg_temp.ask('tester', 't4') as id; select pg_temp.move((select id from t4), 'approved_scope');
create temp table t4r as select r.id, gen_random_uuid() lease from public.client_route_runs r where r.item_id = (select id from t4);
create function pg_temp.hold4(st text) returns void language sql as $$ update public.client_route_runs set step = st, status = 'active', lease = (select lease from t4r), lease_until = now() + interval '1 minute' where id = (select id from t4r) $$;
select pg_temp.hold4('task'); select pg_temp.ok((select public.client_route_may_act('run', id, lease) from t4r), 'decided early: its task is still made');
select pg_temp.ok((select public.client_route_save_run(id, lease, 'context', 'active', 0, null, null, null) from t4r), 'that step is saved'); select pg_temp.ok((select status = 'done' from public.client_route_runs join t4r using (id)), 'then it is finished');
select pg_temp.hold4('context'); select pg_temp.ok((select not public.client_route_may_act('run', id, lease) from t4r), 'Synthex is not asked about work already decided');
select pg_temp.hold4('plan'); select pg_temp.ok((select public.client_route_reserve_plan(id, lease) = 'stopped' from t4r) and (select plan_requested_at is null from public.client_route_runs join t4r using (id)), 'and neither is Pi');
update public.client_route_runs set status = 'done', lease = null, lease_until = null where id = (select id from t4r);

-- ===== Every question has its own number, and is kept =====
create temp table k as select pg_temp.ask('tester', 'k1') as id;
select pg_temp.mode('off'); select pg_temp.refused($$select pg_temp.asks((select id from k), 'Off?')$$, 'client_route_off', 'off: the client is asked nothing'); select pg_temp.mode('test');
select pg_temp.refused($$select pg_temp.asks((select id from public.portal_project_items where source_ref = 's1'), 'Not you?')$$, 'client_route_off', 'only the named client can be asked');
select pg_temp.refused($$select pg_temp.asks(gen_random_uuid(), 'Nobody?')$$, 'client_route_off', 'no such request');
select pg_temp.ok((select state = 'proposed' and decision_needed is null and ask_id is null from public.portal_project_items where id = (select id from k)) and (select decision_needed is null from public.portal_project_items where source_ref = 's1'), 'and nothing of it is left behind');
select pg_temp.asks((select id from k), 'Which photo?'); create temp table ka as select pg_temp.asking((select id from k)) as a;
select pg_temp.asks((select id from k), 'Which page?'); create temp table kb as select pg_temp.asking((select id from k)) as b;
select pg_temp.ok((select a is not null and b is not null and a <> b from ka, kb), 'a new question gets a new number');
select pg_temp.refused($$select pg_temp.client((select id from k), 'answer', 'The red one', (select a from ka))$$, 'portal_out_of_date', 'an answer to the old question never lands on the new one');
select pg_temp.refused($$select pg_temp.client((select id from k), 'answer', 'The red one', null)$$, 'portal_out_of_date', 'nor does an answer that does not say which');
select pg_temp.ok((select state = 'clarification_required' and decision_needed = 'Which page?' and client_note is null from public.portal_project_items where id = (select id from k)), 'the new question is still open');
select pg_temp.ok(pg_temp.client((select id from k), 'answer', 'The contact page', (select b from kb)) = 'proposed', 'the open question is answered');
select pg_temp.ok((select string_agg(number || ':' || question || ':' || coalesce(answer, '-') || ':' || (closed_at is not null), ' ' order by number) = '1:Which photo?:-:true 2:Which page?:The contact page:true' from public.portal_project_item_asks where item_id = (select id from k)), 'every question is kept, with its own answer');
select pg_temp.refused($$select pg_temp.client((select id from k), 'answer', 'Again', (select b from kb))$$, 'portal_wrong_status', 'and is answered once');
-- The same words asked again are a new question, however they are asked.
select pg_temp.team_ask((select id from k), 'Which page?'); select pg_temp.ok((select pg_temp.asking((select id from k)) <> b from kb), 'the same words again are a new question');
create temp table kc as select pg_temp.asking((select id from k)) as c; update public.portal_project_items set decision_needed = 'Which shop?' where id = (select id from k);
select pg_temp.ok((select pg_temp.asking((select id from k)) <> c from kc), 'changed words are a new question'); create temp table kd as select pg_temp.asking((select id from k)) as d;
update public.portal_project_items set cc_task_id = gen_random_uuid(), updated_at = now() where id = (select id from k); select pg_temp.ok((select pg_temp.asking((select id from k)) = d from kd), 'a change they are not shown keeps the number');
-- The number belongs to the item's own asks and cannot be set by hand.
update public.portal_project_items set ask_id = (select b from kb) where id = (select id from k); select pg_temp.ok((select pg_temp.asking((select id from k)) = d from kd), 'the number cannot be changed by hand');
-- A private note is not a question, so there is nothing to answer.
select pg_temp.move((select id from k), 'proposed'); select public.portal_team_advance_project_item((select id from k), 'clarification_required', 'private team note');
select pg_temp.ok(pg_temp.asking((select id from k)) is null, 'no words, no question'); select pg_temp.refused($$select pg_temp.client((select id from k), 'answer', 'To what?', null)$$, 'portal_wrong_status', 'and no answer');
-- The same for a check: "accept" means the work they were looking at.
select pg_temp.move((select id from k), 'approved_scope', 'ready_for_development', 'in_development', 'in_testing', 'technically_verified', 'awaiting_client_review'); create temp table ke as select pg_temp.asking((select id from k)) as e;
select pg_temp.move((select id from k), 'in_development', 'in_testing', 'technically_verified', 'awaiting_client_review');
select pg_temp.refused($$select pg_temp.client((select id from k), 'accept', null, (select e from ke))$$, 'portal_out_of_date', 'work they have not seen is not accepted from an old page');
select pg_temp.ok(pg_temp.client((select id from k), 'request_changes', 'Bigger please', pg_temp.asking((select id from k))) = 'clarification_required', 'the work on their screen is answered');
select pg_temp.ok((select verdict = 'request_changes' and answer = 'Bigger please' and question is null from public.portal_project_item_asks where item_id = (select id from k) order by number desc limit 1), 'and kept');
select pg_temp.ok((select state = 'clarification_required' and waiting_on = 'unite' and ask_id is null from public.portal_project_items where id = (select id from k)), 'then it is the team''s turn');
select pg_temp.move((select id from k), 'approved_scope');

-- An item that is added already asking something is numbered too, and the words it was shown with are kept.
insert into public.portal_project_items (project_id, tenant_slug, kind, title, plain_summary, state, waiting_on, source, source_ref, author_kind, decision_needed)
  select p.id, 'tester', 'decision', 'Pick one', 'Pick a colour', 'clarification_required', 'client', 'staff', 'k9', 'staff', 'Red or blue?' from public.portal_projects p where p.tenant_slug = 'tester' and p.slug = 'site';
create temp table k9 as select id, ask_id from public.portal_project_items where source_ref = 'k9';
select pg_temp.ok((select a.number = 1 and a.question = 'Red or blue?' and a.shown = 'Pick a colour' from public.portal_project_item_asks a join k9 on a.id = k9.ask_id), 'numbered from the start');
-- Changing the words on their screen during a check makes it a new check. An "accept" from the old page is refused.
select pg_temp.move((select id from k9), 'proposed', 'approved_scope', 'ready_for_development', 'in_development', 'in_testing', 'technically_verified', 'awaiting_client_review');
create temp table k9r as select pg_temp.asking((select id from k9)) as a;
update public.portal_project_items set cc_task_id = gen_random_uuid(), client_note = 'n' where id = (select id from k9); select pg_temp.ok((select a = pg_temp.asking((select id from k9)) from k9r), 'something they are not shown keeps the check');
create function pg_temp.changes(i uuid, verdict text, words text) returns void language plpgsql as $$ declare c record; old uuid; begin
  for c in select * from (values ('title', 'New title'), ('plain_summary', 'New plain_summary'), ('summary_is_ai_proposal', 'true'), ('blocker_reason', 'A part is late'), ('evidence', '[{"proof":"another"}]'),
      ('forecast_basis', 'A guess'), ('forecast_confidence', 'low')) x(col, val) loop
    old := pg_temp.asking(i); execute format('update public.portal_project_items set %I = %L where id = %L', c.col, c.val, i);
    perform pg_temp.ok(old is distinct from pg_temp.asking(i), 'a changed ' || c.col || ' is a new ask');
    perform pg_temp.refused(format('select pg_temp.client(%L, %L, %L, %L)', i, verdict, words, old), 'portal_out_of_date', 'an old page cannot reply after a changed ' || c.col);
  end loop;
  old := pg_temp.asking(i); update public.portal_project_items set forecast_window = 'next week', forecast_updated_at = now() where id = i; perform pg_temp.ok(old is distinct from pg_temp.asking(i), 'and so is a changed date'); end $$;
select pg_temp.changes((select id from k9), 'accept', null);
do $$ declare old uuid := pg_temp.asking((select id from k9)); begin update public.portal_project_items set decision_needed = 'Red or blue?' where id = (select id from k9); perform pg_temp.ok(old is distinct from pg_temp.asking((select id from k9)), 'words added beside a check are a new check'); end $$;
-- The same for a question: everything shown with it is part of what they are answering.
create temp table k6 as select pg_temp.ask('tester', 'k6') as id; select pg_temp.asks((select id from k6), 'Which one?'); select pg_temp.changes((select id from k6), 'answer', 'This one');
select pg_temp.ok(pg_temp.client((select id from k6), 'answer', 'This one', pg_temp.asking((select id from k6))) = 'proposed', 'and the one on their screen now is answered'); select pg_temp.move((select id from k6), 'approved_scope');
select pg_temp.ok(pg_temp.client((select id from k9), 'accept', null, pg_temp.asking((select id from k9))) = 'client_accepted', 'they accept what is on their screen now'); select pg_temp.ok((select shown = 'New plain_summary' and verdict = 'accept' from public.portal_project_item_asks where item_id = (select id from k9) order by number desc limit 1), 'the words they accepted are kept');
-- A reply needs an open number. One that is missing or already closed saves nothing.
create temp table k8 as select pg_temp.ask('tester', 'k8') as id; select pg_temp.team_ask((select id from k8), 'Which one?');
update public.portal_project_item_asks set closed_at = now() where id = pg_temp.asking((select id from k8));
select pg_temp.refused($$select pg_temp.client((select id from k8), 'answer', 'This one', pg_temp.asking((select id from k8)))$$, 'portal_out_of_date', 'a closed question takes no answer');
alter table public.portal_project_items disable trigger portal_project_item_number_ask; update public.portal_project_items set ask_id = null where id = (select id from k8); alter table public.portal_project_items enable trigger portal_project_item_number_ask;
select pg_temp.refused($$select pg_temp.client((select id from k8), 'answer', 'This one', null)$$, 'portal_out_of_date', 'and nor does one with no number');
-- While the client owes an answer there is nothing to plan or agree.
create temp table k7 as select pg_temp.ask('tester', 'k7') as id; select pg_temp.asks((select id from k7), 'Which shop?');
create temp table k7r as select r.id, gen_random_uuid() lease from public.client_route_runs r where r.item_id = (select id from k7);
update public.client_route_runs set step = 'plan', status = 'active', lease = (select lease from k7r), lease_until = now() + interval '1 minute' where id = (select id from k7r);
select pg_temp.ok((select not public.client_route_may_act('run', id, lease) and public.client_route_reserve_plan(id, lease) = 'stopped' from k7r) and (select plan_requested_at is null from public.client_route_runs join k7r using (id)), 'nobody plans work while the client owes an answer');
update public.client_route_runs set step = 'decide', status = 'needs_person' where id = (select id from k7r);
select pg_temp.refused($$select public.client_route_agree((select id from k7r), 'Yes', 'Owner')$$, 'out_of_date', 'or agrees it');
select pg_temp.move((select id from k7), 'proposed', 'approved_scope'); select pg_temp.move((select id from k8), 'proposed', 'approved_scope'); select pg_temp.clear();

-- ===== Asked once, and answers read with their questions =====
create temp table qb as select pg_temp.ask('tester', 'qb1') as id; select pg_temp.clear();
create function pg_temp.told() returns bigint language sql as $$ select count(*) from public.client_route_messages where item_id = (select id from qb) and kind = 'question' $$;
select pg_temp.asks((select id from qb), 'Which blue?'); create temp table qb1 as select pg_temp.asking((select id from qb)) as a;
create temp table qbm as select pg_temp.msg() as c; select pg_temp.ok((select c ->> 'kind' = 'question' and pg_temp.save(c, 'sent', 'no', '1.1') from qbm), 'the client is told of the question');
select pg_temp.asks((select id from qb), '  which   BLUE? ');
select pg_temp.ok(pg_temp.told() = 1 and (select a = pg_temp.asking((select id from qb)) from qb1) and pg_temp.msg() is null, 'asking again what is being asked tells nobody twice, and keeps its number');
select pg_temp.mode('off'); select pg_temp.refused($$select pg_temp.asks((select id from qb), 'Which blue?')$$, 'client_route_off', 'off: even the same question is refused'); select pg_temp.mode('test');
select pg_temp.client((select id from qb), 'answer', 'Navy', (select a from qb1));
select pg_temp.refused($$select pg_temp.asks((select id from qb), 'Which blue?')$$, 'client_route_already_answered', 'what they have answered is not asked again');
select pg_temp.ok(pg_temp.told() = 1 and (select state = 'proposed' from public.portal_project_items where id = (select id from qb)), 'and nothing moved');
select pg_temp.asks((select id from qb), 'Which page?'); select pg_temp.ok(pg_temp.told() = 2, 'a different question is told'); select pg_temp.client((select id from qb), 'answer', 'The contact page', pg_temp.asking((select id from qb)));
select pg_temp.refused($$select pg_temp.asks((select id from qb), 'Which blue?')$$, 'client_route_already_answered', 'nor after another question');
create function pg_temp.said(i uuid) returns text language sql as $$ select string_agg(coalesce(x ->> 'question', '-') || '=' || (x ->> 'verdict') || '=' || (x ->> 'answer'), ' | ' order by n) from jsonb_array_elements(public.client_route_exchange(i)) with ordinality e(x, n) $$;
select pg_temp.ok(pg_temp.said((select id from qb)) = 'Which blue?=answer=Navy | Which page?=answer=The contact page', 'every answer beside its question, in order');
update public.client_route_runs set status = 'done' where status = 'active' and tenant_slug = 'tester' and item_id <> (select id from qb); create temp table qbr as select public.client_route_claim_run() as c;
select pg_temp.ok((select c -> 'exchange' = public.client_route_exchange((select id from qb)) and jsonb_array_length(c -> 'exchange') = 2 from qbr), 'the work that is picked up carries all of it');
update public.client_route_runs set plan = '{"summary":"P"}' where id = (select (c ->> 'id')::uuid from qbr);
select pg_temp.ok((select (v ->> 'itemId')::uuid = qb.id and v ->> 'seen' = public.client_route_seen(qb.id) from qb, qbr, public.client_route_brief((c ->> 'id')::uuid) v), 'and says where it stands');
select pg_temp.ok((select v ->> 'request' = 'Swap the photo' and v -> 'exchange' = c -> 'exchange' and v #>> '{plan,summary}' = 'P' from qbr, public.client_route_brief((c ->> 'id')::uuid) v), 'and so does what a person reads before deciding');
select pg_temp.move((select id from qb), 'approved_scope', 'ready_for_development', 'in_development', 'in_testing', 'technically_verified', 'awaiting_client_review');
select pg_temp.client((select id from qb), 'request_changes', 'Lighter please', pg_temp.asking((select id from qb)));
select pg_temp.ok(pg_temp.said((select id from qb)) like '% | -=request_changes=Lighter please', 'a change they ask for is kept with it');
select pg_temp.asks((select id from qb), 'Which blue?'); select pg_temp.ok(pg_temp.asking((select id from qb)) is not null and pg_temp.told() = 3, 'after they have checked the work, the same words can be a real question again');
select pg_temp.move((select id from qb), 'proposed'); select pg_temp.asks((select id from qb), 'Which blue?'); select pg_temp.ok(pg_temp.told() = 4, 'a question taken back can be asked again');
-- Said before questions were kept: it is in the event log only. It is still read, first, and marked as having no known question.
insert into public.portal_project_item_events (item_id, tenant_slug, action, from_state, to_state, actor_kind, note, created_at)
  select id, 'tester', x.action, 'clarification_required', 'proposed', x.who, x.note, now() - interval '9 days' from qb, (values ('answer', 'owner', 'Not on the home page'), ('answer', 'owner', ' '), ('advance', 'team', 'private')) x(action, who, note);
select pg_temp.ok(pg_temp.said((select id from qb)) like '-=answer=Not on the home page | Which blue?=answer=Navy | Which page?=%' and pg_temp.said((select id from qb)) not like '%private%' and (select public.client_route_exchange(id) #>> '{0,kind}' = 'earlier' and jsonb_array_length(public.client_route_exchange(id)) = 4 from qb), 'an answer from before is not lost, and nothing is said twice');
select pg_temp.move((select id from qb), 'proposed', 'approved_scope', 'ready_for_development', 'in_development', 'in_testing', 'technically_verified', 'awaiting_client_review');
-- "Make it lighter" means nothing without the words it was about. Accepting without a word counts too.
create temp table g as select pg_temp.ask('tester', 'g1') as id; create temp table gr as select id from public.client_route_runs where item_id = (select id from g);
update public.client_route_runs set step = 'decide', status = 'needs_person', plan = '{}' where id = (select id from gr); select public.client_route_agree((select id from gr), 'Use navy on desktop only.', 'Owner');
create function pg_temp.to_check() returns void language sql as $$ select pg_temp.move((select id from g), 'ready_for_development', 'in_development', 'in_testing', 'technically_verified', 'awaiting_client_review') $$; select pg_temp.to_check();
select pg_temp.client((select id from g), 'request_changes', 'Make that lighter', pg_temp.asking((select id from g)));
create function pg_temp.shown() returns text language sql as $$ select string_agg((x ->> 'verdict') || '=' || coalesce(x ->> 'shown', '-') || '=' || coalesce(x ->> 'answer', '-'), ' | ' order by n) from jsonb_array_elements(public.client_route_exchange((select id from g))) with ordinality e(x, n) $$;
select pg_temp.ok(pg_temp.shown() = 'request_changes=Use navy on desktop only.=Make that lighter', 'a change they ask for is kept with the words that were agreed');
select pg_temp.ok((select public.client_route_brief(r.id) ->> 'shownNow' = 'Use navy on desktop only.' and public.client_route_brief(r.id) #>> '{exchange,0,shown}' = 'Use navy on desktop only.' from public.client_route_runs r where r.item_id = (select id from g) and r.status = 'active'), 'and the person deciding is given them');
update public.client_route_runs set step = 'decide', status = 'needs_person', plan = '{}' where item_id = (select id from g) and status = 'active'; select public.client_route_agree(r.id, 'Use sky blue on desktop only.', 'Owner') from public.client_route_runs r where r.item_id = (select id from g) and r.status = 'needs_person';
select pg_temp.to_check(); select pg_temp.client((select id from g), 'accept', null, pg_temp.asking((select id from g)));
select pg_temp.ok(pg_temp.shown() = 'request_changes=Use navy on desktop only.=Make that lighter | accept=Use sky blue on desktop only.=-', 'each reply has the words of its own time, and a silent yes is kept');
select pg_temp.ok((select x ->> 'shown' = 'Swap the photo' from jsonb_array_elements(public.client_route_exchange((select id from qb))) x where x ->> 'question' = 'Which page?' limit 1), 'before anything is agreed it is their own request');
insert into public.portal_project_item_events (item_id, tenant_slug, action, from_state, to_state, actor_kind, created_at) select id, 'tester', 'accept', 'awaiting_client_review', 'client_accepted', 'owner', now() - interval '9 days' from g;
select pg_temp.ok(pg_temp.shown() like 'accept=-=- | %', 'and so is a silent yes from before');
-- A question sent again late never replaces a newer one, and of two people asking at once only the first is heard.
create temp table st as select pg_temp.ask('tester', 'st1') as id; create temp table stand as select public.client_route_seen((select id from st)) as s0, null::text as s1;
select public.client_route_ask((select id from st), 'First?', s0) from stand; update stand set s1 = public.client_route_seen((select id from st)); create temp table sta as select pg_temp.asking((select id from st)) as a;
select public.client_route_ask((select id from st), 'First?', s0) from stand; select pg_temp.ok((select a = pg_temp.asking((select id from st)) from sta), 'the same question sent twice is one question');
select pg_temp.refused($$select public.client_route_ask((select id from st), 'Second?', s0) from stand$$, 'client_route_out_of_date', 'a second person who has not seen the first question');
select pg_temp.refused($$select public.client_route_ask((select id from st), 'Second?', null)$$, 'client_route_out_of_date', 'someone who does not say what they have seen');
select public.client_route_ask((select id from st), 'Second?', s1) from stand; create temp table stb as select pg_temp.asking((select id from st)) as b;
select pg_temp.refused($$select public.client_route_ask((select id from st), 'First?', s0) from stand$$, 'client_route_out_of_date', 'the first question sent again late');
select pg_temp.refused($$select public.client_route_ask((select id from st), 'Third?', s1) from stand$$, 'client_route_out_of_date', 'nor someone who has seen only the first');
select pg_temp.ok((select b = pg_temp.asking((select id from st)) and (select decision_needed = 'Second?' from public.portal_project_items where id = (select id from st)) from stb), 'the newer question is still the one being asked');
update stand set s1 = public.client_route_seen((select id from st));
select pg_temp.client((select id from st), 'answer', 'Yes', (select b from stb));
select pg_temp.refused($$select public.client_route_ask((select id from st), 'Second, in other words?', s1) from stand$$, 'client_route_out_of_date', 'a question written before the answer came is not asked after it');
select pg_temp.refused($$select public.client_route_ask((select id from st), 'First?', s0) from stand$$, 'client_route_out_of_date', 'nor does an old one come back');
-- Their reply sent again, because they never saw that it was saved, is the same reply. Nothing is saved twice.
select pg_temp.ok(pg_temp.client((select id from st), 'answer', ' Yes ', (select b from stb)) = 'proposed' and (select count(*) = 1 from public.portal_project_item_events where item_id = (select id from st) and action = 'answer'), 'the same reply again is taken as saved');
select pg_temp.refused($$select pg_temp.client((select id from st), 'answer', 'No', (select b from stb))$$, 'portal_wrong_status', 'a different one is not');
update stand set s1 = public.client_route_seen((select id from st)); update public.client_route_runs set step = 'decide', status = 'needs_person', plan = '{}' where item_id = (select id from st) and status = 'active'; select public.client_route_agree(r.id, 'We will do it.', 'Owner') from public.client_route_runs r where r.item_id = (select id from st) and r.status = 'needs_person';
select pg_temp.refused($$select public.client_route_ask((select id from st), 'One more?', s1) from stand$$, 'client_route_out_of_date', 'and a question written before the work was agreed does not undo that');
insert into public.portal_project_item_events (item_id, tenant_slug, action, to_state, actor_kind) select id, 'tester', 'link_task', 'approved_scope', 'team' from st;
select pg_temp.asks((select id from st), 'Worded badly?'); update stand set s1 = public.client_route_seen((select id from st)); update public.portal_project_items set decision_needed = 'Worded well?' where id = (select id from st);
select pg_temp.refused($$select public.client_route_ask((select id from st), 'Something else?', s1) from stand$$, 'client_route_out_of_date', 'a question reworded by hand counts as news too');
select pg_temp.asks((select id from st), 'One more?'); select pg_temp.ok(pg_temp.client((select id from st), 'answer', 'Yes', (select b from stb)) = 'proposed' and (select state = 'clarification_required' from public.portal_project_items where id = (select id from st)), 'an old reply sent again is still not lost, and does not answer the new question'); select pg_temp.client((select id from st), 'answer', 'Fine', pg_temp.asking((select id from st)));
create temp table lt as select public.client_route_seen((select id from st)) as s; insert into public.portal_project_item_events (item_id, tenant_slug, action, to_state, actor_kind) select id, 'tester', 'link_task', 'proposed', 'team' from st; select pg_temp.ok((select s = public.client_route_seen((select id from st)) from lt), 'linking a task is not news');
-- Words that look empty on their screen are no words, whichever kind of space they are made of.
select pg_temp.refused(format('select pg_temp.asks((select id from st), %L)', E'\t\n' || chr(160)), 'bad_input', 'an empty-looking question is not asked');
select pg_temp.team_ask((select id from st), E' \t\n'); select pg_temp.ok(pg_temp.asking((select id from st)) is null and pg_temp.kinds((select id from st)) = '', 'and is not announced'); select pg_temp.move((select id from st), 'proposed', 'approved_scope');
select pg_temp.client((select id from qb), 'accept', 'Good, but check the footer', pg_temp.asking((select id from qb))); select pg_temp.ok(pg_temp.said((select id from qb)) like '% | -=accept=Good, but check the footer', 'what they write when accepting is kept too'); select pg_temp.clear();

-- ===== Only true words =====
select pg_temp.clear();
create temp table w as select pg_temp.ask('tester', 'w1') as id;
-- A team note is private. With no question to show, the client is not told there is one, or that nothing is needed.
select public.portal_team_advance_project_item((select id from w), 'clarification_required', 'private team note');
select pg_temp.ok(pg_temp.kinds((select id from w)) = '' and pg_temp.msg() is null and (select decision_needed is null from public.portal_project_items where id = (select id from w)), 'a private note is never announced, and "nothing to do" is not said while it waits on the client');
-- That receipt is gone for good: it does not come back when the request does.
select pg_temp.move((select id from w), 'proposed'); select pg_temp.ok(pg_temp.kinds((select id from w)) = '' and pg_temp.msg() is null, 'a receipt that stopped being true is never sent later');
select pg_temp.asks((select id from w), 'Which photo?');
select pg_temp.ok((select decision_needed = 'Which photo?' and waiting_on = 'client' from public.portal_project_items where id = (select id from w)) and pg_temp.kinds((select id from w)) = 'question', 'a question is shown in the portal, then announced');
create temp table q1 as select pg_temp.msg() as c;
select pg_temp.ok((select c ->> 'kind' = 'question' and pg_temp.may(c) from q1), 'an open question may be asked');
-- The post was lost, and the client answered meanwhile.
select pg_temp.save(c, 'unsure', 'unsure') from q1; select pg_temp.reply((select id from w), 'answer', 'proposed');
select pg_temp.ok((select decision_needed is null from public.portal_project_items where id = (select id from w)), 'an answered question is cleared');
create temp table q2 as select pg_temp.msg() as c;
select pg_temp.ok((select (c ->> 'checkFirst')::boolean and (c ->> 'old')::boolean and c ->> 'kind' = 'question' and not pg_temp.may(c) from q2), 'an answered question is looked up, never asked again');
select pg_temp.save(c, 'cancelled') from q2;
-- A new question later does not bring the old one back.
select pg_temp.asks((select id from w), 'Which page?');
select pg_temp.ok((select count(*) = 1 from public.client_route_messages where item_id = (select id from w) and kind = 'question' and not superseded), 'only the newest question is live');
select pg_temp.reply((select id from w), 'answer', 'proposed');
-- Agreed, taken back, agreed again, all before anything was posted: said once.
select pg_temp.move((select id from w), 'approved_scope', 'clarification_required', 'approved_scope');
select pg_temp.ok(pg_temp.kinds((select id from w)) = 'agreed', '"agreed" is said once however often it changed');
-- Newer news replaces older news, even when both are still true of the request.
create temp table n as select pg_temp.ask('tester', 'n1') as id;
insert into public.portal_project_item_events (item_id, tenant_slug, action, from_state, to_state, actor_kind) select id, 'tester', 'answer', 'proposed', 'proposed', 'owner' from n;
select pg_temp.ok((select count(*) = 2 and count(*) filter (where not superseded) = 1 from public.client_route_messages where item_id = (select id from n)), 'the newer message replaces the older one');
select pg_temp.move((select id from w), 'ready_for_development', 'in_development');
select pg_temp.ok(pg_temp.kinds((select id from w)) = 'agreed', 'ordinary progress keeps true news');
select pg_temp.move((select id from w), 'in_testing', 'technically_verified', 'awaiting_client_review');
select pg_temp.ok(pg_temp.kinds((select id from w)) = 'review', 'ready to check replaces agreed');
select pg_temp.reply((select id from w), 'accept', 'client_accepted');
select pg_temp.ok(pg_temp.kinds((select id from w)) = '', 'nothing asks for a check that has been done');
select pg_temp.move((select id from w), 'approved_for_release', 'deployed', 'production_verified', 'done');
select pg_temp.ok(pg_temp.kinds((select id from w)) = 'live', 'finished straight away: "live" is still said');
update public.client_route_messages set created_at = now() - interval '4 days' where item_id = (select id from w);
select pg_temp.clear(); update public.client_route_messages set status = 'pending' where item_id = (select id from w) and kind = 'live';
select pg_temp.ok(pg_temp.msg() is null, 'old news is not picked up');
select pg_temp.ok((select status = 'cancelled' from public.client_route_messages where item_id = (select id from w) and kind = 'live'), 'old news is not sent');
-- Work the team added is never "the request you sent", and the link goes to its own project.
select pg_temp.clear();
create temp table own as select pg_temp.ask('tester', 'o1', 'growth') as id; create temp table o1 as select pg_temp.msg() as c;
select pg_temp.ok((select (c ->> 'sentByClient')::boolean and c ->> 'projectSlug' = 'growth' from o1), 'the client''s own request, in its own project');
select pg_temp.clear();
select public.portal_team_record_project_signal('tester', 'site', 'staff', 'sig1', 'staff', 'defect', 'Broken link');
select pg_temp.ok(not exists (select 1 from public.client_route_messages where status = 'pending'), 'work the team added is not "received"');
select pg_temp.move((select id from public.portal_project_items where source_ref = 'sig1'), 'approved_scope');
create temp table o2 as select pg_temp.msg() as c; select pg_temp.ok((select c ->> 'kind' = 'agreed' and not (c ->> 'sentByClient')::boolean from o2), 'work the team added is not called the client''s');
-- The newest true message is the only one that goes, and in order.
create temp table n0 as select (select id from n) as item; select pg_temp.clear();
insert into public.portal_project_item_events (item_id, tenant_slug, action, from_state, to_state, actor_kind) select item, 'tester', 'answer', 'proposed', 'proposed', 'owner' from n0;
create temp table n1 as select pg_temp.msg() as c; select pg_temp.ok((select pg_temp.may(c) from n1), 'the newest one may be posted');
insert into public.portal_project_item_events (item_id, tenant_slug, action, from_state, to_state, actor_kind) select item, 'tester', 'answer', 'proposed', 'proposed', 'owner' from n0;
select pg_temp.ok((select not pg_temp.may(c) from n1), 'until something newer is said, even though it is still true');
-- News about one request goes out in order: while an earlier one is not settled, the later one waits.
update public.client_route_messages set status = 'unsure', lease = null, lease_until = null, next_attempt_at = now() + interval '1 hour' where id = (select (c ->> 'id')::uuid from n1);
select pg_temp.ok(pg_temp.msg() is null, 'the later message waits for the earlier one');
update public.client_route_messages set next_attempt_at = now() where id = (select (c ->> 'id')::uuid from n1);
create temp table n2 as select pg_temp.msg() as c; select pg_temp.ok((select n2.c ->> 'id' = n1.c ->> 'id' from n1, n2), 'the earlier one is settled first'); select pg_temp.save(c, 'cancelled') from n2;
create temp table n3 as select pg_temp.msg() as c; select pg_temp.ok((select n3.c ->> 'id' <> n1.c ->> 'id' from n1, n3), 'then the later one goes'); select pg_temp.clear();
-- "live" is said only once it has been checked in production.
select pg_temp.ok((select string_agg(s || ':' || public.client_route_is_true('live', jsonb_populate_record(i, jsonb_build_object('state', s))), ' ' order by s) = 'deployed:false done:true production_verified:true' from public.portal_project_items i, unnest(array['deployed', 'production_verified', 'done']) s where i.source_ref = 'n1'), 'released is not yet "live, and we have checked it"');
-- Whose request it is comes from the request, never from the row that reports a movement.
select pg_temp.clear(); insert into public.portal_project_item_events (item_id, tenant_slug, action, from_state, to_state, actor_kind) select item, 'second', 'answer', 'proposed', 'proposed', 'owner' from n0;
select pg_temp.ok(not exists (select 1 from public.client_route_messages m join public.portal_project_items i on i.id = m.item_id where m.tenant_slug <> i.tenant_slug) and not exists (select 1 from public.client_route_runs r join public.portal_project_items i on i.id = r.item_id where r.tenant_slug <> i.tenant_slug), 'a wrong name on a movement never sends it to another client'); select pg_temp.clear();
-- Another client: the same clearing happens while they are not the named client, and later they get no old news.
create temp table sec as select id from public.portal_project_items where source_ref = 's1';
select pg_temp.team_ask((select id from sec), 'Which one?'); select pg_temp.reply((select id from sec), 'answer', 'proposed');
select pg_temp.ok((select decision_needed is null from public.portal_project_items where id = (select id from sec)) and (select count(*) filter (where status = 'replaced') = 1 and count(*) filter (where status = 'active') = 1 from public.client_route_runs where item_id = (select id from sec)), 'old questions and old work are retired for everyone, switched on or not');
select pg_temp.team_ask((select id from public.portal_project_items where source_ref = 'x1'), 'Which one?'); select pg_temp.reply((select id from public.portal_project_items where source_ref = 'x1'), 'answer', 'proposed');
select pg_temp.ok((select decision_needed is null from public.portal_project_items where source_ref = 'x1'), 'even for a client who is not enrolled');
update public.client_route_control set test_tenant = 'second';
select public.portal_team_advance_project_item((select id from sec), 'clarification_required', 'private');
select pg_temp.ok(not exists (select 1 from public.client_route_messages where tenant_slug = 'second'), 'a private note never announces an old question');
update public.client_route_control set test_tenant = 'tester';

-- ===== Before the post: the switch, the pause, the client, the channel, the limit =====
select pg_temp.clear();
-- Not even picked up: for a client who is not the named one, or while theirs is paused.
create temp table b as select pg_temp.ask('tester', 'b1') as id; create function pg_temp.untouched() returns boolean language sql as $$ select status = 'pending' and attempts = 0 and lease is null from public.client_route_messages where item_id = (select id from b) $$;
update public.client_route_control set test_tenant = 'second'; select pg_temp.ok(pg_temp.msg() is null and pg_temp.untouched(), 'no longer the named client: not picked up'); update public.client_route_control set test_tenant = 'tester';
update public.client_route_clients set slack_paused = true where tenant_slug = 'tester'; select pg_temp.ok(pg_temp.msg() is null and pg_temp.untouched(), 'paused: not picked up'); update public.client_route_clients set slack_paused = false where tenant_slug = 'tester';
-- Stopped before trying is not a used try. And once someone else has it, the first one's late result changes nothing.
create temp table s0 as select pg_temp.msg() as c; select public.client_route_save_message((c ->> 'id')::uuid, (c ->> 'lease')::uuid, 'pending', null, 0, 'stopped', 'no', true) from s0;
create temp table s1 as select pg_temp.msg() as c; select pg_temp.ok((select (c ->> 'attempts')::int = 1 from s1), 'a stop is not counted as a try');
update public.client_route_messages set lease_until = now() - interval '1 second' where item_id = (select id from b); create temp table s2 as select pg_temp.msg() as c;
select pg_temp.ok((select not pg_temp.save(s1.c, 'sent', 'no', '9.9') from s1) and (select m.status = 'sending' and m.lease = (s2.c ->> 'lease')::uuid and m.slack_ts is null from s2, public.client_route_messages m where m.id = (s2.c ->> 'id')::uuid), 'a late worker cannot speak for the one who took over');
select pg_temp.save(c, 'pending') from s2;
create temp table m1 as select pg_temp.msg() as c;
select pg_temp.ok((select pg_temp.may(c) from m1), 'on: a message may be posted');
create function pg_temp.look(c jsonb) returns boolean language sql as $$ select public.client_route_may_act('look', (c ->> 'id')::uuid, (c ->> 'lease')::uuid) $$; select pg_temp.ok((select pg_temp.look(c) from m1), 'and its channel may be read');
select pg_temp.mode('off'); select pg_temp.ok((select not pg_temp.may(c) and not pg_temp.look(c) from m1), 'off: a claimed message may not, and the channel is not read'); select pg_temp.mode('test');
update public.client_route_clients set slack_paused = true where tenant_slug = 'tester'; select pg_temp.ok((select not pg_temp.may(c) and not pg_temp.look(c) from m1), 'paused: not posted'); update public.client_route_clients set slack_paused = false where tenant_slug = 'tester';
update public.client_route_control set test_tenant = 'second'; select pg_temp.ok((select not pg_temp.may(c) from m1), 'no longer the named client: not posted'); update public.client_route_control set test_tenant = 'tester';
update public.client_route_clients set slack_channel_id = 'CMOVED01' where tenant_slug = 'tester'; select pg_temp.ok((select not pg_temp.may(c) from m1), 'the channel changed: not posted to the old one');
update public.client_route_clients set slack_channel_id = 'CTESTER1', slack_team_id = 'TOTHER1' where tenant_slug = 'tester'; select pg_temp.ok((select not pg_temp.may(c) from m1), 'the workspace changed: not posted');
select pg_temp.save(c, 'unsure', 'unsure') from m1; create temp table m1b as select pg_temp.msg() as c;
select pg_temp.ok((select (c ->> 'moved')::boolean and c ->> 'teamId' = 'TPROOF1' and c ->> 'channelId' = 'CTESTER1' from m1b), 'the old workspace and channel are looked in together');
update m1 set c = m1b.c from m1b; update public.client_route_clients set slack_channel_id = 'CMOVED01', slack_team_id = 'TPROOF1' where tenant_slug = 'tester';
select pg_temp.save(c, 'unsure', 'unsure') from m1; create temp table m2 as select pg_temp.msg() as c;
select pg_temp.ok((select (c ->> 'moved')::boolean and c ->> 'teamId' = 'TPROOF1' and c ->> 'channelId' = 'CTESTER1' from m2), 'the old channel is the one looked in');
-- However many times it is looked for, it is looked for where it was first sent.
update public.client_route_clients set slack_team_id = 'TOTHER1' where tenant_slug = 'tester'; select pg_temp.save(c, 'unsure', 'unsure') from m2; create temp table m2b as select pg_temp.msg() as c;
select pg_temp.save(c, 'unsure', 'unsure') from m2b; update m2b set c = pg_temp.msg();
select pg_temp.ok((select (c ->> 'moved')::boolean and c ->> 'teamId' = 'TPROOF1' and c ->> 'channelId' = 'CTESTER1' from m2b), 'and still is on the next looks'); update m2 set c = m2b.c from m2b; update public.client_route_clients set slack_team_id = 'TPROOF1' where tenant_slug = 'tester';
select pg_temp.save(c, 'pending') from m2; create temp table m3 as select pg_temp.msg() as c;
select pg_temp.ok((select c ->> 'channelId' = 'CMOVED01' and not (c ->> 'moved')::boolean from m3), 'then the new one is used');
update public.client_route_control set max_messages_per_day = 0; select pg_temp.ok((select not pg_temp.may(c) from m3), 'a lowered limit stops one already picked up');
select pg_temp.save(c, 'unsure', 'unsure') from m3; create temp table m4 as select pg_temp.msg() as c;
select pg_temp.ok((select (c ->> 'checkFirst')::boolean and pg_temp.look(c) and not pg_temp.may(c) from m4), 'and a second try: it may be looked up, never posted');
select pg_temp.save(c, 'pending') from m4;
select pg_temp.ok(pg_temp.msg() is null, 'at the limit nothing is picked up');
select pg_temp.ok((select last_problem = 'daily limit reached' and next_attempt_at > now() from public.client_route_messages where id = (select (c ->> 'id')::uuid from m4)), 'at the limit it waits');
update public.client_route_control set max_messages_per_day = 1; update public.client_route_messages set next_attempt_at = now() where status = 'pending';
create temp table m5 as select pg_temp.msg() as c; select pg_temp.ok((select pg_temp.may(c) and pg_temp.save(c, 'sent', 'no', '1.1') from m5), 'one is allowed');
select pg_temp.ok((select not pg_temp.save(c, 'pending') from m5), 'a finished message cannot be changed by the same worker again');
select pg_temp.ask('tester', 'b2'); select pg_temp.ok(pg_temp.msg() is null, 'a second in a day waits');
-- One that may already be in the channel counts against the limit, whether we are still looking or a person has been asked.
select pg_temp.clear(); create temp table u as select pg_temp.ask('tester', 'u1') as id; create temp table u1 as select pg_temp.msg() as c;
select pg_temp.save(c, 'unsure', 'unsure') from u1; update public.client_route_messages set next_attempt_at = now() + interval '1 hour' where status = 'unsure';
select pg_temp.ask('tester', 'u2'); select pg_temp.ok(pg_temp.msg() is null, 'one that may have been posted fills the limit');
update public.client_route_messages set status = 'needs_person', next_attempt_at = now() where id = (select (c ->> 'id')::uuid from u1); update public.client_route_messages set next_attempt_at = now() where status = 'pending';
select pg_temp.ok(pg_temp.msg() is null, 'and still does once a person has been asked to look');
update public.client_route_messages set went = 'no' where id = (select (c ->> 'id')::uuid from u1); update public.client_route_messages set next_attempt_at = now() where status = 'pending';
create temp table u3 as select pg_temp.msg() as c; select pg_temp.ok((select c is not null from u3), 'one that was certainly not posted does not'); select pg_temp.clear(); select pg_temp.ask('tester', 'u4');
update public.client_route_control set max_messages_per_day = 6;

-- ===== Telling a person =====
-- Our own team's emails have their own switch, for the named client only.
update public.client_route_runs set status = 'needs_person', step = 'task', last_problem = 'x' where item_id = (select id from b);
select pg_temp.ok(not (select staff_alerts from public.client_route_control) and public.client_route_claim_alerts() = '[]'::jsonb, 'nobody is emailed until a person turns that on');
update public.client_route_control set staff_alerts = true, test_tenant = 'second'; select pg_temp.ok(not public.client_route_tells_staff('tester') and public.client_route_claim_alerts()::text not like '%Tester%', 'nor about a client who is no longer the named one');
update public.client_route_control set test_tenant = 'tester';
create temp table a0 as select public.client_route_claim_alerts() as a; select public.client_route_alerts_sent(a) from a0;
update public.client_route_messages set next_attempt_at = now() where status = 'pending';
create temp table f as select pg_temp.msg() as c; select pg_temp.save(c, 'needs_person', 'unsure') from f;
update public.client_route_runs set status = 'needs_person', step = 'decide', last_problem = 'plan ready', alerted_at = null, alert_until = null where item_id = (select id from b);
create temp table a1 as select public.client_route_claim_alerts() as a;
select pg_temp.ok((select jsonb_array_length(a) = 2 and a::text like '%may or may not have gone out%' and a::text like '%A request needs you: plan ready%' from a1), 'a person is told about both, and unsure is never reported as not sent');
select pg_temp.ok(public.client_route_claim_alerts() = '[]'::jsonb, 'a second job does not send the same news');
select pg_temp.ok((select bool_and(not (x ->> 'again')::boolean) from a1, jsonb_array_elements(a) x), 'the first time is not called a repeat');
-- Asked once more just before the email leaves: only what may still be told, to whom it may still be told.
create function pg_temp.due() returns int language sql as $$ select jsonb_array_length(public.client_route_alerts_due((select a from a1))) $$;
select pg_temp.ok(pg_temp.due() = 2 and (select public.client_route_alerts_due(a) @> jsonb_build_array((a -> 0) - 'who' - 'why' - 'again') from a1), 'both may still be told');
update public.client_route_control set staff_alerts = false; select pg_temp.ok(pg_temp.due() = 0, 'the email switch turned off since: nothing leaves'); update public.client_route_control set staff_alerts = true, test_tenant = 'second'; select pg_temp.ok(pg_temp.due() = 0, 'the client changed since: nothing leaves'); update public.client_route_control set test_tenant = 'tester';
update public.client_route_runs set status = 'done' where item_id = (select id from b); select pg_temp.ok(pg_temp.due() = 1, 'work that moved on is left out'); update public.client_route_runs set status = 'needs_person', alert_until = alert_until + interval '1 second' where item_id = (select id from b); select pg_temp.ok(pg_temp.due() = 1, 'and so is work someone else has taken'); update public.client_route_runs set alert_until = alert_until - interval '1 second' where item_id = (select id from b);
update public.client_route_messages set status = 'cancelled' where id = (select (c ->> 'id')::uuid from f); select pg_temp.ok(pg_temp.due() = 1, 'the same for a message'); update public.client_route_messages set status = 'needs_person' where id = (select (c ->> 'id')::uuid from f); select pg_temp.ok(pg_temp.due() = 2, 'and all of it is due again');
update public.client_route_messages set alert_until = alert_until + interval '1 second' where id = (select (c ->> 'id')::uuid from f); select pg_temp.ok(pg_temp.due() = 1, 'a message someone else has taken is left out too'); update public.client_route_messages set alert_until = alert_until - interval '1 second' where id = (select (c ->> 'id')::uuid from f);
create temp table keep as select alert_until as u from public.client_route_runs where item_id = (select id from b); update public.client_route_runs set alert_until = '2020-01-01T00:00:00Z' where item_id = (select id from b);
select pg_temp.ok((select jsonb_array_length(public.client_route_alerts_due(jsonb_build_array((a -> 0) || '{"until":"2020-01-01T00:00:00Z"}'))) = 0 from a1), 'one held too long is left for the next job'); update public.client_route_runs set alert_until = (select u from keep) where item_id = (select id from b);
-- One changes while the email is being sent. What the email said is marked; what it did not say is told again.
update public.client_route_messages set went = 'no', alert_until = null where id = (select (c ->> 'id')::uuid from f);
select public.client_route_alerts_sent(a) from a1;
create temp table a2 as select public.client_route_claim_alerts() as a;
select pg_temp.ok((select jsonb_array_length(a) = 1 and a::text like '%did not go out%' from a2), 'news that changed during the email is told again');
update public.client_route_messages set alert_until = now() - interval '1 second' where status = 'needs_person';
create temp table a2b as select public.client_route_claim_alerts() as a; select pg_temp.ok((select jsonb_array_length(a) = 1 and (a #>> '{0,again}')::boolean from a2b), 'one that was never marked is tried again, and says it may be a repeat');
update public.client_route_messages set went = 'elsewhere', alert_until = null where status = 'needs_person'; select pg_temp.ok(public.client_route_claim_alerts()::text like '%posted in the WRONG channel%', 'a message in the wrong channel is reported as exactly that');
-- The same for work: a change during the email is told again, and so is a new stop after somebody set it going again.
update public.client_route_runs set alerted_at = null, alert_until = now() - interval '1 second' where item_id = (select id from b);
select pg_temp.ok((public.client_route_claim_alerts() #>> '{0,again}')::boolean, 'work that was never marked says it may be a repeat too');
update public.client_route_runs set alerted_at = null, alert_until = null where item_id = (select id from b);
create temp table a3 as select public.client_route_claim_alerts() as a; update public.client_route_runs set alert_until = null where item_id = (select id from b);
select public.client_route_alerts_sent(a) from a3;
select pg_temp.ok((select alerted_at is null from public.client_route_runs where item_id = (select id from b)), 'work that changed during the email is not marked as told');
create temp table a4 as select public.client_route_claim_alerts() as a; select pg_temp.ok((select public.client_route_alerts_sent(a) = 0 from a4), 'marked, and none left over');
select pg_temp.ok((select alerted_at is not null from public.client_route_runs where item_id = (select id from b)), 'work that did not change is');
update public.client_route_runs set status = 'active', lease = gen_random_uuid(), lease_until = now() + interval '1 minute' where item_id = (select id from b);
select pg_temp.ok((select public.client_route_save_run(id, lease, 'decide', 'needs_person', 0, null, null, 'stopped again') from public.client_route_runs where item_id = (select id from b)), 'set going again, it stops again');
select pg_temp.ok(public.client_route_claim_alerts()::text like '%stopped again%', 'and a person is told again');

-- ===== Nothing half done, and nobody but the server =====
do $$ declare before int := (select count(*) from public.client_route_runs) + (select count(*) from public.client_route_messages) + (select count(*) from public.portal_project_items); begin
  begin perform pg_temp.ask('tester', 'undone'); raise exception 'undo'; exception when others then if sqlerrm <> 'undo' then raise; end if; end;
  perform pg_temp.ok(before = (select count(*) from public.client_route_runs) + (select count(*) from public.client_route_messages) + (select count(*) from public.portal_project_items), 'a request that was not saved leaves no work and no message');
end $$;
select pg_temp.refused($$select pg_temp.asks((select id from public.portal_project_items where source_ref = 't1'), 'Too late?'), pg_temp.move((select id from public.portal_project_items where source_ref = 't1'), 'done')$$, 'portal_wrong_status', 'a refused move');
select pg_temp.ok((select decision_needed is null from public.portal_project_items where source_ref = 't1'), 'leaves no half-asked question');
set role service_role;
select pg_temp.ok(public.client_route_brief((select id from public.client_route_runs limit 1)) is not null and public.client_route_alerts_due('[]') = '[]' and public.client_route_claim_alerts() is not null and (select count(*) = 1 from public.client_route_control), 'the server can use it');
do $$ begin delete from public.client_route_messages; raise exception 'FAILED: the server can delete the record'; exception when insufficient_privilege then null; end $$;
reset role;
do $$ declare r text; q text; begin foreach r in array array['anon', 'authenticated'] loop
  foreach q in array array['select public.client_route_claim_message()', 'select public.client_route_agree(gen_random_uuid(), ''x'', ''x'')', 'select * from public.client_route_runs', 'update public.client_route_control set mode = ''off'''] loop
    begin execute format('set local role %I', r); execute q; raise exception 'FAILED: % can run %', r, q; exception when insufficient_privilege then null; end;
    execute 'reset role';
  end loop; end loop; end $$;
select pg_temp.ok(not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'client\_route\_%'
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 'every function is server only');
select pg_temp.ok(not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname like 'client\_route\_%' and c.relkind = 'r'
  and (has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate') or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete, truncate'))), 'every table is server only');
select pg_temp.ok((select bool_and(relrowsecurity and relforcerowsecurity) and count(*) = 4 from pg_class where relnamespace = 'public'::regnamespace and relname like 'client\_route\_%' and relkind = 'r'), 'row security is on for all four tables');
select pg_temp.ok((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.portal_project_item_asks'::regclass) and not has_table_privilege('authenticated', 'public.portal_project_item_asks', 'select, insert, update, delete')
  and not has_table_privilege('anon', 'public.portal_project_item_asks', 'select, insert, update, delete') and not has_table_privilege('service_role', 'public.portal_project_item_asks', 'insert, update, delete'), 'the kept questions are server only, and nobody can rewrite them');
select pg_temp.ok(has_column_privilege('authenticated', 'public.portal_project_items', 'ask_id', 'select') and not has_column_privilege('authenticated', 'public.portal_project_items', 'evidence', 'select') and not has_table_privilege('authenticated', 'public.portal_project_items', 'update'), 'a client can read the number, and nothing more than before');
select pg_temp.ok((select count(*) = 1 and bool_and(has_function_privilege('authenticated', oid, 'execute') and not has_function_privilege('anon', oid, 'execute')) from pg_proc where proname = 'portal_respond_to_project_item'), 'one way to reply, for a signed-in client');
select pg_temp.ok(not exists (select 1 from pg_proc where proname like 'portal\_project\_item\_%' and prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', oid, 'execute')), 'the helpers are server only');

-- ===== Installed over questions that are already open =====
-- Put one question and one check back to how they are before this is installed, then install it again over them.
create temp table z as select pg_temp.ask('second', ref) as id, ref from unnest(array['z1', 'z2', 'z3']) ref;
select pg_temp.team_ask((select id from z where ref = 'z1'), 'Which door?'); select pg_temp.move((select id from z where ref = 'z2'), 'approved_scope', 'ready_for_development', 'in_development', 'in_testing', 'technically_verified', 'awaiting_client_review');
drop trigger portal_project_item_number_ask on public.portal_project_items; update public.portal_project_items set ask_id = null where id in (select id from z); alter table public.portal_project_item_asks no force row level security;
delete from public.portal_project_item_asks where item_id in (select id from z); create temp table before as select id, ask_id from public.portal_project_items where id not in (select id from z);
\if :{?migration}
\i :migration
\else
\ir ../migrations/20261231090000_client_route.sql
\endif
select pg_temp.ok((select string_agg(z.ref || ':' || coalesce(a.kind || ':' || coalesce(a.question, '-') || ':' || (a.closed_at is null), 'none'), ' ' order by z.ref) = 'z1:question:Which door?:true z2:review:-:true z3:none' from z join public.portal_project_items i on i.id = z.id left join public.portal_project_item_asks a on a.id = i.ask_id), 'an open question and an open check get their number when this is installed');
select pg_temp.ok(not exists (select 1 from before b join public.portal_project_items i using (id) where i.ask_id is distinct from b.ask_id), 'and nothing that had one is changed');
select 'client route proof: all passed';
