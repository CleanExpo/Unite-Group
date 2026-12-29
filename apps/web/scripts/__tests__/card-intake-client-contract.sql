-- Contract for card_intake_to_client (G6). Runs after every migration, ON_ERROR_STOP; any failed assert stops it
-- before the final G6_CONTRACT_PASS line. Fixtures are invented (example.invalid), never real people.
\set A '''00000000-0000-0000-0000-00000000000a'''
\set B '''00000000-0000-0000-0000-00000000000b'''

-- fixtures, written as the superuser
insert into card_owners (card_slug, founder_id) values ('phill-mcgurk', :A);   -- the seeded owner row (slug already taken)
-- public.contacts, the table the founder screens read, with production's status check (lead/prospect/client/churned/archived)
insert into contacts (founder_id, first_name, last_name, company, email, status, source)
  values (:A, 'Existing', 'Person', 'Kept Co', 'lead@example.invalid', 'lead', 'website_form'),
         (:A, 'Churned', 'Person', null, 'dnc@example.invalid', 'churned', 'website_form'),
         (:A, null, null, null, 'live@example.invalid', 'lead', 'website_form'),
         (:A, 'Already', 'Client', null, 'nurt@example.invalid', 'client', 'website_form'),
         (:A, null, null, null, 'pros@example.invalid', 'prospect', 'website_form'),
         (:A, null, null, null, 'arch@example.invalid', 'archived', 'website_form'),
         (:A, 'Victim', 'Lead', null, 'victim@example.invalid', 'lead', 'website_form'),
         (:A, 'Padded', 'Lead', null, '  Padded@example.invalid ', 'lead', 'website_form');   -- contacts.email is free TEXT
create temp table crm_before as select count(*) n from crm_contacts;
grant select on crm_before to service_role;

create temp table fx (ref text, founder uuid, nm text, biz text, mail text, met text);
insert into fx values
  ('ref_1', :A, 'Sample Client',  'Sample Plumbing Co', 'sample@example.invalid', 'Expo stand'),
  ('ref_2', :A, 'Sample Client',  null,                 'other@example.invalid',  null),
  ('ref_3', :A, 'Phill McGurk',   null,                 'pm@example.invalid',     null),
  ('ref_4', :A, 'Zoë  Müller-Çelik', 'Ünïcode Pty',     'zoe@example.invalid',    null),
  ('ref_5', :B, 'Tenant B Person','B Trading',          'b@example.invalid',      'Market'),
  ('ref_6', :A, '!!!',            null,                 'bang@example.invalid',   null),
  ('ref_7', :A, 'Sample Client',  'Sample Plumbing Co', 'SAMPLE@Example.invalid', null),   -- same buyer, second order, other case
  ('ref_8', :A, 'Old Lead',       'Lead Co',            'lead@example.invalid',   null),
  ('ref_9', :A, 'Opted Out',      null,                 'dnc@example.invalid',    null),
  ('ref_10', :A, repeat('Long Name ', 12), null,        'long@example.invalid',   null),
  ('ref_11', :A, 'Live Lead',     null,                 'live@example.invalid',   null),
  ('ref_12', :A, 'Nurtured',      null,                 'nurt@example.invalid',   null),
  ('ref_13', :A, 'Prospect Pat',  null,                 'pros@example.invalid',   null),
  ('ref_14', :A, 'Archived One',  null,                 'arch@example.invalid',   null),
  ('ref_15', :A, 'Cher',          null,                 'cher@example.invalid',   null),
  ('ref_16', :A, '  Anna  Maria   van Dyk ', null,      'anna@example.invalid',   null),
  ('ref_17', :A, 'Imposter One',  null,                 'victim@example.invalid', null),   -- no Stripe email at checkout
  ('ref_18', :A, 'Imposter Two',  null,                 'victim@example.invalid', null),   -- Stripe saw a different email
  ('ref_19', :A, 'Padded Buyer',  null,                 'padded@example.invalid', null),   -- matches the padded existing lead
  ('ref_20', :A, 'Admin',         null,                 'admin@example.invalid',  null),   -- names that are reserved card addresses
  ('ref_21', :A, 'API',           null,                 'api@example.invalid',    null),
  ('ref_22', :A, 'Studio',        null,                 'studio@example.invalid', null),
  ('ref_23', :A, 'Sample',        null,                 'samplename@example.invalid', null),
  ('ref_24', :A, 'Nomail Buyer',  null,                 'nomail@example.invalid', null),   -- no Stripe email, and nobody holds this one
  ('ref_25', :A, 'Other Mail',    null,                 'othermail@example.invalid', null);   -- paid with a different email, and nobody holds this one
