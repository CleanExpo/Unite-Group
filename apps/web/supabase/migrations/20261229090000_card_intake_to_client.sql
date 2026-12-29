-- FOUNDER-GATED: NOT applied to production. Apply only with the founder's yes.
-- Proven on throwaway local Postgres only: scripts/verify-card-intake-client-sql.sh and scripts/card-journey (UNI-2996 G6).
--
-- public.card_intake_to_client(p_order_id) turns a paid buyer's stored intake into
--   1. a client in public.contacts, the table the founder screens read. Matched on (founder_id, lower(btrim(email))), so a buyer who is
--      already a lead is upgraded, never duplicated;
--   2. a DRAFT card: a card_owners row and a card_profiles row with published_at NULL. Nothing here publishes it.
-- Apply after 20261025090000 (card_profiles), 20261025100000 (card_orders), 20261030120000 (intake payload) and
--   20261102130000 (staff cards). public.contacts must be a base table: 20260630000000_crm_unify_contacts_view.sql would make it a
--   view, which a foreign key cannot reference and whose status check has no 'client', so this file refuses to apply over it once there are orders.
-- Typed emails never reach somebody else's record. When Stripe's checkout email equals the intake email, a contact already holding it is
--   linked to the order. When it does not, or Stripe gave none, a contact already holding it is neither changed nor linked: the draft is
--   built and card_orders.contact_id stays NULL for the founder to resolve. A buyer nobody holds yet always becomes a new client, marked
--   metadata.card_email_unconfirmed when the two emails differed, so an ordinary buyer needs no manual step.
-- Test payments (livemode false) go through the same path so a test buyer proves it, but never look like a sale: a new contact gets
--   source 'card_order_test' and metadata.card_test, and an existing contact is linked and otherwise left exactly as it was. When the
--   same person later pays for real, a 'card_order_test' contact becomes an ordinary 'card_order' client and takes the real details, keeping any field
--   corrected by hand in between (metadata.card_provisional remembers what the test wrote). Unconfirmed clients are settled the same way.
-- Status: a new buyer is 'client'; an existing lead or prospect becomes 'client'; client, churned and archived are left alone. Matching
--   emails show the buyer typed the same address twice, not that they own it, so nothing else on an existing contact is changed, blanks
--   included. What the buyer typed is on the order and the draft card.
-- Staff-card payments (tier extra_business) have no intake and no owner card: refused.
-- Slugs: never a reserved address (admin, api, studio, sample) and never the staff-card shape (s- and 16 hex), either of which would
--   leave the card unreadable at /c/<slug>.
-- Owner: a buyer has no login, so the draft is owned by the order's founder until it is handed over.
-- Idempotent: the order carries contact_id and card_slug once built; a repeat call returns them and writes nothing. One transaction, so a
--   failure part-way leaves nothing behind and /api/cron/card-builds tries again.
-- Server-side only: execute is granted to service_role alone. Nothing here sends a message.
-- Re-appliable. Rollback: drop function public.card_intake_to_client(uuid), public.card_phone_from_details(text),
--   public.card_slug_from_name(text), public.contact_status_counts(); then drop the
--   card_orders columns contact_id, card_slug, card_build_alerted_at, card_build_attempted_at. Contacts and drafts already created are ordinary rows.

do $$
declare t text;
begin
  foreach t in array array['contacts', 'card_owners', 'card_profiles', 'card_orders', 'card_order_intakes', 'card_staff_cards'] loop
    if to_regclass('public.' || t) is null then
      raise exception 'card_intake_to_client: public.% is missing. Apply the card migrations up to 20261102130000 first, and check public.contacts exists.', t;
    end if;
  end loop;
end $$;
do $$
begin
  -- 20260630000000_crm_unify_contacts_view.sql (in the repo, never applied to production) turns public.contacts into a view over
  -- crm_contacts: a foreign key cannot reference a view, and crm_contacts' status check has no 'client'. A database holding orders
  -- is refused. A database built from empty (the CI replay) has none, so the history still replays; the function then fails on
  -- crm_contacts' status check if it is ever called there, and writes nothing.
  if (select c.relkind from pg_class c where c.oid = 'public.contacts'::regclass) <> 'r' then
    if not exists (select 1 from public.card_orders) then
      raise notice 'card_intake_to_client: public.contacts is a view and there are no orders. Installing without the contacts foreign key.';
      return;
    end if;
    raise exception 'card_intake_to_client: public.contacts is not a base table (20260630000000_crm_unify_contacts_view.sql makes it a view). This migration writes status client and references contacts(id); reconcile it with the unify migration first.';
  end if;
