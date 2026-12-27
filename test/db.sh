#!/bin/bash
# Tests supabase/schema.sql on a throwaway local database, through PostgREST like the app. Never touches the real one.
# Needs Postgres 16+ (PGBIN) and the PostgREST binary (POSTGREST). Run as root or as a normal user: test/db.sh
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | tail -1)}; POSTGREST=${POSTGREST:-postgrest}
D=$(mktemp -d); W=(); [ "$(id -u)" = 0 ] && { chown nobody "$D"; W=(setpriv --reuid=nobody --regid=nogroup --clear-groups); }
cleanup() { kill ${API:-} 2>/dev/null || true; "${W[@]}" "$PGBIN/pg_ctl" -D "$D/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$D"; }; trap cleanup EXIT
"${W[@]}" "$PGBIN/initdb" -D "$D/db" -U postgres -A trust >/dev/null
"${W[@]}" "$PGBIN/pg_ctl" -D "$D/db" -o "-p 5499 -k $D -c listen_addresses=127.0.0.1" -l "$D/log" -w start >/dev/null
Q() { psql -h 127.0.0.1 -p 5499 -U postgres -qAt -v ON_ERROR_STOP=1 "$@"; }
Q -c "create schema extensions; create role anon; create role authenticated; create role service_role bypassrls; alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role; grant usage on schema public, extensions to anon, authenticated, service_role"
OLDP="insert into players (id, name, pass_hash) values ('00000000-0000-4000-8000-000000000001', 'Old', extensions.crypt('pass1', extensions.gen_salt('bf')))"
[ -n "${OLD:-}" ] && { git show "$OLD:supabase/schema.sql" | Q -f - 2>/dev/null; Q -c "$OLDP"; }   # OLD=<commit>: upgrade from that schema, with a player in it
for i in 1 2; do Q -1 -f supabase/schema.sql 2> >(grep -v NOTICE >&2); done   # has to run any number of times
[ -n "${OLD:-}" ] || Q -c "$OLDP"
Q -c "insert into invites (code, uses, expires_at) values ('GOODCODE', 2, now() + interval '1 day'), ('ACCOUNTS', 3, now() + interval '1 day'), ('OVERDUE2', 5, now() - interval '1 day')"
PGRST_DB_URI="postgres://postgres@127.0.0.1:5499/postgres" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_SERVER_PORT=5498 "$POSTGREST" >"$D/api" 2>&1 & API=$!
for i in $(seq 100); do [ "$(curl -s -o /dev/null -w "%{http_code}" 127.0.0.1:5498/)" = 200 ] && break; sleep .1; done
trap 'echo "FAIL in line $LINENO"' ERR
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
ok 'match of others'        rpc/save_results "{\"p_rows\": [$(row $G $N)], \"p_key\": \"$K\"}" ' 204'
count 'stays as it was'     "select count(*) from results" 1
ok 'date out of range'      rpc/save_results "{\"p_rows\": [$(row ${G/%a/c} $N | sed 's/2026-12-23/1999-01-01/')], \"p_key\": \"$K\"}" 'cannot be saved'
ok 'save by key'            rpc/save_results "{\"p_rows\": [$(row $G $O $T), $(row $G $N), $(row "${G/%a/b}" $O)], \"p_key\": \"$K\"}" ' 204'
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
# groups: K2 (Other) runs one, KM (Mate) joins with a player, a tablet only plays, X is a stranger
Q -c "insert into invites (code, uses, expires_at) values ('GROUPS22', 1, now() + interval '1 day'); update accounts set founder = true where name = 'Other'"
KM=$(get key register_account "$(sed 's/Boss/Mate/; s/accounts/groups22/' <<<"$A")")
for t in groups group_players group_phones group_admins group_notes group_news guests codes; do ok "$t locked" "$t?select=*" '' 'permission denied'; done
for f in 'playable {"a":null,"ph":"x"}' 'groups_of {"a":null,"ph":"x"}' 'new_code {"p_kind":"guest","p_group":null,"p_player":null,"p_uses":1,"p_for":"1 day"}' 'open_code {"p_code":"x","p_kind":null}' 'admin_of {"p_key":"x","p_group":null}'; do ok "helper ${f%% *} hidden" "rpc/${f%% *}" "${f#* }" 'permission denied'; done
PA=00000000-0000-4000-8000-0000000000a1; PB=00000000-0000-4000-8000-0000000000b1; PC=00000000-0000-4000-8000-0000000000c1; TAB=tablet-tablet-tablet-tablet-tablet-1; X=strangestrangestrangestrangestrange; JAN=janjanjanjanjanjanjanjanjanjanjanjanjan
ok 'Ada'  rpc/create_player "{\"p_key\": \"$K2\", \"p_id\": \"$PA\", \"p_name\": \"Ada\"}" '"Ada"'
ok 'Bob'  rpc/create_player "{\"p_key\": \"$KM\", \"p_id\": \"$PB\", \"p_name\": \"Bob\"}" '"Bob"'
ok 'Cleo' rpc/create_player "{\"p_key\": \"$KM\", \"p_id\": \"$PC\", \"p_name\": \"Cleo\"}" '"Cleo"'
for x in "$PA $K2 1" "$PB $KM 2" "$PC $KM 3"; do set -- $x; ok "game $3" rpc/save_results "{\"p_rows\": [$(row "${G/%0a/1$3}" $1)], \"p_key\": \"$2\"}" ' 204'; done
sees() {   # sees <name> <who> <more> <players whose rows come back>
  local a r; a=$(curl -s -H 'Content-Type: application/json' -d "{\"p_ids\": [\"$PA\", \"$PB\", \"$PC\"]${3:-}, $2}" 127.0.0.1:5498/rpc/load_results); [[ $a == \[* ]] || { echo "FAIL $1: $a"; exit 1; }
  r=$({ grep -oP '"player_id": ?"\K[^"]+' <<<"$a" || true; } | sed "s/$PA/A/; s/$PB/B/; s/$PC/C/" | sort | tr -d '\n'); [ "$r" = "$4" ] || { echo "FAIL $1: sees '$r', not '$4'"; exit 1; }; n=$((n + 1))
}
sees 'only own'       "\"p_key\": \"$K2\"" '' A
sees 'stranger'       "\"p_phone\": \"$X\"" '' ''
sees 'nobody'         '"p_off": 0' '' ''
sees 'wrong token'    '"p_off": 0' ", \"p_tokens\": {\"$PA\": \"$PB\"}" ''
sees 'token'          '"p_off": 0' ", \"p_tokens\": {\"$PA\": \"$(Q -c "select token from players where id = '$PA'")\"}" A
ok 'not a founder'    rpc/group_create "{\"p_key\": \"$KM\", \"p_name\": \"Club\"}" 'cannot start groups'
GR=$(curl -s -H 'Content-Type: application/json' -d "{\"p_key\": \"$K2\", \"p_name\": \"Office\"}" 127.0.0.1:5498/rpc/group_create | tr -d '"')
ok 'rename: admin only' rpc/group_rename "{\"p_key\": \"$KM\", \"p_group\": \"$GR\", \"p_name\": \"Bad\"}" 'Only the owner'
ok 'rename: too long' rpc/group_rename "{\"p_key\": \"$K2\", \"p_group\": \"$GR\", \"p_name\": \"123456789012345678901\"}" '2 to 20'
ok 'rename'           rpc/group_rename "{\"p_key\": \"$K2\", \"p_group\": \"$GR\", \"p_name\": \" Heirs \"}" ' 204'
count 'new name'      "select name from groups" Heirs; Q -c "update groups set name = 'Office'"
ok 'code: admin only' rpc/group_code "{\"p_key\": \"$KM\", \"p_group\": \"$GR\", \"p_new\": false}" 'Only the admin'
C=$(get code group_code "{\"p_key\": \"$K2\", \"p_group\": \"$GR\", \"p_new\": false}")
ok 'same code again'  rpc/group_code "{\"p_key\": \"$K2\", \"p_group\": \"$GR\", \"p_new\": false}" "$C"
ok 'what is it'       rpc/code_info "{\"p_code\": \"$C\"}" '"Office"'
ok 'wrong code'       rpc/code_info '{"p_code": "ABCD"}' 'too old'
join() { echo "{\"p_code\": $1, \"p_group\": $2, \"p_players\": [$3], \"p_key\": $4, \"p_phone\": \"$5\", \"p_device\": \"Tab\"}"; }
ok 'admin adds'       rpc/group_join "$(join null "\"$GR\"" "\"$PA\"" "\"$K2\"" $X)" '"Office"'
ok 'without a code'   rpc/group_join "$(join null "\"$GR\"" "\"$PB\"" "\"$KM\"" $JAN)" 'not in this group'
ok 'foreign player'   rpc/group_join "$(join "\"$C\"" null "\"$PA\"" "\"$KM\"" $JAN)" 'only add players you manage'
ok 'ask'              rpc/group_join "$(join "\"$C\"" null "\"$PB\"" "\"$KM\"" $JAN)" '"Office"'
sees 'waiting: no'    "\"p_key\": \"$KM\"" '' BC
sees 'admin: not yet' "\"p_key\": \"$K2\"" '' A
ok 'shown as waiting' rpc/play_info "{\"p_key\": \"$KM\", \"p_phone\": \"$JAN\"}" '"waiting" : [{"id"'
ok 'admin is asked'   rpc/play_info "{\"p_key\": \"$K2\", \"p_phone\": null}" '"name":"Bob","by":"Mate","kind":"player"'
ok 'ask with a note'  rpc/group_join "$(join "\"$C\"" null "\"$PB\"" "\"$KM\"" $JAN | sed 's/}$/, "p_note": " Hello, it is me "}/')" '"Office"'
ok 'note and phone'   rpc/play_info "{\"p_key\": \"$K2\", \"p_phone\": null}" '"phone":"Tab","note":"Hello, it is me"'
ok 'no self-accept'   rpc/group_accept "{\"p_key\": \"$KM\", \"p_group\": \"$GR\", \"p_id\": \"$PB\"}" 'Only the admin'
ok 'accept'           rpc/group_accept "{\"p_key\": \"$K2\", \"p_group\": \"$GR\", \"p_id\": \"$PB\"}" ' 204'
sees 'member'         "\"p_key\": \"$KM\"" '' ABC
sees 'admin: not Cleo' "\"p_key\": \"$K2\"" '' AB
ok 'member plays'     rpc/save_results "{\"p_rows\": [$(row "${G/%0a/21}" $PA), $(row "${G/%0a/21}" $PB)], \"p_key\": \"$KM\"}" ' 204'
count 'both rows'     "select count(*) from results where game_id = '${G/%0a/21}'" 2
ok 'member: no reset' rpc/reset_results "{\"p_id\": \"$PA\", \"p_key\": \"$KM\"}" 'Only the account'
ok 'tablet asks'      rpc/group_join "$(join "\"$C\"" null '' null $TAB)" '"Office"'
sees 'tablet waits'   "\"p_phone\": \"$TAB\"" '' ''
ok 'accept tablet'    rpc/group_accept "{\"p_key\": \"$K2\", \"p_group\": \"$GR\", \"p_id\": \"$(Q -c 'select id from group_phones')\"}" ' 204'
count 'note is gone'  "select count(*) from group_players where note is not null or phone is not null" 0
ok 'rename: short'    rpc/rename_device "{\"p_name\": \" x \", \"p_phone\": \"$TAB\"}" '2 to 30'
ok 'rename: signed out' rpc/rename_device '{"p_name": "Thief", "p_key": "nope"}' 'signed out'
ok 'rename tablet'    rpc/rename_device "{\"p_name\": \" Bar tablet \", \"p_phone\": \"$TAB\"}" ' 204'
ok 'rename phone'     rpc/rename_device "{\"p_name\": \"Mates phone\", \"p_key\": \"$KM\", \"p_phone\": \"$JAN\"}" ' 204'
count 'only its own'  "select (select string_agg(name, ',') from group_phones) || (select count(*) from devices where name = 'Mates phone')" 'Bar tablet1'
sees 'tablet sees'    "\"p_phone\": \"$TAB\"" '' AABB
ok 'tablet plays'     rpc/save_results "{\"p_rows\": [$(row "${G/%0a/22}" $PA), $(row "${G/%0a/22}" $PC)], \"p_phone\": \"$TAB\"}" ' 204'
count 'group only'    "select count(*) from results where game_id = '${G/%0a/22}'" 1
ok 'tablet deletes'   rpc/delete_game "{\"p_game\": \"${G/%0a/22}\", \"p_id\": \"$PA\", \"p_phone\": \"$TAB\"}" ' 204'
ok 'stranger: no'     rpc/delete_game "{\"p_game\": \"${G/%0a/21}\", \"p_id\": \"$PA\", \"p_phone\": \"$X\"}" 'Not your match'
ok 'tablet sees no asks' rpc/play_info "{\"p_key\": null, \"p_phone\": \"$TAB\"}" '"asks" : null, "seats" : null'
ok 'member no kick'   rpc/group_remove "{\"p_group\": \"$GR\", \"p_ids\": [\"$PA\"], \"p_key\": \"$KM\", \"p_phone\": \"$JAN\"}" ' 204'
count 'Ada stays'     "select count(*) from group_players where player_id = '$PA'" 1
ok 'admin may not go' rpc/group_remove "{\"p_group\": \"$GR\", \"p_ids\": null, \"p_key\": \"$K2\", \"p_phone\": null}" 'someone else the owner'
TK="{\"$PA\": \"$(Q -c "select token from players where id = '$PA'")\"}"; OLDPH=oldphoneoldphoneoldphoneoldphone1
ok 'offer by token'   rpc/play_info "{\"p_key\": null, \"p_phone\": \"$OLDPH\", \"p_tokens\": $TK}" '"offers" : [{"id"'
ok 'no offer: wrong'  rpc/play_info "{\"p_key\": null, \"p_phone\": \"$OLDPH\", \"p_tokens\": {\"$PA\": \"$PB\"}}" '"offers" : []'
ok 'no way in: wrong' rpc/group_join "$(join null "\"$GR\"" '' null $OLDPH | sed "s/}\$/, \"p_tokens\": {\"$PA\": \"$PB\"}}/")" 'not in this group'
ok 'ask by token'     rpc/group_join "$(join null "\"$GR\"" '' null $OLDPH | sed "s/}\$/, \"p_tokens\": $TK}/")" '"Office"'
ok 'still has to wait' rpc/play_info "{\"p_key\": null, \"p_phone\": \"$OLDPH\", \"p_tokens\": $TK}" '"groups" : [], "waiting" : [{"id"'
Q -c "delete from group_phones where pending"
# a second admin, named by the owner (K2). Tablet and Mate write to them
dep() { echo "{\"p_key\": \"$1\", \"p_group\": \"$GR\", \"p_player\": \"$2\", \"p_on\": $3}"; }
acc() { echo "{\"p_key\": \"$1\", \"p_group\": \"$GR\", \"p_id\": \"$2\"}"; }
rem() { echo "{\"p_group\": \"$GR\", \"p_ids\": $1, \"p_key\": \"$2\", \"p_phone\": \"$JAN\"}"; }
note() { echo "{\"p_group\": \"$GR\", \"p_text\": \"$1\", $2}"; }
shut() { echo "{\"p_id\": \"$1\", \"p_reply\": $2, $3}"; }
ok 'deputy: owner only' rpc/group_deputy "$(dep $KM $PB true)" 'Only the owner'
ok 'deputy: not self' rpc/group_deputy "$(dep $K2 $PA true)" 'another member'
ok 'note: stranger'   rpc/group_note "$(note hi "\"p_phone\": \"$X\"")" 'not in this group'
ok 'note: empty'      rpc/group_note "$(note '  ' "\"p_phone\": \"$TAB\"")" '1 to 300'
ok 'note: tablet'     rpc/group_note "$(note 'More darts please' "\"p_phone\": \"$TAB\"")" ' 204'
ok 'note: member'     rpc/group_note "$(note 'Game on Friday?' "\"p_key\": \"$KM\", \"p_phone\": \"$JAN\"")" ' 204'
ok 'owner reads'      rpc/play_info "{\"p_key\": \"$K2\", \"p_phone\": null}" '"name" : "Bar tablet", "text" : "More darts please"'
ok 'member reads not' rpc/play_info "{\"p_key\": \"$KM\", \"p_phone\": \"$JAN\"}" '"notes" : null'
N1=$(Q -c "select id from group_notes where account_id is null"); N2=$(Q -c "select id from group_notes where account_id is not null")
ok 'answer: no admin' rpc/group_note_close "$(shut $N1 '"ha"' "\"p_key\": \"$KM\", \"p_phone\": \"$JAN\"")" 'gone'
ok 'answer own: no'   rpc/group_note_close "$(shut $N2 '"ha"' "\"p_key\": \"$KM\", \"p_phone\": \"$JAN\"")" 'Only the admins'
ok 'close: stranger'  rpc/group_note_close "$(shut $N1 null "\"p_phone\": \"$X\"")" 'gone'
ok 'answer'           rpc/group_note_close "$(shut $N1 '"Coming"' "\"p_key\": \"$K2\", \"p_phone\": \"$OLDPH\"")" ' 204'
ok 'tablet reads it'  rpc/play_info "{\"p_key\": null, \"p_phone\": \"$TAB\"}" '"reply" : "Coming", "by" : "Other"'
ok 'only the tablet'  rpc/play_info "{\"p_key\": \"$KM\", \"p_phone\": \"$JAN\"}" '"replies" : []'
ok 'answered: over'   rpc/group_note_close "$(shut $N1 null "\"p_key\": \"$K2\", \"p_phone\": \"$OLDPH\"")" 'gone'
ok 'tablet is done'   rpc/group_note_close "$(shut $N1 null "\"p_phone\": \"$TAB\"")" ' 204'
ok 'name an admin'    rpc/group_deputy "$(dep $K2 $PB true)" ' 204'
ok 'deputy sees'      rpc/play_info "{\"p_key\": \"$KM\", \"p_phone\": \"$JAN\"}" '"admin" : true, "owner" : false'
ok 'both listed'      rpc/play_info "{\"p_key\": null, \"p_phone\": \"$TAB\"}" '"Other", "Mate"'
ok 'deputy: no names' rpc/group_deputy "$(dep $KM $PB false)" 'Only the owner'
ok 'deputy: no hand-over' rpc/group_admin "{\"p_key\": \"$KM\", \"p_group\": \"$GR\", \"p_player\": \"$PB\"}" 'Only the owner'
ok 'deputy: no rename' rpc/group_rename "{\"p_key\": \"$KM\", \"p_group\": \"$GR\", \"p_name\": \"Bad\"}" 'Only the owner'
ok 'deputy invites'   rpc/group_code "{\"p_key\": \"$KM\", \"p_group\": \"$GR\", \"p_new\": false}" '"code"'
ok 'deputy: asks'     rpc/group_join "$(join null "\"$GR\"" '' null $OLDPH | sed "s/}\$/, \"p_tokens\": $TK}/")" '"Office"'
ok 'deputy accepts'   rpc/group_accept "$(acc $KM $(Q -c 'select id from group_phones where pending'))" ' 204'
ok 'too late'         rpc/group_accept "$(acc $K2 $(Q -c "select id from group_phones where key_hash = encode(sha256('$OLDPH'), 'hex')"))" 'request is gone'
ok 'news: accepted by' rpc/play_info "{\"p_key\": \"$K2\", \"p_phone\": null}" '"name" : "Tab", "by" : "Mate"'
ok 'news: member'     rpc/play_info "{\"p_key\": null, \"p_phone\": \"$TAB\"}" '"name" : "Tab", "by" : null'
ok 'news: not own'    rpc/play_info "{\"p_key\": null, \"p_phone\": \"$OLDPH\"}" '"news" : []'
ok 'deputy kicks'     rpc/group_remove "$(rem "[\"$(Q -c "select id from group_phones where key_hash = encode(sha256('$OLDPH'), 'hex')")\"]" $KM)" ' 204'
ok 'deputy vs owner'  rpc/group_remove "$(rem "[\"$PA\"]" $KM)" ' 204'
count 'owner stays'   "select count(*) from group_players where player_id = '$PA'" 1
count 'phone is out'  "select count(*) from group_phones" 1
ok 'deputy leaves'    rpc/group_remove "$(rem null $KM)" ' 204'
count 'nobody else'   "select (select count(*) from group_players) || ',' || (select count(*) from group_phones)" 1,1
ok 'no rights left'   rpc/group_code "{\"p_key\": \"$KM\", \"p_group\": \"$GR\", \"p_new\": false}" 'Only the admins'
ok 'comes back'       rpc/group_join "$(join "\"$(get code group_code "{\"p_key\": \"$K2\", \"p_group\": \"$GR\", \"p_new\": false}")\"" null "\"$PB\"" "\"$KM\"" $JAN)" '"Office"'
ok 'has to wait'      rpc/group_accept "$(acc $KM $PB)" 'Only the admins'
ok 'accepted'         rpc/group_accept "$(acc $K2 $PB)" ' 204'
ok 'a plain member'   rpc/play_info "{\"p_key\": \"$KM\", \"p_phone\": \"$JAN\"}" '"admin" : false, "owner" : false'
C=$(get code group_code "{\"p_key\": \"$K2\", \"p_group\": \"$GR\", \"p_new\": false}"); Q -c "delete from group_notes"
ok 'delete: no'       rpc/group_delete "{\"p_key\": \"$KM\", \"p_group\": \"$GR\"}" 'Only the owner'
# a group code invites to an account
ok 'account by code'  rpc/register_account "$(sed "s/Boss/Newbie/; s/accounts/$C/" <<<"$A")" '"recovery"'
C2=$(get code group_code "{\"p_key\": \"$K2\", \"p_group\": \"$GR\", \"p_new\": true}")
ok 'old code dead'    rpc/code_info "{\"p_code\": \"$C\"}" 'too old'
ok 'not for old way'  rpc/register_player "$(reg Nope "$C2")" 'not valid'
# guest: Cleo on a phone that knows nobody
gu() { get code guest_start "{\"p_key\": \"$KM\", \"p_player\": \"$PC\"}"; }
ok 'guest: own only'  rpc/guest_start "{\"p_key\": \"$K2\", \"p_player\": \"$PC\"}" 'Only the account'
C=$(gu); ok 'guest'   rpc/guest_claim "{\"p_code\": \"$C\", \"p_phone\": \"$X\"}" '"Cleo"'
ok 'guest code once'  rpc/guest_claim "{\"p_code\": \"$C\", \"p_phone\": \"$TAB\"}" 'used up'
ok 'guest needs key'  rpc/guest_claim "{\"p_code\": \"$(gu)\", \"p_phone\": null}" 'no key'
sees 'guest seen'     "\"p_phone\": \"$X\"" '' C
ok 'guest: no invite' rpc/register_account "$(sed "s/Boss/Bad/; s/accounts/$(gu)/" <<<"$A")" 'not valid'
Q -c "update guests set until = '2026-12-23T12:00:00Z'"; Q -c "update guests set until = now() - interval '1 hour'"
sees 'day is over'    "\"p_phone\": \"$X\"" '' ''
late() { row "$1" $PC | sed "s/2026-12-23T10:00:00Z/$2/"; }
ok 'late upload'      rpc/save_results "{\"p_rows\": [$(late "${G/%0a/31}" "$(date -u -d '-2 hours' +%FT%TZ)"), $(late "${G/%0a/32}" "$(date -u +%FT%TZ)")], \"p_phone\": \"$X\"}" ' 204'
count 'in time only'  "select count(*) from results where game_id in ('${G/%0a/31}', '${G/%0a/32}')" 1
ok 'short phone key'  rpc/guest_claim "{\"p_code\": \"x\", \"p_phone\": \"short\"}" 'too old'
# hand over Bob to the admin
ok 'give: own only'   rpc/give_start "{\"p_key\": \"$K2\", \"p_player\": \"$PB\"}" 'Only the account'
C=$(get code give_start "{\"p_key\": \"$KM\", \"p_player\": \"$PB\"}")
ok 'not to oneself'   rpc/give_claim "{\"p_key\": \"$KM\", \"p_code\": \"$C\"}" 'manage this player already'
ok 'claim'            rpc/give_claim "{\"p_key\": \"$K2\", \"p_code\": \"$C\"}" ' 204'
ok 'claimed once'     rpc/give_claim "{\"p_key\": \"$K2\", \"p_code\": \"$C\"}" 'used up'
ok 'not before yes'   rpc/reset_results "{\"p_id\": \"$PB\", \"p_key\": \"$K2\"}" 'Only the account'
ok 'claimer: no yes'  rpc/give_answer "{\"p_key\": \"$K2\", \"p_player\": \"$PB\", \"p_ok\": true}" 'Only the account'
ok 'manager is asked' rpc/play_info "{\"p_key\": \"$KM\", \"p_phone\": null}" '"to" : "Other"'
ok 'yes'              rpc/give_answer "{\"p_key\": \"$KM\", \"p_player\": \"$PB\", \"p_ok\": true}" ' 204'
ok 'old one is out'   rpc/reset_results "{\"p_id\": \"$PB\", \"p_key\": \"$KM\"}" 'Only the account'
sees 'left with Bob'  "\"p_key\": \"$KM\"" '' CC
# name clips: only for phones that may play with the player, and only what they do not have yet
Q -c "set role service_role; insert into player_clips (player_id, voice, key, say, mp3) values ('$PB', 'caller', 'win', 'Bob', 'QUJD')"
ok 'clips locked'     'player_clips?select=*' '' 'permission denied'
ok 'clip of my player' rpc/load_clips "{\"p_ids\": [\"$PB\"], \"p_key\": \"$K2\"}" '"mp3":"QUJD"'
[ "$(curl -s -H 'Content-Type: application/json' -d "{\"p_ids\": [\"$PB\"], \"p_key\": \"$KM\"}" 127.0.0.1:5498/rpc/load_clips)" = '[]' ] || { echo 'FAIL clip for a stranger'; exit 1; }
[ "$(curl -s -H 'Content-Type: application/json' -d "{\"p_ids\": [\"$PB\"], \"p_key\": \"$K2\", \"p_have\": [\"$(Q -c "select v from player_clips")\"]}" 127.0.0.1:5498/rpc/load_clips)" = '[]' ] || { echo 'FAIL clip sent twice'; exit 1; }
C=$(get code give_start "{\"p_key\": \"$K2\", \"p_player\": \"$PB\"}"); KN=$(get key register_account "$(sed "s/Boss/Bobby/; s/accounts/$C/" <<<"$A")")
ok 'invited by it'    rpc/give_claim "{\"p_key\": \"$KN\", \"p_code\": \"$C\"}" ' 204'
ok 'yes again'        rpc/give_answer "{\"p_key\": \"$K2\", \"p_player\": \"$PB\", \"p_ok\": true}" ' 204'
ok 'pass on admin'    rpc/group_admin "{\"p_key\": \"$K2\", \"p_group\": \"$GR\", \"p_player\": \"$PB\"}" ' 204'
ok 'admin no more'    rpc/group_delete "{\"p_key\": \"$K2\", \"p_group\": \"$GR\"}" 'Only the owner'
ok 'admin leaves'     rpc/delete_account "{\"p_key\": \"$KN\", \"p_pass\": \"longsecret\"}" '"ok"'
count 'group lives on' "select a.name from groups g join accounts a on a.id = g.admin_id" Other
ok 'delete group'     rpc/group_delete "{\"p_key\": \"$K2\", \"p_group\": \"$GR\"}" ' 204'
sees 'tablet is out'  "\"p_phone\": \"$TAB\"" '' ''
# older apps: read the table until min_build is 65, then an error and never an empty list
ok 'old app reads'    'results?select=game_id&limit=1' '' '"game_id"'
Q -c "set role service_role; update app_config set min_build = 65"
ok 'old app must update' 'results?select=game_id&limit=1' '' 'Please update the app'
ok 'for one player too' "results?select=*&player_id=in.($PC)&order=played_at,game_id" '' 'Please update the app'
want=$(tr '\n' ' ' < supabase/schema.sql | grep -oP 'grant execute on function \K.*?(?= to anon)' | tr -d ' ' | tr ',' '\n' | sort)
have=$(Q -c "select distinct proname from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute') and proname <> 'old_app_may_read'" | sort)
[ "$want" = "$have" ] || { echo 'FAIL open functions differ from the list:'; diff <(echo "$want") <(echo "$have"); exit 1; }
# limits, separate counters, new tokens
D1=$(cat /proc/sys/kernel/random/uuid); fb() { echo "{\"p_device\": \"$D1\", \"p_player\": null, \"p_kind\": \"idea\", \"p_text\": \"hello\", \"p_context\": $1}"; }
ok 'feedback'         rpc/send_feedback "$(fb '{"view": "game"}')" ' 200'
Q -c "insert into feedback (device, kind, text) select '$D1', 'idea', 'x' from generate_series(1, 29)"
ok 'feedback limit'   rpc/send_feedback "$(fb '{}')" 'Too many messages'
Q -c "insert into invites (code, uses, expires_at) values ('LENACODE', 1, now() + interval '1 day')"
R=$(curl -s -H 'Content-Type: application/json' -d "$(sed "s/Boss/Lena/; s/accounts/LENACODE/" <<<"$A")" 127.0.0.1:5498/rpc/register_account); RC=$(grep -oP '"recovery" ?: ?"\K[^"]+' <<<"$R"); RK=$(grep -oP '"key" ?: ?"\K[^"]+' <<<"$R")
Q -c "insert into login_fails (name) select 'account lena' from generate_series(1, 10)"
ok 'login waits'      rpc/login_account '{"p_name": "Lena", "p_pass": "longsecret", "p_device": "x"}' 'Too many tries'
ok 'own phone goes on' rpc/new_recovery "{\"p_key\": \"$RK\", \"p_pass\": \"wrongwrong\"}" 'Wrong password'
ok 'recovery goes on' rpc/recover_account "{\"p_name\": \"Lena\", \"p_recovery\": \"$RC\", \"p_pass\": \"longsecret2\", \"p_device\": \"x\"}" '"key"'
RK=$(Q -c "delete from login_fails" -c "select 1" >/dev/null; get key login_account '{"p_name": "Lena", "p_pass": "longsecret2", "p_device": "x"}'); LP=$(cat /proc/sys/kernel/random/uuid)
ok 'profile of Lena'  rpc/create_player "{\"p_key\": \"$RK\", \"p_id\": \"$LP\", \"p_name\": \"Lenchen\"}" 'Lenchen'
T1=$(Q -c "select token from players where id = '$LP'")
ok 'new password'     rpc/set_player_password "{\"p_key\": \"$RK\", \"p_id\": \"$LP\", \"p_pass\": \"other\"}" ' 204'
count 'new token'     "select count(*) from players where id = '$LP' and token <> '$T1'" 1
ok 'rating is ours'  rpc/elo_rate '{"p_kicker": true, "p_from": "2026-01-01"}' 'permission denied'
[ -n "${SPEED:-}" ] && Q -c '\timing on' -c "insert into players (id, name, pass_hash) select ('00000000-0000-4000-9000-00000000010' || i)::uuid, 'speed' || i, 'x' from generate_series(1, 4) i" -c "insert into results (game_id, player_id, mode, played_at, won, stats) select md5(g::text)::uuid, ('00000000-0000-4000-9000-00000000010' || i)::uuid, 'x01', now() - g * interval '1 hour', i = 1, jsonb_build_object('left', g * i % 400, 'co', 0, 'cfg', '{\"out\": \"double\", \"start\": 501}'::jsonb) from generate_series(1, 5000) g, generate_series(1, 4) i" -c "insert into results (game_id, player_id, mode, played_at, won, stats) select md5('new')::uuid, ('00000000-0000-4000-9000-00000000010' || i)::uuid, 'x01', now(), i = 1, '{}' from generate_series(1, 4) i"
node --no-warnings test/elo.db.mjs "psql -h 127.0.0.1 -p 5499 -U postgres -qAt -v ON_ERROR_STOP=1" ${REAL:-}   # REAL=<file>: compare with these results instead
echo "DB OK ($n checks)"