-- customer_email is what Stripe saw at checkout: the intake email for every order except ref_17 and ref_24 (none), ref_18 and ref_25 (another)
insert into card_orders (founder_id, reference, stripe_session_id, stripe_event_id, tier, customer_name, customer_email, amount_total, currency, livemode)
  select founder, ref, 'cs_' || ref, 'evt_' || ref, 'ready', nm,
         case when ref in ('ref_17', 'ref_24') then null when ref in ('ref_18', 'ref_25') then 'imposter@example.invalid' else mail end, 24900, 'aud', true from fx;
insert into card_order_intakes (order_id, founder_id, name, business, email, where_met)
  select o.id, fx.founder, fx.nm, fx.biz, fx.mail, fx.met from fx join card_orders o on o.reference = fx.ref
  where fx.ref <> 'ref_9';                                   -- ref_9 deliberately has an order and NO intake yet
grant select on fx to service_role, anon, authenticated;
-- security definer so every role can look an id up; otherwise an anon call would fail inside ord_id() and prove nothing
create function ord_id(r text) returns uuid language sql security definer set search_path = public as $$ select id from card_orders where reference = r $$;
grant execute on function ord_id(text) to service_role, anon, authenticated;

-- 1. one intake -> one contact + one DRAFT profile owned through card_owners, filled with only the intake fields
set role service_role;
do $$
declare r record; c record; p record; o record;
begin
  select * into r from card_intake_to_client(ord_id('ref_1'));
  assert r.created, 'first call must report created';
  assert (select count(*) from contacts where lower(email) = 'sample@example.invalid') = 1, 'exactly one contact in public.contacts';
  select * into c from contacts where id = r.contact_id;
  assert c.founder_id = '00000000-0000-0000-0000-00000000000a', 'contact belongs to the order founder';
  assert c.company = 'Sample Plumbing Co', 'company from the intake';
  assert c.status = 'client' and c.source = 'card_order', 'a new paid buyer is a client (the status the founder screens count), from card_order';
  assert c.first_name = 'Sample' and c.last_name = 'Client', 'first and last name are set so the contact list shows the buyer';
  assert c.metadata->>'where_met' = 'Expo stand' and c.metadata->>'card_order_reference' = 'ref_1', 'where met and the order reference are kept in metadata';
  assert r.card_slug = 'sample-client', 'slug derived from the name';
  select * into p from card_profiles where card_slug = 'sample-client';
  assert p.published_at is null, 'profile must be a draft';
  assert p.display_name = 'Sample Client' and p.business_name = 'Sample Plumbing Co' and p.email = 'sample@example.invalid', 'profile has the intake fields';
  assert p.role_title is null and p.phone is null and p.service_area is null, 'nothing beyond the intake';
  assert (select founder_id from card_owners where card_slug = 'sample-client') = '00000000-0000-0000-0000-00000000000a', 'owned through card_owners by the order founder';
  select * into o from card_orders where reference = 'ref_1';
  assert o.contact_id = r.contact_id and o.card_slug = 'sample-client', 'order is linked to the contact and the card';
end $$;

-- 2. a repeat call is a no-op: same ids, no new rows anywhere
create temp table before_counts as select
  (select count(*) from contacts) c, (select count(*) from card_profiles) p, (select count(*) from card_owners) o;
grant select on before_counts to service_role;
do $$
declare r record; first_contact uuid; b record;
begin
  select contact_id into first_contact from card_orders where reference = 'ref_1';
  select * into b from before_counts;
  select * into r from card_intake_to_client(ord_id('ref_1'));
  assert not r.created, 'repeat call must report not created';
  assert r.contact_id = first_contact and r.card_slug = 'sample-client', 'repeat call returns the same contact and card';
  select * into r from card_intake_to_client(ord_id('ref_1'));
  assert (select count(*) from contacts) = b.c and (select count(*) from card_profiles) = b.p and (select count(*) from card_owners) = b.o,
    'repeat calls must not add contacts, profiles or owners';
end $$;

