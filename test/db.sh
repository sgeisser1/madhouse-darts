#!/bin/bash
# Tests supabase/schema.sql on a throwaway local database, through PostgREST like the app. Never touches the real one.
# Needs Postgres 16+ (PGBIN) and the PostgREST binary (POSTGREST). Run as root or as a normal user: test/db.sh
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | tail -1)}; POSTGREST=${POSTGREST:-postgrest}
D=$(mktemp -d); W=(); [ "$(id -u)" = 0 ] && { chown nobody "$D"; W=(setpriv --reuid=nobody --regid=nogroup --clear-groups); }
cleanup() { [ -n "${API:-}" ] && kill "$API" 2>/dev/null; "${W[@]}" "$PGBIN/pg_ctl" -D "$D/db" -m immediate stop >/dev/null 2>&1; rm -rf "$D"; }; trap cleanup EXIT
"${W[@]}" "$PGBIN/initdb" -D "$D/db" -U postgres -A trust >/dev/null
"${W[@]}" "$PGBIN/pg_ctl" -D "$D/db" -o "-p 5499 -k $D -c listen_addresses=127.0.0.1" -l "$D/log" -w start >/dev/null
Q() { psql -h 127.0.0.1 -p 5499 -U postgres -qAt -v ON_ERROR_STOP=1 "$@"; }
Q -c "create schema extensions; create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public, extensions to anon, authenticated, service_role"
[ -n "${OLD:-}" ] && git show "$OLD:supabase/schema.sql" | Q -f - 2>/dev/null && Q -c "select register_player('00000000-0000-4000-8000-000000000001', 'Old', 'pass1')" >/dev/null   # OLD=<commit>: upgrade from that schema, with a player in it
for i in 1 2; do Q -f supabase/schema.sql 2>/dev/null; done   # has to run any number of times
[ -n "${OLD:-}" ] || Q -c "insert into players (id, name, pass_hash) values ('00000000-0000-4000-8000-000000000001', 'Old', extensions.crypt('pass1', extensions.gen_salt('bf')))"
Q -c "insert into invites (code, uses, expires_at) values ('GOODCODE', 2, now() + interval '1 day'), ('OVERDUE2', 5, now() - interval '1 day')"
PGRST_DB_URI="postgres://postgres@127.0.0.1:5499/postgres" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_SERVER_PORT=5498 "$POSTGREST" >"$D/api" 2>&1 & API=$!
for i in $(seq 100); do [ "$(curl -s -o /dev/null -w "%{http_code}" 127.0.0.1:5498/)" = 200 ] && break; sleep .1; done
n=0; ok() { local out; out=$(curl -s -w ' %{http_code}' -H 'Content-Type: application/json' ${3:+-d "$3"} "127.0.0.1:5498/$2"); [[ $out == *$4* ]] || { echo "FAIL $1: $out"; exit 1; }; n=$((n + 1)); }
reg() { echo "{\"p_id\": \"$(cat /proc/sys/kernel/random/uuid)\", \"p_name\": \"$1\", \"p_pass\": \"secret\"${2:+, \"p_code\": \"$2\"}}"; }
log() { echo "{\"p_name\": \"$1\", \"p_pass\": \"$2\"}"; }
ok 'old app without code'   rpc/register_player "$(reg Nope)" 'need an invite code'
ok 'wrong code'             rpc/register_player "$(reg Nope WRONG)" 'not valid'
ok 'expired code'           rpc/register_player "$(reg Nope OVERDUE2)" 'not valid'
ok 'name taken'             rpc/register_player "$(reg old GOODCODE)" 'already taken'
ok 'code, written loosely'  rpc/register_player "$(reg Ann 'good-code ')" '"token"'
ok 'code, second use'       rpc/register_player "$(reg Ben GOODCODE)" '"token"'
ok 'code used up'           rpc/register_player "$(reg Cid GOODCODE)" 'not valid'
ok 'login'                  rpc/login_player "$(log ' OLD ' pass1)" '"name" : "Old"'
for t in invites login_fails players; do ok "$t locked" "$t?select=*" '' 'permission denied'; done
for i in $(seq 10); do ok "try $i" rpc/login_player "$(log Old no)" 'Wrong name or password"} 400'; done
ok 'locked, right password' rpc/login_player "$(log old pass1)" 'Too many tries. Please wait 15 minutes"} 400'
ok 'others not locked'      rpc/login_player "$(log Ann secret)" '"token"'
Q -c "update login_fails set at = at - interval '16 minutes'"
ok 'open again'             rpc/login_player "$(log Old pass1)" '"token"'
[ "$(Q -c "select count(*) from login_fails where name = 'old'")" = 0 ] || { echo 'FAIL fails not cleared'; exit 1; }
echo "DB OK ($n checks)"
