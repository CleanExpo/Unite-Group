-- Client route: one tracked path for a client request, from the portal to Synthex and Pi-Dev-Ops, back to the portal,
-- and out to that client's own Slack channel. Also records a paid /grow package and opens the buyer's portal.
-- Needs 20261119090000_portal_projects.sql and the portal invite and entitlement migrations. Additive only.
-- FOUNDER-GATED: not applied by its PR. After it is applied everything stays OFF: client_route_control.mode is 'off'.
--
-- * One row in client_route_runs per request and round. Its id is the tracking id every other system is given.
-- * Work and messages are CLAIMED under a lease. Only the holder of the current lease can write a result, so a slow
--   worker that wakes up late cannot overwrite the worker that took over.
-- * A Slack message is a row before it is a post (outbox). A post whose answer was lost is 'unsure', and the next
--   attempt must look in the channel first, so a client is never told the same thing twice.
-- * One Slack channel belongs to one client, enforced by a unique key. The channel comes from the client's row only.
-- * The switch is read when work is picked up, again immediately before anything leaves this system, and again before a
--   result the client can see is saved. A call already handed to another system cannot be called back.
-- * Nothing here can release, spend, or change a website. The only state it may move is proposed -> approved_scope,
--   and only under a standing approval the founder recorded for that client, inside a monthly limit.
-- Down (manual, reviewed forward migration only): drop the triggers, the functions and the five tables below.

