-- Client route: one tracked path for a client request, from the portal to Synthex and Pi-Dev-Ops, back to the portal,
-- and out to that client's own private Slack channel.
-- Needs 20261119090000_portal_projects.sql, and changes two things there: a request carries the number of what the client
-- is being asked right now (ask_id), and the client's own reply names that number.
-- FOUNDER-GATED: not applied by its PR. After it is applied everything stays OFF: client_route_control.mode is 'off'.
--
-- * It can reach ONE named client. client_route_control.test_tenant names them. There is no "on for everyone" setting
--   here: that needs its own reviewed migration.
-- * One row in client_route_runs per request and round. Its id is the tracking id every other system is given.
-- * Work and messages are CLAIMED under a lease. Only the holder of the current lease can write a result, so a slow
--   worker that wakes up late cannot overwrite the worker that took over.
-- * A Slack message is a row before it is a post (outbox). A post whose answer was lost is 'unsure', and the next
--   attempt must look in the channel first, so a client is never told the same thing twice.
-- * A message is true only while its request is in the states it speaks about. The moment a request leaves them, or
--   something newer is said, the message is superseded for good, even if the request comes back later.
-- * One Slack channel belongs to one client, enforced by a unique key. The channel comes from the client's row only.
-- * Every time the client is asked for something, a question or a check of finished work, that ask gets its own number and
--   its own row, and both the question and the answer are kept. A reply to an older ask is refused, never moved to the new one.
-- * Whoever plans or decides is given each answer together with the question it answers (client_route_exchange).
-- * The switch is read when work is picked up, again immediately before anything leaves this system, and again before a
--   result is saved. The two things a person does here, asking and agreeing, read it too. A call already handed to another system cannot be called back.
-- * Nothing here can agree, release, spend, or change a website. A plan from Pi goes to a person. Only words a person has
--   approved (client_route_agree) are shown to the client.
-- Down (manual, reviewed forward migration only): drop the triggers, the functions, ask_id and the five tables
-- below, and put back portal_respond_to_project_item from 20261119090000.

create table if not exists public.client_route_clients (
  tenant_slug text primary key check (tenant_slug ~ '^[a-z0-9-]{1,64}$'),
  business_name text not null check (char_length(btrim(business_name)) between 1 and 120),
  slack_team_id text check (slack_team_id is null or slack_team_id ~ '^T[A-Z0-9]{4,20}$'),
  slack_channel_id text unique check (slack_channel_id is null or slack_channel_id ~ '^[CG][A-Z0-9]{4,20}$'),
  slack_agreed_at timestamptz,
  slack_agreed_by text check (slack_agreed_by is null or char_length(btrim(slack_agreed_by)) between 1 and 200),
  slack_paused boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_route_channel_needs_agreement check (
    slack_channel_id is null or (slack_team_id is not null and slack_agreed_at is not null and slack_agreed_by is not null))
);

create table if not exists public.client_route_control (
  id boolean primary key default true check (id),
  mode text not null default 'off' check (mode in ('off', 'test')),
  test_tenant text references public.client_route_clients(tenant_slug) on delete restrict,
  max_messages_per_day integer not null default 6 check (max_messages_per_day between 0 and 50),
  max_plans_per_day integer not null default 5 check (max_plans_per_day between 0 and 50),
  -- Emails to OUR team about work that has stopped, for the one named client only. Its own switch, off until a person
  -- turns it on, so the team can still be told of a fault after the route itself is switched off.
  staff_alerts boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint client_route_test_names_one_client check (mode = 'off' or test_tenant is not null)
);
insert into public.client_route_control (id) values (true) on conflict (id) do nothing;

create table if not exists public.client_route_runs (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.portal_project_items(id) on delete restrict,
  round integer not null check (round >= 1),
  tenant_slug text not null,
  step text not null default 'task' check (step in ('task', 'context', 'plan', 'await_plan', 'decide')),
  status text not null default 'active' check (status in ('active', 'done', 'needs_person', 'replaced')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease uuid,
  lease_until timestamptz,
  context jsonb,
  plan jsonb,
  -- When Pi was first asked for this plan, and the last time it was about to be asked.
  plan_requested_at timestamptz,
  plan_asked_at timestamptz,
  last_problem text check (last_problem is null or char_length(last_problem) <= 300),
  alert_until timestamptz,
  alerted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (item_id, round)
);
create index if not exists client_route_runs_due on public.client_route_runs (next_attempt_at) where status = 'active';
create index if not exists client_route_runs_tenant on public.client_route_runs (tenant_slug, plan_asked_at desc);

create table if not exists public.client_route_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_slug text not null references public.client_route_clients(tenant_slug) on delete restrict,
  item_id uuid not null references public.portal_project_items(id) on delete restrict,
  event_id uuid not null unique references public.portal_project_item_events(id) on delete restrict,
  kind text not null check (kind in ('received', 'question', 'agreed', 'review', 'live')),
  seq bigint generated always as identity,
  status text not null default 'pending' check (status in ('pending', 'sending', 'unsure', 'sent', 'cancelled', 'needs_person')),
  -- No longer true, or something newer has been said. Never goes back to false.
  superseded boolean not null default false,
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease uuid,
  lease_until timestamptz,
  -- The workspace and channel of the first try, kept together, so a lost post is looked for where it was sent.
  sent_team_id text,
  sent_channel_id text,
  slack_ts text,
  -- What we know when it is not 'sent': it did not go out, we cannot tell, or Slack put it in another channel. A person is
  -- told exactly that one.
  went text not null default 'no' check (went in ('no', 'unsure', 'elsewhere')),
  last_problem text check (last_problem is null or char_length(last_problem) <= 300),
  alert_until timestamptz,
  alerted_at timestamptz,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint client_route_sent_has_receipt check (status <> 'sent' or (slack_ts is not null and sent_channel_id is not null))
);
create index if not exists client_route_messages_due on public.client_route_messages (next_attempt_at)
  where status in ('pending', 'sending', 'unsure');
