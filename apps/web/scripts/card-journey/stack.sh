#!/usr/bin/env bash
# A throwaway copy of everything a card buyer touches, on this computer only: the real migrations in a real Supabase Postgres, with
# PostgREST and GoTrue in front, and the built app. It never reaches a hosted database. Needs docker, node and pnpm.
#   stack.sh up      fresh database, every migration, build and serve the app on http://localhost:3015
#   stack.sh serve   restart the app only (after changing Stripe settings)
#   stack.sh break   stop the database building cards, as a fault; stack.sh mend puts it back
#   stack.sh down    remove the containers this script made
# Stripe: export CARD_STRIPE_SECRET_KEY (a TEST key; anything else is refused) and CARD_STRIPE_WEBHOOK_SECRET for a genuine test
# payment. Without them the journey signs its own events, which exercises our side but is NOT proof of payment.
set -euo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); WEB=$(cd "$HERE/../.." && pwd)
RUN=${CARD_JOURNEY_DIR:-${TMPDIR:-/tmp}/card-journey}; mkdir -p "$RUN"
NET=card-journey; DB=card-journey-db; AUTH=card-journey-auth; REST=card-journey-rest
DB_PORT=15432; export REST_PORT=13000 AUTH_PORT=19999 APP_PORT=3015 NEXT_PORT=3016
JWT=card-journey-local-secret-not-a-real-secret-001
FOUNDER=00000000-0000-4000-8000-00000000000a; FOUNDER_EMAIL=founder@card-journey.invalid; FOUNDER_PASSWORD=card-journey-local-only

stop_pid() { [[ -f "$RUN/$1.pid" ]] && kill "$(cat "$RUN/$1.pid")" 2>/dev/null || true; rm -f "$RUN/$1.pid"; }
# The container names are shared by the whole computer, so every command first checks who made what is there. A copy started from another
# CARD_JOURNEY_DIR, or one with no label, is refused; so is a docker that does not answer. "mine running" also needs the database to exist.
mine() {
  local all o; all=$(docker ps -a --format '{{.Names}} run={{.Label "card-journey.run"}}') || { echo "docker did not answer" >&2; exit 1; }
  all=$(grep -E "^($DB|$AUTH|$REST) " <<<"$all" || true)
  while IFS= read -r o; do [[ -z "$o" || "${o#* run=}" == "$RUN" ]] || { echo "not made by this run: $o; stop it from there" >&2; exit 1; }; done <<<"$all"
  [[ "${1:-}" != running ]] || grep -q "^$DB " <<<"$all" || { echo "this run has no database; use up" >&2; exit 1; }
}
down() { mine; stop_pid app; stop_pid gateway; docker rm -f "$REST" "$AUTH" "$DB" >/dev/null 2>&1 || true; docker network rm "$NET" >/dev/null 2>&1 || true; }
psqlc() { docker exec -i -e PGPASSWORD=postgres "$DB" psql -h 127.0.0.1 -v ON_ERROR_STOP=1 -q "$@"; }
wait_for() { for _ in $(seq "$2"); do curl -sf -o /dev/null "$1" && return 0; sleep 1; done; echo "no answer from $1" >&2; return 1; }
token() { node -e '
const c=require("crypto"),b=(o)=>Buffer.from(JSON.stringify(o)).toString("base64url")
const h=b({alg:"HS256",typ:"JWT"})+"."+b({iss:"card-journey",role:process.argv[1],iat:1798400000,exp:2113760000})
console.log(h+"."+c.createHmac("sha256",process.argv[2]).update(h).digest("base64url"))' "$1" "$JWT"; }

database() {
  docker network create "$NET" >/dev/null
  docker run -d --name "$DB" --label "card-journey.run=$RUN" --network "$NET" -p "127.0.0.1:$DB_PORT:5432" -e POSTGRES_PASSWORD=postgres supabase/postgres:15.8.1.085 >/dev/null
  # the image restarts once while it sets itself up, so wait for it to stay up
  local ok=0; for _ in $(seq 90); do if psqlc -U postgres -d postgres -c 'select 1' >/dev/null 2>&1; then ok=$((ok+1)); [[ $ok -ge 4 ]] && break; else ok=0; fi; sleep 1; done
  psqlc -U supabase_admin -d postgres -c "alter role authenticator password 'postgres'; alter role supabase_auth_admin password 'postgres'"
  docker run -d --name "$AUTH" --label "card-journey.run=$RUN" --network "$NET" -p "127.0.0.1:$AUTH_PORT:9999" -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 \
    -e API_EXTERNAL_URL="http://localhost:$APP_PORT/auth/v1" -e GOTRUE_DB_DRIVER=postgres \
    -e GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:postgres@$DB:5432/postgres" -e GOTRUE_SITE_URL="http://localhost:$APP_PORT" \
    -e GOTRUE_JWT_SECRET="$JWT" -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
    -e GOTRUE_MAILER_AUTOCONFIRM=true supabase/gotrue:v2.180.0 >/dev/null
  wait_for "http://127.0.0.1:$AUTH_PORT/health" 60
  # Storage is not part of this copy, so give its table the two columns the storage migrations name.
  psqlc -U supabase_admin -d postgres -c "alter table storage.buckets add column if not exists public boolean default false, add column if not exists file_size_limit bigint, add column if not exists allowed_mime_types text[]"
  curl -sf -o /dev/null -X POST "http://127.0.0.1:$AUTH_PORT/admin/users" -H "Authorization: Bearer $(token service_role)" -H 'Content-Type: application/json' \
    -d "{\"id\":\"$FOUNDER\",\"email\":\"$FOUNDER_EMAIL\",\"password\":\"$FOUNDER_PASSWORD\",\"email_confirm\":true,\"role\":\"authenticated\"}"
  # Every migration in order, except the two production does not have (read on 29/12/2026): one turns public.contacts into a view, where
  # production has a table (listed as held in scripts/db/migration-ledger-map.json), the other adds card_profiles.film_src.
  local f; for f in "$WEB"/supabase/migrations/[0-9]*.sql; do
    case "$f" in *20260630000000_crm_unify_contacts_view.sql|*20261123100000_card_profiles_film_src.sql) continue ;; esac
    psqlc -U postgres -d postgres -1 < "$f" > "$RUN/migrate.log" 2>&1 || { echo "migration failed: $(basename "$f")" >&2; grep -m3 ERROR "$RUN/migrate.log" >&2; exit 1; }
  done
  psqlc -U postgres -d postgres -c "insert into public.auth_allowlist (email) values ('$FOUNDER_EMAIL') on conflict do nothing"
  [[ "$(psqlc -U postgres -d postgres -Atc "select relkind from pg_class where oid='public.contacts'::regclass")" == r ]] || { echo "contacts is not a table" >&2; exit 1; }
  docker run -d --name "$REST" --label "card-journey.run=$RUN" --network "$NET" -p "127.0.0.1:$REST_PORT:3000" -e PGRST_DB_URI="postgres://authenticator:postgres@$DB:5432/postgres" \
    -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$JWT" -e PGRST_DB_EXTRA_SEARCH_PATH=public,extensions \
    postgrest/postgrest:v13.0.5 >/dev/null
}

