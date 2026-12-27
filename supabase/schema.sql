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
alter table results add column if not exists elo float, add column if not exists elo_d float;   -- rating after the match and its change, see "rating" below

alter table players enable row level security;
alter table results enable row level security;
revoke all on players, results from anon, authenticated;
grant select on results to anon, authenticated;
grant select, delete on players, results to service_role;   -- maintenance with the secret key (e.g. removing test entries)
-- Results belong to the group (build 65): the app reads them with load_results. Older apps read the table until app_config.min_build says 65
-- (set by hand once the new build is out), then they get an error. Not an empty list: they would take that for "everything was deleted".
create table if not exists app_config (   -- one row the app reads at start. min_build: older apps must update. latest_build: older apps get a hint.
  id int primary key default 1 check (id = 1),
  min_build int not null default 0,
  latest_build int not null default 0,
  message text
);
insert into app_config default values on conflict do nothing;
alter table app_config enable row level security;
revoke all on app_config from anon, authenticated;
grant select on app_config to anon, authenticated;
grant select, update on app_config to service_role;
drop policy if exists app_config_read on app_config;
create policy app_config_read on app_config for select using (true);
create or replace function old_app_may_read() returns boolean language plpgsql stable set search_path = public as $$
begin
  if (select min_build from app_config) >= 65 then raise exception 'Please update the app'; end if;
  return true;
end $$;
drop policy if exists results_read on results;
create policy results_read on results for select using (old_app_may_read());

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
create table if not exists links (   -- QR code for one more phone: one per account, works once, ten minutes
  account_id uuid primary key references accounts on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  device_id uuid references devices on delete set null
);
-- The account that manages a profile. Null: made before build 63 and not assigned yet, its token may still do everything.
-- With an account, the token (handed out for the profile's password) only plays: save results and delete a match.
alter table players add column if not exists account_id uuid references accounts;
create index if not exists players_account_idx on players (account_id);

-- Groups (build 65). Members are the accounts with a player in it, plus phones that only play (no account needed). Everybody in a group
-- sees its players with all their results and may enter games for them. The admin (one account) confirms everyone who asks to join.
alter table accounts add column if not exists founder boolean not null default false;   -- may start groups (tools/accounts.mjs founder)
create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  admin_id uuid not null references accounts,
  created_at timestamptz not null default now()
);
create table if not exists group_players (
  group_id uuid not null references groups on delete cascade,
  player_id uuid not null references players on delete cascade,
  pending boolean not null,
  at timestamptz not null default now(),
  primary key (group_id, player_id)
);
create index if not exists group_players_player_idx on group_players (player_id);
create table if not exists group_phones (   -- a phone that only plays, known by a random key it made itself (only the SHA-256 is stored)
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups on delete cascade,
  key_hash text not null,
  name text not null,
  pending boolean not null default true,
  at timestamptz not null default now(),
  unique (group_id, key_hash)
);
create index if not exists group_phones_key_idx on group_phones (key_hash);
alter table group_players add column if not exists phone text, add column if not exists note text;   -- who asks to join: the name of the phone and a few words, gone once accepted
alter table group_phones add column if not exists note text;
create table if not exists group_admins (   -- named by the owner (groups.admin_id): they let people in and take them out. Counts only while the account has a player in the group (is_admin)
  group_id uuid not null references groups on delete cascade,
  account_id uuid not null references accounts on delete cascade,
  primary key (group_id, account_id)
);
create table if not exists group_notes (   -- a member writes to the admins, one of them may answer once
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups on delete cascade,
  account_id uuid references accounts on delete cascade,   -- from an account, or else from a phone that only plays
  key_hash text,
  name text not null,
  text text not null,
  reply text,
  reply_by text,
  at timestamptz not null default now()
);
create index if not exists group_notes_group_idx on group_notes (group_id);
create table if not exists group_news (   -- who joined and who let them in, for everybody's inbox. Kept for 14 days
  group_id uuid not null references groups on delete cascade,
  name text not null,
  by_id uuid references accounts on delete set null,
  at timestamptz not null default now()
);
create index if not exists group_news_group_idx on group_news (group_id);
-- A player on someone else's phone for a day. Kept a week longer, so that games played offline can still come in.
create table if not exists guests (
  player_id uuid not null references players on delete cascade,
  key_hash text not null,
  until timestamptz not null,
  primary key (player_id, key_hash)
);
create index if not exists guests_key_idx on guests (key_hash);
-- What a QR code stands for. group: join it (a week, the admin confirms). give: take over a profile (once, a day, the old manager confirms).
-- guest: play on another phone (once, 10 minutes to scan it). uses: accounts that can still be created with it.
create table if not exists codes (
  code_hash text primary key,
  kind text not null check (kind in ('group', 'give', 'guest')),
  group_id uuid unique references groups on delete cascade,
  player_id uuid references players on delete cascade,
  plain text,   -- group only: the admin can show the same code again
  uses int not null default 0,
  expires_at timestamptz not null,
  claimed_by uuid references accounts on delete cascade,
  unique (kind, player_id)
);
alter table groups enable row level security;
alter table group_players enable row level security;
alter table group_phones enable row level security;
alter table group_admins enable row level security;
alter table group_notes enable row level security;
alter table group_news enable row level security;
alter table guests enable row level security;
alter table codes enable row level security;
revoke all on groups, group_players, group_phones, group_admins, group_notes, group_news, guests, codes from anon, authenticated, service_role;

-- Recorded lines with a player's name (tools/names.mjs fills it by hand). Names are private: only phones that may play with the player get them.
create table if not exists player_clips (
  player_id uuid not null references players on delete cascade,
  voice text not null check (voice in ('caller', 'narrator')),
  key text not null,
  say text not null,   -- the words
  mp3 text not null,   -- base64
  v text generated always as (md5(mp3)) stored,
  primary key (player_id, voice, key)
);
alter table player_clips enable row level security;
revoke all on player_clips from anon, authenticated, service_role;
grant select, insert, update, delete on player_clips to service_role;