create index if not exists client_route_messages_item on public.client_route_messages (item_id, seq);

do $$ declare t text; begin
  foreach t in array array['client_route_control', 'client_route_clients', 'client_route_runs', 'client_route_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update on table public.%I to service_role', t);
  end loop;
end $$;

-- ===== what the client is being asked =====
create table if not exists public.portal_project_item_asks (
  id uuid primary key default gen_random_uuid(),
  -- Checked at the end, because an item that is added already asking something is numbered before it is saved.
  item_id uuid not null references public.portal_project_items(id) on delete restrict deferrable initially deferred,
  tenant_slug text not null,
  number integer not null check (number >= 1),
  kind text not null check (kind in ('question', 'review')),
  question text,
  -- The words about the work that were on their screen with it.
  shown text,
  verdict text check (verdict is null or verdict in ('accept', 'request_changes', 'answer')),
  answer text,
  asked_at timestamptz not null default now(),
  -- Set when the client replies, and also when the team withdraws or replaces it.
  closed_at timestamptz,
  unique (item_id, number),
  constraint portal_project_item_asks_question_has_words check ((kind = 'question') = (question is not null))
);
alter table public.portal_project_item_asks enable row level security;
alter table public.portal_project_item_asks force row level security;
revoke all on table public.portal_project_item_asks from public, anon, authenticated, service_role;
grant select on table public.portal_project_item_asks to service_role;
alter table public.portal_project_items add column if not exists ask_id uuid references public.portal_project_item_asks(id) on delete restrict;
grant select (ask_id) on table public.portal_project_items to authenticated;