end $$;

alter table public.card_orders
  add column if not exists contact_id uuid,
  add column if not exists card_slug text references public.card_owners(card_slug) on delete set null,
  -- set once, when the founder has been told that automatic retries are not getting this order built
  add column if not exists card_build_alerted_at timestamptz,
  -- the last automatic retry, so orders that keep failing cannot crowd out newer ones
  add column if not exists card_build_attempted_at timestamptz;
do $$
begin
  if (select c.relkind from pg_class c where c.oid = 'public.contacts'::regclass) = 'r'
     and not exists (select 1 from pg_constraint where conname = 'card_orders_contact_id_fkey' and conrelid = 'public.card_orders'::regclass) then
    alter table public.card_orders add constraint card_orders_contact_id_fkey
      foreign key (contact_id) references public.contacts(id) on delete set null;
  end if;
end $$;
create index if not exists card_orders_contact_idx on public.card_orders (contact_id);
-- a draft card belongs to one order: the database refuses a second order naming it
create unique index if not exists card_orders_card_slug_key on public.card_orders (card_slug) where card_slug is not null;
-- service_role could only select and insert card_orders (B5); it now also records what it built, in these columns only
grant update (contact_id, card_slug, card_build_alerted_at, card_build_attempted_at) on table public.card_orders to service_role;

-- ASCII-only card slug from a name: accents folded, everything else to single hyphens, at most 50 characters
-- (the card_owners rule is ^[a-z0-9-]{1,64}$ and a collision suffix needs room), 'card' when nothing is left.
create or replace function public.card_slug_from_name(p_name text) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v text := coalesce(p_name, '');
begin
  v := replace(replace(replace(replace(replace(replace(v, 'ß', 'ss'), 'æ', 'ae'), 'Æ', 'ae'), 'œ', 'oe'), 'Œ', 'oe'), 'ẞ', 'ss');
  v := translate(v,
    'ÀÁÂÃÄÅĀÇÈÉÊËĒÌÍÎÏĪÑÒÓÔÕÖØŌÙÚÛÜŪÝŸŠŽàáâãäåāçèéêëēìíîïīñòóôõöøōùúûüūýÿšž',
    'AAAAAAACEEEEEIIIIINOOOOOOOUUUUUYYSZaaaaaaaceeeeeiiiiinoooooooouuuuuyysz');
  v := regexp_replace(lower(v), '[^a-z0-9]+', '-', 'g');
  v := btrim(left(btrim(v, '-'), 50), '-');
  if v = '' then v := 'card'; end if;
  return v;
end $$;
revoke all on function public.card_slug_from_name(text) from public, anon, authenticated;
grant execute on function public.card_slug_from_name(text) to service_role;

-- The phone in a buyer's free-text contact details, or null. A blank is seen and filled in; a wrong number is not, so nothing is
-- guessed. The text is cut at line ends, commas, semicolons, slashes and bars. A piece counts only when, once emails and a short list
-- of ordinary phone words are taken out, nothing is left but one Australian number: +61 or 0 then nine digits, or 1300/1800 then six.
-- Any other word (fax, licence, a name, a country) or a second number leaves it out. The piece after a label standing alone is left out
-- too. 0 and two more digits written as a group (021 123 4567) is how New Zealand mobiles look, not Australian numbers; and where the
-- text names a country whose local numbers look like ours, only +61, 1300 and 1800 count.
-- Always written the same way, at most 16 characters: production's contacts.phone holds 20.
create or replace function public.card_phone_from_details(p_details text) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_piece text;
  v_left text;
  v_digits text;
  v_parts text[];
  v_abroad boolean := coalesce(p_details, '') ~* '\m(nz|new zealand|aotearoa|france|french|overseas)\M';
  v_skip boolean;
  v_skip_next boolean := false;