alter table accounts enable row level security;
alter table devices enable row level security;
alter table links enable row level security;
revoke all on accounts, devices, links from anon, authenticated, service_role;
grant select (id, name, created_at) on accounts to service_role;   -- tools/accounts.mjs
grant select (founder), update (founder) on accounts to service_role;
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
  if d.pending then raise exception 'Waiting for the OK on the old phone'; end if;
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

-- Groups of an account (a) or of a phone that only plays (ph: its hashed key).
create or replace function groups_of(a uuid, ph text) returns setof uuid language sql stable set search_path = public as $$
  select id from groups where admin_id = a
  union select gp.group_id from group_players gp join players p on p.id = gp.player_id where p.account_id = a and not gp.pending
  union select group_id from group_phones where key_hash = ph and not pending
$$;
-- Players this caller may see and play with, besides those loaded with a token: own ones, the groups' and guests.
create or replace function playable(a uuid, ph text) returns setof uuid language sql stable set search_path = public as $$
  select id from players where account_id = a
  union select player_id from group_players where not pending and group_id in (select groups_of(a, ph))
  union select player_id from guests where key_hash = ph and until > now()
$$;
create or replace function phone_hash(p_phone text) returns text language plpgsql immutable set search_path = public as $$
begin
  if length(p_phone) < 32 then raise exception 'This phone has no key'; end if;
  return sha(p_phone);
end $$;
create or replace function is_admin(p_group uuid, a uuid) returns boolean language sql stable set search_path = public as $$
  select exists (select 1 from groups where id = p_group and admin_id = a)
    or exists (select 1 from group_admins where group_id = p_group and account_id = a) and exists (select 1 from group_players gp join players p on p.id = gp.player_id where gp.group_id = p_group and p.account_id = a and not gp.pending)
$$;
create or replace function tell_joined(p_group uuid, p_names text[], a uuid) returns void language sql set search_path = public as $$
  delete from group_news where at < now() - interval '14 days';
  insert into group_news (group_id, name, by_id) select p_group, x, a from unnest(p_names) x;
$$;
create or replace function owner_of(p_key text, p_group uuid) returns uuid language plpgsql set search_path = public as $$
declare a uuid := (my_device(p_key)).account_id;
begin
  if not exists (select 1 from groups where id = p_group and admin_id = a) then raise exception 'Only the owner of the group can do this'; end if;
  return a;
end $$;
create or replace function admin_of(p_key text, p_group uuid) returns uuid language plpgsql set search_path = public as $$
declare a uuid := (my_device(p_key)).account_id;
begin
  if not is_admin(p_group, a) then raise exception 'Only the admins of the group can do this'; end if;
  return a;
end $$;

