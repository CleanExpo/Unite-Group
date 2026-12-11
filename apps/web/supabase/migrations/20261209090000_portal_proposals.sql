-- FOUNDER-GATED: NOT applied to any database. Apply only through a reviewed, approved Supabase branch, after the portal
-- migrations 20261102180000 .. 20261103120000 (portal_tenant_members, portal_session_is_aal2 and
-- portal_owner_tenant_slug from membership). Order: those, then 20261119090000_portal_projects.sql, then this file.
-- Proven on a throwaway Postgres only: scripts/portal-proposal-db-proof.sh (supabase/tests/portal_proposals_proof.sql).
--
-- Client proposal and scope of work (UNI-3828). Additive only: two new tables, four functions, three triggers.
--  1. portal_proposals: one row per proposal for one portal tenant. The founder writes a draft (scope + presentation,
--     both jsonb), sends it, and the client accepts it. Acceptance locks the scope: after it, only the SOW link and the
--     first milestone invoice reference may change.
--  2. portal_proposal_events: append-only history (created, sent, withdrawn, viewed, accept_refused, accepted,
--     sow_recorded, invoice_recorded). Written only by triggers and the accept function. Not readable by clients.
-- Rules (spec .claude/done/spm/2026-12-09-client-onboard-scope-proposal/spec.md section 9a):
--   * A sent proposal is frozen. To change it the founder withdraws it to draft, which bumps the revision. The client
--     accepts the revision the page showed; a different revision is refused as `changed`.
--   * Only portal_accept_proposal() can accept. The guard trigger refuses status 'accepted' and every acceptance
--     column unless that function (running as its owner) set the transaction flag. service_role has no column grant
--     on the acceptance columns at all.
--   * The accept function takes no tenant: it reads portal_owner_tenant_slug() (the caller's own membership, aal2).
--   * Expiry is derived: open while the Brisbane date is on or before valid_until.
-- Named limits, not fixed here:
--   * tenant_slug has no foreign key (there is no tenant table); the founder action refuses a slug with no member
--     or invite row.
--   * any aal2 member of the tenant may accept for the business (the page says so).
--   * a superuser or the function owner can still write any column directly.
-- Re-appliable: if not exists / create or replace / drop-and-recreate policies and triggers.
-- Rollback (export accepted rows first): supabase/tests/portal_proposals_rollback.sql, which refuses to drop while any
--   accepted row exists. No other table is touched.

do $$
begin
  if to_regprocedure('public.portal_owner_tenant_slug()') is null then
    raise exception 'portal_proposals needs public.portal_owner_tenant_slug() (apply the portal migrations first)';
  end if;
end $$;

create table if not exists public.portal_proposals (
  id uuid primary key default gen_random_uuid(),
  tenant_slug text not null check (tenant_slug ~ '^[a-z0-9-]{1,64}$'),
  slug text not null check (slug ~ '^[a-z0-9-]{1,64}$'),
  founder_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'withdrawn')),
  revision integer not null default 1 check (revision >= 1),
  schema_version integer not null default 1 check (schema_version >= 1),
  scope jsonb not null default '{}'::jsonb
    check (jsonb_typeof(scope) = 'object' and octet_length(scope::text) <= 65536),
  presentation jsonb not null default '{}'::jsonb
    check (jsonb_typeof(presentation) = 'object' and octet_length(presentation::text) <= 65536),
  valid_until date,
  sent_at timestamptz,
  first_viewed_at timestamptz,
  accepted_name text check (accepted_name is null or char_length(accepted_name) between 2 and 120),
  accepted_role text check (accepted_role is null or char_length(accepted_role) between 2 and 120),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_revision integer,
  accepted_content_sha256 text check (accepted_content_sha256 is null or accepted_content_sha256 ~ '^[0-9a-f]{64}$'),
  scope_locked_at timestamptz,
  sow_url text check (sow_url is null or (sow_url ~ '^https://[^[:space:]]+$' and char_length(sow_url) <= 500)),
  sow_recorded_at timestamptz,
  first_invoice_ref text check (first_invoice_ref is null or char_length(btrim(first_invoice_ref)) between 1 and 200),
  first_invoice_recorded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint portal_proposals_tenant_slug_key unique (tenant_slug, slug),
  constraint portal_proposals_id_tenant_key unique (id, tenant_slug),
  -- Accepted exactly when every acceptance field is present.
  constraint portal_proposals_acceptance_complete check ((status = 'accepted') = (
    accepted_name is not null and accepted_role is not null and accepted_at is not null and accepted_revision is not null
    and accepted_content_sha256 is not null and scope_locked_at is not null)),
  constraint portal_proposals_sent_has_dates check (status not in ('sent', 'accepted') or (valid_until is not null and sent_at is not null)),
  -- The SOW and the first invoice follow acceptance; they are never recorded before it.
  constraint portal_proposals_after_acceptance check (status = 'accepted' or (sow_url is null and first_invoice_ref is null))
);

