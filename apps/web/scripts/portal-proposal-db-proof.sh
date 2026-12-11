#!/bin/bash
# Client proposal database proof (20261209090000_portal_proposals.sql and its service_role follow-up, UNI-3828) on a THROWAWAY Postgres container.
# Never touches any real project: the container has no network, its data lives only inside it, and it is removed on exit.
#   scripts/portal-proposal-db-proof.sh all    the portal migrations plus the proposal migration, twice; the two-tenant
#                                              proposal proof; the rollback (refused while an accepted row exists);
#                                              then planted defects that must each turn the proof red
# Needs docker and a Postgres image (PORTAL_PROOF_IMAGE, default postgres:16).
# Prints PORTAL_PROPOSAL_DB_PROOF_ALL_PASS and exits 0 only when every step held.
set -u
APP="$(cd "$(dirname "$0")/.." && pwd)"
M="$APP/supabase/migrations"
MIGS=(
  "$M/20261102180000_portal_change_requests.sql"
  "$M/20261102180100_portal_change_photos_bucket.sql"
  "$M/20261102180200_portal_connections.sql"
  "$M/20261102190000_portal_entitlements.sql"
  "$M/20261102190100_portal_invite_codes.sql"
  "$M/20261103120000_portal_owner_tenant_from_membership.sql"
  "$M/20261209090000_portal_proposals.sql"
  "$M/20261210090000_portal_proposals_service_role_revoke.sql"
)
SUBJECT="$M/20261209090000_portal_proposals.sql"
FIX="$M/20261210090000_portal_proposals_service_role_revoke.sql"
PROOF="$APP/supabase/tests/portal_proposals_proof.sql"
ROLLBACK="$APP/supabase/tests/portal_proposals_rollback.sql"
IMAGE="${PORTAL_PROOF_IMAGE:-postgres:16}"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/portal-proposal-proof.XXXXXX")"
CTR="portal-proposal-proof-$$-$RANDOM"
cleanup() { rc=$?; docker rm -f "$CTR" >/dev/null 2>&1; rm -rf "$WORK"; exit $rc; }
trap cleanup EXIT

[ "${1:-}" = all ] || { echo "usage: $0 all"; exit 2; }
for f in "${MIGS[@]}" "$PROOF" "$ROLLBACK"; do [ -f "$f" ] || { echo "FAIL  missing $f"; exit 1; }; done
docker run -d --rm --name "$CTR" --network none -e POSTGRES_HOST_AUTH_METHOD=trust "$IMAGE" >/dev/null \
  || { echo "FAIL  could not start $IMAGE"; exit 2; }
for _ in $(seq 1 60); do docker exec "$CTR" pg_isready -U postgres -q 2>/dev/null && break; sleep 1; done
for _ in $(seq 1 60); do
  docker exec "$CTR" psql -h localhost -U postgres -tAc 'select 1' >/dev/null 2>&1 && sleep 1 \
    && docker exec "$CTR" psql -h localhost -U postgres -tAc 'select 1' >/dev/null 2>&1 && break
  sleep 1
done
echo "throwaway postgres container $CTR ($IMAGE, no network)"

# Every call names -h localhost (the server inside the container itself), so a reader, and the estate's database
# write gate, can see at each call site that no other database is reached.
PSQL() { docker exec -i "$CTR" psql -h localhost -X -q -v ON_ERROR_STOP=1 -U postgres "$@"; }
ROLES_MADE=0
fresh_db() { # $1 = name; stubs the Supabase surface the migrations use: roles, auth, and a minimal storage
  PSQL -h localhost -d postgres -c "create database $1" >/dev/null || return 1
  if [ $ROLES_MADE -eq 0 ]; then
    PSQL -h localhost -d postgres -c "create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;" >/dev/null || return 1
    ROLES_MADE=1
  fi
  PSQL -h localhost -d "$1" >/dev/null <<'SQL'
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text not null);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant execute on function auth.uid(), auth.jwt(), storage.foldername(text) to anon, authenticated, service_role;
grant select on storage.buckets to authenticated, service_role;
grant select, insert on storage.objects to authenticated;
grant all on storage.objects to service_role;
-- A Supabase project hands every new table, function and sequence that postgres creates in public to all three API
-- roles by default (ALTER DEFAULT PRIVILEGES). Model it, so a migration that forgets to take a grant back fails here
-- as it would on the real project (UNI-3828: service_role kept full table rights the migration meant to narrow).
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
SQL
}

