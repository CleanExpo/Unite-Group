-- Client proposal proof (portal_proposals, portal_proposal_events). Run as a superuser on a THROWAWAY database after
-- every portal migration and 20261209090000_portal_proposals.sql: scripts/portal-proposal-db-proof.sh. Never on a
-- live project. Any failed expectation raises, so PORTAL_PROPOSAL_PROOF_PASS prints only when every step held.
-- Synthetic tenants only: "acme-demo" (A, user ...a1) and "other-co" (B, user ...b1); ...c1 belongs to no tenant;
-- ...f1 is the founder. Proposal ids 10000000-...-00000000000N. No real client data.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@proof.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@proof.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'nobody@proof.test'),
  ('00000000-0000-0000-0000-0000000000f1', 'founder@proof.test');
insert into public.portal_tenant_members (tenant_slug, user_id, role) values
  ('acme-demo', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('other-co', '00000000-0000-0000-0000-0000000000b1', 'owner');

create function pg_temp.expect_raise(stmt text, msg text, label text) returns void
language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm like '%' || msg || '%' then return; end if;
    raise exception 'WRONG ERROR for %: got % (%), wanted %', label, sqlstate, sqlerrm, msg;
  end;
  raise exception 'ALLOWED but should fail: %', label;
end $$;
create function pg_temp.expect_value(q text, want text, label text) returns void
language plpgsql as $$
declare got text;
begin
  execute q into got;
  if got is distinct from want then raise exception 'VALUE for %: got %, wanted %', label, got, want; end if;
end $$;
create function pg_temp.act_as(p_sub text, p_aal text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_sub, false);
  perform set_config('request.jwt.claims', json_build_object('sub', p_sub, 'aal', p_aal, 'role', 'authenticated')::text, false);
end $$;
-- Brisbane dates, as the migration computes them.
create function pg_temp.bne(p_days int) returns date language sql as $$
  select (now() at time zone 'Australia/Brisbane')::date + p_days $$;
create function pg_temp.events(p_id text, p_kind text) returns text language sql as $$
  select count(*)::text from public.portal_proposal_events where proposal_id = p_id::uuid and kind = p_kind $$;
grant execute on function pg_temp.expect_raise(text, text, text), pg_temp.expect_value(text, text, text),
  pg_temp.act_as(text, text), pg_temp.bne(int) to authenticated, service_role;

-- ===== the tables are locked down =====
select pg_temp.expect_value($$select bool_and(relforcerowsecurity)::text from pg_class
  where oid in ('public.portal_proposals'::regclass, 'public.portal_proposal_events'::regclass)$$, 'true', 'FORCE row level security on both tables');
-- Table-level rights of the API roles, read from the catalogue (so platform default privileges count). The only
-- table-level right is the founder's SELECT; everything else is column grants, the triggers and the functions.
select pg_temp.expect_value($$select coalesce(string_agg(coalesce(g.rolname, 'PUBLIC') || ':' || c.relname || ':' || a.privilege_type,
    ',' order by coalesce(g.rolname, 'PUBLIC'), c.relname, a.privilege_type), 'none')
  from pg_class c cross join lateral aclexplode(c.relacl) a left join pg_roles g on g.oid = a.grantee
  where c.oid in ('public.portal_proposals'::regclass, 'public.portal_proposal_events'::regclass)
    and (a.grantee = 0 or g.rolname in ('anon', 'authenticated', 'service_role'))$$,
  'service_role:portal_proposal_events:SELECT,service_role:portal_proposals:SELECT', 'API roles hold no other table-level right');
-- Who may run the proposal functions: only signed-in owners, and only the accept and viewed functions.
select pg_temp.expect_value($$select coalesce(string_agg(coalesce(g.rolname, 'PUBLIC') || ':' || p.proname || ':' || a.privilege_type,
    ',' order by coalesce(g.rolname, 'PUBLIC'), p.proname), 'none')
  from pg_proc p cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
  left join pg_roles g on g.oid = a.grantee
  where p.pronamespace = 'public'::regnamespace
    and p.proname in ('portal_accept_proposal', 'portal_mark_proposal_viewed', 'portal_proposals_guard',
                      'portal_proposals_log', 'portal_proposal_events_append_only')
    and (a.grantee = 0 or g.rolname in ('anon', 'authenticated', 'service_role'))$$,
  'authenticated:portal_accept_proposal:EXECUTE,authenticated:portal_mark_proposal_viewed:EXECUTE', 'only owners may run the accept and viewed functions');

-- ===== drafts: fixed ids for the proof are set up as the owner; the founder path (service_role) inserts below =====
insert into public.portal_proposals (id, tenant_slug, slug, founder_id, scope, presentation, valid_until) values
  ('10000000-0000-0000-0000-000000000001', 'acme-demo', 'p1', '00000000-0000-0000-0000-0000000000f1',
   '{"objective":"Cut quote turnaround from 5 days to 2"}', '{"title":"Faster quotes"}', pg_temp.bne(10)),
  ('10000000-0000-0000-0000-000000000002', 'acme-demo', 'p2-stale', '00000000-0000-0000-0000-0000000000f1',
   '{}', '{}', pg_temp.bne(-1)),
  ('10000000-0000-0000-0000-000000000003', 'acme-demo', 'p3-draft', '00000000-0000-0000-0000-0000000000f1',
   '{}', '{}', pg_temp.bne(10)),
  ('10000000-0000-0000-0000-000000000004', 'acme-demo', 'p4-expires', '00000000-0000-0000-0000-0000000000f1',
   '{}', '{}', pg_temp.bne(0)),
  ('10000000-0000-0000-0000-000000000005', 'acme-demo', 'p5-revised', '00000000-0000-0000-0000-0000000000f1',
   '{"v":1}', '{}', pg_temp.bne(10)),
  ('10000000-0000-0000-0000-000000000006', 'other-co', 'p6-other', '00000000-0000-0000-0000-0000000000f1',
   '{}', '{}', pg_temp.bne(10));
set role service_role;
insert into public.portal_proposals (tenant_slug, slug, founder_id, scope, presentation, valid_until)
  values ('acme-demo', 'p7-founder', '00000000-0000-0000-0000-0000000000f1', '{}', '{}', pg_temp.bne(10));
select pg_temp.expect_raise($$insert into public.portal_proposals (tenant_slug, slug, founder_id, status)
  values ('acme-demo', 'x-sent', '00000000-0000-0000-0000-0000000000f1', 'sent')$$, 'permission denied', 'service_role inserts with a status');
select pg_temp.expect_raise($$update public.portal_proposals set accepted_name = 'Forged Name'
  where id = '10000000-0000-0000-0000-000000000001'$$, 'permission denied', 'service_role writes an acceptance column');
select pg_temp.expect_raise($$update public.portal_proposals set first_invoice_ref = 'INV-1'
  where id = '10000000-0000-0000-0000-000000000001'$$, 'portal_proposal_locked_column', 'invoice before acceptance');
update public.portal_proposals set scope = '{"objective":"Cut quote turnaround from 5 days to 2 days"}'
  where id = '10000000-0000-0000-0000-000000000001';

-- send: valid_until must not have passed; sent_at is stamped by the database
select pg_temp.expect_raise($$update public.portal_proposals set status = 'sent'
  where id = '10000000-0000-0000-0000-000000000002'$$, 'portal_proposal_expired_on_send', 'send with a past valid_until');
update public.portal_proposals set status = 'sent'
  where id in ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004',
               '10000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000006');
