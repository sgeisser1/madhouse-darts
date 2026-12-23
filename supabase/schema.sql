-- Madhouse: run once in the Supabase SQL editor.
-- Players are name + password (hashed). The app never touches tables directly for writes:
-- everything goes through the functions below; results are world-readable for stats.
create extension if not exists pgcrypto with schema extensions;

create table if not exists players (
  id uuid primary key,
  name text not null,
  pass_hash text not null,
  token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create unique index if not exists players_name_key on players (lower(name));

create table if not exists results (
  game_id uuid not null,
  player_id uuid not null references players on delete cascade,
  mode text not null,
  played_at timestamptz not null,
  won boolean not null,
  stats jsonb not null,
  primary key (game_id, player_id)
);
create index if not exists results_player_idx on results (player_id, played_at);

alter table players enable row level security;
alter table results enable row level security;
revoke all on players, results from anon, authenticated;
grant select on results to anon, authenticated;
grant select, delete on players, results to service_role;   -- maintenance with the secret key (e.g. removing test entries)
drop policy if exists results_read on results;
create policy results_read on results for select using (true);

-- New cloud profiles need an invite code (tools/invite.mjs makes them). Only the secret key can read or write the codes.
create table if not exists invites (
  code text primary key,   -- capitals and digits only
  note text,
  uses int not null default 1,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table invites enable row level security;
revoke all on invites from anon, authenticated;
grant select, insert, update, delete on invites to service_role;

-- Failed logins of the last day, by name (accounts: "account <name>"): ten within 15 minutes lock that name until they are older than that.
create table if not exists login_fails (name text not null, at timestamptz not null default now());
create index if not exists login_fails_idx on login_fails (name, at);
alter table login_fails enable row level security;
revoke all on login_fails from anon, authenticated;

-- Accounts (build 63): name + password for the person who manages one or more profiles. Every phone gets its own key, so that one phone
-- can be signed out alone. Keys, recovery codes and link codes are long random strings: only their SHA-256 is stored.
create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  pass_hash text not null,
  recovery_hash text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists accounts_name_key on accounts (lower(name));
create table if not exists devices (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts on delete cascade,
  key_hash text not null unique,
  name text not null,
  pending boolean not null default false,   -- came in by QR code, waits for the OK on the other phone
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index if not exists devices_account_idx on devices (account_id);
create table if not exists links (   -- QR code for one more phone: one per account, works once, five minutes
  account_id uuid primary key references accounts on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  device_id uuid references devices on delete set null
);
-- The account that manages a profile. Null: made before build 63 and not assigned yet, its token may still do everything.
-- With an account, the token (handed out for the profile's password) only plays: save results and delete a match.
alter table players add column if not exists account_id uuid references accounts;
create index if not exists players_account_idx on players (account_id);
alter table accounts enable row level security;
alter table devices enable row level security;
alter table links enable row level security;
revoke all on accounts, devices, links from anon, authenticated, service_role;
grant select (id, name, created_at) on accounts to service_role;   -- tools/accounts.mjs
grant update (account_id) on players to service_role;

-- ---------- helpers, not callable from outside (see the end of the file)
create or replace function sha(p text) returns text language sql immutable set search_path = public, extensions as $$ select encode(digest(p, 'sha256'), 'hex') $$;
create or replace function clean(p text) returns text language sql immutable as $$ select regexp_replace(upper(coalesce(p, '')), '[^A-Z0-9]', '', 'g') $$;
create or replace function random_code(n int) returns text language sql volatile set search_path = public, extensions as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, i) % 32 + 1, 1), '' order by i) from (select gen_random_bytes(n) b) r, generate_series(0, n - 1) i $$;
-- An error the app shows. Not "raise" where a failed try has to stay counted: that would roll the count back.
create or replace function deny(msg text) returns json language plpgsql as $$
begin
  perform set_config('response.status', '400', true);
  return json_build_object('message', msg);
end $$;
create or replace function use_invite(p_code text) returns void language plpgsql set search_path = public as $$
begin
  update invites set uses = uses - 1 where code = clean(p_code) and uses > 0 and expires_at > now();
  if not found then raise exception 'This invite code is not valid'; end if;
end $$;
-- Ten wrong passwords within 15 minutes lock a name. Tries for one name run one after the other, so that the count holds.
create or replace function locked(n text) returns boolean language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('login ' || n));
  return (select count(*) from login_fails where name = n and at > now() - interval '15 minutes') >= 10;
