-- Client route proof: buying, joining, billing, alerts and access. Run on a THROWAWAY database after the migrations.
\set ON_ERROR_STOP on
create function pg_temp.ok(p boolean, label text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FAILED: %', label; end if; end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'Has-Portal@proof.test');
insert into public.portal_tenant_members (tenant_slug, user_id, role) values ('old-biz', '00000000-0000-0000-0000-0000000000a1', 'owner');
update public.client_route_control set mode = 'on';
select public.client_route_record_purchase('cs_newbuyer01', 'local-growth', 'Local Growth', 'New@proof.test', 'New Shop', 98800, true, null, 'sub_new01', null);
select public.client_route_record_purchase('cs_newbuyer01', 'local-growth', 'Local Growth', 'New@proof.test', 'New Shop', 98800, true, null, 'sub_new01', null);
select public.client_route_record_purchase('cs_newbuyer02', 'local-growth', 'Local Growth', 'new@proof.test', 'New Shop', 98800, true, null, 'sub_new02', null);
select public.client_route_record_purchase('cs_hasportal1', 'local-growth', 'Local Growth', 'has-portal@proof.test', 'Old Biz', 98800, true, null, 'sub_old01', null);
select public.client_route_record_purchase('cs_mismatch01', 'local-growth', 'Local Growth', '', 'Odd', 100, true, null, null, 'the amount paid is not the package price');
select pg_temp.ok((select count(*) = 4 from public.client_route_purchases), 'every payment is kept once');
select pg_temp.ok((select count(*) = 1 from public.client_route_clients), 'only the clean purchase opened a portal');
select pg_temp.ok((select count(*) = 3 from jsonb_array_elements(public.client_route_alerts()) a where a ->> 'why' like 'PAID%'), 'the other three tell a person');
select public.client_route_alerts_sent(array(select (a ->> 'id')::uuid from jsonb_array_elements(public.client_route_alerts()) a));
select pg_temp.ok(public.client_route_alerts() = '[]'::jsonb, 'told once');
select pg_temp.ok((select count(*) = 3 from public.client_route_due_subscriptions()), 'monthly payments are due a check');
select public.client_route_save_subscription((select id from public.client_route_purchases where stripe_session_id = 'cs_newbuyer01'), 'past_due');
select pg_temp.ok((select billing = 'late' from public.client_route_clients) and jsonb_array_length(public.client_route_alerts()) = 1, 'a failed payment is noticed');
select public.client_route_save_subscription((select id from public.client_route_purchases where stripe_session_id = 'cs_newbuyer01'), 'active');
select pg_temp.ok((select billing = 'ok' from public.client_route_clients) and public.client_route_alerts() = '[]'::jsonb, 'a fixed payment clears it');
select public.client_route_save_subscription((select id from public.client_route_purchases where stripe_session_id = 'cs_newbuyer01'), 'canceled');
select pg_temp.ok(not public.client_route_is_live((select tenant_slug from public.client_route_clients)), 'a cancelled client stops');
-- Paid while the route is off: a person is told.
update public.client_route_control set mode = 'off';
select public.client_route_alerts_sent(array(select (a ->> 'id')::uuid from jsonb_array_elements(public.client_route_alerts()) a));
select public.client_route_record_purchase('cs_whileoff01', 'local-growth', 'Local Growth', 'off@proof.test', 'Off Shop', 98800, true, null, 'sub_off01', null);
select pg_temp.ok(public.client_route_alerts() = '[]'::jsonb, 'a payment gets half an hour first');
update public.client_route_purchases set created_at = now() - interval '1 hour' where stripe_session_id = 'cs_whileoff01';
select pg_temp.ok(public.client_route_alerts() -> 0 ->> 'why' like 'PAID, and still no welcome%', 'paid while off tells a person');
-- A cancellation is never reported as a payment.
select public.client_route_save_subscription((select id from public.client_route_purchases where stripe_session_id = 'cs_hasportal1'), 'canceled');
select pg_temp.ok((select count(*) = 1 from jsonb_array_elements(public.client_route_alerts()) a where a ->> 'why' = 'Monthly payment is now "canceled"'), 'a cancellation says so');
-- No Slack channel: nothing is saved up for later.
update public.client_route_control set mode = 'on';
select public.portal_team_record_project_signal((select tenant_slug from public.client_route_clients where business_name = 'Off Shop'), 'growth', 'telegram', 'm1', 'client_human', 'requirement', 'Swap the photo');
select public.portal_team_advance_project_item((select id from public.portal_project_items where source_ref = 'm1'), 'clarification_required', 'Which photo?');
select pg_temp.ok((select count(*) = 1 from public.client_route_runs) and (select count(*) = 0 from public.client_route_messages), 'no channel, no queued news');
-- Nobody but the server may use any of it.
select pg_temp.ok(not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'client\_route\_%'
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 'functions are server only');
select pg_temp.ok(not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname like 'client\_route\_%' and c.relkind = 'r'
  and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select'))), 'tables are server only');
select 'client route proof: all passed';