create table if not exists public.portal_proposal_events (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null,
  tenant_slug text not null,
  kind text not null check (kind in ('created', 'sent', 'withdrawn', 'viewed', 'accept_refused', 'accepted',
    'sow_recorded', 'invoice_recorded')),
  actor_kind text not null check (actor_kind in ('founder', 'owner')),
  actor_id uuid,
  revision integer not null,
  result text check (result is null or result in ('already_accepted', 'changed', 'expired', 'not_open', 'bad_input')),
  created_at timestamptz not null default now(),
  constraint portal_proposal_events_proposal_fk foreign key (proposal_id, tenant_slug)
    references public.portal_proposals (id, tenant_slug) on delete restrict
);

create index if not exists portal_proposals_founder_idx on public.portal_proposals (founder_id, updated_at desc);
create index if not exists portal_proposal_events_proposal_idx on public.portal_proposal_events (proposal_id, created_at);

-- ===== guard: which columns may change, by status =====
create or replace function public.portal_proposals_guard()
returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  -- The accept path: the flag is set inside portal_accept_proposal(), and current_user is that function's owner only
  -- while it runs (security definer). A service_role session that sets the flag itself is still not the owner.
  v_accepting boolean := coalesce(current_setting('portal.proposal_accepting', true), '') = 'on'
    and current_user = (select r.rolname from pg_catalog.pg_proc p join pg_catalog.pg_roles r on r.oid = p.proowner
                        where p.oid = 'public.portal_accept_proposal(uuid, integer, text, text)'::regprocedure);
  v_today date := (now() at time zone 'Australia/Brisbane')::date;
  v_allowed text[];
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' or new.revision <> 1 or new.sent_at is not null or new.first_viewed_at is not null
       or new.accepted_name is not null or new.accepted_role is not null or new.accepted_at is not null
       or new.accepted_by is not null or new.accepted_revision is not null or new.accepted_content_sha256 is not null
       or new.scope_locked_at is not null or new.sow_url is not null or new.sow_recorded_at is not null
       or new.first_invoice_ref is not null or new.first_invoice_recorded_at is not null then
      raise exception 'portal_proposal_bad_insert';
    end if;
    return new;
  end if;

  -- The status moves this table allows. Anything else is refused.
  if not (
       (old.status = 'draft' and new.status in ('draft', 'sent', 'withdrawn'))
    or (old.status = 'sent' and new.status in ('sent', 'draft', 'withdrawn'))
    or (old.status = 'sent' and new.status = 'accepted' and v_accepting)
    or (old.status = 'accepted' and new.status = 'accepted')
  ) then
    raise exception 'portal_proposal_bad_status_change';
  end if;

  v_allowed := case
    when old.status = 'accepted' then
      array['sow_url', 'sow_recorded_at', 'first_invoice_ref', 'first_invoice_recorded_at', 'updated_at']
    when new.status = 'accepted' then
      array['status', 'accepted_name', 'accepted_role', 'accepted_at', 'accepted_by', 'accepted_revision',
            'accepted_content_sha256', 'scope_locked_at', 'updated_at']
    when old.status = 'sent' then
      array['status', 'first_viewed_at', 'updated_at']
    else
      array['scope', 'presentation', 'valid_until', 'schema_version', 'status', 'updated_at']
  end;
  if (to_jsonb(new) - v_allowed) is distinct from (to_jsonb(old) - v_allowed) then
    raise exception 'portal_proposal_locked_column';
  end if;

  if old.status = 'sent' and new.status = 'sent' and new.first_viewed_at is distinct from old.first_viewed_at
     and old.first_viewed_at is not null then
    raise exception 'portal_proposal_locked_column';
  end if;
  if old.status = 'draft' and new.status = 'sent' then
    if new.valid_until is null or new.valid_until < v_today then raise exception 'portal_proposal_expired_on_send'; end if;
    new.sent_at := now();
  end if;
  if old.status = 'sent' and new.status = 'draft' then
    -- Withdrawn to edit: a new revision the client has not seen.
    new.revision := old.revision + 1;
    new.sent_at := null;
    new.first_viewed_at := null;
  end if;
  return new;
