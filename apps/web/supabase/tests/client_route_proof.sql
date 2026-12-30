-- Client route proof: buying, welcoming, billing, alerts, the switch, true words and access. Run on a THROWAWAY database after the migrations.
\set ON_ERROR_STOP on
create function pg_temp.ok(p boolean, label text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', label; end if; end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'Has-Portal@proof.test');
insert into public.portal_tenant_members (tenant_slug, user_id, role) values ('old-biz', '00000000-0000-0000-0000-0000000000a1', 'owner');
create function pg_temp.buy(s text, email text, who text, live boolean default true, sub text default 'sub_x0001', problem text default null) returns boolean language sql as $$
  select public.client_route_record_purchase(s, 'local-growth', 'Local Growth', email, who, 98800, live, null, sub, problem) $$;
create function pg_temp.pid(s text) returns uuid language sql as $$ select id from public.client_route_purchases where stripe_session_id = s $$;
create function pg_temp.told() returns void language sql as $$ select public.client_route_alerts_sent(public.client_route_alerts()) $$;
create function pg_temp.why() returns text language sql as $$ select string_agg(a ->> 'why', '|') from jsonb_array_elements(public.client_route_alerts()) a $$;
create function pg_temp.mode(m text) returns void language sql as $$ update public.client_route_control set mode = m $$;

-- ===== Buying. Paid while off or in test: kept, and nothing is opened =====
select pg_temp.ok((select mode = 'off' from public.client_route_control), 'starts off');
select pg_temp.ok(pg_temp.buy('cs_newbuyer01', 'New@proof.test', 'New Shop', sub => 'sub_new01'), 'a new payment is new');
select pg_temp.ok(not pg_temp.buy('cs_newbuyer01', 'New@proof.test', 'New Shop', sub => 'sub_new01'), 'the same payment again is not new');
select pg_temp.ok(public.client_route_new_sessions('["cs_newbuyer01","cs_other00001"]') = '["cs_other00001"]'::jsonb, 'only unrecorded payments are listed');
select pg_temp.ok(public.client_route_claim_welcome() is null, 'off: no welcome');
select pg_temp.mode('test');
select pg_temp.ok(public.client_route_claim_welcome() is null, 'test: a real buyer is not welcomed');
select pg_temp.ok((select count(*) = 0 from public.client_route_clients) and (select count(*) = 0 from public.portal_entitlements) and (select count(*) = 0 from public.portal_projects), 'nothing is opened while off or in test');
select pg_temp.ok(public.client_route_alerts() = '[]'::jsonb, 'a payment gets half an hour first');
update public.client_route_purchases set created_at = now() - interval '1 hour' where stripe_session_id = 'cs_newbuyer01';
select pg_temp.ok(pg_temp.why() like 'PAID, and still no welcome%', 'paid while off tells a person');
-- A Stripe test payment by anyone opens nothing and enables nobody, in any mode.
select pg_temp.buy('cs_test_stranger1', 'stranger@proof.test', 'Stranger', false);
select pg_temp.mode('on');
select pg_temp.buy('cs_newbuyer02', 'new@proof.test', 'New Shop', sub => 'sub_new02');
select pg_temp.buy('cs_hasportal1', 'has-portal@proof.test', 'Old Biz', sub => 'sub_old01');
select pg_temp.buy('cs_mismatch01', '', 'Odd', sub => null, problem => 'the amount paid is not the package price');
select pg_temp.buy('cs_bademail01', 'not an email', '', sub => 'nonsense');
select pg_temp.ok((select status = 'needs_person' and buyer_email is null and subscription_id is null from public.client_route_purchases where id = pg_temp.pid('cs_bademail01')), 'details we cannot use never lose the payment');

-- ===== Welcoming =====
-- An invitation the founder made by hand, and codes from earlier tries, are never cancelled.
create temp table w1 as select public.client_route_claim_welcome() as c;
select pg_temp.ok((select c ->> 'email' = 'new@proof.test' from w1) and (select count(*) = 1 from public.client_route_clients), 'on: the clean purchase opens one portal');
insert into public.portal_invite_codes (code_hash, code_hint, tenant_slug, bound_email, expires_at, created_by)
  select repeat('a', 64), 'AAAA', c ->> 'tenantSlug', 'new@proof.test', now() + interval '14 days', '00000000-0000-0000-0000-0000000000a1' from w1;
select pg_temp.ok((select email_started_at is null from public.client_route_purchases where id = pg_temp.pid('cs_newbuyer01')), 'not handed over yet');
select pg_temp.mode('off');
select pg_temp.ok((select not public.client_route_may_act('welcome', (c ->> 'id')::uuid, (c ->> 'lease')::uuid) from w1), 'switched off before the email: it may not go');
select pg_temp.mode('on');
select pg_temp.ok((select public.client_route_may_act('welcome', (c ->> 'id')::uuid, (c ->> 'lease')::uuid) from w1), 'on: it may go');
-- The email went, but "welcomed" was never saved. The next try must not cancel the delivered code.
update public.client_route_purchases set lease_until = now() - interval '1 second' where id = pg_temp.pid('cs_newbuyer01');
select pg_temp.ok((select not public.client_route_may_act('welcome', (c ->> 'id')::uuid, (c ->> 'lease')::uuid) from w1), 'a late worker may not send');
create temp table w2 as select public.client_route_claim_welcome() as c;
select pg_temp.ok((select revoked_at is null from public.portal_invite_codes), 'a delivered code keeps working');
select pg_temp.ok(pg_temp.why() like '%may have arrived%' and pg_temp.why() not like '%still no welcome%', 'never says no email went when one may have');
select pg_temp.ok((select not public.client_route_save_welcome((c ->> 'id')::uuid, (c ->> 'lease')::uuid, 'needs_person', 0, 'late') from w1), 'a late worker changes nothing');
select pg_temp.ok((select public.client_route_save_welcome((c ->> 'id')::uuid, (c ->> 'lease')::uuid, 'welcomed', 0, null) from w2), 'the current worker finishes');
select pg_temp.ok(public.client_route_claim_welcome() is null, 'the rest go to a person');
select pg_temp.ok((select count(*) = 6 from public.client_route_purchases) and (select count(*) = 1 from public.client_route_clients) and not exists (select 1 from public.client_route_clients where is_test), 'every payment kept once, one portal, no test client made by a purchase');
select pg_temp.ok((select count(*) = 4 from jsonb_array_elements(public.client_route_alerts()) a where a ->> 'why' like 'PAID, and not set up%') and pg_temp.why() like '%Stripe test payment%', 'a person is told about each one');

-- ===== Alerts =====
create temp table seen as select public.client_route_alerts() as a;
update public.client_route_purchases set last_problem = 'something newer' where id = pg_temp.pid('cs_mismatch01');
select public.client_route_alerts_sent(a) from seen;
select pg_temp.ok(pg_temp.why() = 'PAID, and not set up: something newer', 'a newer reason is not hidden by an older email');
select pg_temp.told();
select pg_temp.ok(public.client_route_alerts() = '[]'::jsonb, 'told once');

-- ===== Monthly payments =====
create temp table subs as select public.client_route_next_subscription() as s from generate_series(1, 5);
select pg_temp.ok((select count(distinct s ->> 'subscription_id') = 4 and count(*) filter (where s is null) = 1 from subs), 'each is tried once, so one that never answers cannot hold up the rest');
create temp view shop as select c.billing, e.plan, c.tenant_slug from public.client_route_clients c join public.portal_entitlements e using (tenant_slug);
select public.client_route_save_subscription(pg_temp.pid('cs_newbuyer01'), 'past_due');
select pg_temp.ok((select billing = 'late' and plan = 'paid' from shop) and jsonb_array_length(public.client_route_alerts()) = 1, 'a failed payment is noticed');
select public.client_route_save_subscription(pg_temp.pid('cs_newbuyer01'), 'active');
select pg_temp.ok((select billing = 'ok' from shop) and public.client_route_alerts() = '[]'::jsonb, 'a fixed payment clears it');
select public.client_route_save_subscription(pg_temp.pid('cs_newbuyer01'), 'canceled');
select pg_temp.ok((select billing = 'ended' and plan = 'none' and not public.client_route_is_live(tenant_slug) from shop), 'a cancelled client stops, and the portal plan agrees');
select pg_temp.ok(pg_temp.why() = 'Monthly payment is now "canceled"', 'a cancellation says so');
select pg_temp.told();
-- However long the job was down, reading starts before the last finished read.
update public.client_route_control set payments_read_to = now() - interval '60 days';
select pg_temp.ok(to_timestamp(public.client_route_payments_from()) < now() - interval '73 days', 'two months down: two months are read');
select public.client_route_payments_read(extract(epoch from now() + interval '9 days')::bigint);
select pg_temp.ok((select payments_read_to <= now() from public.client_route_control) and to_timestamp(public.client_route_payments_from()) < now() - interval '13 days', 'never skips ahead, always two weeks back');

-- ===== Who may be reached =====
insert into public.client_route_clients (tenant_slug, business_name, is_test, enabled, slack_team_id, slack_channel_id, slack_agreed_at, slack_agreed_by, referral_agreed_at) values
  ('tester', 'Tester', true, true, 'TPROOF1', 'CTESTER1', now(), 'owner', now()), ('real', 'Real', false, true, 'TPROOF1', 'CREAL001', now(), 'owner', now()), ('quiet', 'Quiet', true, true, null, null, null, null, now());
insert into public.portal_projects (tenant_slug, slug, name) values ('tester', 'site', 'Site'), ('real', 'site', 'Site'), ('quiet', 'site', 'Site');
select pg_temp.mode('off');
select pg_temp.ok(not public.client_route_is_live('tester') and not public.client_route_is_live('real'), 'off reaches nobody');
select pg_temp.mode('test');
select pg_temp.ok(public.client_route_is_live('tester') and not public.client_route_is_live('real'), 'test reaches test clients only');
-- A client's own request, as the portal saves it.
create function pg_temp.ask(t text, ref text, words text default 'Swap the photo') returns uuid language plpgsql as $$ declare i uuid; begin
  insert into public.portal_project_items (project_id, tenant_slug, kind, title, client_text, state, waiting_on, source, source_ref, author_kind, submitted_by, idempotency_key)
    select p.id, t, 'requirement', words, words, 'proposed', 'unite', 'portal', ref, 'client_human', '00000000-0000-0000-0000-0000000000a1', 'proof-key-' || ref from public.portal_projects p where p.tenant_slug = t returning id into i;
  insert into public.portal_project_item_events (item_id, tenant_slug, action, to_state, actor_kind, actor_id, actor_aal) values (i, t, 'submit', 'proposed', 'owner', '00000000-0000-0000-0000-0000000000a1', 'aal2');
  return i; end $$;
create function pg_temp.move(i uuid, variadic states text[]) returns void language plpgsql as $$ declare t text; begin foreach t in array states loop perform public.portal_team_advance_project_item(i, t, 'checked', '[{"proof":1}]'); end loop; end $$;
create function pg_temp.msg() returns jsonb language sql as $$ select public.client_route_claim_message() $$;
select pg_temp.ask('real', 'r1'); select pg_temp.ask('tester', 't1'); select pg_temp.ask('quiet', 'q1');
select pg_temp.ok((select array_agg(distinct tenant_slug) = array['tester'] from public.client_route_messages), 'no news is stored for a real client in test, or without a channel');
create temp table r1 as select public.client_route_claim_run() as c union all select public.client_route_claim_run() union all select public.client_route_claim_run();
select pg_temp.ok((select count(c) = 2 and bool_and(coalesce(c ->> 'tenantSlug', 'tester') <> 'real') from r1), 'test never works on a real client');

-- ===== Switched off half way =====
create temp table run as select (c ->> 'id')::uuid id, (c ->> 'lease')::uuid lease from r1 where c ->> 'tenantSlug' = 'tester';
select pg_temp.ok((select public.client_route_may_act('run', id, lease) from run), 'on: a step may call out');
select pg_temp.mode('off');
select pg_temp.ok((select not public.client_route_may_act('run', id, lease) and public.client_route_reserve_plan(id, lease) = 'stopped' from run), 'off: no call to Synthex or Pi');
select pg_temp.ok((select not public.client_route_save_run(id, lease, 'decide', 'active', 0, null, '{"summary":"A plan"}', null, false, true) from run)
  and not exists (select 1 from public.portal_project_items where plain_summary is not null), 'off: no plan appears in the portal');
select pg_temp.ok((select r.step = 'task' and r.lease is null and r.attempts = 0 and r.plan is null from public.client_route_runs r join run using (id)), 'and the step is done again later');
select pg_temp.mode('test');
create temp table m1 as select pg_temp.msg() as c;
create function pg_temp.may(c jsonb) returns boolean language sql as $$ select public.client_route_may_act('message', (c ->> 'id')::uuid, (c ->> 'lease')::uuid) $$;
create function pg_temp.save(c jsonb, st text, maybe boolean default false, ts text default null) returns boolean language sql as $$ select public.client_route_save_message((c ->> 'id')::uuid, (c ->> 'lease')::uuid, st, ts, 0, 'proof', maybe, false) $$;
select pg_temp.ok((select pg_temp.may(c) from m1), 'on: a message may be posted');
select pg_temp.mode('off'); select pg_temp.ok((select not pg_temp.may(c) from m1), 'off: a claimed message may not be posted'); select pg_temp.mode('test');
update public.client_route_clients set slack_paused = true where tenant_slug = 'tester'; select pg_temp.ok((select not pg_temp.may(c) from m1), 'paused: not posted'); update public.client_route_clients set slack_paused = false where tenant_slug = 'tester';
update public.client_route_clients set is_test = false where tenant_slug = 'tester'; select pg_temp.ok((select not pg_temp.may(c) from m1), 'no longer a test client: not posted'); update public.client_route_clients set is_test = true where tenant_slug = 'tester';
select pg_temp.save(c, 'sent', false, '1.1') from m1;

-- ===== Only true words =====
create temp table t1 as select id from public.portal_project_items where source_ref = 't1';
-- A team note is private. With no question to show, the client is not told there is one.
select public.portal_team_advance_project_item((select id from t1), 'clarification_required', 'private team note');
select pg_temp.ok(not exists (select 1 from public.client_route_messages where kind = 'question') and not exists (select 1 from public.portal_project_items where decision_needed is not null), 'no question shown, no question message, and the note stays private');
select public.portal_team_advance_project_item((select id from t1), 'proposed');
select public.client_route_ask((select id from t1), 'Which photo?');
select pg_temp.ok((select decision_needed = 'Which photo?' from public.portal_project_items where id = (select id from t1)) and (select count(*) = 1 from public.client_route_messages where kind = 'question'), 'a question is shown in the portal, then announced');
create temp table m2 as select pg_temp.msg() as c;
select pg_temp.ok((select c ->> 'kind' = 'question' and pg_temp.may(c) from m2), 'an open question may be asked');
-- The post was lost, and the client answered meanwhile. Slack is looked at, and the question is never asked again.
select pg_temp.save(c, 'unsure', true) from m2;
update public.portal_project_items set state = 'clarification_required', waiting_on = 'unite' where id = (select id from t1);
create temp table m3 as select pg_temp.msg() as c;
select pg_temp.ok((select (c ->> 'checkFirst')::boolean and (c ->> 'stale')::boolean and not pg_temp.may(c) from m3), 'an answered question is not asked again');
-- If we still cannot tell, a person is told exactly that.
select pg_temp.told(); select pg_temp.save(c, 'needs_person', true) from m3;
select pg_temp.ok(pg_temp.why() like '%may or may not have gone out%', 'unsure is never reported as not sent');
select pg_temp.told(); update public.client_route_messages set maybe_sent = false, alerted_at = null where status = 'needs_person';
select pg_temp.ok(pg_temp.why() like '%did not go out%', 'known not sent says so'); select pg_temp.told();
select pg_temp.move((select id from t1), 'approved_scope', 'ready_for_development', 'in_development', 'in_testing', 'technically_verified', 'awaiting_client_review');
select pg_temp.ok((select decision_needed is null from public.portal_project_items where id = (select id from t1)), 'an old question is cleared');
update public.portal_project_items set state = 'client_accepted' where id = (select id from t1);
select pg_temp.move((select id from t1), 'approved_for_release', 'deployed', 'production_verified', 'done');
update public.client_route_messages set status = 'cancelled' where status = 'pending' and kind not in ('review_ask', 'referral');
-- "Your work is finished": the post was lost, then new work was opened. It is not repeated until that is done too.
update public.client_route_messages set next_attempt_at = now() where kind = 'review_ask';
create temp table m4 as select pg_temp.msg() as c;
select pg_temp.ok((select c ->> 'kind' = 'review_ask' and pg_temp.may(c) from m4), 'finished work may ask for a review');
select pg_temp.save(c, 'unsure', true) from m4;
select pg_temp.ask('tester', 't2');
update public.client_route_messages set status = 'cancelled' where kind = 'received' and status = 'pending';
create temp table m5 as select pg_temp.msg() as c;
select pg_temp.ok((select c ->> 'kind' = 'review_ask' and (c ->> 'stale')::boolean and not pg_temp.may(c) from m5), 'with new work open, "finished" is not said again');
select pg_temp.save(c, 'pending') from m5;
select pg_temp.ok(pg_temp.msg() is null, 'nothing goes out while it waits');
select pg_temp.ok((select last_problem = 'other work is still open' from public.client_route_messages where kind = 'review_ask'), 'it waits instead');
-- Finished work for a client with no channel stores nothing for later.
select pg_temp.move((select id from public.portal_project_items where source_ref = 'q1'), 'approved_scope', 'ready_for_development', 'in_development', 'in_testing', 'technically_verified', 'awaiting_client_review');
update public.portal_project_items set state = 'client_accepted' where source_ref = 'q1';
select pg_temp.move((select id from public.portal_project_items where source_ref = 'q1'), 'approved_for_release', 'deployed', 'production_verified', 'done');
select pg_temp.ok(not exists (select 1 from public.client_route_messages where tenant_slug = 'quiet'), 'no channel, nothing saved up');

-- Nobody but the server may use any of it.
select pg_temp.ok(not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'client\_route\_%'
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 'functions are server only');
select pg_temp.ok(not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname like 'client\_route\_%' and c.relkind = 'r'
  and (has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate') or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete, truncate'))), 'tables are server only');
select pg_temp.ok((select bool_and(relrowsecurity and relforcerowsecurity) and count(*) = 5 from pg_class where relnamespace = 'public'::regnamespace and relname like 'client\_route\_%' and relkind = 'r'), 'row security is on for all five tables');
select 'client route proof: all passed';