end $$;
create or replace function login_failed(n text) returns void language sql set search_path = public as $$
  delete from login_fails where at < now() - interval '1 day';
  insert into login_fails (name) values (n);
$$;
create or replace function add_device(p_account uuid, p_name text, p_pending boolean, out id uuid, out key text) language plpgsql set search_path = public as $$
begin
  key := random_code(40);
  insert into devices (account_id, key_hash, name, pending) values (p_account, sha(key), coalesce(nullif(left(trim(p_name), 30), ''), 'Phone'), p_pending) returning devices.id into id;
end $$;
-- The phone behind a key. The app looks for the words "signed out".
create or replace function my_device(p_key text) returns devices language plpgsql set search_path = public as $$
declare d devices;
begin
  update devices set seen_at = now() where key_hash = sha(p_key) returning * into d;
  if not found then raise exception 'This phone is signed out'; end if;
  if d.pending then raise exception 'Waiting for the OK on the other phone'; end if;
  return d;
end $$;
-- May this caller change or delete the profile? The account that manages it, or the token as long as nobody does.
create or replace function check_manager(p_id uuid, p_token uuid, p_key text) returns void language plpgsql set search_path = public as $$
declare p players;
begin
  select * into p from players where id = p_id;
  if p.account_id is null then
    if p.token is distinct from p_token or p.id is null then raise exception 'Not your profile'; end if;
  elsif p_key is null or p.account_id <> (my_device(p_key)).account_id then
    raise exception 'Only the account that manages this profile can do this';
  end if;
end $$;

