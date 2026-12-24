#!/bin/bash
# The account screens (or: test/account.e2e.sh group, the groups and guests) on two "phones" (browsers) against a throwaway local database. Needs what test/db.sh needs, plus Playwright. SHOTS=<folder>: also takes screenshots.
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | tail -1)}; POSTGREST=${POSTGREST:-postgrest}
D=$(mktemp -d); W=(); [ "$(id -u)" = 0 ] && { chown nobody "$D"; W=(setpriv --reuid=nobody --regid=nogroup --clear-groups); }
cleanup() { kill ${API:-} ${WEB:-} 2>/dev/null || true; "${W[@]}" "$PGBIN/pg_ctl" -D "$D/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$D"; }; trap cleanup EXIT
"${W[@]}" "$PGBIN/initdb" -D "$D/db" -U postgres -A trust >/dev/null
"${W[@]}" "$PGBIN/pg_ctl" -D "$D/db" -o "-p ${PG:-5489} -k $D -c listen_addresses=127.0.0.1" -l "$D/log" -w start >/dev/null
export DB="psql -h 127.0.0.1 -p ${PG:-5489} -U postgres -qAt"
$DB -c "create schema extensions; create role anon; create role authenticated; create role service_role; grant usage on schema public, extensions to anon"
$DB -1 -f supabase/schema.sql 2>/dev/null
$DB -c "insert into invites (code, uses, expires_at) values ('TESTCODE', 5, now() + interval '1 day'); insert into players (id, name, pass_hash) select gen_random_uuid(), n, extensions.crypt('play1', extensions.gen_salt('bf')) from unnest('{Roland,Jan}'::text[]) n"
PGRST_DB_URI="postgres://postgres@127.0.0.1:${PG:-5489}/postgres" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_SERVER_PORT=${REST:-5488} "$POSTGREST" >"$D/api" 2>&1 & API=$!
python3 -m http.server ${WEBP:-5487} -d www >/dev/null 2>&1 & WEB=$!
for i in $(seq 100); do [ "$(curl -s -o /dev/null -w "%{http_code}" 127.0.0.1:${REST:-5488}/)" = 200 ] && break; sleep .1; done
node test/${1:-account}.e2e.cjs