-- 3. slug rules: collisions are suffixed, ASCII only, empty falls back, always inside the 64-character limit
do $$
declare r record;
begin
  select * into r from card_intake_to_client(ord_id('ref_2'));
  assert r.card_slug = 'sample-client-2', 'same name, other buyer: suffixed slug, got ' || r.card_slug;
  select * into r from card_intake_to_client(ord_id('ref_3'));
  assert r.card_slug = 'phill-mcgurk-2', 'a taken seeded slug is suffixed, got ' || r.card_slug;
  select * into r from card_intake_to_client(ord_id('ref_4'));
  assert r.card_slug = 'zoe-muller-celik', 'accents folded to ASCII, got ' || r.card_slug;
  select * into r from card_intake_to_client(ord_id('ref_6'));
  assert r.card_slug = 'card', 'a name with no letters falls back to card, got ' || r.card_slug;
  select * into r from card_intake_to_client(ord_id('ref_10'));
  assert r.card_slug ~ '^[a-z0-9-]{1,64}$', 'long names stay inside the card_owners slug rule, got ' || r.card_slug;
  assert (select display_name from card_profiles where card_slug = r.card_slug) = rtrim(left(repeat('Long Name ', 12), 80)), 'display_name cut to the 80-character profile limit';
  assert (select count(*) from card_profiles where published_at is not null) = 0, 'no profile is ever published by this path';
end $$;

-- 4. the same buyer again (other order, other letter case) reuses the one contact; a lead is upgraded; an opt-out is not reactivated
do $$
declare r record; first_contact uuid; n int;
begin
  select contact_id into first_contact from card_orders where reference = 'ref_1';
  select * into r from card_intake_to_client(ord_id('ref_7'));
  assert r.contact_id = first_contact, 'same email, any case, reuses the contact';
  assert r.created, 'but the second order still gets its own draft card';
  assert r.card_slug = 'sample-client-3', 'and its own suffixed slug, got ' || r.card_slug;
  assert (select count(*) from contacts where lower(email) = 'sample@example.invalid') = 1, 'still one contact for that buyer';

  select * into r from card_intake_to_client(ord_id('ref_8'));
  assert (select status from contacts where id = r.contact_id) = 'client', 'an existing lead becomes a client';
  assert (select first_name || '/' || last_name || '/' || company from contacts where id = r.contact_id) = 'Existing/Person/Kept Co', 'existing names and company are not overwritten';
  assert (select count(*) from contacts where lower(email) = 'lead@example.invalid') = 1, 'the lead is updated, not duplicated';

  insert into card_order_intakes (order_id, founder_id, name, email) select id, founder_id, 'Churned Person', 'dnc@example.invalid' from card_orders where reference = 'ref_9';
  select * into r from card_intake_to_client(ord_id('ref_9'));
  assert (select status from contacts where id = r.contact_id) = 'churned', 'a churned contact stays churned';
end $$;

-- 4b. statuses the founder screens use: lead and prospect become client; client and archived stay; names are split like splitName
do $$
declare r record;
begin
  select * into r from card_intake_to_client(ord_id('ref_11'));
  assert (select status from contacts where id = r.contact_id) = 'client', 'the live "lead" status becomes client';
  assert (select first_name || '/' || last_name from contacts where id = r.contact_id) is null, 'a real contact''s blanks are left for the founder: matching emails do not prove who typed them';
  select * into r from card_intake_to_client(ord_id('ref_12'));
  assert (select status from contacts where id = r.contact_id) = 'client' and (select first_name from contacts where id = r.contact_id) = 'Already', 'an existing client stays client with its own name';
  select * into r from card_intake_to_client(ord_id('ref_13'));
  assert (select status from contacts where id = r.contact_id) = 'client', 'prospect becomes client';
  select * into r from card_intake_to_client(ord_id('ref_14'));
  assert (select status from contacts where id = r.contact_id) = 'archived', 'an archived contact stays archived';
  select * into r from card_intake_to_client(ord_id('ref_15'));
  assert (select first_name from contacts where id = r.contact_id) = 'Cher' and (select last_name from contacts where id = r.contact_id) is null, 'a single word is a first name only';
  select * into r from card_intake_to_client(ord_id('ref_16'));
  assert (select first_name || '/' || last_name from contacts where id = r.contact_id) = 'Anna/Maria van Dyk', 'first word, then the rest, spaces collapsed';
  assert (select count(*) from contacts where status = 'client' and first_name is not null and source = 'card_order') >= 3, 'new paid clients have names';
  assert (select count(*) from crm_contacts) = (select n from crm_before), 'crm_contacts is never written';