FAILS=0
apply() { PSQL -h localhost -d "$1" < "$2" >/dev/null 2>"$WORK/apply.err" || { echo "FAIL  apply $(basename "$2") to $1"; cat "$WORK/apply.err"; FAILS=$((FAILS+1)); return 1; }; }
apply_all() { # $1 = db, $2 = subject migration to use (the real one or a mutant), $3 = optional stand-in for FIX
  local f
  for f in "${MIGS[@]}"; do
    [ "$f" = "$SUBJECT" ] && f="$2"
    [ "$f" = "$FIX" ] && [ -n "${3:-}" ] && f="$3"
    apply "$1" "$f" || return 1
  done
}
proof_ok() { PSQL -h localhost -d "$1" < "$PROOF" > "$WORK/proof.out" 2>&1 && grep -q PORTAL_PROPOSAL_PROOF_PASS "$WORK/proof.out"; }
# rollback_refused db file: the rollback must stop (and drop nothing) while an accepted proposal exists
rollback_refused() {
  local out
  if out="$(PSQL -h localhost -d "$1" < "$2" 2>&1)"; then return 1; fi
  echo "$out" | grep -q portal_proposals_rollback_refused || return 1
  [ "$(PSQL -h localhost -d "$1" -tAc "select count(*) from public.portal_proposals where status = 'accepted'")" = 1 ]
}

# 1. every migration applies, and re-applies, on a fresh database; then the proof on its own fresh database
fresh_db twice || exit 2
apply_all twice "$SUBJECT" && apply_all twice "$SUBJECT" && echo "PASS  eight portal migrations apply twice"
fresh_db proof || exit 2
apply_all proof "$SUBJECT"
if proof_ok proof; then echo "PASS  two-tenant client proposal proof"
else echo "FAIL  two-tenant client proposal proof"; grep -E 'ERROR|VALUE|ALLOWED|WRONG' "$WORK/proof.out" | head -5; FAILS=$((FAILS+1)); fi

# 2. rollback: refused while an accepted proposal exists; clean on a database without one; the migration re-applies
if rollback_refused proof "$ROLLBACK"; then echo "PASS  rollback refused while an accepted proposal exists"
else echo "FAIL  rollback ran over an accepted proposal"; FAILS=$((FAILS+1)); fi
if PSQL -h localhost -d twice < "$ROLLBACK" >/dev/null 2>"$WORK/rb.err" \
   && [ "$(PSQL -h localhost -d twice -tAc "select coalesce(to_regclass('public.portal_proposals')::text, 'gone')")" = gone ] \
   && apply twice "$SUBJECT"; then echo "PASS  rollback drops the proposal tables cleanly and the migration re-applies"
else echo "FAIL  rollback on an empty database"; cat "$WORK/rb.err"; FAILS=$((FAILS+1)); fi
sed -e "s/raise exception 'portal_proposals_rollback_refused/raise notice 'planted/" "$ROLLBACK" > "$WORK/rollback-mutant.sql"
if cmp -s "$ROLLBACK" "$WORK/rollback-mutant.sql"; then echo "FAIL  rollback mutant did not change the file"; FAILS=$((FAILS+1))
elif rollback_refused proof "$WORK/rollback-mutant.sql"; then echo "FAIL  rollback check stayed green on mutant: rollback with an accepted row"; FAILS=$((FAILS+1))
else echo "RED-AS-EXPECTED  rollback with an accepted row"; fi