begin
  for v_piece in select t.piece from regexp_split_to_table(coalesce(p_details, ''), '[\n\r,;/|]+') with ordinality as t(piece, n) order by t.n loop
    continue when btrim(v_piece, E' \t') = '';
    v_skip := v_skip_next;
    v_left := regexp_replace(v_piece, '[^[:space:]]+@[^[:space:]]+', ' ', 'g');
    v_left := regexp_replace(v_left, '\m(phone|ph|telephone|tel|mobile|mob|cell|office|work|direct|call|text|sms|me|on|at|any|time|my|number|no|p|m|t)\M', ' ', 'gi');
    -- a label with no whole number of its own ("Fax 1:", "Licence") speaks for the next piece
    v_skip_next := v_left ~ '[[:alpha:]]' and length(regexp_replace(v_piece, '[^0-9]', '', 'g')) < 6
      and (v_piece ~ ':[[:space:]]*$' or v_piece ~* '\m(fax|facsimile|f\M|licen[cs]e|lic\M|qbcc|abn|acn|a\.b\.n|a\.c\.n|ref\M|reference|invoice|account|acct|bsb|member|policy)');
    continue when v_skip or v_left ~ '[^0-9+(): \t.-]' or v_left ~ '^[^0-9]*0[23478][0-9][^0-9]';
    v_digits := regexp_replace(v_left, '[^0-9+]', '', 'g');
    v_parts := regexp_match(v_digits, '^(\+610?|0)([23478])([0-9]{4})([0-9]{4})$');
    if v_parts is not null and not (v_abroad and v_parts[1] = '0') then
      if v_parts[2] = '4' then  -- a mobile: 0491 570 006
        return case when v_parts[1] = '0' then '0' else '+61 ' end || '4' || left(v_parts[3], 2) || ' ' || right(v_parts[3], 2) || left(v_parts[4], 1) || ' ' || right(v_parts[4], 3);
      end if;
      return case when v_parts[1] = '0' then '0' else '+61 ' end || v_parts[2] || ' ' || v_parts[3] || ' ' || v_parts[4];
    end if;
    v_parts := regexp_match(v_digits, '^(1[38]00)([0-9]{3})([0-9]{3})$');
    if v_parts is not null then
      return array_to_string(v_parts, ' ');
    end if;
  end loop;
  return null;
end $$;
revoke all on function public.card_phone_from_details(text) from public, anon, authenticated;
grant execute on function public.card_phone_from_details(text) to service_role;

-- The founder's leads, prospects and clients, counted in one statement so nobody is seen in two statuses. Test payments are left out.
-- Runs as the caller: row level security applies as well as the founder check.
create or replace function public.contact_status_counts() returns table (lead bigint, prospect bigint, client bigint)
language sql stable set search_path = public, pg_temp as $$
  select count(*) filter (where c.status = 'lead'), count(*) filter (where c.status = 'prospect'), count(*) filter (where c.status = 'client')
  from public.contacts c where c.founder_id = auth.uid() and c.source is distinct from 'card_order_test'
$$;
revoke all on function public.contact_status_counts() from public, anon;
grant execute on function public.contact_status_counts() to authenticated;

create or replace function public.card_intake_to_client(p_order_id uuid)
returns table (contact_id uuid, card_slug text, created boolean)
language plpgsql set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_order public.card_orders%rowtype;
  v_intake public.card_order_intakes%rowtype;
  v_contact uuid;
  v_verified boolean;
  v_was jsonb;  -- what an earlier test or unconfirmed order wrote on this contact, when it still carries that mark
  v_base text;
  v_slug text;
  v_n int := 1;
  v_parts text[];
  v_first text;
  v_last text;
  v_phone text;