-- The words, without the empty space around them, or nothing when there are none. The same empty space the portal ignores,
-- so words that would look blank on their screen are never treated as a question or an answer.
create or replace function public.portal_text(p text)
returns text language sql immutable set search_path = '' as $$
  select nullif(btrim(p, E' \t\n\r\f\x0b' || U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '');
$$;

-- What an item is asking the client for right now, or nothing. A question counts only when its words are there to read.
create or replace function public.portal_project_item_asking(i public.portal_project_items)
returns text language sql immutable set search_path = '' as $$
  select case
    when i.state = 'awaiting_client_review' then 'review'
    when i.state = 'clarification_required' and i.waiting_on = 'client' and public.portal_text(i.decision_needed) is not null then 'question'
  end;
$$;

-- Done on the item itself, so it holds however the item was changed.
create or replace function public.portal_project_item_number_ask()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_kind text := public.portal_project_item_asking(new);
begin
  if tg_op = 'UPDATE' then
    new.ask_id := old.ask_id;
    -- The same ask, while everything the team wrote that their screen shows with it stays the same. (What the client wrote never
    -- changes.) The evidence counts even when only its content changed: the work they are looking at is then not the same work.
    if v_kind is not distinct from public.portal_project_item_asking(old) and (v_kind is null or
        (new.title, new.plain_summary, new.summary_is_ai_proposal, new.decision_needed, new.blocker_reason, new.evidence, new.forecast_window, new.forecast_confidence, new.forecast_basis)
        is not distinct from
        (old.title, old.plain_summary, old.summary_is_ai_proposal, old.decision_needed, old.blocker_reason, old.evidence, old.forecast_window, old.forecast_confidence, old.forecast_basis)) then return new; end if;
    update public.portal_project_item_asks set closed_at = now() where id = old.ask_id and closed_at is null;
  end if;
  new.ask_id := null;
  if v_kind is not null then
    insert into public.portal_project_item_asks (item_id, tenant_slug, number, kind, question, shown)
      select new.id, new.tenant_slug, coalesce(max(a.number), 0) + 1, v_kind, case when v_kind = 'question' then new.decision_needed end,
        coalesce(new.plain_summary, new.client_text, new.title)
        from public.portal_project_item_asks a where a.item_id = new.id
      returning id into new.ask_id;
  end if;
  return new;
end $$;
-- Anything already being asked when this is installed gets its number now, so that question is kept with its answer too.
with asked as (
  insert into public.portal_project_item_asks (item_id, tenant_slug, number, kind, question, shown, asked_at)
    select i.id, i.tenant_slug, 1, public.portal_project_item_asking(i), case when public.portal_project_item_asking(i) = 'question' then i.decision_needed end,
        coalesce(i.plain_summary, i.client_text, i.title), i.updated_at
      from public.portal_project_items i where public.portal_project_item_asking(i) is not null and i.ask_id is null
    returning id, item_id)
update public.portal_project_items i set ask_id = asked.id from asked where i.id = asked.item_id;
drop trigger if exists portal_project_item_number_ask on public.portal_project_items;
create trigger portal_project_item_number_ask before insert or update on public.portal_project_items
  for each row execute function public.portal_project_item_number_ask();

-- The client's own reply, as in 20261119090000, with the number of the ask the client was looking at. A page that is out of
-- date is refused: an answer can never land on a question, or an "accept" on work, that the client has not seen.
drop function if exists public.portal_respond_to_project_item(uuid, text, text);
create or replace function public.portal_respond_to_project_item(p_item_id uuid, p_verdict text, p_note text default null, p_ask_id uuid default null)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tenant text := public.portal_owner_tenant_slug();
  v_uid uuid := auth.uid();
  v public.portal_project_items;
  v_to text;
  v_note text := public.portal_text(p_note);
begin
  if v_tenant is null or v_uid is null then raise exception 'portal_not_owner'; end if;
  if p_verdict is null or p_verdict not in ('accept', 'request_changes', 'answer')
     or (v_note is not null and char_length(v_note) > 1000)
     or (p_verdict in ('request_changes', 'answer') and v_note is null)
  then raise exception 'portal_bad_input'; end if;
  select i.* into v from public.portal_project_items as i where i.id = p_item_id and i.tenant_slug = v_tenant for update;
  if not found then raise exception 'portal_not_found'; end if;
  -- The same reply to the same ask, sent again because the first answer never got back to them: it is saved, so say so.
  if exists (select 1 from public.portal_project_item_asks a where a.id = p_ask_id and a.item_id = p_item_id and a.verdict = p_verdict and a.answer is not distinct from v_note) then
    return case p_verdict when 'accept' then 'client_accepted' when 'request_changes' then 'clarification_required' else 'proposed' end;
  end if;
  -- THE table of client actions. lib/portal/projects/state.ts clientActions() mirrors it for display only.
  v_to := case
    when public.portal_project_item_asking(v) = 'review' and p_verdict = 'accept' then 'client_accepted'
    when public.portal_project_item_asking(v) = 'review' and p_verdict = 'request_changes' then 'clarification_required'
    when public.portal_project_item_asking(v) = 'question' and p_verdict = 'answer' then 'proposed'
  end;
  if v_to is null then raise exception 'portal_wrong_status'; end if;
  if v.ask_id is distinct from p_ask_id then raise exception 'portal_out_of_date'; end if;
  update public.portal_project_item_asks set verdict = p_verdict, answer = v_note, closed_at = now() where id = v.ask_id and closed_at is null;
  if not found then raise exception 'portal_out_of_date'; end if; -- no number, or already closed
  update public.portal_project_items as i set state = v_to, waiting_on = 'unite', client_note = v_note, updated_at = now() where i.id = p_item_id;
  insert into public.portal_project_item_events (item_id, tenant_slug, action, from_state, to_state, actor_kind, actor_id, actor_aal, note)
    values (p_item_id, v_tenant, p_verdict, v.state, v_to, 'owner', v_uid, 'aal2', v_note);
  return v_to;
end $$;
revoke all on function public.portal_respond_to_project_item(uuid, text, text, uuid) from public, anon;
grant execute on function public.portal_respond_to_project_item(uuid, text, text, uuid) to authenticated;
revoke all on function public.portal_project_item_asking(public.portal_project_items) from public, anon, authenticated;
revoke all on function public.portal_text(text) from public, anon, authenticated;
revoke all on function public.portal_project_item_number_ask() from public, anon, authenticated;

-- Is this client live right now? Only ever the one named client. Used by every claim, check and save.
create or replace function public.client_route_is_live(p_tenant text)
returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.client_route_control k where k.mode = 'test' and k.test_tenant = p_tenant);
$$;

-- The same question, asked by something a person is doing right now. It holds the switch until that is finished, so the
-- switch cannot be thrown half way through, and one already thrown is always seen.
create or replace function public.client_route_need_live(p_tenant text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.client_route_control k where k.mode = 'test' and k.test_tenant = p_tenant for share;
  if not found then raise exception 'client_route_off'; end if;
end $$;

-- Is this request still waiting for the team to decide? If not, there is nothing left to plan or agree.
create or replace function public.client_route_undecided(p_item_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.portal_project_items i where i.id = p_item_id
    and (i.state = 'proposed' or (i.state = 'clarification_required' and i.waiting_on = 'unite')));
$$;

-- What must be true of a request for each message to be true. The one rule, used when a request moves and when a message
-- is about to go.
create or replace function public.client_route_is_true(p_kind text, i public.portal_project_items)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case p_kind
    -- It says "you do not need to do anything yet".
    when 'received' then i.state in ('proposed', 'clarification_required') and i.waiting_on <> 'client'
    when 'question' then i.state = 'clarification_required' and i.waiting_on = 'client' and public.portal_text(i.decision_needed) is not null
    when 'agreed' then i.state in ('approved_scope', 'ready_for_development', 'in_development')
    when 'review' then i.state = 'awaiting_client_review'
    when 'live' then i.state in ('production_verified', 'done')
  end, false);