end $$;

-- 4c. an unverified email cannot reach someone else's contact: with no Stripe email, or a different one, the draft card is built and a
--     contact already holding that email is neither changed nor linked (the intake email is typed by whoever holds the order link)
do $$
declare r record; v record; v_before record;
begin
  select * into v_before from contacts where email = 'victim@example.invalid';
  select * into r from card_intake_to_client(ord_id('ref_17'));
  assert r.created and r.card_slug is not null and r.contact_id is null, 'no Stripe email: a draft card, no contact';
  select * into r from card_intake_to_client(ord_id('ref_18'));
  assert r.created and r.card_slug is not null and r.contact_id is null, 'different Stripe email: a draft card, no contact';
  select * into v from contacts where email = 'victim@example.invalid';
  assert v.status = 'lead' and v.first_name = 'Victim' and v.last_name = 'Lead' and v.metadata = v_before.metadata
         and v.updated_at = v_before.updated_at, 'the existing lead is untouched';
  assert (select count(*) from contacts where lower(email) = 'victim@example.invalid') = 1, 'no contact is created for it';
  assert (select count(*) from card_orders where reference in ('ref_17', 'ref_18') and contact_id is null and card_slug is not null) = 2,
    'both orders keep contact_id empty for the founder to review';
  -- a buyer nobody holds yet needs no manual step, whatever Stripe gave
  select * into r from card_intake_to_client(ord_id('ref_24'));
  select * into v from contacts where email = 'nomail@example.invalid';
  assert r.contact_id = v.id and v.status = 'client' and v.metadata->>'card_email_unconfirmed' = 'true', 'no Stripe email: a new client, marked unconfirmed';
  select * into r from card_intake_to_client(ord_id('ref_25'));
  select * into v from contacts where email = 'othermail@example.invalid';
  assert r.contact_id = v.id and v.status = 'client' and v.metadata->>'card_email_unconfirmed' = 'true', 'different Stripe email: a new client, marked unconfirmed';
  assert not (select metadata ? 'card_email_unconfirmed' from contacts where email = 'sample@example.invalid'), 'a matching email is not marked';
end $$;

-- 4d. an existing contact whose stored email carries spaces is the same person: reused and promoted, not duplicated
do $$
declare r record;
begin
  select * into r from card_intake_to_client(ord_id('ref_19'));
  assert r.contact_id is not null, 'the padded lead is found';
  assert (select count(*) from contacts where lower(btrim(email)) = 'padded@example.invalid') = 1, 'still one contact for that buyer';
  assert (select status || '/' || first_name from contacts where id = r.contact_id) = 'client/Padded', 'the padded lead becomes a client and keeps its name';
end $$;

-- 3b. a name that is a reserved card address (src/lib/card/slug.ts RESERVED, plus 'sample' for the /c/sample card) gets a
--     suffixed slug, so the public card address can pass isValidSlug and never collides with a reserved page
do $$
declare r record;
begin
  select * into r from card_intake_to_client(ord_id('ref_20'));
  assert r.card_slug = 'admin-2', 'Admin is reserved, got ' || r.card_slug;
  select * into r from card_intake_to_client(ord_id('ref_21'));
  assert r.card_slug = 'api-2', 'API is reserved, got ' || r.card_slug;
  select * into r from card_intake_to_client(ord_id('ref_22'));
  assert r.card_slug = 'studio-2', 'Studio is reserved, got ' || r.card_slug;
  select * into r from card_intake_to_client(ord_id('ref_23'));
  assert r.card_slug = 'sample-2', 'Sample is reserved, got ' || r.card_slug;
  assert (select count(*) from card_owners where card_slug in ('admin', 'api', 'studio', 'sample')) = 0, 'no reserved slug is ever owned';
end $$;

-- 5. unknown order and missing intake are loud failures, not empty successes
do $$
begin
  begin perform card_intake_to_client(gen_random_uuid()); raise exception 'unknown order accepted';
  exception when sqlstate 'P0002' then null; end;
  begin perform card_intake_to_client(ord_id('ref_5')); perform card_intake_to_client((select id from card_orders where reference = 'ref_5')); exception when others then raise exception 'tenant B order failed: %', sqlerrm; end;