end $$;

drop trigger if exists portal_proposals_guard on public.portal_proposals;
create trigger portal_proposals_guard before insert or update on public.portal_proposals
  for each row execute function public.portal_proposals_guard();

-- ===== one writer for the history: an AFTER trigger on the proposal row =====
create or replace function public.portal_proposals_log()
returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    insert into public.portal_proposal_events (proposal_id, tenant_slug, kind, actor_kind, actor_id, revision)
      values (new.id, new.tenant_slug, 'created', 'founder', new.founder_id, new.revision);
    return null;
  end if;
  if new.status = 'sent' and old.status = 'draft' then
    insert into public.portal_proposal_events (proposal_id, tenant_slug, kind, actor_kind, actor_id, revision)
      values (new.id, new.tenant_slug, 'sent', 'founder', new.founder_id, new.revision);
  end if;
  if old.status = 'sent' and new.status in ('draft', 'withdrawn') then
    insert into public.portal_proposal_events (proposal_id, tenant_slug, kind, actor_kind, actor_id, revision)
      values (new.id, new.tenant_slug, 'withdrawn', 'founder', new.founder_id, old.revision);
  end if;
  if new.status = 'sent' and old.first_viewed_at is null and new.first_viewed_at is not null then
    insert into public.portal_proposal_events (proposal_id, tenant_slug, kind, actor_kind, actor_id, revision)
      values (new.id, new.tenant_slug, 'viewed', 'owner', auth.uid(), new.revision);
  end if;
  if new.status = 'accepted' and old.status = 'sent' then
    insert into public.portal_proposal_events (proposal_id, tenant_slug, kind, actor_kind, actor_id, revision)
      values (new.id, new.tenant_slug, 'accepted', 'owner', new.accepted_by, new.accepted_revision);
  end if;
  if new.sow_url is distinct from old.sow_url then
    insert into public.portal_proposal_events (proposal_id, tenant_slug, kind, actor_kind, actor_id, revision)
      values (new.id, new.tenant_slug, 'sow_recorded', 'founder', new.founder_id, new.revision);
  end if;
  if new.first_invoice_ref is distinct from old.first_invoice_ref then
    insert into public.portal_proposal_events (proposal_id, tenant_slug, kind, actor_kind, actor_id, revision)
      values (new.id, new.tenant_slug, 'invoice_recorded', 'founder', new.founder_id, new.revision);
  end if;
  return null;
end $$;

drop trigger if exists portal_proposals_log on public.portal_proposals;
create trigger portal_proposals_log after insert or update on public.portal_proposals
  for each row execute function public.portal_proposals_log();

-- ===== the history is append-only =====
create or replace function public.portal_proposal_events_append_only()
returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'portal_proposal_events_append_only';
end $$;

drop trigger if exists portal_proposal_events_append_only on public.portal_proposal_events;
create trigger portal_proposal_events_append_only before update or delete on public.portal_proposal_events
  for each row execute function public.portal_proposal_events_append_only();
drop trigger if exists portal_proposal_events_no_truncate on public.portal_proposal_events;
create trigger portal_proposal_events_no_truncate before truncate on public.portal_proposal_events
  for each statement execute function public.portal_proposal_events_append_only();

-- ===== the client accepts =====
-- Returns one of: ok, already_accepted, changed, expired, not_open, not_found, bad_input, not_owner.
-- A refusal on the caller's own proposal is recorded as an accept_refused event (it is returned, not raised, so the
-- record survives). Signer name and role are stored on the row only, never in the event.
create or replace function public.portal_accept_proposal(p_proposal_id uuid, p_revision integer, p_name text, p_role text)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tenant text := public.portal_owner_tenant_slug();
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_role text := btrim(coalesce(p_role, ''));
  v_today date := (now() at time zone 'Australia/Brisbane')::date;
  r public.portal_proposals%rowtype;
  v_code text;