$$;

-- Every movement of a request writes one row in portal_project_item_events. That row retires what is no longer true,
-- then starts new work and queues the message, in the same transaction, so nothing can be missed and nothing can happen
-- for a change that rolled back. Retiring old work never depends on the switch or on who the client is.
create or replace function public.client_route_on_item_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_item public.portal_project_items;
  v_new_work boolean := new.action in ('submit', 'record_signal', 'answer', 'request_changes');
  v_kind text;
begin
  -- A question belongs to the moment it was asked. Once the client has answered, or the team moved on, it is cleared.
  if new.from_state = 'clarification_required' and new.to_state <> 'clarification_required' then
    update public.portal_project_items set decision_needed = null where id = new.item_id and decision_needed is not null;
  end if;
  select i.* into v_item from public.portal_project_items i where i.id = new.item_id;
  v_kind := case
    when new.action in ('submit', 'answer', 'request_changes') then 'received'
    -- Only when the portal shows a question. A team note is private, so it is never used as one: see client_route_ask.
    when new.action = 'advance' and new.to_state = 'clarification_required' and public.portal_text(v_item.decision_needed) is not null then 'question'
    when new.action = 'advance' and new.to_state = 'approved_scope' then 'agreed'
    when new.action = 'advance' and new.to_state = 'awaiting_client_review' then 'review'
    when new.action = 'advance' and new.to_state = 'production_verified' then 'live'
  end;
  if new.action <> 'link_task' then
    update public.client_route_messages m set superseded = true where m.item_id = new.item_id and not m.superseded
      and (v_kind is not null or not public.client_route_is_true(m.kind, v_item));
  end if;
  if v_new_work then
    update public.client_route_runs set status = 'replaced', lease = null, lease_until = null, updated_at = now()
      where item_id = new.item_id and status in ('active', 'needs_person');
  elsif new.action = 'advance' and new.from_state in ('proposed', 'clarification_required') then
    -- A person has decided, so this request leaves the list of requests waiting for a person, and no plan is needed.
    update public.client_route_runs set status = 'done', lease = null, lease_until = null, last_problem = null, updated_at = now()
      where item_id = new.item_id and status in ('active', 'needs_person') and step <> 'task';
  end if;

  -- Whose it is comes from the request itself, never from the row that reports the movement.
  if not exists (select 1 from public.client_route_clients c where c.tenant_slug = v_item.tenant_slug) then return null; end if;
  -- While the route is off, requests are still kept, so none is lost, and they are picked up when it is switched on.
  if v_new_work and v_item.kind in ('requirement', 'defect') then
    insert into public.client_route_runs (item_id, round, tenant_slug)
      select new.item_id, coalesce(max(r.round), 0) + 1, v_item.tenant_slug from public.client_route_runs r where r.item_id = new.item_id;
  end if;
  -- No message is stored up to be sent later in a burst: not while it is off, paused, or has no channel yet.
  if v_kind is not null and public.client_route_is_live(v_item.tenant_slug) then
    insert into public.client_route_messages (tenant_slug, item_id, event_id, kind)
      select v_item.tenant_slug, new.item_id, new.id, v_kind from public.client_route_clients c
        where c.tenant_slug = v_item.tenant_slug and c.slack_channel_id is not null and not c.slack_paused;
  end if;
  return null;
end $$;
drop trigger if exists client_route_on_item_event on public.portal_project_item_events;
create trigger client_route_on_item_event after insert on public.portal_project_item_events
  for each row execute function public.client_route_on_item_event();

-- ===== what a person does =====
-- Two questions are the same when only their spaces and capitals differ.
create or replace function public.client_route_same_words(a text, b text)
returns boolean language sql immutable set search_path = '' as $$
  select lower(regexp_replace(public.portal_text(a), '\s+', ' ', 'g')) = lower(regexp_replace(public.portal_text(b), '\s+', ' ', 'g'));
$$;

-- Where a request stands: how many times it has moved, and how many times the client has been asked something. Both only ever
-- go up, so the same answer means nothing has happened in between. Linking its task is our own housekeeping, not a move.
create or replace function public.client_route_seen(p_item_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.portal_project_item_events e where e.item_id = p_item_id and e.action <> 'link_task')
    || '.' || (select count(*) from public.portal_project_item_asks a where a.item_id = p_item_id);
$$;