end $$;
reset role;
insert into card_orders (founder_id, reference, stripe_session_id, stripe_event_id, tier, amount_total, currency, livemode)
  values (:A, 'ref_nointake', 'cs_nointake', 'evt_nointake', 'ready', 24900, 'aud', false);
set role service_role;
do $$
begin
  begin perform card_intake_to_client((select id from card_orders where reference = 'ref_nointake')); raise exception 'order without intake accepted';
  exception when sqlstate 'P0002' then null; end;
end $$;
reset role;

-- 6. anon and authenticated cannot call it (nor the slug helper), and cannot read what it made
set role anon;
do $$
begin
  begin perform card_intake_to_client(ord_id('ref_1')); raise exception 'anon executed the function';
  exception when insufficient_privilege then null; end;
  begin perform card_slug_from_name('x'); raise exception 'anon executed the slug helper';
  exception when insufficient_privilege then null; end;
  begin perform card_phone_from_details('x'); raise exception 'anon executed the phone helper';
  exception when insufficient_privilege then null; end;
  begin perform contact_status_counts(); raise exception 'anon counted contacts';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from contacts) = 0, 'anon must read no contacts';
  assert (select count(*) from card_profiles) = 0, 'anon must read no draft profile';
  begin perform 1 from card_orders; raise exception 'anon read card_orders';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$
begin
  begin perform card_intake_to_client(ord_id('ref_1')); raise exception 'authenticated executed the function';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 7. tenant isolation: each founder reads only their own contacts, draft cards, owners and orders
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$
begin
  assert (select count(*) from contacts where lower(email) = 'sample@example.invalid') = 0, 'B must not read A''s client';
  assert (select count(*) from card_profiles where card_slug = 'sample-client') = 0, 'B must not read A''s draft card';
  assert (select count(*) from card_owners where card_slug = 'sample-client') = 0, 'B must not read A''s owner row';
  assert (select count(*) from card_orders where reference = 'ref_1') = 0, 'B must not read A''s order link';
  assert (select count(*) from contacts where lower(email) = 'b@example.invalid') = 1, 'B reads their own client';
  assert (select count(*) from card_profiles where card_slug = 'tenant-b-person') = 1, 'B reads their own draft card';
  assert (select founder_id from card_owners where card_slug = 'tenant-b-person') = '00000000-0000-0000-0000-00000000000b', 'B owns their card';
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$
begin
  assert (select count(*) from contacts where lower(email) = 'b@example.invalid') = 0, 'A must not read B''s client';
  assert (select count(*) from card_profiles where card_slug = 'tenant-b-person') = 0, 'A must not read B''s draft card';
  assert (select count(*) from card_profiles where card_slug = 'sample-client') = 1, 'A reads their own draft card';
  assert (select count(*) from contacts where lower(email) = 'sample@example.invalid') = 1, 'A reads their own client';
end $$;
reset role;

-- 8. test payments, staff-card payments, staff-shaped names and the phone in the buyer's details
insert into contacts (founder_id, first_name, email, status, source, phone)
  values (:A, 'Real', 'reallead@example.invalid', 'lead', 'website_form', null), (:A, 'Holder', 'holder@example.invalid', 'lead', 'website_form', null);
create temp table fy (ref text, tier text, live boolean, nm text, mail text, details text);
insert into fy values
  ('t_1', 'ready',  false, 'Test Buyer', 'testbuyer@example.invalid', 'Test Buyer, Director, 0491 570 006, example.invalid'),
  ('t_2', 'custom', false, 'Real Lead',  'reallead@example.invalid',  'ABN 12 345 678 901'),
  ('t_3', 'ready',  true,  'Realname Person', 'testbuyer@example.invalid', 'Call +61 2 5550 1234 any time'),
  ('t_4', 'ready',  true,  'S 0123456789abcdef', 'staffy@example.invalid', '(02) 5550 1234'),
  ('t_7', 'ready',  true,  'Someone Else', 'holder@example.invalid', '0491 570 006'),
  ('t_8', 'ready',  false, 'Trial Name', 'corrected@example.invalid', '0491 570 006'),
  ('t_9', 'ready',  true,  'Paid Name', 'corrected@example.invalid', '+61 2 5550 1234'),
  ('t_10', 'ready', true,  'Early Typo', 'settled@example.invalid', '0491 570 006'),
  ('t_12', 'ready', true,  'Spaced Phone', 'spaced@example.invalid', '+61 4 9 1 5 7 0 0 0 6'),
  ('t_11', 'ready', true,  'Right Name', 'settled@example.invalid', '+61 2 5550 1234'),
  ('t_5', 'extra_business', true, 'Staff Seats', 'seats@example.invalid', null);