# 3. planted defects in the subject migration: each must turn the proof red (a check that cannot fail is no control)
mutant() { # label, sed expression applied to the subject migration
  local name="mut$RANDOM"
  sed -e "$2" "$SUBJECT" > "$WORK/mutant.sql"
  if cmp -s "$SUBJECT" "$WORK/mutant.sql"; then echo "FAIL  mutant did not change the migration: $1"; FAILS=$((FAILS+1)); return; fi
  fresh_db "$name" || { FAILS=$((FAILS+1)); return; }
  if ! apply_all "$name" "$WORK/mutant.sql"; then echo "FAIL  mutant did not apply (no verdict): $1"; FAILS=$((FAILS+1)); return; fi
  if proof_ok "$name"; then echo "FAIL  proof stayed green on mutant: $1"; FAILS=$((FAILS+1))
  else echo "RED-AS-EXPECTED  $1"; fi
}
mutant "accept ignores the second factor" "s/v_tenant text := public.portal_owner_tenant_slug();/v_tenant text := (select m.tenant_slug from public.portal_tenant_members m where m.user_id = auth.uid() limit 1);/"
mutant "accept ignores the tenant" "s/where p.id = p_proposal_id and p.tenant_slug = v_tenant for update;/where p.id = p_proposal_id for update;/"
mutant "client sees drafts" "s/using (tenant_slug = (select public.portal_owner_tenant_slug()) and status in ('sent', 'accepted'));/using (tenant_slug = (select public.portal_owner_tenant_slug()));/"
mutant "accept ignores expiry" "s/when r.valid_until is null or r.valid_until < v_today then 'expired'/when false then 'expired'/"
mutant "send ignores expiry" "s/if new.valid_until is null or new.valid_until < v_today then raise/if false then raise/"
mutant "freeze is a no-op" "s/raise exception 'portal_proposal_locked_column';/null;/"
mutant "second accept writes again" "s/if r.status = 'accepted' then$/if false then/"
mutant "repeat accept leaves no event" "s/values (r.id, r.tenant_slug, 'accept_refused', 'owner', v_uid, r.revision, 'already_accepted');/select r.id, r.tenant_slug, 'accept_refused', 'owner', v_uid, r.revision, 'already_accepted' where false;/"
mutant "history may be rewritten" "s/raise exception 'portal_proposal_events_append_only';/return null;/"
mutant "accept without the function" "s/or (old.status = 'sent' and new.status = 'accepted' and v_accepting)/or (old.status = 'sent' and new.status = 'accepted')/"
mutant "insert an accepted row" "s/raise exception 'portal_proposal_bad_insert';/null;/"
mutant "client reads founder_id" "s/^grant select (id, tenant_slug, slug, status,/grant select (id, tenant_slug, slug, founder_id, status,/"
mutant "FORCE row level security dropped" "s/^alter table public.portal_proposals force row level security;//"
mutant "stale revision accepted" "s/when r.revision <> p_revision then 'changed'/when false then 'changed'/"
mutant "withdraw keeps the old revision" "s/new.revision := old.revision + 1;/null;/"
mutant "refusal leaves no event" "s/values (r.id, r.tenant_slug, 'accept_refused', 'owner', v_uid, r.revision, v_code);/select r.id, r.tenant_slug, 'accept_refused', 'owner', v_uid, r.revision, v_code where false;/"

# 4. planted defects in the service_role follow-up migration (FIX): each must turn the proof red too
fix_mutant() { # label, sed expression applied to the FIX migration
  local name="fixmut$RANDOM"
  sed -e "$2" "$FIX" > "$WORK/fix-mutant.sql"
  if cmp -s "$FIX" "$WORK/fix-mutant.sql"; then echo "FAIL  mutant did not change the follow-up migration: $1"; FAILS=$((FAILS+1)); return; fi
  fresh_db "$name" || { FAILS=$((FAILS+1)); return; }
  if ! apply_all "$name" "$SUBJECT" "$WORK/fix-mutant.sql"; then echo "FAIL  mutant did not apply (no verdict): $1"; FAILS=$((FAILS+1)); return; fi
  if proof_ok "$name"; then echo "FAIL  proof stayed green on mutant: $1"; FAILS=$((FAILS+1))
  else echo "RED-AS-EXPECTED  $1"; fi
}
fix_mutant "service_role keeps the platform default table rights" "s/^revoke all on table public.portal_proposals, public.portal_proposal_events from service_role;$//"
fix_mutant "service_role may run the accept function" "s/^revoke all on function public.portal_accept_proposal(uuid, integer, text, text) from service_role;$//"
fix_mutant "service_role may write an acceptance column" "s/^grant update (scope, presentation, valid_until, schema_version, status, sow_url,/grant update (scope, presentation, valid_until, schema_version, status, accepted_name, sow_url,/"
fix_mutant "service_role regains delete" "s/^grant select on table public.portal_proposals, public.portal_proposal_events to service_role;$/grant select, delete on table public.portal_proposals, public.portal_proposal_events to service_role;/"

if [ $FAILS -eq 0 ]; then echo "PORTAL_PROPOSAL_DB_PROOF_ALL_PASS"; exit 0; fi
echo "PORTAL_PROPOSAL_DB_PROOF_FAILURES=$FAILS"; exit 1
