#!/usr/bin/env bash
# Proves the G6 migration (paid card intake -> CRM contact + DRAFT card_profile) on a THROWAWAY local Postgres:
# random port, 127.0.0.1 only, no unix socket, temp data dir removed on exit. Supabase roles/auth.uid() are stubbed.
# Never touches production.   Usage: verify-card-intake-client-sql.sh proof|mutant|viewguard|race
#   proof   load every migration in production order and run the contract; exit 0 only when every assertion held.
#   mutant  the proof must first pass unmutated, then go RED for each deliberate break of the migration.
#   viewguard  refuses where public.contacts is a view.   race  concurrent calls make one client and one card.
# PGBIN names the directory holding initdb, pg_ctl and psql.
set -euo pipefail

MODE=${1:-proof}
PGBIN=${PGBIN:-/opt/homebrew/opt/postgresql@15/bin}
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
MIG="$ROOT/supabase/migrations"
NEW=${MIGRATION_UNDER_TEST:-$MIG/20261229090000_card_intake_to_client.sql}
STUB="$ROOT/scripts/__tests__/card-intake-client-stub-roles.sql"
CONTRACT="$ROOT/scripts/__tests__/card-intake-client-contract.sql"
# every migration that shapes the tables this one touches, in production order
CARD_MIGRATIONS=("$MIG/20260612020000_crm_leads.sql" "$MIG/20260612021000_crm_contacts_opportunities.sql"
  "$MIG/20261024210000_card_enquiries_feedback.sql" "$MIG/20261025090000_card_profiles.sql" "$MIG/20261025100000_card_orders.sql"
  "$MIG/20261025200000_card_orders_extra_business.sql" "$MIG/20261027220000_card_order_emails.sql"
  "$MIG/20261030120000_card_order_intakes_payload_delivery.sql" "$MIG/20261102120000_card_orders_staff_card_no_limit.sql"
  "$MIG/20261102130000_card_business_accounts_staff_cards.sql" "$MIG/20261102140000_card_review_requests.sql"
  "$MIG/20261123100000_card_profiles_film_src.sql")
for f in "$NEW" "$STUB" "$CONTRACT" "${CARD_MIGRATIONS[@]}"; do
  [[ -f "$f" ]] || { echo "missing $f" >&2; exit 3; }
done