begin
  select * into v_order from public.card_orders o where o.id = p_order_id;
  if not found then
    raise exception 'card order % not found', p_order_id using errcode = 'P0002';
  end if;

  if v_order.tier not in ('ready', 'custom') then
    raise exception 'card order % is a % order, which has no card of its own', p_order_id, v_order.tier using errcode = '22023';
  end if;

  -- one founder's builds run one at a time: two racing calls cannot both pick the same slug or both insert a contact
  perform pg_advisory_xact_lock(hashtextextended('card_intake_to_client:' || v_order.founder_id::text, 0));
  select * into v_order from public.card_orders o where o.id = p_order_id;  -- re-read: a racing call may have finished

  if v_order.card_slug is not null then
    return query select v_order.contact_id, v_order.card_slug, false;
    return;
  end if;

  select * into v_intake from public.card_order_intakes i where i.order_id = p_order_id;
  if not found then
    raise exception 'card order % has no intake yet', p_order_id using errcode = 'P0002';
  end if;

  -- same split as the CRM's splitName: first word, then the rest (null for a single word)
  v_parts := regexp_split_to_array(btrim(v_intake.name), '\s+');
  v_first := v_parts[1];
  v_last := nullif(array_to_string(v_parts[2:array_length(v_parts, 1)], ' '), '');

  v_base := public.card_slug_from_name(v_intake.name);
  v_slug := v_base;
  while v_slug in ('admin', 'api', 'studio', 'sample') or v_slug ~ '^s-[0-9a-f]{16}$'
        or exists (select 1 from public.card_owners w where w.card_slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  v_phone := public.card_phone_from_details(v_intake.contact_details);

  -- The intake email is typed by whoever holds the order link, so on its own it could name someone else's contact.
  v_verified := v_order.customer_email is not null and lower(btrim(v_order.customer_email)) = lower(btrim(v_intake.email));
  select c.id, c.metadata->'card_provisional' into v_contact, v_was from public.contacts c
    where c.founder_id = v_order.founder_id and lower(btrim(c.email)) = lower(btrim(v_intake.email))  -- contacts.email is free TEXT
    order by c.created_at, c.id
    limit 1
    for update;  -- waits for an edit in progress, then checks the email again: a corrected address is no longer this buyer

  if v_contact is not null and not v_verified then
    v_contact := null;  -- never changed, never linked: the founder resolves it
  elsif v_contact is not null and not v_order.livemode then
    null;  -- a test payment links to a contact that already exists and changes nothing on it
  elsif v_contact is not null then
    -- a lead or prospect becomes a client; client, churned and archived keep that status. Where a test or unconfirmed order
    -- made the contact, the confirmed details replace the ones it wrote, except any field somebody has corrected since.
    update public.contacts c set
      first_name = case when v_was is not null and c.first_name is not distinct from v_was->>'first_name' then v_first else c.first_name end,
      last_name = case when v_was is not null and c.last_name is not distinct from v_was->>'last_name' then v_last else c.last_name end,
      company = case when v_was is not null and c.company is not distinct from v_was->>'company' then v_intake.business else c.company end,
      phone = case when v_was is not null and c.phone is not distinct from v_was->>'phone' then v_phone else c.phone end,
      status = case when c.status in ('lead', 'prospect') then 'client' else c.status end,
      source = case when c.source = 'card_order_test' then 'card_order' else c.source end,
      metadata = (coalesce(c.metadata, '{}'::jsonb) - 'card_test' - 'card_email_unconfirmed' - 'card_provisional')
        || jsonb_build_object('card_order_reference', v_order.reference, 'card_order_id', v_order.id, 'card_slug', v_slug)
        || case when v_was is not null then jsonb_build_object('card_tier', v_order.tier, 'where_met', v_intake.where_met) else '{}'::jsonb end,
      updated_at = now()
    where c.id = v_contact;
  else
    insert into public.contacts as c (founder_id, first_name, last_name, email, phone, company, source, status, metadata)
    values (
      v_order.founder_id, v_first, v_last, btrim(v_intake.email), v_phone, v_intake.business,
      case when v_order.livemode then 'card_order' else 'card_order_test' end, 'client',
      jsonb_build_object('card_order_reference', v_order.reference, 'card_order_id', v_order.id, 'card_slug', v_slug,
                         'card_tier', v_order.tier, 'where_met', v_intake.where_met)
        || case when v_order.livemode then '{}'::jsonb else jsonb_build_object('card_test', true) end
        || case when v_verified then '{}'::jsonb else jsonb_build_object('card_email_unconfirmed', true) end
        || case when v_verified and v_order.livemode then '{}'::jsonb else jsonb_build_object('card_provisional',
             jsonb_build_object('first_name', v_first, 'last_name', v_last, 'company', v_intake.business, 'phone', v_phone)) end
    ) returning c.id into v_contact;
  end if;

  insert into public.card_owners (card_slug, founder_id) values (v_slug, v_order.founder_id);
  -- a draft: published_at stays NULL. display_name is capped at the profile's 80 characters (the intake allows 120).
  insert into public.card_profiles (card_slug, display_name, business_name, email, phone, published_at)
    values (v_slug, btrim(left(btrim(v_intake.name), 80)), v_intake.business, btrim(v_intake.email), v_phone, null);

  update public.card_orders o set contact_id = v_contact, card_slug = v_slug where o.id = v_order.id;
  return query select v_contact, v_slug, true;
end $$;
revoke all on function public.card_intake_to_client(uuid) from public, anon, authenticated;
grant execute on function public.card_intake_to_client(uuid) to service_role;