insert into card_orders (founder_id, reference, stripe_session_id, stripe_event_id, tier, customer_email, amount_total, currency, livemode)
  select :A, ref, 'cs_' || ref, 'evt_' || ref, tier, case when ref <> 't_10' then mail end, 24900, 'aud', live from fy;
insert into card_order_intakes (order_id, founder_id, name, email, contact_details)
  select o.id, :A, nm, mail, details from fy join card_orders o on o.reference = fy.ref;
set role service_role;
do $$
declare r record; r3 record; c record; v_before record;
begin
  select * into r from card_intake_to_client(ord_id('t_1'));
  select * into c from contacts where id = r.contact_id;
  assert c.source = 'card_order_test' and c.metadata->>'card_test' = 'true' and c.status = 'client', 'a test buyer is in the CRM and marked as a test';
  assert c.metadata->>'card_slug' = r.card_slug, 'the contact names its draft card';
  assert c.phone = '0491 570 006', 'the new client has the phone from the details';
  assert (select phone from card_profiles where card_slug = r.card_slug) = '0491 570 006', 'the phone in the details is on the draft';

  select * into v_before from contacts where email = 'reallead@example.invalid';
  select * into r from card_intake_to_client(ord_id('t_2'));
  select * into c from contacts where email = 'reallead@example.invalid';
  assert r.contact_id = c.id and c.status = 'lead' and c.updated_at = v_before.updated_at and c.metadata = v_before.metadata,
    'a test payment never changes a real contact';
  assert (select phone from card_profiles where card_slug = r.card_slug) is null, 'an ABN is not a phone number';

  select * into r3 from card_intake_to_client(ord_id('t_3'));
  select * into c from contacts where id = r3.contact_id;
  assert (select count(*) from contacts where email = 'testbuyer@example.invalid') = 1, 'the real purchase reuses the test contact';
  assert c.source = 'card_order' and not (c.metadata ? 'card_test'), 'a real purchase clears the test mark';
  assert c.first_name || '/' || c.last_name || '/' || c.phone = 'Realname/Person/+61 2 5550 1234', 'the real details replace the test ones';
  assert (select phone from card_profiles where card_slug = r3.card_slug) = '+61 2 5550 1234', 'an international number is kept';

  select * into r from card_intake_to_client(ord_id('t_4'));
  assert r.card_slug = 's-0123456789abcdef-2', 'a staff-card shaped slug would be unreadable at /c/, got ' || r.card_slug;
  assert (select phone from card_profiles where card_slug = r.card_slug) = '02 5550 1234', 'a bracketed area code is read';

  select * into r from card_intake_to_client(ord_id('t_7'));
  select * into c from contacts where email = 'holder@example.invalid';
  assert r.contact_id = c.id and c.status = 'client' and c.first_name = 'Holder' and c.phone is null and c.last_name is null,
    'a real contact is linked and becomes a client, and nothing the buyer typed is written on it';

  -- somebody corrects the phone and surname after a test payment: the real purchase keeps those and replaces the rest
  select * into r from card_intake_to_client(ord_id('t_8'));
  update contacts set phone = '1300 000 000', last_name = 'Corrected' where id = r.contact_id;
  select * into r3 from card_intake_to_client(ord_id('t_9'));
  select * into c from contacts where id = r.contact_id;
  assert r3.contact_id = r.contact_id and c.first_name = 'Paid' and c.last_name = 'Corrected' and c.phone = '1300 000 000',
    'a correction made by hand survives the real purchase';
  assert c.source = 'card_order' and not (c.metadata ? 'card_provisional'), 'and the contact is no longer provisional';

  -- an unconfirmed client is settled by a later purchase whose email Stripe confirms
  select * into r from card_intake_to_client(ord_id('t_10'));
  assert (select metadata ? 'card_email_unconfirmed' from contacts where id = r.contact_id), 'starts unconfirmed';
  select * into r3 from card_intake_to_client(ord_id('t_11'));
  select * into c from contacts where id = r.contact_id;
  assert r3.contact_id = r.contact_id and c.first_name = 'Right' and c.phone = '+61 2 5550 1234' and not (c.metadata ? 'card_email_unconfirmed'),
    'a confirmed purchase settles the unconfirmed client';

  -- production's contacts.phone is varchar(20): a spaced-out number is stored in the usual form, never refused
  select * into r from card_intake_to_client(ord_id('t_12'));
  assert (select phone from contacts where id = r.contact_id) = '+61 491 570 006', 'a widely spaced phone fits the live column';

  begin perform card_intake_to_client(ord_id('t_5')); raise exception 'staff-card payment accepted';
  exception when sqlstate '22023' then null; end;