create table if not exists public.client_route_control (
  id boolean primary key default true check (id),
  mode text not null default 'off' check (mode in ('off', 'test', 'on')),
  stop_reason text check (stop_reason is null or char_length(stop_reason) <= 500),
  max_messages_per_client_day integer not null default 6 check (max_messages_per_client_day between 0 and 50),
  max_plans_per_client_day integer not null default 5 check (max_plans_per_client_day between 0 and 50),
  -- Every payment before this moment has been read from Stripe. It only moves after a complete read, so a job that was
  -- down for a month reads that whole month when it comes back.
  payments_read_to timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.client_route_control (id) values (true) on conflict (id) do nothing;

create table if not exists public.client_route_clients (
  tenant_slug text primary key check (tenant_slug ~ '^[a-z0-9-]{1,64}$'),
  business_name text not null check (char_length(btrim(business_name)) between 1 and 120),
  is_test boolean not null default false,
  enabled boolean not null default false,
  slack_team_id text check (slack_team_id is null or slack_team_id ~ '^T[A-Z0-9]{4,20}$'),
  slack_channel_id text unique check (slack_channel_id is null or slack_channel_id ~ '^[CG][A-Z0-9]{4,20}$'),
  slack_agreed_at timestamptz,
  slack_agreed_by text check (slack_agreed_by is null or char_length(btrim(slack_agreed_by)) between 1 and 200),
  slack_paused boolean not null default false,
  -- 'late': a monthly payment failed, so nothing is agreed automatically. 'ended': the subscription stopped, so all stops.
  billing text not null default 'ok' check (billing in ('ok', 'late', 'ended')),
  -- The client said no to review and referral messages, or never agreed to referral messages (Spam Act 2003).
  asks_paused boolean not null default false,
  referral_agreed_at timestamptz,
  auto_scope_approved_by text check (auto_scope_approved_by is null or char_length(btrim(auto_scope_approved_by)) between 1 and 120),
  auto_scope_monthly_limit integer not null default 0 check (auto_scope_monthly_limit between 0 and 30),
  referral_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
    check (referral_code ~ '^[a-z0-9]{8,20}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_route_channel_needs_agreement check (
    slack_channel_id is null or (slack_team_id is not null and slack_agreed_at is not null and slack_agreed_by is not null)),
  constraint client_route_limit_needs_approver check (auto_scope_monthly_limit = 0 or auto_scope_approved_by is not null)
);

create table if not exists public.client_route_runs (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.portal_project_items(id) on delete restrict,
  round integer not null check (round >= 1),
  tenant_slug text not null,
  step text not null default 'task' check (step in ('task', 'context', 'plan', 'await_plan', 'decide', 'finished')),
  status text not null default 'active' check (status in ('active', 'done', 'needs_person', 'replaced')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease uuid,
  lease_until timestamptz,
  context jsonb,
  plan jsonb,
  plan_requested_at timestamptz,
  auto_scoped boolean not null default false,
  last_problem text check (last_problem is null or char_length(last_problem) <= 300),
  alerted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (item_id, round)
);
create index if not exists client_route_runs_due on public.client_route_runs (next_attempt_at) where status = 'active';
create index if not exists client_route_runs_tenant on public.client_route_runs (tenant_slug, created_at desc);

create table if not exists public.client_route_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_slug text not null references public.client_route_clients(tenant_slug) on delete restrict,
  item_id uuid references public.portal_project_items(id) on delete restrict,
  kind text not null check (kind in ('received', 'question', 'agreed', 'review', 'live', 'review_ask', 'referral')),
  seq bigint generated always as identity,
  dedupe_key text not null unique check (char_length(dedupe_key) between 8 and 200),
  status text not null default 'pending' check (status in ('pending', 'sending', 'unsure', 'sent', 'cancelled', 'needs_person')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease uuid,
  lease_until timestamptz,
  sent_channel_id text,
  slack_ts text,
  -- We could not tell whether Slack posted it. A person is told exactly that, never "it did not go out".
  maybe_sent boolean not null default false,
  last_problem text check (last_problem is null or char_length(last_problem) <= 300),
  alerted_at timestamptz,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint client_route_sent_has_receipt check (status <> 'sent' or (slack_ts is not null and sent_channel_id is not null))
);
create index if not exists client_route_messages_due on public.client_route_messages (next_attempt_at)
  where status in ('pending', 'sending', 'unsure');

create table if not exists public.client_route_purchases (
  id uuid primary key default gen_random_uuid(),
  stripe_session_id text not null unique check (stripe_session_id ~ '^cs_[A-Za-z0-9_]{8,200}$'),
  subscription_id text check (subscription_id is null or subscription_id ~ '^sub_[A-Za-z0-9_]{4,200}$'),
  subscription_status text,
  subscription_checked_at timestamptz,
  subscription_tried_at timestamptz,
  -- Set just before a welcome email is handed over. Set and not 'welcomed' means it may have arrived.
  email_started_at timestamptz,
  package_id text not null check (package_id in ('local-growth', 'website-found', 'lead-machine')),
  buyer_email text check (char_length(buyer_email) <= 254 and position('@' in buyer_email) > 1),
  package_name text not null check (char_length(btrim(package_name)) between 1 and 80),
  business_name text not null check (char_length(btrim(business_name)) between 1 and 120),
  amount_cents integer not null check (amount_cents >= 0),
  livemode boolean not null,
  referred_by text,
  tenant_slug text references public.client_route_clients(tenant_slug) on delete restrict,
  status text not null default 'paid' check (status in ('paid', 'welcomed', 'needs_person')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease uuid,
  lease_until timestamptz,
  last_problem text check (last_problem is null or char_length(last_problem) <= 300),
  alerted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint client_route_buyer_or_person check (buyer_email is not null or status = 'needs_person')
);

do $$ declare t text; begin
  foreach t in array array['client_route_control', 'client_route_clients', 'client_route_runs', 'client_route_messages', 'client_route_purchases'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update on table public.%I to service_role', t);
  end loop;
end $$;

-- Is this client live right now? 'test' mode reaches test clients only. Used by every claim and by the queue trigger.
create or replace function public.client_route_is_live(p_tenant text)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.client_route_clients c cross join public.client_route_control k
    where c.tenant_slug = p_tenant and c.enabled and c.billing <> 'ended' and (k.mode = 'on' or (k.mode = 'test' and c.is_test)));
$$;

-- Every movement of a request writes one row in portal_project_item_events. That row starts the work and queues the
-- message, in the same transaction, so neither can be missed and neither can happen for a change that rolled back.
create or replace function public.client_route_on_item_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kind text;
  v_round integer;
  v_item_kind text;
begin
  if not exists (select 1 from public.client_route_clients c where c.tenant_slug = new.tenant_slug and c.enabled) then
    return null;
  end if;
  if new.action in ('submit', 'record_signal', 'answer', 'request_changes') then
    select i.kind into v_item_kind from public.portal_project_items i where i.id = new.item_id;
    if v_item_kind in ('requirement', 'defect') then
      update public.client_route_runs set status = 'replaced', lease = null, lease_until = null, updated_at = now()
        where item_id = new.item_id and status in ('active', 'needs_person');
      select coalesce(max(r.round), 0) + 1 into v_round from public.client_route_runs r where r.item_id = new.item_id;
      insert into public.client_route_runs (item_id, round, tenant_slug) values (new.item_id, v_round, new.tenant_slug);
    end if;
  end if;
  -- A question belongs to the moment it was asked. Once the client has answered, or the team moved on, it is cleared.
  if new.from_state = 'clarification_required' and new.to_state <> 'clarification_required' then
    update public.portal_project_items set decision_needed = null where id = new.item_id and decision_needed is not null;
  end if;
  -- A person has decided, so this request must leave the list of requests waiting for a person.
  if new.action = 'advance' and new.from_state in ('proposed', 'clarification_required') then
    update public.client_route_runs set status = 'done', last_problem = null, updated_at = now()
      where item_id = new.item_id and status = 'needs_person' and step <> 'task';
  end if;
  v_kind := case
    when new.action in ('submit', 'answer', 'request_changes') then 'received'
    -- Only when the portal shows a question. A team note is private, so it is never used as one: see client_route_ask.
    when new.action = 'advance' and new.to_state = 'clarification_required' and exists (select 1 from public.portal_project_items i
      where i.id = new.item_id and nullif(btrim(i.decision_needed), '') is not null) then 'question'
    when new.action = 'advance' and new.to_state = 'approved_scope' then 'agreed'
    when new.action = 'advance' and new.to_state = 'awaiting_client_review' then 'review'
    when new.action = 'advance' and new.to_state = 'production_verified' then 'live'
  end;
  -- While the route is off, requests are still kept, so none is lost, and they are picked up when it is switched on. No message is stored up to be sent later in a burst.
  -- No channel yet, or paused: nothing is saved up, so connecting Slack later never sends old news.
  if public.client_route_is_live(new.tenant_slug) and exists (select 1 from public.client_route_clients c
      where c.tenant_slug = new.tenant_slug and c.slack_channel_id is not null and not c.slack_paused) then
    if v_kind is not null then
      insert into public.client_route_messages (tenant_slug, item_id, kind, dedupe_key)
        values (new.tenant_slug, new.item_id, v_kind, 'event:' || new.id::text) on conflict (dedupe_key) do nothing;
    end if;
    -- An honest review request goes to EVERY client whose work is finished, in the same words, whatever they thought of
    -- it, and once only. The referral link is separate and later, so a review is never tied to a reward.
    if new.action = 'advance' and new.to_state = 'done' then
      insert into public.client_route_messages (tenant_slug, kind, dedupe_key, next_attempt_at)
        select new.tenant_slug, k.kind, k.kind || ':' || new.tenant_slug, now() + k.wait
          from (values ('review_ask', interval '7 days'), ('referral', interval '21 days')) as k(kind, wait)
        on conflict (dedupe_key) do nothing;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists client_route_on_item_event on public.portal_project_item_events;
create trigger client_route_on_item_event after insert on public.portal_project_item_events
  for each row execute function public.client_route_on_item_event();

-- Ask the client a question. The words are written for the client and shown in their portal, then Slack points to them.
create or replace function public.client_route_ask(p_item_id uuid, p_question text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if nullif(btrim(p_question), '') is null or char_length(p_question) > 1000 then raise exception 'client_route_bad_input'; end if;
  update public.portal_project_items set decision_needed = btrim(p_question) where id = p_item_id;
  perform public.portal_team_advance_project_item(p_item_id, 'clarification_required');
end $$;

-- ===== work =====
create or replace function public.client_route_claim_run(p_lease_seconds integer default 120)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.client_route_runs; v_lease uuid := gen_random_uuid();
begin
  select r.* into v from public.client_route_runs r
    where r.status = 'active' and r.next_attempt_at <= now()
      and (r.lease_until is null or r.lease_until < now()) and public.client_route_is_live(r.tenant_slug)
    order by r.next_attempt_at, r.id limit 1 for update skip locked;
  if not found then return null; end if;
  update public.client_route_runs set lease = v_lease, attempts = attempts + 1, updated_at = now(),
    lease_until = now() + make_interval(secs => greatest(30, least(p_lease_seconds, 600))) where id = v.id;
  return (select jsonb_build_object('id', v.id, 'lease', v_lease, 'step', v.step, 'attempts', v.attempts + 1, 'round', v.round,
      'tenantSlug', v.tenant_slug, 'context', v.context, 'plan', v.plan, 'planRequestedAt', v.plan_requested_at,
      'item', to_jsonb(i) - 'evidence',
      'client', jsonb_build_object('businessName', c.business_name, 'autoScopeApprovedBy', c.auto_scope_approved_by,
        'autoScopeMonthlyLimit', c.auto_scope_monthly_limit))
    from public.portal_project_items i, public.client_route_clients c where i.id = v.item_id and c.tenant_slug = v.tenant_slug);
end $$;

-- Save the outcome of one step. False when the lease is no longer ours: the caller must drop its result.
create or replace function public.client_route_save_run(p_id uuid, p_lease uuid, p_step text, p_status text,
  p_wait_seconds integer, p_context jsonb, p_plan jsonb, p_problem text, p_failed boolean default false, p_show_plan boolean default false)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v public.client_route_runs;
begin
  -- The request is always locked before its run, the same order as the client's own answer, so the two never deadlock.
  perform 1 from public.portal_project_items i where i.id = (select r.item_id from public.client_route_runs r where r.id = p_id) for update;
  select r.* into v from public.client_route_runs r where r.id = p_id for update;
  if not found or v.lease is distinct from p_lease or v.lease_until < now() or v.status <> 'active' then return false; end if;
  -- Switched off while the step was running: keep nothing the client could see, and do this step again once it is back on.
  if not public.client_route_is_live(v.tenant_slug) then
    update public.client_route_runs set lease = null, lease_until = null, attempts = greatest(0, attempts - 1), updated_at = now() where id = p_id;
    return false;
  end if;
  -- If a person already decided this request while the plan was being written, nobody needs to look at it again.
  if p_status = 'needs_person' and p_step <> 'task' and not exists (select 1 from public.portal_project_items i where i.id = v.item_id
      and (i.state = 'proposed' or (i.state = 'clarification_required' and i.waiting_on = 'unite'))) then
    p_status := 'done';
  end if;
  -- Steps only move forward.
  if array_position(array['task','context','plan','await_plan','decide','finished'], p_step)
     < array_position(array['task','context','plan','await_plan','decide','finished'], v.step) then
    raise exception 'client_route_backwards';
  end if;
  update public.client_route_runs set step = p_step, status = p_status, lease = null, lease_until = null,
    attempts = case when p_failed then attempts else 0 end, -- only real failures use up tries
    alerted_at = null,
    next_attempt_at = now() + make_interval(secs => greatest(0, p_wait_seconds)),
    context = coalesce(p_context, context), plan = coalesce(p_plan, plan),
    last_problem = left(p_problem, 300), updated_at = now() where id = p_id;
  -- The client sees the plan as a proposal, labelled as written by AI and not yet confirmed. Only plans whose words
  -- passed the check are shown, and never over a summary a person has already agreed.
  if p_plan is not null and p_show_plan then
    update public.portal_project_items set plain_summary = left(p_plan ->> 'summary', 2000), summary_is_ai_proposal = true,
      updated_at = now() where id = v.item_id and state = 'proposed' and (plain_summary is null or summary_is_ai_proposal);
  end if;
  return true;
end $$;

-- Reserve one plan from the client's daily allowance BEFORE Pi is asked. Repeating it for the same run costs nothing.
-- 'ok', 'limit', or 'stopped' when the route was switched off or the work was taken over: then Pi must not be asked.
create or replace function public.client_route_reserve_plan(p_id uuid, p_lease uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.client_route_runs;
begin
  select r.* into v from public.client_route_runs r where r.id = p_id for update;
  if not found or v.lease is distinct from p_lease or v.lease_until < now() or v.status <> 'active' or not public.client_route_is_live(v.tenant_slug) then return 'stopped'; end if;
  if v.plan_requested_at is not null then return 'ok'; end if;
  perform pg_advisory_xact_lock(hashtext('client_route_plan:' || v.tenant_slug));
  if (select count(*) from public.client_route_runs r where r.tenant_slug = v.tenant_slug
        and r.plan_requested_at > now() - interval '1 day')
     >= (select k.max_plans_per_client_day from public.client_route_control k) then return 'limit'; end if;
  update public.client_route_runs set plan_requested_at = now() where id = p_id;
  return 'ok';
end $$;

-- Agree scope under a standing approval. Returns false, and changes nothing, unless every condition holds right now.
create or replace function public.client_route_auto_scope(p_id uuid, p_lease uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v public.client_route_runs; c public.client_route_clients; v_item public.portal_project_items;
begin
  select i.* into v_item from public.portal_project_items i
    where i.id = (select r.item_id from public.client_route_runs r where r.id = p_id) for update;
  select r.* into v from public.client_route_runs r where r.id = p_id for update;
  if not found or v.lease is distinct from p_lease or v.lease_until < now() or v.status <> 'active' or v.step <> 'decide' then return false; end if;
  if v.auto_scoped then return true; end if;
  select x.* into c from public.client_route_clients x where x.tenant_slug = v.tenant_slug for update;
  if c.auto_scope_approved_by is null or c.auto_scope_monthly_limit < 1 or not public.client_route_is_live(v.tenant_slug)
     or c.billing <> 'ok'
     -- Only a first request typed by the signed-in client in the portal. An answer to a person's question, or a message
     -- forwarded from somewhere else, always goes back to a person.
     or v.round <> 1 or v_item.source <> 'portal' or v_item.author_kind <> 'client_human' or v_item.state <> 'proposed'
     or exists (select 1 from public.portal_project_item_events e where e.item_id = v.item_id and e.action not in ('submit', 'link_task'))
     or (v.plan ->> 'included')::boolean is not true or v.plan ->> 'risk' is distinct from 'low' then return false; end if;
  if (select count(*) from public.client_route_runs r where r.tenant_slug = v.tenant_slug and r.auto_scoped
        and r.updated_at > now() - interval '30 days') >= c.auto_scope_monthly_limit then return false; end if;
  update public.client_route_runs set auto_scoped = true, updated_at = now() where id = p_id;
  perform public.portal_team_advance_project_item(v.item_id, 'approved_scope',
    'Standing approval by ' || c.auto_scope_approved_by || ', tracking ' || v.id::text);
  return true;
end $$;

-- ===== messages =====
-- Why this message must not go out right now: 'no longer needed', 'other work is still open', or null when it is still
-- true. The one rule, used when a message is picked up and again immediately before it is posted.
create or replace function public.client_route_message_block(m public.client_route_messages)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when m.item_id is not null and (i.id is null
      -- News older than three days is no longer news.
      or m.created_at < now() - interval '3 days'
      or (m.kind = 'question' and (i.state <> 'clarification_required' or i.waiting_on <> 'client' or nullif(btrim(i.decision_needed), '') is null))
      or (m.kind = 'review' and i.state <> 'awaiting_client_review')
      or (m.kind = 'received' and (i.state not in ('proposed', 'clarification_required') or i.waiting_on = 'client'))
      or (m.kind = 'agreed' and i.state not in ('approved_scope', 'ready_for_development', 'in_development'))
      or (m.kind = 'live' and i.state not in ('production_verified', 'done'))
      -- Something newer has been said about the same request, so an old question or check is not repeated.
      or (m.kind in ('received', 'question', 'review') and exists (select 1 from public.client_route_messages e where e.item_id = m.item_id and e.seq > m.seq)))
      then 'no longer needed'
    when m.kind in ('review_ask', 'referral') and c.asks_paused then 'no longer needed'
    when m.kind = 'referral' and c.referral_agreed_at is null then 'no longer needed'
    -- "Your work is finished" must be true.
    when m.kind = 'review_ask' and exists (select 1 from public.portal_project_items o where o.tenant_slug = m.tenant_slug
      and o.kind in ('requirement', 'defect') and o.state <> 'done') then 'other work is still open'
  end
  from public.client_route_clients c left join public.portal_project_items i on i.id = m.item_id where c.tenant_slug = m.tenant_slug;
$$;

create or replace function public.client_route_claim_message(p_lease_seconds integer default 120)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.client_route_messages; c public.client_route_clients; v_lease uuid := gen_random_uuid(); v_block text;
begin
  for v in
    select m.* from public.client_route_messages m join public.client_route_clients x on x.tenant_slug = m.tenant_slug
      where m.status in ('pending', 'sending', 'unsure') and m.next_attempt_at <= now()
        and (m.lease_until is null or m.lease_until < now()) and public.client_route_is_live(m.tenant_slug)
        and x.slack_channel_id is not null and not x.slack_paused
        -- News about one request goes out in the order it happened.
        and not exists (select 1 from public.client_route_messages e where e.item_id = m.item_id and e.seq < m.seq
          and e.status in ('pending', 'sending', 'unsure'))
      order by m.next_attempt_at, m.created_at, m.id limit 20 for update of m skip locked
  loop
    -- One sender at a time per client, so the daily limit is counted correctly.
    if not pg_try_advisory_xact_lock(hashtext('client_route_msg:' || v.tenant_slug)) then continue; end if;
    select x.* into c from public.client_route_clients x where x.tenant_slug = v.tenant_slug;
    v_block := public.client_route_message_block(v);
    -- Never cancel one that may already have been posted: it must be looked up first.
    if v.status = 'pending' and v_block = 'other work is still open' then
      update public.client_route_messages set next_attempt_at = now() + interval '1 day', last_problem = v_block where id = v.id;
      continue;
    elsif v.status = 'pending' and v_block is not null then
      update public.client_route_messages set status = 'cancelled', last_problem = v_block where id = v.id;
      continue;
    end if;
    if v.status = 'pending' and (select count(*) from public.client_route_messages m where m.tenant_slug = v.tenant_slug and m.id <> v.id
          and (m.status in ('sending', 'unsure') or (m.status = 'sent' and m.sent_at > now() - interval '1 day')))
        >= (select k.max_messages_per_client_day from public.client_route_control k) then
      update public.client_route_messages set next_attempt_at = now() + interval '1 hour', last_problem = 'daily limit reached' where id = v.id;
      continue;
    end if;
    update public.client_route_messages set status = 'sending', lease = v_lease, attempts = attempts + 1,
      sent_channel_id = coalesce(sent_channel_id, c.slack_channel_id),
      lease_until = now() + make_interval(secs => greatest(30, least(p_lease_seconds, 600))) where id = v.id;
    return jsonb_build_object('id', v.id, 'lease', v_lease, 'kind', v.kind, 'attempts', v.attempts + 1,
      'tenantSlug', v.tenant_slug, 'businessName', c.business_name, 'teamId', c.slack_team_id,
      'channelId', coalesce(v.sent_channel_id, c.slack_channel_id), 'checkFirst', v.status <> 'pending',
      'since', v.created_at, 'stale', v_block is not null or c.slack_channel_id is distinct from coalesce(v.sent_channel_id, c.slack_channel_id),
      'referralCode', c.referral_code,
      'requestedAt', (select i.created_at from public.portal_project_items i where i.id = v.item_id));
  end loop;
  return null;
end $$;

-- A late result is still taken while nobody else has picked the message up: it is the truth about what Slack was given.
create or replace function public.client_route_save_message(p_id uuid, p_lease uuid, p_status text, p_ts text, p_wait_seconds integer, p_problem text,
  p_maybe_sent boolean default false, p_untried boolean default false)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('sent', 'pending', 'unsure', 'needs_person', 'cancelled') then raise exception 'client_route_bad_input'; end if;
  update public.client_route_messages set status = p_status, slack_ts = p_ts, lease = null, lease_until = null, alerted_at = null,
    maybe_sent = p_maybe_sent, attempts = case when p_untried then greatest(0, attempts - 1) else attempts end,
    -- Not posted for certain: forget the channel, so a corrected channel is used next time.
    sent_channel_id = case when p_status in ('pending', 'cancelled') then null else sent_channel_id end,
    sent_at = case when p_status = 'sent' then now() end,
    next_attempt_at = now() + make_interval(secs => greatest(0, p_wait_seconds)), last_problem = left(p_problem, 300)
    where id = p_id and lease = p_lease and status = 'sending';
  return found;
end $$;

-- The last question before anything leaves this system: is this still ours to do, is the route still on for this client,
-- and is it still true? Asked immediately before every call to Synthex, Slack and the email service. (Pi: reserve_plan.)
create or replace function public.client_route_may_act(p_what text, p_id uuid, p_lease uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_what = 'run' then
    return exists (select 1 from public.client_route_runs r where r.id = p_id and r.lease = p_lease and r.lease_until > now()
      and r.status = 'active' and public.client_route_is_live(r.tenant_slug));
  elsif p_what = 'message' then
    return exists (select 1 from public.client_route_messages m join public.client_route_clients c on c.tenant_slug = m.tenant_slug
      where m.id = p_id and m.lease = p_lease and m.lease_until > now() and m.status = 'sending' and public.client_route_is_live(m.tenant_slug)
        and not c.slack_paused and c.slack_channel_id = m.sent_channel_id and public.client_route_message_block(m) is null);
  elsif p_what = 'welcome' then
    update public.client_route_purchases p set email_started_at = now() where p.id = p_id and p.lease = p_lease and p.lease_until > now()
      and p.status = 'paid' and public.client_route_is_live(p.tenant_slug);
    return found;
  end if;
  raise exception 'client_route_bad_input';
end $$;

-- ===== purchases =====
-- Record one paid package. Recording is all this does, so it is safe while the route is off: the portal is opened later, by
-- client_route_claim_welcome, once the route is on. True when it is new. Details we cannot use never lose the payment:
-- it is kept, and a person is told.
create or replace function public.client_route_record_purchase(p_session text, p_package text, p_package_name text, p_email text,
  p_business text, p_amount integer, p_livemode boolean, p_ref text, p_subscription text default null, p_problem text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_name text := coalesce(nullif(left(btrim(p_business), 120), ''), 'Your business');
  v_sub text := p_subscription; v_problem text := p_problem; v_ref text;
begin
  if char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    v_email := null; v_problem := coalesce(v_problem, 'no email address we can use');
  end if;
  if v_sub is not null and v_sub !~ '^sub_[A-Za-z0-9_]{4,200}$' then v_sub := null; end if;
  if v_sub is null then v_problem := coalesce(v_problem, 'no monthly payment is attached'); end if;
  -- A Stripe test payment is not a client. It opens nothing and enables nothing, for anyone.
  if not p_livemode then v_problem := 'a Stripe test payment, so nothing was opened'; end if;
  select c.tenant_slug into v_ref from public.client_route_clients c where c.referral_code = p_ref;
  insert into public.client_route_purchases (stripe_session_id, package_id, package_name, buyer_email, business_name, amount_cents, livemode, referred_by, subscription_id, status, last_problem)
    values (p_session, p_package, left(p_package_name, 80), v_email, v_name, greatest(0, p_amount), p_livemode, v_ref, v_sub,
      case when v_problem is null then 'paid' else 'needs_person' end, left(v_problem, 300)) on conflict (stripe_session_id) do nothing;
  return found;
end $$;

-- Which of these payments have we not recorded yet?
create or replace function public.client_route_new_sessions(p_sessions jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(s.id), '[]'::jsonb) from jsonb_array_elements_text(p_sessions) as s(id)
    where not exists (select 1 from public.client_route_purchases p where p.stripe_session_id = s.id);
$$;
-- Where to read from, in seconds. Always at least 14 days back, because a bank payment can clear days after checkout.
create or replace function public.client_route_payments_from()
returns bigint language sql stable security definer set search_path = '' as $$
  select extract(epoch from least(now() - interval '14 days', k.payments_read_to - interval '14 days'))::bigint from public.client_route_control k;
$$;
create or replace function public.client_route_payments_read(p_to bigint)
returns void language sql security definer set search_path = '' as $$
  update public.client_route_control set payments_read_to = greatest(payments_read_to, least(now(), to_timestamp(p_to)));
$$;

-- Open the buyer's portal, all or nothing. Returns why not, for a person, or null when it is open.
create or replace function public.client_route_open_portal(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.client_route_purchases; v_slug text; v_billing text;
begin
  select p.* into v from public.client_route_purchases p where p.id = p_id for update;
  if v.tenant_slug is not null then return null; end if;
  perform pg_advisory_xact_lock(hashtext('client_route_buyer:' || v.buyer_email));
  -- One person, one portal: someone who already has a portal would never see a second one, so a person joins them up.
  if exists (select 1 from auth.users u join public.portal_tenant_members m on m.user_id = u.id where lower(u.email) = v.buyer_email) then
    return 'this buyer already has a portal';
  end if;
  if exists (select 1 from public.client_route_purchases p where p.buyer_email = v.buyer_email and p.id <> v.id and p.livemode
      and (p.tenant_slug is not null or p.created_at < v.created_at or (p.created_at = v.created_at and p.id < v.id))) then
    return 'this buyer already has a purchase';
  end if;
  v_billing := public.client_route_billing(coalesce(v.subscription_status, 'active'));
  if v_billing = 'ended' then return 'the monthly payment had already stopped'; end if;
  v_slug := left(coalesce(nullif(trim(both '-' from regexp_replace(lower(v.business_name), '[^a-z0-9]+', '-', 'g')), ''), 'client'), 40)
    || '-' || substr(replace(v.id::text, '-', ''), 1, 8);
  insert into public.client_route_clients (tenant_slug, business_name, is_test, enabled, billing) values (v_slug, v.business_name, false, true, v_billing);
  insert into public.portal_entitlements (tenant_slug, plan) values (v_slug, 'paid');
  insert into public.portal_projects (tenant_slug, slug, name, objective) values (v_slug, 'growth', left(v.package_name || ' for ' || v.business_name, 120), 'Your ' || v.package_name || ' package');
  update public.client_route_purchases set tenant_slug = v_slug where id = v.id;
  return null;
end $$;

-- The next buyer to welcome. Only while the route is fully on: a buyer is a real client, so test mode never reaches one.
-- Earlier codes are left alone. Each is tied to this buyer's email, works once and runs out in 14 days, so a code that has
-- already been delivered keeps working, and nobody else's invitation is ever cancelled.
create or replace function public.client_route_claim_welcome(p_lease_seconds integer default 120)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.client_route_purchases; v_lease uuid := gen_random_uuid(); v_why text;
begin
  loop
    select p.* into v from public.client_route_purchases p where p.status = 'paid' and p.livemode and p.next_attempt_at <= now()
        and (p.lease_until is null or p.lease_until < now()) and exists (select 1 from public.client_route_control k where k.mode = 'on')
        and (p.tenant_slug is null or public.client_route_is_live(p.tenant_slug))
      order by p.created_at, p.id limit 1 for update skip locked;
    if not found then return null; end if;
    v_why := public.client_route_open_portal(v.id);
    exit when v_why is null;
    update public.client_route_purchases set status = 'needs_person', last_problem = v_why, alerted_at = null where id = v.id;
  end loop;
  update public.client_route_purchases set lease = v_lease, attempts = attempts + 1,
    lease_until = now() + make_interval(secs => greatest(30, least(p_lease_seconds, 600))) where id = v.id returning * into v;
  return jsonb_build_object('id', v.id, 'lease', v_lease, 'attempts', v.attempts, 'tenantSlug', v.tenant_slug,
    'email', v.buyer_email, 'businessName', v.business_name, 'packageId', v.package_id);
end $$;

create or replace function public.client_route_save_welcome(p_id uuid, p_lease uuid, p_status text, p_wait_seconds integer, p_problem text,
  p_untried boolean default false)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.client_route_purchases set status = p_status, lease = null, lease_until = null, alerted_at = null,
    attempts = case when p_untried then greatest(0, attempts - 1) else attempts end,
    next_attempt_at = now() + make_interval(secs => greatest(0, p_wait_seconds)), last_problem = left(p_problem, 300)
    where id = p_id and lease = p_lease and status = 'paid';
  return found;
end $$;

-- ===== monthly payments =====
create or replace function public.client_route_billing(p_status text)
returns text language sql immutable set search_path = '' as $$
  select case when p_status in ('active', 'trialing') then 'ok'
    when p_status in ('canceled', 'unpaid', 'incomplete_expired', 'paused') then 'ended' else 'late' end;
$$;
-- One subscription to check, the longest unchecked first. Taking it counts as a try, so one that never answers goes to
-- the back of the line and cannot hold up the others.
create or replace function public.client_route_next_subscription()
returns jsonb language sql security definer set search_path = '' as $$
  with due as (
    select p.id from public.client_route_purchases p
      where p.subscription_id is not null and coalesce(p.subscription_status, '') not in ('canceled', 'incomplete_expired')
        and (p.subscription_checked_at is null or p.subscription_checked_at < now() - interval '6 hours')
        and (p.subscription_tried_at is null or p.subscription_tried_at < now() - interval '4 minutes')
      order by p.subscription_tried_at nulls first, p.created_at limit 1 for update skip locked)
  update public.client_route_purchases p set subscription_tried_at = now() from due where p.id = due.id
    returning jsonb_build_object('id', p.id, 'subscription_id', p.subscription_id);
$$;
create or replace function public.client_route_save_subscription(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.client_route_purchases; v_billing text := public.client_route_billing(p_status);
begin
  select p.* into v from public.client_route_purchases p where p.id = p_id for update;
  if not found or p_status is null then return; end if;
  update public.client_route_purchases set subscription_status = p_status, subscription_checked_at = now(),
    alerted_at = case when p_status is distinct from v.subscription_status then null else alerted_at end where client_route_purchases.id = p_id;
  update public.client_route_clients set billing = v_billing, updated_at = now() where tenant_slug = v.tenant_slug and billing <> v_billing;
  -- The portal's own record of the plan says the same thing. A plan the founder gave for free is never touched.
  if v_billing = 'ended' then
    update public.portal_entitlements set plan = 'none', modules = default, updated_at = now() where tenant_slug = v.tenant_slug and plan = 'paid';
  else
    update public.portal_entitlements set plan = 'paid', updated_at = now() where tenant_slug = v.tenant_slug and plan = 'none';
  end if;
end $$;

-- ===== telling a person =====
-- Everything that has stopped and needs a person, and has not been told yet. Names and reasons only, no client words.
create or replace function public.client_route_alerts()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('source', a.source, 'id', a.id, 'who', a.who, 'why', a.why) order by a.at), '[]'::jsonb) from (
    select * from (
      select 'purchase' as source, p.id, p.business_name as who, p.created_at as at,
        case when coalesce(p.subscription_status, 'active') not in ('active', 'trialing') then 'Monthly payment is now "' || p.subscription_status || '"'
          when not p.livemode then 'A Stripe test payment was made. Nothing was opened.'
          when p.status = 'needs_person' and p.email_started_at is not null then 'PAID. A welcome email was tried and may have arrived. Check before sending another: ' || coalesce(p.last_problem, 'unknown')
          when p.status = 'needs_person' then 'PAID, and not set up: ' || coalesce(p.last_problem, 'unknown')
          when p.email_started_at is not null then 'PAID. A welcome email was tried and may have arrived. Check before sending another.'
          else 'PAID, and still no welcome email. Is the client route switched on?' end as why
        from public.client_route_purchases p where p.alerted_at is null
          and (p.status = 'needs_person' or (p.status = 'paid' and p.created_at < now() - interval '30 minutes')
            or coalesce(p.subscription_status, 'active') not in ('active', 'trialing'))
      union all
      select 'run', r.id, c.business_name, r.created_at, 'A request needs you: ' || coalesce(r.last_problem, 'unknown')
        from public.client_route_runs r join public.client_route_clients c on c.tenant_slug = r.tenant_slug
        where r.alerted_at is null and r.status = 'needs_person'
      union all
      select 'message', m.id, c.business_name, m.created_at, case when m.maybe_sent then 'A Slack message may or may not have gone out. Please look in their channel: ' else 'A Slack message did not go out: ' end || coalesce(m.last_problem, 'unknown')
        from public.client_route_messages m join public.client_route_clients c on c.tenant_slug = m.tenant_slug
        where m.alerted_at is null and m.status = 'needs_person') every_one
    order by case source when 'purchase' then 0 else 1 end, at limit 50) a;
$$;
-- Marks exactly what the email said. If the reason changed while it was being sent, the new reason is still told.
create or replace function public.client_route_alerts_sent(p_told jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[];
begin
  select array_agg(n.id) into v_ids from jsonb_to_recordset(public.client_route_alerts()) as n(source text, id uuid, why text)
    join jsonb_to_recordset(p_told) as t(source text, id uuid, why text) on t.source = n.source and t.id = n.id and t.why = n.why;
  update public.client_route_purchases set alerted_at = now() where id = any(v_ids);
  update public.client_route_runs set alerted_at = now() where id = any(v_ids);
  update public.client_route_messages set alerted_at = now() where id = any(v_ids);
end $$;

-- Every function here is for the server only.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'client\_route\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