begin
  if v_tenant is null or v_uid is null then return 'not_owner'; end if;
  if p_proposal_id is null then return 'not_found'; end if;
  select * into r from public.portal_proposals as p
    where p.id = p_proposal_id and p.tenant_slug = v_tenant for update;
  if not found then return 'not_found'; end if;
  -- A repeat (a double click, a retry after a dropped connection) is not an error: the page shows the acceptance.
  -- It is still entered in the refusal history, like every other answer that is not 'ok'.
  if r.status = 'accepted' then
    insert into public.portal_proposal_events (proposal_id, tenant_slug, kind, actor_kind, actor_id, revision, result)
      values (r.id, r.tenant_slug, 'accept_refused', 'owner', v_uid, r.revision, 'already_accepted');
    return 'already_accepted';
  end if;
  v_code := case
    when p_revision is null or char_length(v_name) not between 2 and 120 or char_length(v_role) not between 2 and 120
      then 'bad_input'
    when r.status <> 'sent' then 'not_open'
    when r.valid_until is null or r.valid_until < v_today then 'expired'
    when r.revision <> p_revision then 'changed'
    else 'ok'
  end;
  if v_code <> 'ok' then
    insert into public.portal_proposal_events (proposal_id, tenant_slug, kind, actor_kind, actor_id, revision, result)
      values (r.id, r.tenant_slug, 'accept_refused', 'owner', v_uid, r.revision, v_code);
    return v_code;
  end if;
  perform set_config('portal.proposal_accepting', 'on', true);
  update public.portal_proposals as p
    set status = 'accepted', accepted_name = v_name, accepted_role = v_role, accepted_at = now(), accepted_by = v_uid,
        accepted_revision = r.revision,
        accepted_content_sha256 = encode(sha256(convert_to(r.scope::text || r.presentation::text, 'UTF8')), 'hex'),
        scope_locked_at = now(), updated_at = now()
    where p.id = r.id;
  perform set_config('portal.proposal_accepting', 'off', true);
  return 'ok';
end $$;
revoke all on function public.portal_accept_proposal(uuid, integer, text, text) from public, anon;
grant execute on function public.portal_accept_proposal(uuid, integer, text, text) to authenticated;

-- ===== the client opened it (once per revision) =====
create or replace function public.portal_mark_proposal_viewed(p_proposal_id uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tenant text := public.portal_owner_tenant_slug();
begin
  if v_tenant is null or p_proposal_id is null then return; end if;
  update public.portal_proposals as p set first_viewed_at = now()
    where p.id = p_proposal_id and p.tenant_slug = v_tenant and p.status = 'sent' and p.first_viewed_at is null;
end $$;
revoke all on function public.portal_mark_proposal_viewed(uuid) from public, anon;
grant execute on function public.portal_mark_proposal_viewed(uuid) to authenticated;

revoke all on function public.portal_proposals_guard(), public.portal_proposals_log(),
  public.portal_proposal_events_append_only() from public, anon, authenticated;

-- ===== row rules and column grants =====
alter table public.portal_proposals enable row level security;
alter table public.portal_proposals force row level security;
alter table public.portal_proposal_events enable row level security;
alter table public.portal_proposal_events force row level security;

revoke all on table public.portal_proposals, public.portal_proposal_events from public, anon, authenticated;
-- Clients read sent and accepted proposals of their own tenant, client-safe columns only. Never drafts, never the
-- founder id, the invoice reference, the accepting user id or the history.
grant select (id, tenant_slug, slug, status, revision, schema_version, scope, presentation, valid_until, sent_at,
  accepted_name, accepted_role, accepted_at, accepted_revision, accepted_content_sha256, scope_locked_at, sow_url,
  created_at, updated_at) on table public.portal_proposals to authenticated;
-- The founder works through service_role, after the app's founder check. No grant on the acceptance columns.
grant select on table public.portal_proposals, public.portal_proposal_events to service_role;
grant insert (tenant_slug, slug, founder_id, scope, presentation, valid_until, schema_version)
  on table public.portal_proposals to service_role;
grant update (scope, presentation, valid_until, schema_version, status, sow_url, sow_recorded_at,
  first_invoice_ref, first_invoice_recorded_at, updated_at) on table public.portal_proposals to service_role;

drop policy if exists portal_proposals_owner_select on public.portal_proposals;
create policy portal_proposals_owner_select on public.portal_proposals
  for select to authenticated
  using (tenant_slug = (select public.portal_owner_tenant_slug()) and status in ('sent', 'accepted'));