-- ---------- accounts
create or replace function register_account(p_name text, p_pass text, p_code text, p_device text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a accounts; rec text := random_code(16);
begin
  if length(trim(p_name)) not between 2 and 30 or length(p_pass) < 8 then raise exception 'Name needs 2+ characters, password 8+'; end if;
  update codes set uses = uses - 1 where code_hash = sha(clean(p_code)) and uses > 0 and claimed_by is null and expires_at > now();   -- a group's code or a handed-over profile invites too
  if not found then perform use_invite(p_code); end if;
  insert into accounts (name, pass_hash, recovery_hash) values (trim(p_name), crypt(p_pass, gen_salt('bf')), sha(rec)) returning * into a;
  return json_build_object('name', a.name, 'key', (add_device(a.id, p_device, false)).key, 'recovery', rec);
exception when unique_violation then raise exception 'That name is already taken';
end $$;

create or replace function login_account(p_name text, p_pass text, p_device text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a accounts; n text := 'account ' || left(lower(trim(p_name)), 60); h text;
begin
  if locked(n) then return deny('Too many tries. Please wait 15 minutes'); end if;
  select * into a from accounts where lower(name) = lower(trim(p_name));
  h := crypt(p_pass, coalesce(a.pass_hash, gen_salt('bf')));   -- also for a name nobody has: the answer takes the same time
  if a.pass_hash is distinct from h then perform login_failed(n); return deny('Wrong name or password'); end if;
  delete from login_fails where name = n;
  return json_build_object('name', a.name, 'key', (add_device(a.id, p_device, false)).key);
end $$;

-- Password forgotten: the recovery code sets a new one, signs out every phone and is replaced by a new code.
create or replace function recover_account(p_name text, p_recovery text, p_pass text, p_device text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a accounts; n text := 'recover ' || left(lower(trim(p_name)), 60); rec text := random_code(16);
begin
  if length(p_pass) < 8 then raise exception 'Password needs 8+ characters'; end if;
  if locked(n) then return deny('Too many tries. Please wait 15 minutes'); end if;   -- counted apart from the logins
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
  n := 'reauth ' || left(lower(a.name), 60);   -- counted apart from the logins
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

-- Deletes the account with every profile it manages and all their results. Its groups go to an admin, else the member who has been in longest, or away.
create or replace function delete_account(p_key text, p_pass text) returns json
language plpgsql security definer set search_path = public as $$
declare d devices := my_device(p_key); err json := check_pass(d.account_id, p_pass);
begin
  if err is not null then return err; end if;
  update groups g set admin_id = n.account_id from (select distinct on (gp.group_id) gp.group_id, p.account_id from group_players gp join players p on p.id = gp.player_id
    where not gp.pending and p.account_id <> d.account_id order by gp.group_id, is_admin(gp.group_id, p.account_id) desc, gp.at) n where n.group_id = g.id and g.admin_id = d.account_id;
  delete from groups where admin_id = d.account_id;
  delete from players where account_id = d.account_id;
  delete from accounts where id = d.account_id;
  return json_build_object('ok', true);
end $$;

-- What the app shows: the managed profiles and the account's phones.
create or replace function account_info(p_key text) returns json
language plpgsql security definer set search_path = public as $$
declare d devices := my_device(p_key);
begin
  return json_build_object('name', (select name from accounts where id = d.account_id), 'founder', (select founder from accounts where id = d.account_id),
    'profiles', coalesce((select json_agg(json_build_object('id', id, 'name', name, 'password', pass_hash <> '') order by lower(name)) from players where account_id = d.account_id), '[]'),
    'devices', coalesce((select json_agg(json_build_object('id', id, 'name', name, 'pending', pending, 'me', id = d.id, 'seen', seen_at) order by id = d.id desc, seen_at desc) from devices where account_id = d.account_id), '[]'));
end $$;

create or replace function remove_device(p_key text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d devices := my_device(p_key);
begin
  delete from devices where id = coalesce(p_id, d.id) and account_id = d.account_id;   -- null: this phone
end $$;

-- New phone by QR code: the old phone shows the code (link_start), the new one sends it (link_claim), the old one says yes or no (link_answer).
create or replace function link_start(p_key text) returns json
language plpgsql security definer set search_path = public as $$
declare d devices := my_device(p_key); c text := random_code(20);
begin
  delete from devices where account_id = d.account_id and pending;
  insert into links (account_id, code_hash, expires_at) values (d.account_id, sha(c), now() + interval '10 minutes')
    on conflict (account_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, device_id = null;
  return json_build_object('code', c);
end $$;

create or replace function link_claim(p_code text, p_device text) returns json
language plpgsql security definer set search_path = public as $$
declare l links; n record;
begin
  select * into l from links where code_hash = sha(clean(p_code)) and expires_at > now() and device_id is null for update;
  if not found then raise exception 'This code is used up or too old. Show a new one on the old phone'; end if;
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

-- Password of a profile: lets phones without the account load it to play. From before there were groups.
create or replace function set_player_password(p_key text, p_id uuid, p_pass text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(p_pass) < 4 then raise exception 'Password needs 4+ characters'; end if;
  perform check_manager(p_id, null, p_key);
  update players set pass_hash = crypt(p_pass, gen_salt('bf')), token = gen_random_uuid() where id = p_id;   -- phones with the old password have to load the profile again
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
declare r players; n text := left(lower(trim(p_name)), 60); h text;
begin
  if locked(n) then return deny('Too many tries. Please wait 15 minutes'); end if;
  select * into r from players where lower(name) = n;
  h := crypt(p_pass, coalesce(nullif(r.pass_hash, ''), gen_salt('bf')));
  if r.pass_hash is distinct from h then
    perform login_failed(n);
    return deny('Wrong name or password');
  end if;
  delete from login_fails where name = n;
  return json_build_object('id', r.id, 'name', r.name, 'token', r.token);
end $$;

-- Rows are only accepted with the player's token, or for a player this caller may play with. Guests: what was played before the pass ran out.
drop function if exists save_results(jsonb);
drop function if exists save_results(jsonb, text);
create or replace function save_results(p_rows jsonb, p_key text default null, p_phone text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid; ph text := phone_hash(p_phone); ok uuid[];
begin
  if p_key is not null then a := (my_device(p_key)).account_id; end if;
  if jsonb_array_length(p_rows) > 5000 then raise exception 'Too many results at once'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where pg_column_size(r) > 30000 or (r->>'played_at')::timestamptz not between '2020-01-01' and now() + interval '2 days') then raise exception 'This result cannot be saved'; end if;
  ok := array(select playable(a, ph));
  insert into results (game_id, player_id, mode, played_at, won, stats)
  select (r->>'game_id')::uuid, p.id, r->>'mode', (r->>'played_at')::timestamptz, (r->>'won')::boolean, r->'stats'
  from jsonb_array_elements(p_rows) r
  join players p on p.id = (r->>'player_id')::uuid and (p.token = (r->>'token')::uuid or p.id = any(ok)
    or exists (select 1 from guests g where g.player_id = p.id and g.key_hash = ph and g.until >= (r->>'played_at')::timestamptz and g.until > now() - interval '7 days'))
  -- a match that is there already: only from somebody who may play with everyone in it
  where not exists (select 1 from results o join players q on q.id = o.player_id where o.game_id = (r->>'game_id')::uuid and q.id <> all(ok)
    and not exists (select 1 from jsonb_array_elements(p_rows) x where (x->>'player_id')::uuid = q.id and (x->>'token')::uuid = q.token)
    and not exists (select 1 from guests g where g.player_id = q.id and g.key_hash = ph and g.until > now() - interval '7 days'))
  on conflict do nothing;
end $$;

-- The results of the players on this phone (p_ids; p_tokens: {id: token}), 1000 at a time. Whole matches: the opponents' rows come along.
create or replace function load_results(p_ids uuid[], p_tokens jsonb default '{}', p_key text default null, p_phone text default null, p_off int default 0) returns setof results
language plpgsql security definer set search_path = public as $$
declare a uuid; ok uuid[];
begin
  if p_key is not null then a := (my_device(p_key)).account_id; end if;
  ok := array(select x from playable(a, phone_hash(p_phone)) x where x = any(p_ids) union select p.id from players p where p.id = any(p_ids) and p.token::text = p_tokens->>p.id::text);
  return query select r.* from results r where r.game_id in (select game_id from results where player_id = any(ok)) order by r.played_at, r.game_id, r.player_id limit 1000 offset p_off;
end $$;

-- The name clips of the players on this phone that it does not have yet (p_have: their v), 20 at a time.
create or replace function load_clips(p_ids uuid[], p_have text[] default '{}', p_tokens jsonb default '{}', p_key text default null, p_phone text default null) returns table (player_id uuid, voice text, key text, mp3 text, v text)
language plpgsql security definer set search_path = public as $$
declare a uuid; ok uuid[];
begin
  if p_key is not null then a := (my_device(p_key)).account_id; end if;
  ok := array(select x from playable(a, phone_hash(p_phone)) x where x = any(p_ids) union select p.id from players p where p.id = any(p_ids) and p.token::text = p_tokens->>p.id::text);
  return query select c.player_id, c.voice, c.key, c.mp3, c.v from player_clips c where c.player_id = any(ok) and c.v <> all(p_have) order by 1, 2, 3 limit 20;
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
drop function if exists delete_game(uuid, uuid, uuid, text);
create or replace function delete_game(p_game uuid, p_id uuid, p_token uuid default null, p_key text default null, p_phone text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if p_key is not null then a := (my_device(p_key)).account_id; end if;
  if not exists (select 1 from players p join results r on r.player_id = p.id where p.id = p_id and (p.token = p_token or p.id in (select playable(a, phone_hash(p_phone)))) and r.game_id = p_game) then raise exception 'Not your match'; end if;
  delete from results where game_id = p_game;
end $$;

-- ---------- groups, handing over a profile, playing as a guest
-- Makes a code that replaces the old one for the same group or profile.
create or replace function new_code(p_kind text, p_group uuid, p_player uuid, p_uses int, p_for interval) returns text language plpgsql set search_path = public as $$
declare c text := random_code(20);
begin
  delete from codes where group_id = p_group or (kind = p_kind and player_id = p_player);
  insert into codes (code_hash, kind, group_id, player_id, plain, uses, expires_at) values (sha(c), p_kind, p_group, p_player, case when p_kind = 'group' then c end, p_uses, now() + p_for);
  return c;
end $$;
create or replace function open_code(p_code text, p_kind text) returns codes language plpgsql set search_path = public as $$
declare c codes;
begin
  select * into c from codes where code_hash = sha(clean(p_code)) and expires_at > now() and claimed_by is null and (p_kind is null or kind = p_kind) for update;
  if not found then raise exception 'This code is used up or too old. Ask for a new one'; end if;
  return c;
end $$;

-- What is behind a scanned or typed code? link: move an account to a new phone (see link_start).
create or replace function code_info(p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare c codes;
begin
  if exists (select 1 from links where code_hash = sha(clean(p_code)) and expires_at > now() and device_id is null) then return json_build_object('kind', 'link'); end if;
  c := open_code(p_code, null);
  if c.kind = 'group' then return (select json_build_object('kind', c.kind, 'name', g.name, 'by', a.name) from groups g join accounts a on a.id = g.admin_id where g.id = c.group_id); end if;
  return (select json_build_object('kind', c.kind, 'id', p.id, 'name', p.name, 'by', a.name, 'games', (select count(*) from results where player_id = p.id)) from players p left join accounts a on a.id = p.account_id where p.id = c.player_id);
end $$;

create or replace function group_create(p_key text, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare a uuid := (my_device(p_key)).account_id; i uuid;
begin
  if not (select founder from accounts where id = a) then raise exception 'Your account cannot start groups yet'; end if;
  if length(trim(p_name)) not between 2 and 20 then raise exception 'Name needs 2 to 20 characters'; end if;
  if (select count(*) from groups where admin_id = a) >= 20 then raise exception 'You can run 20 groups at most'; end if;
  insert into groups (name, admin_id) values (trim(p_name), a) returning id into i;
  return i;
end $$;

create or replace function group_rename(p_key text, p_group uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid := owner_of(p_key, p_group);
begin
  if length(trim(p_name)) not between 2 and 20 then raise exception 'Name needs 2 to 20 characters'; end if;
  update groups set name = trim(p_name) where id = p_group;
end $$;

-- The group's QR code: the same one for a week, or a new one that makes the old one worthless.
create or replace function group_code(p_key text, p_group uuid, p_new boolean) returns json
language plpgsql security definer set search_path = public as $$
declare a uuid := admin_of(p_key, p_group); c text;
begin
  if not p_new then select plain into c from codes where group_id = p_group and expires_at > now() + interval '1 day' and uses > 0; end if;
  return json_build_object('code', coalesce(c, new_code('group', p_group, null, 40, interval '7 days')));
end $$;

-- Phones that loaded players with a password before there were groups: groups with such a player offer to let them in without a code.
create or replace function groups_by_token(p_tokens jsonb) returns table (group_id uuid, n bigint) language sql stable set search_path = public as $$
  select gp.group_id, count(*) from jsonb_each_text(coalesce(p_tokens, '{}')) t join players p on p.id::text = t.key and p.token::text = t.value join group_players gp on gp.player_id = p.id and not gp.pending group by 1
$$;

-- Ask to join, with a code, with tokens of the group's players, or as a member who adds more players: own players (p_players), or only this phone (none given). The admins' own players are in at once.
drop function if exists group_join(text, uuid, uuid[], text, text, text, jsonb);
create or replace function group_join(p_code text, p_group uuid, p_players uuid[], p_key text, p_phone text, p_device text, p_tokens jsonb default '{}', p_note text default '') returns json
language plpgsql security definer set search_path = public as $$
declare a uuid; g groups; boss boolean; ph text := phone_hash(p_phone); dn text := coalesce(nullif(left(trim(p_device), 30), ''), 'Phone'); nt text := nullif(left(trim(p_note), 120), '');
begin
  if p_key is not null then a := (my_device(p_key)).account_id; end if;
  if p_code is not null then
    p_group := (open_code(p_code, 'group')).group_id;
    update codes set uses = uses - 1 where code_hash = sha(clean(p_code)) and uses > 0;
    if not found then raise exception 'This code is used up or too old. Ask for a new one'; end if;
  elsif p_group is null or p_group not in (select groups_of(a, ph) union select group_id from groups_by_token(p_tokens)) then raise exception 'You are not in this group'; end if;
  select * into g from groups where id = p_group;
  boss := is_admin(p_group, a);
  if not boss then delete from group_admins where group_id = p_group and account_id = a; end if;   -- left and came back: a plain member
  if (select count(*) from group_players where group_id = g.id) + (select count(*) from group_phones where group_id = g.id) + cardinality(p_players) >= 200
    or not boss and (select count(*) from group_players where group_id = g.id and pending) + (select count(*) from group_phones where group_id = g.id and pending) >= 40 then raise exception 'This group is full, or too many are waiting for the admin'; end if;
  if cardinality(p_players) > 0 then
    if (select count(*) from players where id = any(p_players) and account_id = a) <> cardinality(p_players) then raise exception 'You can only add players you manage'; end if;
    if boss then perform tell_joined(g.id, array(select name from players where id = any(p_players) and id not in (select player_id from group_players where group_id = g.id and not pending)), a); end if;
    insert into group_players as m (group_id, player_id, pending, phone, note) select g.id, x, not boss, case when not boss then dn end, case when not boss then nt end from unnest(p_players) x
      on conflict (group_id, player_id) do update set phone = excluded.phone, note = excluded.note where m.pending;
  else
    insert into group_phones as m (group_id, key_hash, name, note) values (g.id, ph, dn, nt) on conflict (group_id, key_hash) do update set name = excluded.name, note = case when m.pending then excluded.note end;
  end if;
  return json_build_object('id', g.id, 'name', g.name);
end $$;

-- The name others see for this phone: signed in to an account, or a phone that only plays in groups.
create or replace function rename_device(p_name text, p_key text default null, p_phone text default null) returns void
language plpgsql security definer set search_path = public as $$
declare d devices;
begin
  if length(trim(p_name)) not between 2 and 30 or p_name is null then raise exception 'Name needs 2 to 30 characters'; end if;
  if p_key is not null then d := my_device(p_key); update devices set name = trim(p_name) where id = d.id; end if;
  if p_phone is not null then update group_phones set name = trim(p_name) where key_hash = phone_hash(p_phone); end if;
end $$;
create or replace function group_accept(p_key text, p_group uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid := admin_of(p_key, p_group); n text;
begin
  update group_players set pending = false, at = now(), phone = null, note = null where group_id = p_group and player_id = p_id and pending returning (select name from players where id = p_id) into n;
  if n is null then update group_phones set pending = false, at = now(), note = null where group_id = p_group and id = p_id and pending returning name into n; end if;
  if n is null then raise exception 'This request is gone'; end if;   -- another admin was faster
  perform tell_joined(p_group, array[n], a);
end $$;

-- Takes players or phones out, waiting ones too: the owner anyone, an admin anyone but the owner's and other admins' players, everybody else their own players and this phone. No ids: everything of the caller.
create or replace function group_remove(p_group uuid, p_ids uuid[], p_key text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid; o uuid := (select admin_id from groups where id = p_group); boss boolean;
begin
  if p_key is not null then a := (my_device(p_key)).account_id; end if;
  boss := p_ids is not null and is_admin(p_group, a);
  if a = o and p_ids is null then raise exception 'Make someone else the owner first, or delete the group'; end if;
  delete from group_players gp using players p where gp.group_id = p_group and p.id = gp.player_id and (p_ids is null or p.id = any(p_ids)) and (p.account_id = a or boss and (a = o or p.account_id is null or not is_admin(p_group, p.account_id)));
  delete from group_phones where group_id = p_group and (p_ids is null or id = any(p_ids)) and (boss or key_hash = phone_hash(p_phone));
end $$;

-- The account that manages this member becomes the owner.
create or replace function group_admin(p_key text, p_group uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid := owner_of(p_key, p_group); n uuid;
begin
  select p.account_id into n from group_players gp join players p on p.id = gp.player_id where gp.group_id = p_group and p.id = p_player and not gp.pending;
  if n is null then raise exception 'Only a member with an account can be the owner'; end if;
  update groups set admin_id = n where id = p_group;
  delete from group_admins where group_id = p_group and account_id = n;
  delete from codes where group_id = p_group;
end $$;

-- The owner makes the account that manages this member an admin, or a plain member again.
create or replace function group_deputy(p_key text, p_group uuid, p_player uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid := owner_of(p_key, p_group); n uuid;
begin
  select p.account_id into n from group_players gp join players p on p.id = gp.player_id where gp.group_id = p_group and p.id = p_player and not gp.pending;
  if n is null or n = a then raise exception 'Only another member with an account can be an admin'; end if;
  if p_on then insert into group_admins values (p_group, n) on conflict do nothing; else delete from group_admins where group_id = p_group and account_id = n; end if;
end $$;

-- A member (account or phone that only plays) writes to the admins.
create or replace function group_note(p_group uuid, p_text text, p_key text default null, p_phone text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid; ph text := phone_hash(p_phone); t text := trim(p_text);
begin
  if p_key is not null then a := (my_device(p_key)).account_id; end if;
  if p_group is null or p_group not in (select groups_of(a, ph)) then raise exception 'You are not in this group'; end if;
  if t is null or length(t) not between 1 and 300 then raise exception 'Write 1 to 300 characters'; end if;
  delete from group_notes where group_id = p_group and at < now() - interval '60 days';
  if (select count(*) from group_notes where group_id = p_group and reply is null and (account_id = a or account_id is null and key_hash = ph)) >= 5 or (select count(*) from group_notes where group_id = p_group) >= 200 then raise exception 'Too many messages are waiting for an answer'; end if;
  insert into group_notes (group_id, account_id, key_hash, name, text) values (p_group, a, case when a is null then ph end,
    coalesce((select name from accounts where id = a), (select name from group_phones where group_id = p_group and key_hash = ph)), t);
end $$;
-- An admin answers (p_reply) or puts it away; the one who wrote it puts it away after reading the answer.
create or replace function group_note_close(p_id uuid, p_reply text, p_key text default null, p_phone text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid; n group_notes; boss boolean; t text := nullif(trim(p_reply), '');
begin
  if p_key is not null then a := (my_device(p_key)).account_id; end if;
  select * into n from group_notes where id = p_id for update;
  boss := is_admin(n.group_id, a) and n.reply is null;
  if n.id is null or not (coalesce(boss, false) or coalesce(n.account_id = a, false) or n.account_id is null and n.key_hash = phone_hash(p_phone)) then raise exception 'This message is gone'; end if;
  if t is null then delete from group_notes where id = p_id; return; end if;
  if not coalesce(boss, false) then raise exception 'Only the admins of the group can do this'; end if;
  if length(t) > 300 then raise exception 'Write 1 to 300 characters'; end if;
  update group_notes set reply = t, reply_by = (select name from accounts where id = a), at = now() where id = p_id;
end $$;

create or replace function group_delete(p_key text, p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid := owner_of(p_key, p_group);
begin
  delete from groups where id = p_group;
end $$;

-- Hand over a profile: the manager shows the code, the other account claims it, the manager confirms.
create or replace function give_start(p_key text, p_player uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform check_manager(p_player, null, p_key);
  return json_build_object('code', new_code('give', null, p_player, 1, interval '1 day'));
end $$;
create or replace function give_claim(p_key text, p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid := (my_device(p_key)).account_id; c codes := open_code(p_code, 'give');
begin
  if (select account_id from players where id = c.player_id) = a then raise exception 'You manage this player already'; end if;
  if (select count(*) from players where account_id = a) >= 100 then raise exception 'An account can manage 100 profiles at most'; end if;
  update codes set claimed_by = a, expires_at = now() + interval '7 days' where code_hash = c.code_hash;
end $$;
create or replace function give_answer(p_key text, p_player uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare n uuid;
begin
  perform check_manager(p_player, null, p_key);
  delete from codes where kind = 'give' and player_id = p_player and claimed_by is not null and expires_at > now() returning claimed_by into n;
  if not found then raise exception 'This request is gone'; end if;
  if p_ok then
    update players set account_id = n, token = gen_random_uuid() where id = p_player;
    delete from codes where player_id = p_player;
  end if;
end $$;

-- Play as a guest: the player's own phone shows the code, the other one scans it and may play with this player for a day.
create or replace function guest_start(p_key text, p_player uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform check_manager(p_player, null, p_key);
  return json_build_object('code', new_code('guest', null, p_player, 0, interval '10 minutes'));
end $$;
create or replace function guest_claim(p_code text, p_phone text) returns json
language plpgsql security definer set search_path = public as $$
declare c codes := open_code(p_code, 'guest'); ph text := phone_hash(p_phone); g guests;
begin
  if ph is null then raise exception 'This phone has no key'; end if;
  delete from codes where code_hash = c.code_hash;
  delete from guests where until < now() - interval '7 days';
  insert into guests values (c.player_id, ph, now() + interval '1 day') on conflict (player_id, key_hash) do update set until = excluded.until returning * into g;
  return json_build_object('id', g.player_id, 'name', (select name from players where id = g.player_id), 'until', g.until);
end $$;
-- Ends a guest's day: on that phone (p_phone), or everywhere by the account that manages the player.
create or replace function guest_end(p_player uuid, p_key text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update guests set until = now() where player_id = p_player and until > now() and (key_hash = phone_hash(p_phone) or p_phone is null and player_id in (select id from players where account_id = (my_device(p_key)).account_id));
end $$;

-- Everything the app shows about groups, guests and hand-overs, for this account and this phone.
create or replace function play_info(p_key text, p_phone text, p_tokens jsonb default '{}') returns json
language plpgsql security definer set search_path = public as $$
declare a uuid; ph text := phone_hash(p_phone);
begin
  if p_key is not null then a := (my_device(p_key)).account_id; end if;
  return json_build_object(
    'groups', coalesce((select json_agg(json_build_object('id', g.id, 'name', g.name, 'by', b.name, 'admin', is_admin(g.id, a), 'owner', g.admin_id is not distinct from a,
      'admins', (select json_agg(x.name order by x.o, lower(x.name)) from (select b.name, 0 o union all select c.name, 1 from group_admins ga join accounts c on c.id = ga.account_id where ga.group_id = g.id and is_admin(g.id, c.id)) x), 'only', m.id is not null and not exists (select 1 from groups_of(a, null) x where x = g.id),
      'phones', (select count(*) from devices d where not d.pending and (d.account_id = g.admin_id or d.account_id in (select p.account_id from group_players gp join players p on p.id = gp.player_id where gp.group_id = g.id and not gp.pending)))
        + (select count(*) from group_phones where group_id = g.id and not pending),
      'players', coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'by', c.name, 'mine', p.account_id is not distinct from a, 'boss', p.account_id = g.admin_id, 'adm', is_admin(g.id, p.account_id), 'wait', gp.pending) order by lower(p.name))
        from group_players gp join players p on p.id = gp.player_id left join accounts c on c.id = p.account_id where gp.group_id = g.id and (not gp.pending or p.account_id = a)), '[]'),
      'asks', case when is_admin(g.id, a) then (select coalesce(json_agg(x order by x.at), '[]') from (
        select p.id, p.name, c.name "by", 'player' kind, gp.at, gp.phone, gp.note from group_players gp join players p on p.id = gp.player_id left join accounts c on c.id = p.account_id where gp.group_id = g.id and gp.pending
        union all select v.id, v.name, null, 'phone', v.at, null, v.note from group_phones v where v.group_id = g.id and v.pending) x) end,
      'seats', case when is_admin(g.id, a) then (select coalesce(json_agg(json_build_object('id', v.id, 'name', v.name) order by v.at), '[]') from group_phones v where v.group_id = g.id and not v.pending) end,
      'notes', case when is_admin(g.id, a) then (select coalesce(json_agg(json_build_object('id', v.id, 'name', v.name, 'text', v.text, 'at', v.at) order by v.at), '[]') from group_notes v where v.group_id = g.id and v.reply is null) end,
      'news', (select coalesce(json_agg(json_build_object('name', v.name, 'by', case when is_admin(g.id, a) then c.name end, 'at', v.at) order by v.at), '[]') from group_news v left join accounts c on c.id = v.by_id   -- since the caller is in the group, without what the caller did
        where v.group_id = g.id and v.by_id is distinct from a and (g.admin_id = a or v.at > least((select min(gp.at) from group_players gp join players p on p.id = gp.player_id where gp.group_id = g.id and p.account_id = a and not gp.pending), (select f.at from group_phones f where f.group_id = g.id and f.key_hash = ph and not f.pending))))
      ) order by lower(g.name))
      from groups g join accounts b on b.id = g.admin_id left join group_phones m on m.group_id = g.id and m.key_hash = ph where g.id in (select groups_of(a, ph))), '[]'),
    'waiting', coalesce((select json_agg(json_build_object('id', g.id, 'name', g.name, 'by', b.name) order by lower(g.name)) from groups g join accounts b on b.id = g.admin_id
      where g.id not in (select groups_of(a, ph)) and (exists (select 1 from group_phones v where v.group_id = g.id and v.key_hash = ph) or exists (select 1 from group_players gp join players p on p.id = gp.player_id where gp.group_id = g.id and p.account_id = a))), '[]'),
    'offers', coalesce((select json_agg(json_build_object('id', g.id, 'name', g.name, 'by', b.name, 'n', t.n) order by lower(g.name)) from groups_by_token(p_tokens) t join groups g on g.id = t.group_id join accounts b on b.id = g.admin_id
      where g.id not in (select groups_of(a, ph)) and not exists (select 1 from group_phones v where v.group_id = g.id and v.key_hash = ph) and not exists (select 1 from group_players gp join players p on p.id = gp.player_id where gp.group_id = g.id and p.account_id = a)), '[]'),
    'replies', coalesce((select json_agg(json_build_object('id', v.id, 'group', g.name, 'text', v.text, 'reply', v.reply, 'by', v.reply_by, 'at', v.at) order by v.at) from group_notes v join groups g on g.id = v.group_id
      where v.reply is not null and (v.account_id = a or v.account_id is null and v.key_hash = ph)), '[]'),
    'guests', coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'until', g.until)) from guests g join players p on p.id = g.player_id where g.key_hash = ph and g.until > now()), '[]'),
    'gives', coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'to', b.name)) from codes c join players p on p.id = c.player_id join accounts b on b.id = c.claimed_by where p.account_id = a and c.kind = 'give' and c.expires_at > now()), '[]'));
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
  if pg_column_size(p_context) > 8000 then p_context := null; end if;
  if (select count(*) from feedback where created_at > now() - interval '1 day' and device = p_device) >= 30 or (select count(*) from feedback where created_at > now() - interval '1 day') >= 300 then raise exception 'Too many messages. Please try later'; end if;
  insert into feedback (device, player, kind, text, context) values (p_device, left(p_player, 40), left(p_kind, 20), left(trim(p_text), 4000), p_context) returning id into i;
  return i;
end $$;

create or replace function reply_feedback(p_device uuid, p_id uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from feedback where id = p_id and device = p_device) then raise exception 'Not your feedback'; end if;
  if length(trim(p_text)) < 1 then raise exception 'Write something first'; end if;
  if (select count(*) from feedback_messages where feedback_id = p_id) >= 100 then raise exception 'This thread is full. Please start a new one'; end if;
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

-- ---------- rating: one Elo per player and sport, the same on every phone
-- Worked out here from all results, also those a phone may not see: elo is the rating after the match, elo_d the change.
-- The rules are those of www/js/elo.js and kicker.js (phones need them for matches not uploaded yet); test/elo.db.mjs compares the two.
create table if not exists finish (rule text, score int, n int, primary key (rule, score));   -- fewest darts to finish, per out rule
alter table finish enable row level security;
revoke all on finish from anon, authenticated;
do $$
declare f int[]; ru text; best int; m int; v int; x int;
begin
  if exists (select 1 from finish) then return; end if;
  foreach ru in array array['straight', 'double', 'master'] loop
    f[0] := 0;
    for x in 1..1001 loop
      best := 9999;
      for m in 1..3 loop for v in 1..21 loop
        if v = 21 then if m = 3 then continue; end if; v := 25; end if;
        if v * m = x and (ru = 'straight' or m = 2 or ru = 'master' and m = 3) then best := 1;
        elsif v * m < x and (ru = 'straight' or x - v * m <> 1) then best := least(best, 1 + f[x - v * m]); end if;
      end loop; end loop;
      f[x] := best;
    end loop;
    insert into finish select ru, i, f[i] from generate_series(0, 1001) i;
  end loop;
end $$;

-- 1: a finished ahead of b, 0: behind, .5: level or unknown
create or replace function elo_ahead(p_mode text, a jsonb, b jsonb) returns float language plpgsql stable set search_path = public as $$
declare x numeric[] := '{}'; s jsonb; d numeric;
begin
  if p_mode = 'x01' and a->'co' is distinct from b->'co' then return coalesce((a->>'co')::numeric > (b->>'co')::numeric, false)::int; end if;
  foreach s in array array[a, b] loop
    x := x || case p_mode
      when 'shanghai' then (s->>'score')::numeric
      when 'atc' then coalesce((s->>'at')::numeric, (select max(k::numeric) from jsonb_object_keys(s->'num') k))
      when 'elimination' then coalesce((s->>'score')::numeric, case when coalesce((s->>'deaths')::int, 0) = 0 then (s->>'pts')::numeric end)
      when 'cricket' then case s->'cfg'->>'variant' when 'noscore' then 0 when 'standard' then (s->>'got')::numeric else -(s->>'got')::numeric end
      else (select n from finish where rule = coalesce(a->'cfg'->>'out', 'double')
        and score = coalesce((s->>'left')::int, case when coalesce((s->'cfg'->>'legs')::int, 1) = 1 then (s->'cfg'->>'start')::int - (s->>'pts')::int end)) end;
  end loop;
  d := coalesce(x[1] - x[2], 0);
  if p_mode = 'cricket' and d = 0 then d := coalesce((a->>'marks')::numeric, 0) - coalesce((b->>'marks')::numeric, 0); end if;
  if p_mode = 'x01' then d := -d; end if;
  return case when d > 0 then 1 when d < 0 then 0 else .5 end;
end $$;

-- A player's rating before a match
create or replace function elo_before(p uuid, p_kicker boolean, p_at timestamptz, p_game uuid) returns float language sql stable set search_path = public as $$
  select coalesce((select elo from results where player_id = p and (mode = 'kicker') = p_kicker and elo is not null and (played_at, game_id) < (p_at, p_game) order by played_at desc, game_id desc limit 1), 1000)
$$;

-- Rates the matches of one sport again, from this time on.
create or replace function elo_rate(p_kicker boolean, p_from timestamptz) returns void language plpgsql set search_path = public as $$
declare g record; r float[]; d float[]; t jsonb; n int; s float; w float; e float; c float; x float; y float;
begin
  perform pg_advisory_xact_lock(65);   -- two phones that upload at the same time: one after the other
  update results set elo = null, elo_d = null where (mode = 'kicker') = p_kicker and played_at >= p_from and elo is not null;
  for g in select game_id, min(played_at) at, min(mode) mode, array_agg(player_id order by player_id) ids, array_agg(stats order by player_id) st, array_agg(won order by player_id) won
      from results where played_at >= p_from and case when p_kicker then mode = 'kicker' else mode in ('x01', 'cricket', 'shanghai', 'atc', 'elimination') and stats->>'warm' is distinct from 'true' end
      group by game_id having p_kicker or count(*) > 1 order by 2, 1 loop
    begin
      n := cardinality(g.ids);
      if p_kicker then   -- a team plays at the mean of its players, the margin scales the change; who has no cloud profile counts as 1000
        t := g.st[1]->'teams'; x := (g.st[1]->'goals'->>0)::float; y := (g.st[1]->'goals'->>1)::float;
        select avg(elo_before(i::uuid, true, g.at, g.game_id)) into s from jsonb_array_elements_text(t->0) i;
        select avg(elo_before(i::uuid, true, g.at, g.game_id)) into w from jsonb_array_elements_text(t->1) i;
        c := 24 * (.75 + .5 * abs(x - y) / greatest(x, y, 1)) * ((x > y)::int - 1 / (1 + 10 ^ ((w - s) / 400)));
        update results q set elo_d = z.d, elo = elo_before(q.player_id, true, g.at, g.game_id) + z.d
          from (select i::uuid id, c d from jsonb_array_elements_text(t->0) i union all select i::uuid, -c from jsonb_array_elements_text(t->1) i) z where q.game_id = g.game_id and q.player_id = z.id;
      else   -- duels: the winner beats everyone, the others are ranked against each other at half weight
        r := array(select elo_before(i, false, g.at, g.game_id) from unnest(g.ids) with ordinality u(i, o) order by o); d := array_fill(0::float, array[n]);
        for i in 1..n loop for j in i + 1..n loop
          s := case when g.won[i] then 1 when g.won[j] then 0 else elo_ahead(g.mode, g.st[i], g.st[j]) end; w := case when g.won[i] or g.won[j] then 1 else .5 end;
          e := 1 / (1 + 10 ^ ((r[j] - r[i]) / 400)); c := 24 * w / (n - 1) * (s - e);
          d[i] := d[i] + c; d[j] := d[j] - c;
        end loop; end loop;
        update results q set elo = r[u.o] + d[u.o], elo_d = d[u.o] from unnest(g.ids) with ordinality u(i, o) where q.game_id = g.game_id and q.player_id = u.i;
      end if;
    exception when data_exception or not_null_violation then null;   -- a broken row must not block the upload: this match stays unrated
    end;
  end loop;
end $$;

create or replace function elo_changed() returns trigger language plpgsql security definer set search_path = public as $$
declare k boolean; t timestamptz;
begin
  for k, t in select mode = 'kicker', min(played_at) from changed group by 1 loop perform elo_rate(k, t); end loop;
  return null;
end $$;
drop trigger if exists elo_new on results;
create trigger elo_new after insert on results referencing new table as changed for each statement execute function elo_changed();
drop trigger if exists elo_gone on results;
create trigger elo_gone after delete on results referencing old table as changed for each statement execute function elo_changed();
do $$ begin perform elo_rate(false, '-infinity'); perform elo_rate(true, '-infinity'); end $$;

-- The helpers stay inside; everything the app calls is open and checks its key, token or password itself.
revoke execute on function sha, clean, random_code, deny, use_invite, locked, login_failed, add_device, my_device, check_manager, check_pass, groups_of, groups_by_token, playable, phone_hash, admin_of, owner_of, is_admin, tell_joined, new_code, open_code, elo_ahead, elo_before, elo_rate, elo_changed from public, anon, authenticated, service_role;
grant execute on function register_account, login_account, recover_account, change_password, new_recovery, delete_account, account_info, remove_device, rename_device, link_start, link_claim, link_answer, create_player, set_player_password,
  register_player, login_player, save_results, load_results, load_clips, reset_results, delete_player, delete_game, code_info, group_create, group_rename, group_code, group_join, group_accept, group_remove, group_admin, group_deputy, group_note, group_note_close, group_delete,
  give_start, give_claim, give_answer, guest_start, guest_claim, guest_end, play_info, send_feedback, reply_feedback, my_feedback to anon, authenticated;
notify pgrst, 'reload schema';

-- Once, then removed again: profiles of an account no longer need a password of their own.
update players set pass_hash = '', token = gen_random_uuid() where account_id is not null and pass_hash <> '';