end $$;
-- 9. the phone in free text is one whole Australian number standing on its own, or nothing: never an ABN, a fax, a postcode's digits or two numbers joined
reset role;
create temp table fp (n int generated always as identity, details text, want text);
insert into fp (details, want) values
  ('ABN 51 000 000 001, call 0491 570 006', '0491 570 006'),
  ('QBCC 1234567, 0491 570 006', '0491 570 006'),
  ('QBCC licence 0412345678, 1300 000 000', '1300 000 000'),
  ('Brisbane QLD 4000, 0491 570 006', '0491 570 006'),
  ('4000 QLD 0491 570 006', null),
  (E'02 5550 1234\n0491 570 006', '02 5550 1234'),
  (E'Alice Springs NT 0870\n02 5550 1234', '02 5550 1234'),
  ('Fax: 02 5550 1234, mobile 0491 570 006', '0491 570 006'),
  ('Facsimile: 02 5550 1234, Mobile 0491 570 006', '0491 570 006'),
  ('02 5550 1234 (fax), 0491 570 006', '0491 570 006'),
  (E'Fax:\n02 5550 1234\n0491 570 006', '0491 570 006'),
  ('Ph 02 5550 1234, fax 02 5550 9999', '02 5550 1234'),
  ('(02) 5550 1234', '02 5550 1234'),
  ('(0491 570 006)', '0491 570 006'),
  ('0491.570.006', '0491 570 006'),
  ('0491-570-006.', '0491 570 006'),
  ('0491570006', '0491 570 006'),
  ('+61 (0)491 570 006', '+61 491 570 006'),
  ('+61491570006', '+61 491 570 006'),
  ('(+61) 2 5550 1234', '+61 2 5550 1234'),
  ('1800 000 000', '1800 000 000'),
  ('+64 21 555 1234 / +61 491 570 006', '+61 491 570 006'),
  ('+33 04 12 34 56 78 / 0491 570 006', '0491 570 006'),
  (E'+33 (0)4 12 34 56 78\n0491 570 006', '0491 570 006'),
  ('Paris +33 1 2345 6789; Office (02) 5550 1234', '02 5550 1234'),
  ('ABN 51 041 234 567 0491 570 006', null),
  ('51 041 234 567 8 Sample St', null),
  ('ABN: 51041234567', null),
  ('ACN 041 234 567 8 Sample St', null),
  ('A.C.N. 041 234 567 8 Sample St', null),
  ('0491 570 006 4000', null),
  ('0491 570 006  02 5550 1234', null),
  ('0870 02 5550 1234', null),
  ('Fax: (02) 5550 1234', null),
  ('F 02 5550 1234', null),
  ('02 5550 1234 fax', null),
  ('Licence 0412345678', null),
  ('AB0412345678', null),
  ('0412345678A', null),
  ('04915700061', null),
  ('0491 570 00', null),
  ('+1 212 555 0100', null),
  ('+33 (0)4 12 34 56 78', null),
  ('+33 04 12 34 56 78', null),
  ('33 (0)4 12 34 56 78', null),
  ('0011 33 (0)4 12 34 56 78', null),
  ('0011 33 04 12 34 56 78', null),
  ('Sample Person, Director, 0491 570 006, sample@example.invalid, example.invalid', '0491 570 006'),
  ('sample2@example.invalid 0491 570 006', '0491 570 006'),
  ('M: 0491 570 006', '0491 570 006'),
  (E'Mobile:\n0491 570 006', '0491 570 006'),
  ('Office 02 5550 1234 or mobile 0491 570 006', null),
  (E'Fax 1:\n02 5550 1234', null),
  (E'Fax 1:\n  \n02 5550 1234', null),
  (E'After hours carer:\n02 5550 1234', null),
  ('NZ mobile: 021 123 4567', null),
  ('021 123 4567', null),
  (E'New Zealand\n0211234567', null),
  (E'New Zealand\n+61 491 570 006', '+61 491 570 006'),
  ('Sample Person 0491 570 006', null),
  ('sample@example.invalid', null);