app_env() {
  export NEXT_PUBLIC_SUPABASE_URL="http://localhost:$APP_PORT" NEXT_PUBLIC_SUPABASE_ANON_KEY="$(token anon)" SUPABASE_SERVICE_ROLE_KEY="$(token service_role)"
  export NEXT_PUBLIC_APP_URL="http://localhost:$APP_PORT" ANTHROPIC_API_KEY=not-used VAULT_ENCRYPTION_KEY=12345678901234567890123456789012
  export CRON_SECRET=card-journey-cron-secret FOUNDER_USER_ID="$FOUNDER" FOUNDER_ALLOWED_EMAILS="$FOUNDER_EMAIL" NEXT_TELEMETRY_DISABLED=1 CI=1
  export CARD_STRIPE_SECRET_KEY="${CARD_STRIPE_SECRET_KEY:-sk_test_not_a_real_key}" CARD_STRIPE_WEBHOOK_SECRET="${CARD_STRIPE_WEBHOOK_SECRET:-whsec_card_journey_local}" CARD_CHECKOUT_ENABLED=1
  case "$CARD_STRIPE_SECRET_KEY" in sk_test_*|rk_test_*|rkcs_test_*) ;; *) echo "CARD_STRIPE_SECRET_KEY is not a test key: refused" >&2; exit 1 ;; esac
  export MAILTRAP_API_KEY= SENDGRID_API_KEY= # nothing here may send an email: set and empty, so an .env.local cannot fill them in
}

serve() {
  app_env; stop_pid app; stop_pid gateway
  node "$HERE/gateway.mjs" > "$RUN/gateway.log" 2>&1 & echo $! > "$RUN/gateway.pid"
  cd "$WEB"; node node_modules/next/dist/bin/next start -p "$NEXT_PORT" > "$RUN/app.log" 2>&1 & echo $! > "$RUN/app.pid"
  wait_for "http://localhost:$APP_PORT/cards/order" 60
  cat > "$RUN/journey.env" <<EOF
APP=http://localhost:$APP_PORT
FOUNDER_EMAIL=$FOUNDER_EMAIL
FOUNDER_PASSWORD=$FOUNDER_PASSWORD
WEBHOOK_SECRET=$CARD_STRIPE_WEBHOOK_SECRET
CRON_SECRET=$CRON_SECRET
SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
SERVICE_KEY=$SUPABASE_SERVICE_ROLE_KEY
EOF
  chmod 600 "$RUN/journey.env"; echo "ready: http://localhost:$APP_PORT (settings in $RUN/journey.env)"
}

case "${1:-}" in
  up) down; database; (app_env; cd "$WEB"; pnpm run build > "$RUN/build.log" 2>&1 || { tail -20 "$RUN/build.log" >&2; exit 1; }); serve ;;
  serve) mine running; serve ;;
  break) mine running; psqlc -U postgres -d postgres -c 'revoke execute on function public.card_intake_to_client(uuid) from service_role' ;;
  mend) mine running; psqlc -U postgres -d postgres -c 'grant execute on function public.card_intake_to_client(uuid) to service_role' ;;
  down) down ;;
  *) echo "usage: stack.sh up|serve|break|mend|down" >&2; exit 2 ;;
esac