DATA=$(mktemp -d "${TMPDIR:-/tmp}/card-intake-pg.XXXXXX")
PORT=$(( 20000 + RANDOM % 30000 ))
cleanup() { "$PGBIN/pg_ctl" -D "$DATA/d" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"; }
trap cleanup EXIT
"$PGBIN/initdb" -D "$DATA/d" -U postgres --auth=trust >/dev/null
"$PGBIN/pg_ctl" -D "$DATA/d" -w -l "$DATA/log" -o "-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start >/dev/null
psqlx() { PGOPTIONS="-c client_min_messages=warning" "$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U postgres -X -q -v ON_ERROR_STOP=1 "$@"; }

# build_db NAME NEWFILE: production order, the new migration applied twice (must be a no-op the second time)
# public.contacts: the CREATE TABLE is cut out of the repo migration that creates it (not retyped), so the proof runs against the
# check production has: status in lead / prospect / client / churned / archived.
NEXUS="$MIG/20260309000000_nexus_schema.sql"
CSTUB="$ROOT/scripts/__tests__/card-intake-client-contacts-stub.sql"
CAFTER="$ROOT/scripts/__tests__/card-intake-client-contacts-after.sql"
for f in "$NEXUS" "$CSTUB" "$CAFTER"; do [[ -f "$f" ]] || { echo "missing $f" >&2; exit 3; }; done
CTABLE="$DATA/contacts-table.sql"
sed -n '/^CREATE TABLE IF NOT EXISTS contacts (/,/^);/p' "$NEXUS" | sed 's/uuid_generate_v4()/gen_random_uuid()/' > "$CTABLE"
grep -q "CHECK (status IN ('lead', 'prospect', 'client', 'churned', 'archived'))" "$CTABLE" || { echo "contacts status check is not the production one" >&2; exit 3; }

build_db() {
  psqlx -d postgres -c "create database $1" >/dev/null
  psqlx -d "$1" -f "$STUB" >/dev/null
  psqlx -d "$1" -f "$CSTUB" >/dev/null
  psqlx -d "$1" -f "$CTABLE" >/dev/null
  psqlx -d "$1" -f "$CAFTER" >/dev/null
  # production's contacts predates the repo file and limits these columns (read from the live schema on 29/12/2026)
  psqlx -d "$1" -c "alter table public.contacts alter email type varchar(255), alter company type varchar(255), alter phone type varchar(20), alter status type varchar(50)" >/dev/null
  for f in "${CARD_MIGRATIONS[@]}"; do psqlx -d "$1" -f "$f" >/dev/null; done
  # the default privileges above give service_role everything; the card_orders migration means it to have select and insert only
  psqlx -d "$1" -c "revoke update on public.card_orders from service_role" >/dev/null
  psqlx -d "$1" -f "$2" >/dev/null; psqlx -d "$1" -f "$2" >/dev/null
}

# run_contract NAME: prints the contract's output; the contract ends by printing G6_CONTRACT_PASS
run_contract() { psqlx -d "$1" -f "$CONTRACT" 2>&1; }

# viewguard: where public.contacts is a view (as 20260630000000_crm_unify_contacts_view.sql makes it: the table renamed, a view in
# its place) and there are orders, the migration must refuse with its own message and build nothing. Then the same check must go red
# with the guard cut. With no orders (the CI replay from empty) it must install, or the whole history could not be replayed.
VIEWMSG='public.contacts is not a base table'
view_refused() { # NAME NEWFILE: 0 only when NEWFILE refuses on a view-shaped contacts with VIEWMSG and adds no column
  local f out rc
  psqlx -d postgres -c "create database $1" >/dev/null
  for f in "$STUB" "$CSTUB" "$CTABLE" "$CAFTER" "${CARD_MIGRATIONS[@]}"; do
    psqlx -d "$1" -f "$f" >/dev/null
  done
  psqlx -d "$1" -c "alter table public.contacts rename to contacts_legacy_deprecated; create view public.contacts as select * from public.contacts_legacy_deprecated" >/dev/null
  [[ "${3:-}" == empty ]] || psqlx -d "$1" -c "insert into card_orders (founder_id, reference, stripe_session_id, stripe_event_id, tier, amount_total, currency, livemode) values ('00000000-0000-0000-0000-00000000000a','view_1','cs_view_1','evt_view_1','ready',24900,'aud',true)" >/dev/null
  out=$(psqlx -d "$1" -f "$2" 2>&1) && rc=0 || rc=$?
  [[ $rc -ne 0 ]] && grep -q "$VIEWMSG" <<<"$out" || { echo "  got rc=$rc: $(grep -m1 ERROR <<<"$out" | cut -c1-160)"; return 1; }
  [[ -z $(psqlx -d "$1" -tAc "select 1 from information_schema.columns where table_name = 'card_orders' and column_name = 'contact_id'") ]] \
    || { echo "  card_orders.contact_id was added"; return 1; }
}
if [[ "$MODE" == viewguard ]]; then
  view_refused viewreal "$NEW" || { echo "FAIL: the migration did not refuse a view-shaped public.contacts"; exit 1; }
  echo "ok: the migration refuses a view-shaped public.contacts and builds nothing"
  if view_refused viewempty "$NEW" empty >"$DATA/empty.out"; then echo "FAIL: refused a database with no orders"; exit 1; fi
  grep -q 'got rc=0' "$DATA/empty.out" || { cat "$DATA/empty.out"; echo "FAIL: did not install on a database with no orders"; exit 1; }
  echo "ok: the migration installs on a view-shaped public.contacts with no orders, so the history replays from empty"
  sed -e "/raise exception .*$VIEWMSG/d" "$NEW" > "$DATA/noguard.sql"
  if cmp -s "$NEW" "$DATA/noguard.sql"; then echo "FAIL: guard mutant changed nothing"; exit 1; fi
  if view_refused viewmut "$DATA/noguard.sql"; then echo "FAIL: the check stayed green with the guard cut"; exit 1; fi
  echo "ok (red as expected): guard cut"
  psqlx -d postgres -c "create database noprereq" >/dev/null
  for f in "$STUB" "$CSTUB" "$CTABLE" "$CAFTER" "${CARD_MIGRATIONS[@]}"; do psqlx -d noprereq -f "$f" >/dev/null; done
  psqlx -d noprereq -c "drop table public.card_staff_cards cascade" >/dev/null
  if out=$(psqlx -d noprereq -f "$NEW" 2>&1); then echo "FAIL: installed without card_staff_cards"; exit 1; fi
  grep -q 'public.card_staff_cards is missing' <<<"$out" || { echo "FAIL: wrong refusal: $out"; exit 1; }
  [[ -z $(psqlx -d noprereq -tAc "select 1 from information_schema.columns where table_name = 'card_orders' and column_name = 'contact_id'") ]] || { echo "FAIL: refused but added a column"; exit 1; }
  echo "ok: the migration names a missing table and builds nothing"
  echo "card intake -> client view guard: PASS"; exit 0
fi

build_db real "$NEW"
out=$(run_contract real) && rc=0 || rc=$?
if [[ $rc -ne 0 ]] || ! grep -q G6_CONTRACT_PASS <<<"$out"; then echo "$out" | tail -15; echo "FAIL: contract on the real migration"; exit 1; fi
echo "ok: contract passes on the real migration (applied twice)"
if [[ "$MODE" == race ]]; then
  # twelve callers at once: eight on one order, four on a second order from the same new buyer with the same name
  F='00000000-0000-0000-0000-00000000000a'
  psqlx -d real >/dev/null <<SQL
insert into card_orders (founder_id, reference, stripe_session_id, stripe_event_id, tier, customer_email, amount_total, currency, livemode)
  values ('$F','race_1','cs_race_1','evt_race_1','ready','race@example.invalid',24900,'aud',true),
         ('$F','race_2','cs_race_2','evt_race_2','ready','race@example.invalid',24900,'aud',true);
insert into card_order_intakes (order_id, founder_id, name, email)
  select id, founder_id, 'Race Buyer', 'race@example.invalid' from card_orders where reference like 'race_%';
SQL
  pids=()
  for i in 1 1 1 1 1 1 1 1 2 2 2 2; do
    psqlx -d real -tAc "set role service_role; select pg_sleep(0.2); select card_slug from card_intake_to_client((select id from card_orders where reference='race_$i'))" >>"$DATA/race.out" 2>&1 & pids+=($!)
  done
  for p in "${pids[@]}"; do wait "$p" || { cat "$DATA/race.out"; echo "FAIL: a concurrent call errored"; exit 1; }; done
  got=$(psqlx -d real -tAc "select (select count(*) from contacts where email='race@example.invalid') || '/' || (select string_agg(card_slug, ',' order by card_slug) from card_profiles where email='race@example.invalid')")
  [[ "$got" == "1/race-buyer,race-buyer-2" ]] || { echo "FAIL: race gave $got"; exit 1; }
  # the founder corrects a lead's email while that lead's old address is being built: the corrected contact is not this buyer
  psqlx -d real >/dev/null <<SQL
insert into contacts (founder_id, first_name, email, status) values ('$F','Corrected','old@example.invalid','lead');
insert into card_orders (founder_id, reference, stripe_session_id, stripe_event_id, tier, customer_email, amount_total, currency, livemode)
  values ('$F','race_3','cs_race_3','evt_race_3','ready','old@example.invalid',24900,'aud',true);
insert into card_order_intakes (order_id, founder_id, name, email) select id, founder_id, 'Old Address', 'old@example.invalid' from card_orders where reference = 'race_3';
SQL
  psqlx -d real -c "begin; update contacts set email = 'new@example.invalid' where email = 'old@example.invalid'; select pg_sleep(3); commit" >/dev/null & edit=$!
  sleep 1
  psqlx -d real -tAc "set role service_role; select card_slug from card_intake_to_client((select id from card_orders where reference = 'race_3'))" >/dev/null
  wait "$edit"
  got2=$(psqlx -d real -tAc "select (select status from contacts where email = 'new@example.invalid') || '/' || (select c.email from card_orders o join contacts c on c.id = o.contact_id where o.reference = 'race_3')")
  [[ "$got2" == "lead/old@example.invalid" ]] || { echo "FAIL: email correction race gave $got2"; exit 1; }
  echo "card intake -> client race: PASS ($got from 12 concurrent calls; a corrected email is not linked)"; exit 0
fi
[[ "$MODE" == proof ]] && { echo "card intake -> client SQL proof: PASS"; exit 0; }

# mutants: each must change the migration (cmp -s) and each must turn the contract red
FAILS=0; MUT=0
mutate() { # label, sed expression
  MUT=$((MUT+1)); local f="$DATA/mut.sql" name="mut$MUT"
  sed -e "$2" "$NEW" > "$f"
  if cmp -s "$NEW" "$f"; then echo "FAIL: mutant changed nothing: $1"; FAILS=$((FAILS+1)); return; fi
  build_db "$name" "$f"
  out=$(run_contract "$name") && rc=0 || rc=$?
  if [[ $rc -ne 0 ]] && ! grep -q G6_CONTRACT_PASS <<<"$out"; then echo "ok (red as expected): $1 -- $(grep -m1 -E "ERROR" <<<"$out" | sed -E "s#^.*ERROR: *##" | cut -c1-110)"
  else echo "FAIL: contract stayed green on mutant: $1"; FAILS=$((FAILS+1)); fi
}
mutate "idempotency guard removed"            's/if v_order.card_slug is not null then/if false then/'
mutate "contact email match removed"          's/lower(btrim(c.email)) = lower(btrim(v_intake.email))/false/'
mutate "padded contact email not trimmed"     's/lower(btrim(c.email)) = lower(btrim(v_intake.email))/lower(c.email) = lower(v_intake.email)/'
mutate "profile published at creation"        's/btrim(v_intake.email), v_phone, null);/btrim(v_intake.email), v_phone, now());/'
mutate "function left callable by anon"       's/from public, anon, authenticated;/from public;/'
mutate "slug collision check removed"         's/or exists (select 1 from public.card_owners w/or false and exists (select 1 from public.card_owners w/'
mutate "reserved card addresses allowed"      "s/while v_slug in ('admin', 'api', 'studio', 'sample') or/while/"
mutate "old write planted: buyer goes to crm_contacts instead of contacts" "s/insert into public.contacts as c (founder_id, first_name, last_name, email, phone, company, source, status, metadata)/insert into public.crm_contacts as c (founder_id, display_name, first_name, last_name, primary_email, primary_phone, company_name, source, status, additional_data)/;s/v_order.founder_id, v_first, v_last, btrim(v_intake.email),/v_order.founder_id, v_first, v_first, v_last, btrim(v_intake.email),/"
mutate "lead not upgraded to client"          "s/c.status in ('lead', 'prospect') then 'client'/c.status in ('prospect') then 'client'/"
mutate "prospect not upgraded to client"      "s/c.status in ('lead', 'prospect') then 'client'/c.status in ('lead') then 'client'/"
mutate "first name not set"                   "s/v_first := v_parts\\[1\\];/v_first := null;/"
mutate "last name not set"                    "s/v_last := nullif(array_to_string(v_parts\\[2:array_length(v_parts, 1)\\], ' '), '');/v_last := null;/"
mutate "archived or churned contact reactivated" "s/else c.status end,/else 'client' end,/"
mutate "real contact renamed by a buyer"       "s/case when v_was is not null and c.first_name is not distinct from .* then v_first else c.first_name end,/v_first,/"
mutate "new buyer written as lead"            "s/else 'card_order_test' end, 'client',/else 'card_order_test' end, 'lead',/"
mutate "Stripe email check removed"          "s/if v_contact is not null and not v_verified then/if false then/"
mutate "buyer paying with another email left out of the CRM" "s/^  else\$/  elsif v_verified then/"
mutate "unconfirmed email not marked"         "s/when v_verified then/when true then/"
mutate "test details kept after a real purchase" "s/case when v_was is not null and c.first_name/case when false and c.first_name/"
mutate "a correction made by hand is lost"    "s/case when v_was is not null and c.phone is not distinct from .* then v_phone/case when v_was is not null then v_phone/"
mutate "unconfirmed client never settled"      "s/ - 'card_email_unconfirmed'//"
mutate "staff-card shaped slug allowed"       "s/ or v_slug ~ '^s-\[0-9a-f\]{16}\$'//"
mutate "staff-card payment given a card"      "s/if v_order.tier not in ('ready', 'custom') then/if false then/"
mutate "test payment changes a real contact"  's/elsif v_contact is not null and not v_order.livemode then/elsif false then/'
mutate "test buyer looks like a sale"         "s/case when v_order.livemode then 'card_order' else 'card_order_test' end/'card_order'/"
mutate "a number beside any other word taken"  "s/continue when v_skip or v_left ~ '\[^0-9+(): \\\\t.-\]' or/continue when v_skip or/"
mutate "a label on its own line ignored"      "s/continue when v_skip or/continue when/"
mutate "a numbered label ignored"             "s/'g')) < 6/'g')) < 1/"
mutate "a label ending in a colon ignored"    "s/v_piece ~ ':\[\[:space:\]\]\*\\$' or/false or/"
mutate "a blank line hides the label"         "/continue when btrim(v_piece, E' .t') = '';/d"
mutate "a New Zealand mobile grouping taken"  "s/ or v_left ~ '^\[^0-9\]\*0\[23478\]\[0-9\]\[^0-9\]'//"
mutate "a country's local number taken as ours" "s/and not (v_abroad and v_parts\[1\] = '0')//"
mutate "a phone sharing its piece with an email lost" "s/v_left := regexp_replace(v_piece, .*@.*/v_left := v_piece;/"
mutate "a phone cut out of a longer number"   "s/(\[0-9\]{4})(\[0-9\]{4})\\$'/([0-9]{4})([0-9]{4})'/"
mutate "a phone read from the end of another number" "s/'^(\\\\+610?|0)(/'(\\\\+610?|0)(/"
mutate "pieces joined across lines and slashes" "s/'\[\\\\n\\\\r,;\/|\]+'/'[,;]+'/"
mutate "the undialled 0 after +61 refused"    "s/+610?|0/+61|0/"
mutate "1300 numbers not read"                "s/1\[38\]00/1900/"
mutate "order columns not writable"           "/^grant update (contact_id, card_slug/d"
mutate "test payments counted as clients"     "s/ and c.source is distinct from 'card_order_test'//"
mutate "a client with no source not counted"  "s/c.source is distinct from 'card_order_test'/c.source <> 'card_order_test'/"
mutate "totals callable by anon"              "s/contact_status_counts() from public, anon;/contact_status_counts() from public;/"
mutate "phone stored longer than the live column" "s/v_phone := public.card_phone_from_details(v_intake.contact_details);/v_phone := v_intake.contact_details;/"
mutate "phone helper left callable by anon"   "s/card_phone_from_details(text) from public, anon, authenticated;/card_phone_from_details(text) from public;/"
mutate "buyer's phone written on a real contact" "s/case when v_was is not null and c.phone is not distinct from .* then v_phone else c.phone end,/v_phone,/"
mutate "new client saved without a phone"     's/btrim(v_intake.email), v_phone, v_intake.business,/btrim(v_intake.email), null, v_intake.business,/'
[[ $FAILS -eq 0 ]] || exit 1
echo "card intake -> client SQL mutants: ALL RED"