select pg_temp.expect_value($$select (sent_at is not null)::text from public.portal_proposals
  where id = '10000000-0000-0000-0000-000000000001'$$, 'true', 'sent_at stamped on send');

-- a sent proposal is frozen
select pg_temp.expect_raise($$update public.portal_proposals set scope = '{"objective":"changed after send"}'
  where id = '10000000-0000-0000-0000-000000000001'$$, 'portal_proposal_locked_column', 'edit a sent proposal');
select pg_temp.expect_raise($$update public.portal_proposals set valid_until = valid_until + 30
  where id = '10000000-0000-0000-0000-000000000001'$$, 'portal_proposal_locked_column', 'extend a sent proposal');

-- only the accept function accepts
select pg_temp.expect_raise($$update public.portal_proposals set status = 'accepted'
  where id = '10000000-0000-0000-0000-000000000001'$$, 'portal_proposal_bad_status_change', 'service_role sets accepted');
select set_config('portal.proposal_accepting', 'on', false);
select pg_temp.expect_raise($$update public.portal_proposals set status = 'accepted'
  where id = '10000000-0000-0000-0000-000000000001'$$, 'portal_proposal_bad_status_change', 'service_role sets the accepting flag itself');
select set_config('portal.proposal_accepting', '', false);
reset role;
select pg_temp.expect_raise($$update public.portal_proposals set status = 'accepted', accepted_name = 'Forged',
  accepted_role = 'Forged', accepted_at = now(), accepted_revision = 1, accepted_content_sha256 = repeat('a', 64),
  scope_locked_at = now() where id = '10000000-0000-0000-0000-000000000001'$$, 'portal_proposal_bad_status_change', 'direct accept without the function');