-- Ask the client a question. The words are written for the client and shown in their portal, then Slack points to them.
-- Only the named client can be asked, and only while the route is on. Asking again what is already being asked changes
-- nothing, so the client is not told twice. Asking what they have already answered is refused, until they next check work.
-- p_seen is where the request stood when the person read it (client_route_brief gives it as 'seen'). If anything has been
-- asked, answered, agreed or moved since, it is refused. So a question sent again late, or by two people at once, never
-- replaces a newer one, never asks what has just been answered, and never undoes an agreement nobody told them about.
create or replace function public.client_route_ask(p_item_id uuid, p_question text, p_seen text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ask uuid;
begin
  if public.portal_text(p_question) is null or char_length(p_question) > 1000 then raise exception 'client_route_bad_input'; end if;
  perform 1 from public.portal_project_items i where i.id = p_item_id for update;
  perform public.client_route_need_live((select i.tenant_slug from public.portal_project_items i where i.id = p_item_id));
  select i.ask_id into v_ask from public.portal_project_items i where i.id = p_item_id;
  if exists (select 1 from public.portal_project_item_asks a where a.id = v_ask and public.client_route_same_words(a.question, p_question)) then return; end if;
  if exists (select 1 from public.portal_project_item_asks a where a.item_id = p_item_id and a.verdict = 'answer' and public.client_route_same_words(a.question, p_question)
      and not exists (select 1 from public.portal_project_item_asks l where l.item_id = p_item_id and l.kind = 'review' and l.number > a.number)) then
    raise exception 'client_route_already_answered';
  end if;
  if public.client_route_seen(p_item_id) is distinct from p_seen then raise exception 'client_route_out_of_date'; end if;
  -- After "please change this" the request is already in this state, so it steps back first and the question is a new one.
  if exists (select 1 from public.portal_project_items i where i.id = p_item_id and i.state = 'clarification_required') then
    perform public.portal_team_advance_project_item(p_item_id, 'proposed');
  end if;
  update public.portal_project_items set decision_needed = public.portal_text(p_question) where id = p_item_id;
  perform public.portal_team_advance_project_item(p_item_id, 'clarification_required');
end $$;

-- Agree to the work, in words a person has approved for the client. It names the exact plan that person read: if the
-- client has written since, someone else has decided, or the route is no longer on for this client, it is refused.
create or replace function public.client_route_agree(p_run_id uuid, p_words text, p_approved_by text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_item uuid; v public.client_route_runs;
begin
  if public.portal_text(p_words) is null or char_length(p_words) > 2000 or public.portal_text(p_approved_by) is null or char_length(p_approved_by) > 120 then
    raise exception 'client_route_bad_input';
  end if;
  select r.item_id into v_item from public.client_route_runs r where r.id = p_run_id;
  perform 1 from public.portal_project_items i where i.id = v_item for update;
  select r.* into v from public.client_route_runs r where r.id = p_run_id for update;
  if not found or v.status <> 'needs_person' or v.step <> 'decide' or not public.client_route_undecided(v_item) then raise exception 'client_route_out_of_date'; end if;
  perform public.client_route_need_live(v.tenant_slug);
  update public.portal_project_items set plain_summary = public.portal_text(p_words), summary_is_ai_proposal = false where id = v_item;
  perform public.portal_team_advance_project_item(v_item, 'approved_scope', 'Agreed by ' || public.portal_text(p_approved_by) || ', tracking ' || p_run_id::text);
end $$;

-- ===== work =====
-- Everything the client has said since the request was made, oldest first, each beside what they were asked and 'shown', our own
-- words about the work that were on their screen at the time (after an agreement: the words that were agreed; before one, just
-- their own request). "Make that lighter" means nothing without them. Accepting without a word counts too. A reply from before questions were kept is in the event log alone. It is included as kind 'earlier', which says so.
create or replace function public.client_route_exchange(p_item_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', s.kind, 'question', s.question, 'shown', s.shown, 'verdict', s.verdict, 'answer', s.answer) order by s.at, s.number), '[]'::jsonb)
    from (select a.kind, a.question, a.shown, a.verdict, a.answer, a.closed_at as at, a.number
        from public.portal_project_item_asks a where a.item_id = p_item_id and a.verdict is not null
      union all
      -- A kept reply and its event are saved together, so they carry the same moment.
      select 'earlier', null, null, e.action, public.portal_text(e.note), e.created_at, 0 from public.portal_project_item_events e
        where e.item_id = p_item_id and e.actor_kind = 'owner' and e.action in ('accept', 'request_changes', 'answer') and (e.action = 'accept' or public.portal_text(e.note) is not null)
          and not exists (select 1 from public.portal_project_item_asks a where a.item_id = e.item_id and a.verdict = e.action and a.closed_at = e.created_at)) s;
$$;

-- What a person reads before client_route_agree or client_route_ask: the request, everything said since, our words on the
-- client's screen now, and the plan.
create or replace function public.client_route_brief(p_run_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('runId', r.id, 'itemId', i.id, 'seen', public.client_route_seen(i.id), 'step', r.step, 'status', r.status, 'problem', r.last_problem, 'title', i.title,
      'request', i.client_text, 'exchange', public.client_route_exchange(i.id), 'shownNow', i.plain_summary, 'plan', r.plan)
    from public.client_route_runs r join public.portal_project_items i on i.id = r.item_id where r.id = p_run_id;
$$;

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
  return (select jsonb_build_object('id', v.id, 'lease', v_lease, 'step', v.step, 'attempts', v.attempts + 1,
      'tenantSlug', v.tenant_slug, 'context', v.context, 'planRequestedAt', case when v.plan_asked_at > now() - interval '1 day' then v.plan_requested_at end,
      'exchange', public.client_route_exchange(v.item_id),
      'item', to_jsonb(i) - 'evidence', 'businessName', c.business_name)
    from public.portal_project_items i, public.client_route_clients c where i.id = v.item_id and c.tenant_slug = v.tenant_slug);
end $$;

-- Save the outcome of one step. False when it is no longer ours to save: the caller must drop its result.
create or replace function public.client_route_save_run(p_id uuid, p_lease uuid, p_step text, p_status text,
  p_wait_seconds integer, p_context jsonb, p_plan jsonb, p_problem text, p_failed boolean default false)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v public.client_route_runs;
begin
  -- The request is always locked before its run, the same order as the client's own answer, so the two never deadlock.
  perform 1 from public.portal_project_items i where i.id = (select r.item_id from public.client_route_runs r where r.id = p_id) for update;
  select r.* into v from public.client_route_runs r where r.id = p_id for update;
  if not found or p_lease is null or v.lease is distinct from p_lease or v.lease_until < clock_timestamp() or v.status <> 'active' then return false; end if; -- the time now, after any wait
  -- Switched off while the step was running: keep nothing, and do this step again once it is back on.
  if not public.client_route_is_live(v.tenant_slug) then
    update public.client_route_runs set lease = null, lease_until = null, attempts = greatest(0, attempts - 1), updated_at = now() where id = p_id;
    return false;
  end if;
  -- If a person has already decided this request, no plan is needed and nobody needs to look at it again. Its task is kept.
  if p_step <> 'task' and not public.client_route_undecided(v.item_id) then p_status := 'done'; end if;
  -- Steps only move forward.
  if array_position(array['task','context','plan','await_plan','decide'], p_step)
     < array_position(array['task','context','plan','await_plan','decide'], v.step) then
    raise exception 'client_route_backwards';
  end if;
  update public.client_route_runs set step = p_step, status = p_status, lease = null, lease_until = null,
    attempts = case when p_failed then attempts else 0 end, -- only real failures use up tries
    alerted_at = null, alert_until = null,
    next_attempt_at = now() + make_interval(secs => greatest(0, p_wait_seconds)),
    context = coalesce(p_context, context), plan = coalesce(p_plan, plan),
    last_problem = left(p_problem, 300), updated_at = now() where id = p_id;
  return true;
end $$;

-- Reserve one plan from the daily allowance immediately BEFORE Pi is asked. Repeating it for the same run costs nothing
-- while its last turn is less than a day old. After that it needs room again, so an old reservation never slips past the limit.
-- The limit is read every time, as it is now: if it has been lowered, only the first ones to get a place keep it, and zero
-- stops them all.
-- The locks come first and the questions last, so an answer from before a wait is never used.
-- 'ok', 'limit', or 'stopped' when the route was switched off, the work was taken over, or the request has been decided:
-- then Pi must not be asked.
create or replace function public.client_route_reserve_plan(p_id uuid, p_lease uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.client_route_runs; v_tenant text; v_has boolean;
begin
  select r.tenant_slug into v_tenant from public.client_route_runs r where r.id = p_id;
  perform pg_advisory_xact_lock(hashtext('client_route_plan:' || v_tenant));
  select r.* into v from public.client_route_runs r where r.id = p_id for update;
  if not found or p_lease is null or v.lease is distinct from p_lease or v.lease_until < clock_timestamp() or v.status <> 'active' or not public.client_route_is_live(v.tenant_slug)
    or not public.client_route_undecided(v.item_id) then return 'stopped'; end if;
  v_has := coalesce(v.plan_asked_at > now() - interval '1 day', false);
  if (select count(*) from public.client_route_runs r where r.tenant_slug = v.tenant_slug and r.id <> v.id and r.plan_asked_at > now() - interval '1 day'
        and (not v_has or (r.plan_requested_at, r.id) < (v.plan_requested_at, v.id)))
     >= (select k.max_plans_per_day from public.client_route_control k) then return 'limit'; end if;
  update public.client_route_runs set plan_requested_at = case when v_has then plan_requested_at else now() end, plan_asked_at = now() where id = p_id;
  return 'ok';
end $$;

-- ===== messages =====
-- Is this message still true and still news? The one rule, used when it is picked up and again just before it is posted.
create or replace function public.client_route_still_true(m public.client_route_messages)
returns boolean language sql stable security definer set search_path = '' as $$
  select not m.superseded and m.created_at > now() - interval '3 days' and exists (
    select 1 from public.portal_project_items i where i.id = m.item_id and public.client_route_is_true(m.kind, i));
$$;

-- Is there room in today's allowance for this message? One that may already be in the channel counts against the others.
create or replace function public.client_route_has_room(m public.client_route_messages)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.client_route_messages o where o.tenant_slug = m.tenant_slug and o.id <> m.id
      and (o.status in ('sending', 'unsure') or (o.status = 'sent' and o.sent_at > now() - interval '1 day')
        or (o.status = 'needs_person' and o.went <> 'no' and o.next_attempt_at > now() - interval '1 day')))
    < (select k.max_messages_per_day from public.client_route_control k);
$$;

create or replace function public.client_route_claim_message(p_lease_seconds integer default 120)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.client_route_messages; c public.client_route_clients; v_lease uuid := gen_random_uuid(); v_true boolean;
begin
  for v in
    select m.* from public.client_route_messages m join public.client_route_clients x on x.tenant_slug = m.tenant_slug
      where m.status in ('pending', 'sending', 'unsure') and m.next_attempt_at <= now()
        and (m.lease_until is null or m.lease_until < now()) and public.client_route_is_live(m.tenant_slug)
        and x.slack_channel_id is not null and not x.slack_paused
        -- News about one request goes out in the order it happened.
        and not exists (select 1 from public.client_route_messages e where e.item_id = m.item_id and e.seq < m.seq
          and e.status in ('pending', 'sending', 'unsure'))
      order by m.next_attempt_at, m.seq limit 20 for update of m skip locked
  loop
    -- One claim at a time per client, so the daily limit is counted correctly.
    if not pg_try_advisory_xact_lock(hashtext('client_route_msg:' || v.tenant_slug)) then continue; end if;
    select x.* into c from public.client_route_clients x where x.tenant_slug = v.tenant_slug;
    v_true := public.client_route_still_true(v);
    -- Never cancel or hold back one that may already have been posted: it must be looked up first.
    if v.status = 'pending' and not v_true then
      update public.client_route_messages set status = 'cancelled', last_problem = 'no longer needed' where id = v.id;
      continue;
    elsif v.status = 'pending' and not public.client_route_has_room(v) then
      update public.client_route_messages set next_attempt_at = now() + interval '1 hour', last_problem = 'daily limit reached' where id = v.id;
      continue;
    end if;
    update public.client_route_messages set status = 'sending', lease = v_lease, attempts = attempts + 1,
      sent_team_id = coalesce(sent_team_id, c.slack_team_id), sent_channel_id = coalesce(sent_channel_id, c.slack_channel_id),
      lease_until = now() + make_interval(secs => greatest(30, least(p_lease_seconds, 600))) where id = v.id;
    return (select jsonb_build_object('id', v.id, 'lease', v_lease, 'kind', v.kind, 'attempts', v.attempts + 1,
        'teamId', coalesce(v.sent_team_id, c.slack_team_id), 'channelId', coalesce(v.sent_channel_id, c.slack_channel_id), 'checkFirst', v.status <> 'pending',
        'since', v.created_at, 'old', not v_true, 'moved', (c.slack_team_id, c.slack_channel_id) is distinct from (coalesce(v.sent_team_id, c.slack_team_id), coalesce(v.sent_channel_id, c.slack_channel_id)),
        'projectSlug', p.slug, 'addedAt', i.created_at,
        -- Only the client's own portal request may be called "the request you sent", with its date.
        'sentByClient', i.source = 'portal' and i.author_kind = 'client_human')
      from public.portal_project_items i join public.portal_projects p on p.id = i.project_id where i.id = v.item_id);
  end loop;
  return null;
end $$;

-- A late result is still taken while nobody else has picked the message up: it is the truth about what Slack was given.
create or replace function public.client_route_save_message(p_id uuid, p_lease uuid, p_status text, p_ts text, p_wait_seconds integer, p_problem text,
  p_went text default 'no', p_untried boolean default false)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('sent', 'pending', 'unsure', 'needs_person', 'cancelled') then raise exception 'client_route_bad_input'; end if;
  update public.client_route_messages set status = p_status, slack_ts = p_ts, lease = null, lease_until = null, alerted_at = null, alert_until = null,
    went = p_went, attempts = case when p_untried then greatest(0, attempts - 1) else attempts end,
    -- Not posted for certain: forget where, so a corrected workspace or channel is used next time.
    sent_team_id = case when p_status in ('pending', 'cancelled') then null else sent_team_id end,
    sent_channel_id = case when p_status in ('pending', 'cancelled') then null else sent_channel_id end,
    sent_at = case when p_status = 'sent' then now() end,
    next_attempt_at = now() + make_interval(secs => greatest(0, p_wait_seconds)), last_problem = left(p_problem, 300)
    where id = p_id and lease = p_lease and status = 'sending';
  return found;
end $$;

-- The last question before anything leaves this system: is this still ours to do, is the route still on for this client,
-- is it still true, and is there still room? Asked immediately before every task, Synthex and Slack call. (Pi: reserve_plan.)
-- 'look' is for reading the channel to see whether a lost post is there: that is right even when the words are no longer true.
create or replace function public.client_route_may_act(p_what text, p_id uuid, p_lease uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_what = 'run' then
    return exists (select 1 from public.client_route_runs r where r.id = p_id and r.lease = p_lease and r.lease_until > now()
      and r.status = 'active' and public.client_route_is_live(r.tenant_slug) and (r.step = 'task' or public.client_route_undecided(r.item_id)));
  elsif p_what = 'look' then
    return exists (select 1 from public.client_route_messages m join public.client_route_clients c on c.tenant_slug = m.tenant_slug
      where m.id = p_id and m.lease = p_lease and m.lease_until > now() and m.status = 'sending' and public.client_route_is_live(m.tenant_slug) and not c.slack_paused);
  elsif p_what = 'message' then
    return exists (select 1 from public.client_route_messages m join public.client_route_clients c on c.tenant_slug = m.tenant_slug
      where m.id = p_id and m.lease = p_lease and m.lease_until > now() and m.status = 'sending' and public.client_route_is_live(m.tenant_slug)
        and not c.slack_paused and c.slack_channel_id = m.sent_channel_id and c.slack_team_id = m.sent_team_id and public.client_route_still_true(m) and public.client_route_has_room(m));
  end if;
  raise exception 'client_route_bad_input';
end $$;

-- ===== telling a person =====
-- Take what has stopped, needs a person, and has not been told yet. Taken for ten minutes, so two jobs never both send
-- it, and it comes back if the email fails. 'again': it was taken before and never marked, so that email may have arrived,
-- and this one says so. Names and reasons only, no client words.
create or replace function public.client_route_tells_staff(p_tenant text)
returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.client_route_control k where k.staff_alerts and k.test_tenant = p_tenant);
$$;
create or replace function public.client_route_claim_alerts()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_until timestamptz := clock_timestamp() + interval '10 minutes'; v_runs jsonb; v_messages jsonb;
begin
  with due as (select r.id, r.alert_until is not null as again from public.client_route_runs r where r.status = 'needs_person' and r.alerted_at is null
      and (r.alert_until is null or r.alert_until < now()) and public.client_route_tells_staff(r.tenant_slug) order by r.created_at limit 25 for update skip locked),
    taken as (update public.client_route_runs r set alert_until = v_until from due where r.id = due.id returning r.*, due.again)
  select jsonb_agg(jsonb_build_object('source', 'run', 'id', t.id, 'until', t.alert_until, 'again', t.again, 'who', c.business_name,
      'why', 'A request needs you: ' || coalesce(t.last_problem, 'unknown')) order by t.created_at)
    into v_runs from taken t join public.client_route_clients c on c.tenant_slug = t.tenant_slug;
  with due as (select m.id, m.alert_until is not null as again from public.client_route_messages m where m.status = 'needs_person' and m.alerted_at is null
      and (m.alert_until is null or m.alert_until < now()) and public.client_route_tells_staff(m.tenant_slug) order by m.created_at limit 25 for update skip locked),
    taken as (update public.client_route_messages m set alert_until = v_until from due where m.id = due.id returning m.*, due.again)
  select jsonb_agg(jsonb_build_object('source', 'message', 'id', t.id, 'until', t.alert_until, 'again', t.again, 'who', c.business_name,
      'why', case t.went when 'unsure' then 'A Slack message may or may not have gone out. Please look in their channel: '
        when 'elsewhere' then 'A Slack message was posted in the WRONG channel. Please find it and delete it: ' else 'A Slack message did not go out: ' end
        || coalesce(t.last_problem, 'unknown')) order by t.created_at)
    into v_messages from taken t join public.client_route_clients c on c.tenant_slug = t.tenant_slug;
  return coalesce(v_runs, '[]'::jsonb) || coalesce(v_messages, '[]'::jsonb);
end $$;
-- Which of those may still be told, asked immediately before the email leaves: the switch may have been turned off, the
-- client changed, or the work moved on since they were taken.
create or replace function public.client_route_alerts_due(p_told jsonb)
returns jsonb language sql volatile security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('source', t.source, 'id', t.id, 'until', t.until)), '[]'::jsonb)
    from jsonb_to_recordset(p_told) as t(source text, id uuid, until timestamptz)
    where t.until > clock_timestamp() and (
      (t.source = 'run' and exists (select 1 from public.client_route_runs r where r.id = t.id and r.status = 'needs_person'
        and r.alerted_at is null and r.alert_until = t.until and public.client_route_tells_staff(r.tenant_slug)))
      or (t.source = 'message' and exists (select 1 from public.client_route_messages m where m.id = t.id and m.status = 'needs_person'
        and m.alerted_at is null and m.alert_until = t.until and public.client_route_tells_staff(m.tenant_slug))));
$$;
-- Marks exactly what that email said. Each row is matched on the moment it was taken, in the update itself, so anything
-- that changed while the email was being sent is told again. It never waits for a row someone else is changing, so it can
-- never hold up a client's reply. It answers how many it had to leave, so they are tried again. One left for good is told
-- again, and that email says it may be a repeat.
create or replace function public.client_route_alerts_sent(p_told jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  with told as (select r.id from public.client_route_runs r join jsonb_to_recordset(p_told) as t(source text, id uuid, until timestamptz)
      on t.source = 'run' and r.id = t.id and r.alert_until = t.until for update of r skip locked)
    update public.client_route_runs r set alerted_at = now() from told where r.id = told.id;
  with told as (select m.id from public.client_route_messages m join jsonb_to_recordset(p_told) as t(source text, id uuid, until timestamptz)
      on t.source = 'message' and m.id = t.id and m.alert_until = t.until for update of m skip locked)
    update public.client_route_messages m set alerted_at = now() from told where m.id = told.id;
  return (select count(*) from jsonb_to_recordset(p_told) as t(source text, id uuid, until timestamptz) where
    exists (select 1 from public.client_route_runs r where t.source = 'run' and r.id = t.id and r.alert_until = t.until and r.alerted_at is null)
    or exists (select 1 from public.client_route_messages m where t.source = 'message' and m.id = t.id and m.alert_until = t.until and m.alerted_at is null));
end $$;

-- Every function here is for the server only.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'client\_route\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
