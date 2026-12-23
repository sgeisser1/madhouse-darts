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
Q -c "create schema extensions; create role anon; create role authenticated; create role service_role bypassrls; alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role; grant usage on schema public, extensions to anon, authenticated, service_role"
OLDP="insert into players (id, name, pass_hash) values ('00000000-0000-4000-8000-000000000001', 'Old', extensions.crypt('pass1', extensions.gen_salt('bf')))"
[ -n "${OLD:-}" ] && { git show "$OLD:supabase/schema.sql" | Q -f - 2>/dev/null; Q -c "$OLDP"; }   # OLD=<commit>: upgrade from that schema, with a player in it
for i in 1 2; do Q -1 -f supabase/schema.sql 2>/dev/null; done   # has to run any number of times
[ -n "${OLD:-}" ] || Q -c "$OLDP"
Q -c "insert into invites (code, uses, expires_at) values ('GOODCODE', 2, now() + interval '1 day'), ('ACCOUNTS', 3, now() + interval '1 day'), ('OVERDUE2', 5, now() - interval '1 day')"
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

# accounts: get <field> <function> <body> prints one field of the answer
get() { curl -s -H 'Content-Type: application/json' -d "$3" "127.0.0.1:5498/rpc/$2" | grep -oP "\"$1\" ?: ?\"\K[^\"]+"; }
O=00000000-0000-4000-8000-000000000001; N=00000000-0000-4000-8000-000000000002; G=00000000-0000-4000-8000-00000000000a
row() { echo "{\"game_id\": \"$1\", \"player_id\": \"$2\", \"mode\": \"x01\", \"played_at\": \"2026-12-23T10:00:00Z\", \"won\": true, \"stats\": {}${3:+, \"token\": \"$3\"}}"; }
count() { [ "$(Q -c "$2")" = "$3" ] || { echo "FAIL $1: $(Q -c "$2")"; exit 1; }; n=$((n + 1)); }
for t in accounts devices links; do ok "$t locked" "$t?select=*" '' 'permission denied'; done
for f in 'sha {"p":"x"}' 'random_code {"n":5}' 'deny {"msg":"x"}' 'my_device {"p_key":"x"}' 'add_device {"p_account":null,"p_name":"x","p_pending":false}'; do ok "helper ${f%% *} hidden" "rpc/${f%% *}" "${f#* }" 'permission denied'; done
A='{"p_name": "Boss", "p_pass": "longsecret", "p_code": "accounts", "p_device": "Pixel"}'
ok 'account, bad code'      rpc/register_account "${A/accounts/nope}" 'not valid'
ok 'account, short pass'    rpc/register_account "${A/longsecret/short}" 'password 8+'
R=$(curl -s -H 'Content-Type: application/json' -d "$A" 127.0.0.1:5498/rpc/register_account); K=$(grep -oP '"key" ?: ?"\K\w+' <<<"$R"); REC=$(grep -oP '"recovery" ?: ?"\K\w+' <<<"$R")
[ ${#K} = 40 ] && [ ${#REC} = 16 ] || { echo "FAIL account: $R"; exit 1; }
ok 'account name taken'     rpc/register_account "${A/Boss/boss}" 'already taken'
count 'code kept'           "select uses from invites where code = 'ACCOUNTS'" 2
ok 'new profile'            rpc/create_player "{\"p_key\": \"$K\", \"p_id\": \"$N\", \"p_name\": \"New\"}" '"New"'
ok 'profile, wrong key'     rpc/create_player "{\"p_key\": \"x\", \"p_id\": \"$O\", \"p_name\": \"Bad\"}" 'signed out'
ok 'no password, no login'  rpc/login_player "$(log New '')" 'Wrong name or password'
ok 'info'                   rpc/account_info "{\"p_key\": \"$K\"}" '"password" : false'
T=$(get token login_player "$(log Old pass1)")
ok 'save by token, old app' rpc/save_results "{\"p_rows\": [$(row $G $O $T)]}" ' 204'
ok 'save by key'            rpc/save_results "{\"p_rows\": [$(row $G $N), $(row "${G/%a/b}" $O)], \"p_key\": \"$K\"}" ' 204'
count 'only own rows'       "select count(*) from results" 2
ok 'reset not managed'      rpc/reset_results "{\"p_id\": \"$O\", \"p_key\": \"$K\"}" 'Not your profile'
Q -c "set role service_role; update players set account_id = (select id from accounts where name = 'Boss') where name = 'Old'"
ok 'token may not reset'    rpc/reset_results "{\"p_id\": \"$O\", \"p_token\": \"$T\"}" 'Only the account'
ok 'token may not delete'   rpc/delete_player "{\"p_id\": \"$O\", \"p_token\": \"$T\"}" 'Only the account'
ok 'token still plays'      rpc/save_results "{\"p_rows\": [$(row "${G/%a/c}" $O $T)]}" ' 204'
count 'saved'               "select count(*) from results" 3
ok 'token deletes a match'  rpc/delete_game "{\"p_game\": \"${G/%a/c}\", \"p_id\": \"$O\", \"p_token\": \"$T\"}" ' 204'
ok 'key deletes a match'    rpc/delete_game "{\"p_game\": \"$G\", \"p_id\": \"$N\", \"p_key\": \"$K\"}" ' 204'
count 'matches gone'        "select count(*) from results" 0
ok 'profile password'       rpc/set_player_password "{\"p_key\": \"$K\", \"p_id\": \"$N\", \"p_pass\": \"play1\"}" ' 204'
ok 'loads elsewhere'        rpc/login_player "$(log New play1)" '"token"'
# a second account must not reach the first one's profiles
K2=$(get key register_account "${A/Boss/Other}")
ok 'foreign reset'          rpc/reset_results "{\"p_id\": \"$N\", \"p_key\": \"$K2\"}" 'Only the account'
ok 'foreign delete'         rpc/delete_player "{\"p_id\": \"$N\", \"p_key\": \"$K2\"}" 'Only the account'
ok 'foreign password'       rpc/set_player_password "{\"p_key\": \"$K2\", \"p_id\": \"$N\", \"p_pass\": \"hack1\"}" 'Only the account'
# one more phone by QR code
C=$(get code link_start "{\"p_key\": \"$K\"}"); P=$(get key link_claim "{\"p_code\": \"$C\", \"p_device\": \"Tablet\"}")
ok 'code works once'        rpc/link_claim "{\"p_code\": \"$C\", \"p_device\": \"Thief\"}" 'used up'
ok 'waits for the OK'       rpc/account_info "{\"p_key\": \"$P\"}" 'Waiting'
ok 'waiting may not create' rpc/create_player "{\"p_key\": \"$P\", \"p_id\": \"$G\", \"p_name\": \"Bad\"}" 'Waiting'
DEV=$(Q -c "select id from devices where pending")
ok 'only the owner allows'  rpc/link_answer "{\"p_key\": \"$K2\", \"p_id\": \"$DEV\", \"p_ok\": true}" 'too long'
ok 'allow'                  rpc/link_answer "{\"p_key\": \"$K\", \"p_id\": \"$DEV\", \"p_ok\": true}" ' 204'
ok 'second phone is in'     rpc/account_info "{\"p_key\": \"$P\"}" '"Tablet"'
ok 'foreign sign-out'       rpc/remove_device "{\"p_key\": \"$K2\", \"p_id\": \"$DEV\"}" ' 204'
ok 'sign it out'            rpc/remove_device "{\"p_key\": \"$K\", \"p_id\": \"$DEV\"}" ' 204'
ok 'signed out'             rpc/save_results "{\"p_rows\": [], \"p_key\": \"$P\"}" 'signed out'
C=$(get code link_start "{\"p_key\": \"$K\"}"); P=$(get key link_claim "{\"p_code\": \"$C\", \"p_device\": \"Thief\"}"); DEV=$(Q -c "select id from devices where pending")
ok 'say no'                 rpc/link_answer "{\"p_key\": \"$K\", \"p_id\": \"$DEV\", \"p_ok\": false}" ' 204'
ok 'refused'                rpc/account_info "{\"p_key\": \"$P\"}" 'signed out'
C=$(get code link_start "{\"p_key\": \"$K\"}"); Q -c "update links set expires_at = now()"
ok 'code too old'           rpc/link_claim "{\"p_code\": \"$C\", \"p_device\": \"Late\"}" 'too old'
# password, recovery code, deletion
L='{"p_name": " BOSS ", "p_pass": "longsecret", "p_device": "Old phone"}'; P=$(get key login_account "$L")
ok 'wrong old password'     rpc/change_password "{\"p_key\": \"$K\", \"p_old\": \"nope\", \"p_new\": \"newsecret\"}" 'Wrong password'
ok 'change password'        rpc/change_password "{\"p_key\": \"$K\", \"p_old\": \"longsecret\", \"p_new\": \"newsecret\"}" '"ok"'
ok 'others signed out'      rpc/account_info "{\"p_key\": \"$P\"}" 'signed out'
ok 'old password is dead'   rpc/login_account "$L" 'Wrong name or password'
ok 'wrong recovery code'    rpc/recover_account '{"p_name": "Boss", "p_recovery": "XXXX", "p_pass": "thirdsecret", "p_device": "x"}' 'Wrong name or recovery'
P=$(get key recover_account "{\"p_name\": \"boss\", \"p_recovery\": \"${REC:0:8}-${REC:8}\", \"p_pass\": \"thirdsecret\", \"p_device\": \"New phone\"}")
ok 'recovered'              rpc/account_info "{\"p_key\": \"$P\"}" '"New phone"'
ok 'lost phone is out'      rpc/account_info "{\"p_key\": \"$K\"}" 'signed out'
ok 'code works once'        rpc/recover_account "{\"p_name\": \"boss\", \"p_recovery\": \"$REC\", \"p_pass\": \"thirdsecret\", \"p_device\": \"x\"}" 'Wrong name or recovery'
for i in $(seq 9); do ok "account try $i" rpc/login_account "$L" 'Wrong name or password'; done
ok 'account locked'         rpc/login_account "${L/longsecret/thirdsecret}" 'Too many tries'
Q -c "delete from login_fails"
ok 'new recovery code'      rpc/new_recovery "{\"p_key\": \"$P\", \"p_pass\": \"thirdsecret\"}" '"recovery"'
ok 'delete, wrong password' rpc/delete_account "{\"p_key\": \"$P\", \"p_pass\": \"nope\"}" 'Wrong password'
ok 'delete account'         rpc/delete_account "{\"p_key\": \"$P\", \"p_pass\": \"thirdsecret\"}" '"ok"'
count 'profiles gone'       "select count(*) from players where name in ('Old', 'New')" 0
count 'others stay'         "select count(*) from accounts" 1
echo "DB OK ($n checks)"