select pg_temp.expect_raise($$insert into public.portal_proposals (tenant_slug, slug, founder_id, status, accepted_name,
  accepted_role, accepted_at, accepted_revision, accepted_content_sha256, scope_locked_at, valid_until, sent_at)
  values ('acme-demo', 'x-forged', '00000000-0000-0000-0000-0000000000f1', 'accepted', 'Forged', 'Forged', now(), 1,
  repeat('a', 64), now(), current_date + 5, now())$$, 'portal_proposal_bad_insert', 'insert an accepted row');

-- p4 passes its valid_until: move it back a day directly, the way time would (guard off for setup only)
alter table public.portal_proposals disable trigger portal_proposals_guard;
update public.portal_proposals set valid_until = pg_temp.bne(-1) where id = '10000000-0000-0000-0000-000000000004';
alter table public.portal_proposals enable trigger portal_proposals_guard;

-- p5 is withdrawn to draft, edited, and sent again: a new revision
set role service_role;
update public.portal_proposals set status = 'draft' where id = '10000000-0000-0000-0000-000000000005';
select pg_temp.expect_value($$select revision || ':' || (sent_at is null)::text from public.portal_proposals
  where id = '10000000-0000-0000-0000-000000000005'$$, '2:true', 'withdraw to draft bumps the revision');
update public.portal_proposals set scope = '{"v":2}' where id = '10000000-0000-0000-0000-000000000005';
update public.portal_proposals set status = 'sent' where id = '10000000-0000-0000-0000-000000000005';
reset role;

-- ===== who may see and accept =====
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', 'aal1');
select pg_temp.expect_value($$select count(*)::text from public.portal_proposals$$, '0', 'aal1 owner sees nothing');
select pg_temp.expect_value($$select public.portal_accept_proposal('10000000-0000-0000-0000-000000000001', 1, 'Alex Demo', 'Director')$$, 'not_owner', 'aal1 owner accepts');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1', 'aal2');
select pg_temp.expect_value($$select public.portal_accept_proposal('10000000-0000-0000-0000-000000000001', 1, 'No Body', 'Nobody')$$, 'not_owner', 'non-member accepts');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1', 'aal2');
select pg_temp.expect_value($$select string_agg(slug, ',' order by slug) from public.portal_proposals$$, 'p6-other', 'tenant B sees only its own');
select pg_temp.expect_value($$select public.portal_accept_proposal('10000000-0000-0000-0000-000000000001', 1, 'Bea Other', 'Owner')$$, 'not_found', 'tenant B accepts tenant A proposal');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', 'aal2');
select pg_temp.expect_value($$select string_agg(slug, ',' order by slug) from public.portal_proposals$$, 'p1,p4-expires,p5-revised', 'tenant A sees sent proposals, never drafts');
select pg_temp.expect_raise($$select founder_id from public.portal_proposals$$, 'permission denied', 'client reads founder_id');
select pg_temp.expect_raise($$select first_invoice_ref from public.portal_proposals$$, 'permission denied', 'client reads the invoice ref');
select pg_temp.expect_raise($$select accepted_by from public.portal_proposals$$, 'permission denied', 'client reads accepted_by');
select pg_temp.expect_raise($$select count(*) from public.portal_proposal_events$$, 'permission denied', 'client reads the history');
select pg_temp.expect_raise($$update public.portal_proposals set status = 'accepted'$$, 'permission denied', 'client updates directly');