-- ---------- accounts
create or replace function register_account(p_name text, p_pass text, p_code text, p_device text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a accounts; rec text := random_code(16);
begin
  if length(trim(p_name)) not between 2 and 30 or length(p_pass) < 8 then raise exception 'Name needs 2+ characters, password 8+'; end if;
  perform use_invite(p_code);
  insert into accounts (name, pass_hash, recovery_hash) values (trim(p_name), crypt(p_pass, gen_salt('bf')), sha(rec)) returning * into a;
  return json_build_object('name', a.name, 'key', (add_device(a.id, p_device, false)).key, 'recovery', rec);
exception when unique_violation then raise exception 'That name is already taken';
end $$;

create or replace function login_account(p_name text, p_pass text, p_device text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a accounts; n text := 'account ' || left(lower(trim(p_name)), 60);
begin
  if locked(n) then return deny('Too many tries. Please wait 15 minutes'); end if;
  select * into a from accounts where lower(name) = lower(trim(p_name)) and pass_hash = crypt(p_pass, pass_hash);
  if not found then perform login_failed(n); return deny('Wrong name or password'); end if;
  delete from login_fails where name = n;
  return json_build_object('name', a.name, 'key', (add_device(a.id, p_device, false)).key);
end $$;

-- Password forgotten: the recovery code sets a new one, signs out every phone and is replaced by a new code.
create or replace function recover_account(p_name text, p_recovery text, p_pass text, p_device text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a accounts; n text := 'account ' || left(lower(trim(p_name)), 60); rec text := random_code(16);
begin
  if length(p_pass) < 8 then raise exception 'Password needs 8+ characters'; end if;
  if locked(n) then return deny('Too many tries. Please wait 15 minutes'); end if;
  update accounts set pass_hash = crypt(p_pass, gen_salt('bf')), recovery_hash = sha(rec) where lower(name) = lower(trim(p_name)) and recovery_hash = sha(clean(p_recovery)) returning * into a;
  if not found then perform login_failed(n); return deny('Wrong name or recovery code'); end if;
  delete from login_fails where name = n;
  delete from links where account_id = a.id;
  delete from devices where account_id = a.id;
  return json_build_object('name', a.name, 'key', (add_device(a.id, p_device, false)).key, 'recovery', rec);
end $$;

-- Is this the password of the phone's account? Null if so, else the error to return. Wrong ones count like a failed login.
create or replace function check_pass(p_account uuid, p_pass text) returns json language plpgsql set search_path = public, extensions as $$
declare a accounts; n text;
begin
  select * into a from accounts where id = p_account;
  n := 'account ' || left(lower(a.name), 60);
  if locked(n) then return deny('Too many tries. Please wait 15 minutes'); end if;
  if a.pass_hash <> crypt(p_pass, a.pass_hash) then perform login_failed(n); return deny('Wrong password'); end if;
  return null;
end $$;

-- A new password signs out every other phone.
create or replace function change_password(p_key text, p_old text, p_new text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare d devices := my_device(p_key); err json;
begin
  if length(p_new) < 8 then raise exception 'Password needs 8+ characters'; end if;
  err := check_pass(d.account_id, p_old);
  if err is not null then return err; end if;
  update accounts set pass_hash = crypt(p_new, gen_salt('bf')) where id = d.account_id;
  delete from links where account_id = d.account_id;
  delete from devices where account_id = d.account_id and id <> d.id;
  return json_build_object('ok', true);
end $$;

create or replace function new_recovery(p_key text, p_pass text) returns json
language plpgsql security definer set search_path = public as $$
declare d devices := my_device(p_key); err json := check_pass(d.account_id, p_pass); rec text := random_code(16);
begin
  if err is not null then return err; end if;
  update accounts set recovery_hash = sha(rec) where id = d.account_id;
  return json_build_object('recovery', rec);
end $$;

-- Deletes the account with every profile it manages and all their results.
create or replace function delete_account(p_key text, p_pass text) returns json
language plpgsql security definer set search_path = public as $$
declare d devices := my_device(p_key); err json := check_pass(d.account_id, p_pass);
begin
  if err is not null then return err; end if;
  delete from players where account_id = d.account_id;
  delete from accounts where id = d.account_id;
  return json_build_object('ok', true);
end $$;

-- What the app shows: the managed profiles and the account's phones.
create or replace function account_info(p_key text) returns json
language plpgsql security definer set search_path = public as $$
declare d devices := my_device(p_key);
begin
  return json_build_object('name', (select name from accounts where id = d.account_id),
    'profiles', coalesce((select json_agg(json_build_object('id', id, 'name', name, 'password', pass_hash <> '') order by lower(name)) from players where account_id = d.account_id), '[]'),
    'devices', coalesce((select json_agg(json_build_object('id', id, 'name', name, 'pending', pending, 'me', id = d.id, 'seen', seen_at) order by id = d.id desc, seen_at desc) from devices where account_id = d.account_id), '[]'));
end $$;

create or replace function remove_device(p_key text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d devices := my_device(p_key);
begin
  delete from devices where id = coalesce(p_id, d.id) and account_id = d.account_id;   -- null: this phone
end $$;

-- One more phone by QR code: this phone shows the code (link_start), the new one sends it (link_claim), this phone says yes or no (link_answer).
create or replace function link_start(p_key text) returns json
language plpgsql security definer set search_path = public as $$
declare d devices := my_device(p_key); c text := random_code(20);
begin
  delete from devices where account_id = d.account_id and pending;
  insert into links (account_id, code_hash, expires_at) values (d.account_id, sha(c), now() + interval '5 minutes')
    on conflict (account_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, device_id = null;
  return json_build_object('code', c);
end $$;

create or replace function link_claim(p_code text, p_device text) returns json
language plpgsql security definer set search_path = public as $$
declare l links; n record;
begin
  select * into l from links where code_hash = sha(clean(p_code)) and expires_at > now() and device_id is null for update;
  if not found then raise exception 'This code is used up or too old. Show a new one on the other phone'; end if;
  n := add_device(l.account_id, p_device, true);
  update links set device_id = n.id where account_id = l.account_id;
  return json_build_object('name', (select name from accounts where id = l.account_id), 'key', n.key);
end $$;

create or replace function link_answer(p_key text, p_id uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare d devices := my_device(p_key);
begin
  delete from links where account_id = d.account_id and device_id = p_id and expires_at > now();
  if not found then raise exception 'That took too long. Please show a new code'; end if;
  if p_ok then update devices set pending = false where id = p_id; else delete from devices where id = p_id; end if;
end $$;

-- ---------- profiles
-- A new profile of the phone's account. It has no password: the account's phones load it without one.
create or replace function create_player(p_key text, p_id uuid, p_name text) returns json
language plpgsql security definer set search_path = public as $$
declare d devices := my_device(p_key);
begin
  if length(trim(p_name)) not between 2 and 30 then raise exception 'Name needs 2+ characters'; end if;
  if (select count(*) from players where account_id = d.account_id) >= 100 then raise exception 'An account can manage 100 profiles at most'; end if;
  insert into players (id, name, pass_hash, account_id) values (p_id, trim(p_name), '', d.account_id);
  return json_build_object('id', p_id, 'name', trim(p_name));
exception when unique_violation then raise exception 'That name is already taken';
end $$;

-- Password of a profile: lets phones without the account load it to play. Until groups replace it (stage 3).
create or replace function set_player_password(p_key text, p_id uuid, p_pass text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(p_pass) < 4 then raise exception 'Password needs 4+ characters'; end if;
  perform check_manager(p_id, null, p_key);
  update players set pass_hash = crypt(p_pass, gen_salt('bf')) where id = p_id;
end $$;

-- Until build 62: a profile with its own password and an invite code, without an account.
create or replace function register_player(p_id uuid, p_name text, p_pass text, p_code text default null) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r players;
begin
  if length(trim(p_name)) < 2 or length(p_pass) < 4 then raise exception 'Name needs 2+ characters, password 4+'; end if;
  if coalesce(p_code, '') = '' then raise exception 'New cloud profiles need an invite code (update the app to enter one)'; end if;
  perform use_invite(p_code);
  insert into players (id, name, pass_hash) values (p_id, trim(p_name), crypt(p_pass, gen_salt('bf')))
  returning * into r;
  return json_build_object('id', r.id, 'name', r.name, 'token', r.token);
exception when unique_violation then
  raise exception 'That name is already taken';
end $$;

create or replace function login_player(p_name text, p_pass text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r players; n text := left(lower(trim(p_name)), 60);
begin
  if locked(n) then return deny('Too many tries. Please wait 15 minutes'); end if;
  select * into r from players where lower(name) = n;
  if r.id is null or r.pass_hash = '' or r.pass_hash is distinct from crypt(p_pass, coalesce(nullif(r.pass_hash, ''), gen_salt('bf'))) then
    perform login_failed(n);
    return deny('Wrong name or password');
  end if;
  delete from login_fails where name = n;
  return json_build_object('id', r.id, 'name', r.name, 'token', r.token);
end $$;

-- Rows are only accepted with the player's token, or from a phone of the account that manages the player.
drop function if exists save_results(jsonb);
create or replace function save_results(p_rows jsonb, p_key text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if p_key is not null then a := (my_device(p_key)).account_id; end if;
  insert into results (game_id, player_id, mode, played_at, won, stats)
  select (r->>'game_id')::uuid, p.id, r->>'mode', (r->>'played_at')::timestamptz, (r->>'won')::boolean, r->'stats'
  from jsonb_array_elements(p_rows) r
  join players p on p.id = (r->>'player_id')::uuid and (p.token = (r->>'token')::uuid or p.account_id = a)
  on conflict do nothing;
end $$;

-- Wipes the results of a profile (Players → tap the player → Manage profile → Reset statistics).
drop function if exists reset_results(uuid, uuid);
create or replace function reset_results(p_id uuid, p_token uuid default null, p_key text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform check_manager(p_id, p_token, p_key);
  delete from results where player_id = p_id;
end $$;

-- Deletes a cloud profile for good (results go with it through the foreign key).
drop function if exists delete_player(uuid, uuid);
create or replace function delete_player(p_id uuid, p_token uuid default null, p_key text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform check_manager(p_id, p_token, p_key);
  delete from players where id = p_id;
end $$;

-- Anyone who played in a match can delete it (Kicker → tap a recent match), for every player in it.
drop function if exists delete_game(uuid, uuid, uuid);
create or replace function delete_game(p_game uuid, p_id uuid, p_token uuid default null, p_key text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if p_key is not null then a := (my_device(p_key)).account_id; end if;
  if not exists (select 1 from players p join results r on r.player_id = p.id where p.id = p_id and (p.token = p_token or p.account_id = a) and r.game_id = p_game) then raise exception 'Not your match'; end if;
  delete from results where game_id = p_game;
end $$;

-- Feedback (Settings → Feedback mode, long press anywhere). No login: a random id per app install (device) owns its threads.
-- The app only goes through the functions below; Claude reads and answers with the project's secret key (tools/feedback.mjs).
create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  device uuid not null,
  player text,
  kind text not null,
  text text not null,
  context jsonb,
  status text not null default 'new',   -- new · question · planned · done · declined
  created_at timestamptz not null default now()
);
create index if not exists feedback_device_idx on feedback (device);
create table if not exists feedback_messages (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null references feedback on delete cascade,
  author text not null,   -- user · claude
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists feedback_messages_idx on feedback_messages (feedback_id, created_at);
alter table feedback enable row level security;
alter table feedback_messages enable row level security;
revoke all on feedback, feedback_messages from anon, authenticated;
grant select, insert, update, delete on feedback, feedback_messages to service_role;

create or replace function send_feedback(p_device uuid, p_player text, p_kind text, p_text text, p_context jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare i uuid;
begin
  if length(trim(p_text)) < 2 then raise exception 'Please write a few words'; end if;
  insert into feedback (device, player, kind, text, context) values (p_device, left(p_player, 40), left(p_kind, 20), left(trim(p_text), 4000), p_context) returning id into i;
  return i;
end $$;

create or replace function reply_feedback(p_device uuid, p_id uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from feedback where id = p_id and device = p_device) then raise exception 'Not your feedback'; end if;
  if length(trim(p_text)) < 1 then raise exception 'Write something first'; end if;
  insert into feedback_messages (feedback_id, author, text) values (p_id, 'user', left(trim(p_text), 4000));
end $$;

-- All threads of one install, newest first, with their messages.
create or replace function my_feedback(p_device uuid) returns json
language sql security definer set search_path = public as $$
  select coalesce(json_agg(t order by t.created_at desc), '[]') from (
    select f.id, f.kind, f.text, f.status, f.player, f.created_at,
      coalesce((select json_agg(json_build_object('author', m.author, 'text', m.text, 'at', m.created_at) order by m.created_at) from feedback_messages m where m.feedback_id = f.id), '[]') messages
    from feedback f where f.device = p_device) t;
$$;

-- One row the app reads at start. min_build: older apps must update. latest_build: older apps get a hint.
create table if not exists app_config (
  id int primary key default 1 check (id = 1),
  min_build int not null default 0,
  latest_build int not null default 0,
  message text
);
insert into app_config default values on conflict do nothing;
alter table app_config enable row level security;
revoke all on app_config from anon, authenticated;
grant select on app_config to anon, authenticated;
drop policy if exists app_config_read on app_config;
create policy app_config_read on app_config for select using (true);

-- The helpers stay inside; everything the app calls is open and checks its key, token or password itself.
revoke execute on function sha, clean, random_code, deny, use_invite, locked, login_failed, add_device, my_device, check_manager, check_pass from public, anon, authenticated, service_role;
grant execute on function register_account, login_account, recover_account, change_password, new_recovery, delete_account, account_info, remove_device, link_start, link_claim, link_answer, create_player, set_player_password,
  register_player, login_player, save_results, reset_results, delete_player, delete_game, send_feedback, reply_feedback, my_feedback to anon, authenticated;
notify pgrst, 'reload schema';