insert into card_orders (founder_id, reference, stripe_session_id, stripe_event_id, tier, customer_email, amount_total, currency, livemode)
  select :A, 'p_' || n, 'cs_p_' || n, 'evt_p_' || n, 'ready', 'p' || n || '@example.invalid', 24900, 'aud', true from fp;
insert into card_order_intakes (order_id, founder_id, name, email, contact_details)
  select o.id, :A, 'Phone Case', 'p' || n || '@example.invalid', details from fp join card_orders o on o.reference = 'p_' || n;
grant select on fp to service_role;
set role service_role;
do $$
declare f record; r record; got text; card text;
begin
  for f in select * from fp order by n loop
    select * into r from card_intake_to_client(ord_id('p_' || f.n));
    select phone into got from contacts where id = r.contact_id;
    select phone into card from card_profiles where card_slug = r.card_slug;
    assert got is not distinct from f.want, format('phone from "%s": wanted %s, got %s', f.details, f.want, got);
    assert card is not distinct from got, 'the card and the client carry the same phone';
  end loop;
end $$;
-- a failure part-way leaves nothing behind, so a retry starts clean
reset role;
insert into card_orders (founder_id, reference, stripe_session_id, stripe_event_id, tier, customer_email, amount_total, currency, livemode)
  values (:A, 't_6', 'cs_t_6', 'evt_t_6', 'ready', 'half@example.invalid', 24900, 'aud', true);
insert into card_order_intakes (order_id, founder_id, name, email) select id, founder_id, 'Half Built', 'half@example.invalid' from card_orders where reference = 't_6';
alter table card_profiles add constraint fail_half check (display_name <> 'Half Built');
set role service_role;
do $$
begin
  begin perform card_intake_to_client(ord_id('t_6')); raise exception 'broken build reported success';
  exception when check_violation then null; end;
  assert (select count(*) from contacts where email = 'half@example.invalid') = 0
     and (select count(*) from card_owners where card_slug = 'half-built') = 0
     and (select card_slug from card_orders where reference = 't_6') is null, 'a failed build leaves nothing behind';
end $$;
reset role;
alter table card_profiles drop constraint fail_half;
set role service_role;
do $$
declare r record;
begin
  select * into r from card_intake_to_client(ord_id('t_6'));
  assert r.created and r.contact_id is not null and r.card_slug = 'half-built', 'the retry builds it';
end $$;
reset role;

-- 10. the founder's totals: their own contacts only, one status each, no test payment, a contact with no source counted
insert into contacts (founder_id, first_name, status, source) values (:A, 'Counted Test', 'client', 'card_order_test'), (:A, 'No Source', 'client', null);
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$
declare t record;
begin
  select * into t from contact_status_counts();
  assert t.client = (select count(*) from contacts where status = 'client' and coalesce(source, '') <> 'card_order_test'), 'clients exclude test payments';
  assert t.lead = (select count(*) from contacts where status = 'lead' and coalesce(source, '') <> 'card_order_test'), 'leads are counted';
  assert t.prospect = (select count(*) from contacts where status = 'prospect' and coalesce(source, '') <> 'card_order_test'), 'prospects are counted';
  assert exists (select 1 from contacts where source = 'card_order_test' and status = 'client'), 'there is a test client to leave out';
  assert exists (select 1 from contacts where source is null and status = 'client'), 'there is a client with no source to count';
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin assert (select client from contact_status_counts()) = 1, 'B counts only their own'; end $$;
reset role;
-- 11. service_role may write what it built on an order, and nothing about the payment
do $$ begin
  assert has_column_privilege('service_role', 'public.card_orders', 'contact_id', 'update') and has_column_privilege('service_role', 'public.card_orders', 'card_slug', 'update')
    and has_column_privilege('service_role', 'public.card_orders', 'card_build_alerted_at', 'update') and has_column_privilege('service_role', 'public.card_orders', 'card_build_attempted_at', 'update'), 'the four build columns are writable';
  assert not has_column_privilege('service_role', 'public.card_orders', 'amount_total', 'update') and not has_column_privilege('service_role', 'public.card_orders', 'livemode', 'update'), 'payment columns are not';
end $$;

select 'G6_CONTRACT_PASS' as result;