select pg_temp.expect_value($$select public.portal_accept_proposal('10000000-0000-0000-0000-000000000003', 1, 'Alex Demo', 'Director')$$, 'not_open', 'accept a draft');
select pg_temp.expect_value($$select public.portal_accept_proposal('10000000-0000-0000-0000-000000000004', 1, 'Alex Demo', 'Director')$$, 'expired', 'accept after valid_until');
select pg_temp.expect_value($$select public.portal_accept_proposal('10000000-0000-0000-0000-000000000005', 1, 'Alex Demo', 'Director')$$, 'changed', 'accept the revision the page showed before it changed');
select pg_temp.expect_value($$select public.portal_accept_proposal('10000000-0000-0000-0000-000000000001', 1, 'A', 'Director')$$, 'bad_input', 'one-letter name');
select pg_temp.expect_value($$select public.portal_accept_proposal('10000000-0000-0000-0000-000000000001', 1, 'Alex Demo', '  ')$$, 'bad_input', 'blank role');

-- viewed: once per revision
select public.portal_mark_proposal_viewed('10000000-0000-0000-0000-000000000001');
select public.portal_mark_proposal_viewed('10000000-0000-0000-0000-000000000001');

-- the real acceptance
select pg_temp.expect_value($$select public.portal_accept_proposal('10000000-0000-0000-0000-000000000001', 1, '  Alex Demo ', 'Director')$$, 'ok', 'owner accepts the current revision');
select pg_temp.expect_value($$select public.portal_accept_proposal('10000000-0000-0000-0000-000000000001', 1, 'Alex Demo', 'Director')$$, 'already_accepted', 'second accept');
select pg_temp.expect_value($$select status || ':' || accepted_name || ':' || accepted_role || ':' || accepted_revision
  from public.portal_proposals where slug = 'p1'$$, 'accepted:Alex Demo:Director:1', 'acceptance recorded on the row');
reset role;

-- ===== what the database recorded =====
select pg_temp.expect_value($$select (accepted_by = '00000000-0000-0000-0000-0000000000a1'
  and accepted_content_sha256 = encode(sha256(convert_to(scope::text || presentation::text, 'UTF8')), 'hex')
  and scope_locked_at is not null and first_viewed_at is not null)::text
  from public.portal_proposals where slug = 'p1'$$, 'true', 'signer id, content hash, lock time and first view stored');
select pg_temp.expect_value($$select pg_temp.events('10000000-0000-0000-0000-000000000001', 'accepted')$$, '1', 'one accepted event');
select pg_temp.expect_value($$select pg_temp.events('10000000-0000-0000-0000-000000000001', 'viewed')$$, '1', 'one viewed event for two opens');
select pg_temp.expect_value($$select pg_temp.events('10000000-0000-0000-0000-000000000001', 'accept_refused')$$, '3', 'the two bad-input refusals and the repeat accept recorded');
select pg_temp.expect_value($$select count(*)::text from public.portal_proposal_events
  where proposal_id = '10000000-0000-0000-0000-000000000001' and kind = 'accept_refused' and result = 'already_accepted'$$, '1', 'the repeat accept is recorded as already_accepted');
select pg_temp.expect_value($$select pg_temp.events('10000000-0000-0000-0000-000000000005', 'accept_refused')$$, '1', 'stale-revision refusal recorded');
select pg_temp.expect_value($$select pg_temp.events('10000000-0000-0000-0000-000000000004', 'accept_refused')$$, '1', 'expiry refusal recorded');
select pg_temp.expect_value($$select pg_temp.events('10000000-0000-0000-0000-000000000005', 'withdrawn')
  || ':' || pg_temp.events('10000000-0000-0000-0000-000000000005', 'sent')$$, '1:2', 'withdraw and both sends recorded');
select pg_temp.expect_value($$select count(*)::text from public.portal_proposal_events
  where proposal_id = '10000000-0000-0000-0000-000000000001' and actor_id = '00000000-0000-0000-0000-0000000000b1'$$, '0', 'another tenant leaves no event on A');

-- ===== after acceptance only the SOW link and first invoice may change =====
set role service_role;
select pg_temp.expect_raise($$update public.portal_proposals set scope = '{"objective":"rewritten"}'
  where id = '10000000-0000-0000-0000-000000000001'$$, 'portal_proposal_locked_column', 'edit an accepted proposal');
select pg_temp.expect_raise($$update public.portal_proposals set presentation = '{}'
  where id = '10000000-0000-0000-0000-000000000001'$$, 'portal_proposal_locked_column', 'restyle an accepted proposal');
select pg_temp.expect_raise($$update public.portal_proposals set status = 'withdrawn'
  where id = '10000000-0000-0000-0000-000000000001'$$, 'portal_proposal_bad_status_change', 'withdraw an accepted proposal');
select pg_temp.expect_raise($$update public.portal_proposals set sow_url = 'http://example.test/sow'
  where id = '10000000-0000-0000-0000-000000000001'$$, 'sow_url', 'plain http SOW link');
update public.portal_proposals set sow_url = 'https://example.test/sow/acme-demo', sow_recorded_at = now(), updated_at = now()
  where id = '10000000-0000-0000-0000-000000000001';
update public.portal_proposals set first_invoice_ref = 'INV-PROOF-0001', first_invoice_recorded_at = now()
  where id = '10000000-0000-0000-0000-000000000001';
-- An accepted proposal cannot be removed by the founder path either.
select pg_temp.expect_raise($$delete from public.portal_proposals where id = '10000000-0000-0000-0000-000000000001'$$,
  'permission denied', 'delete an accepted proposal');
select pg_temp.expect_raise($$truncate public.portal_proposals cascade$$, 'permission denied', 'truncate the proposals');
select pg_temp.expect_raise($$insert into public.portal_proposal_events (proposal_id, tenant_slug, kind, actor_kind, revision)
  values ('10000000-0000-0000-0000-000000000001', 'acme-demo', 'accepted', 'owner', 1)$$, 'permission denied', 'forge a history event');
reset role;
select pg_temp.expect_value($$select pg_temp.events('10000000-0000-0000-0000-000000000001', 'sow_recorded')
  || ':' || pg_temp.events('10000000-0000-0000-0000-000000000001', 'invoice_recorded')$$, '1:1', 'SOW and invoice recorded in the history');

-- ===== the history is append-only, even for the table owner =====
select pg_temp.expect_raise($$update public.portal_proposal_events set kind = 'created'$$, 'portal_proposal_events_append_only', 'rewrite the history');
select pg_temp.expect_raise($$delete from public.portal_proposal_events$$, 'portal_proposal_events_append_only', 'delete the history');

-- withdrawn is final
set role service_role;
update public.portal_proposals set status = 'withdrawn' where id = '10000000-0000-0000-0000-000000000006';
select pg_temp.expect_raise($$update public.portal_proposals set status = 'sent'
  where id = '10000000-0000-0000-0000-000000000006'$$, 'portal_proposal_bad_status_change', 're-send a withdrawn proposal');
reset role;

select 'PORTAL_PROPOSAL_PROOF_PASS';
