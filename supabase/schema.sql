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

-- Failed logins of the last day, by name: ten within 15 minutes lock that name until they are older than that.
create table if not exists login_fails (name text not null, at timestamptz not null default now());
create index if not exists login_fails_idx on login_fails (name, at);
alter table login_fails enable row level security;
revoke all on login_fails from anon, authenticated;

drop function if exists register_player(uuid, text, text);   -- until build 61: no code. Those apps now reach the function below and are told why.
create or replace function register_player(p_id uuid, p_name text, p_pass text, p_code text default null) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r players;
begin
  if length(trim(p_name)) < 2 or length(p_pass) < 4 then
    raise exception 'Name needs 2+ characters, password 4+';
  end if;
  update invites set uses = uses - 1 where code = regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g') and uses > 0 and expires_at > now();
  if not found then
    raise exception '%', case when coalesce(p_code, '') = '' then 'New cloud profiles need an invite code (update the app to enter one)' else 'This invite code is not valid' end;
  end if;
  insert into players (id, name, pass_hash) values (p_id, trim(p_name), crypt(p_pass, gen_salt('bf')))
  returning * into r;
  return json_build_object('id', r.id, 'name', r.name, 'token', r.token);
exception when unique_violation then
  raise exception 'That name is already taken';
end $$;

create or replace function login_player(p_name text, p_pass text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r players; n text := left(lower(trim(p_name)), 60); msg text;
begin
  perform pg_advisory_xact_lock(hashtext('login ' || n));   -- tries for one name one after the other, so that the count holds
  if (select count(*) from login_fails where name = n and at > now() - interval '15 minutes') >= 10 then
    msg := 'Too many tries. Please wait 15 minutes';
  else
    select * into r from players where lower(name) = n and pass_hash = crypt(p_pass, pass_hash);
    if not found then
      msg := 'Wrong name or password';
      delete from login_fails where at < now() - interval '1 day';
      insert into login_fails (name) values (n);
    end if;
  end if;
  if msg is not null then   -- no "raise": that would roll the count back. The apps see the same error as before.
    perform set_config('response.status', '400', true);
    return json_build_object('message', msg);
  end if;
  delete from login_fails where name = n;
  return json_build_object('id', r.id, 'name', r.name, 'token', r.token);
end $$;

-- Rows are only accepted with the player's token (handed out by register/login).
create or replace function save_results(p_rows jsonb) returns void
language sql security definer set search_path = public as $$
  insert into results (game_id, player_id, mode, played_at, won, stats)
  select (r->>'game_id')::uuid, p.id, r->>'mode', (r->>'played_at')::timestamptz, (r->>'won')::boolean, r->'stats'
  from jsonb_array_elements(p_rows) r
  join players p on p.id = (r->>'player_id')::uuid and p.token = (r->>'token')::uuid
  on conflict do nothing;
$$;

-- A player wipes their own results (Players → tap the player → Reset statistics).
create or replace function reset_results(p_id uuid, p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from players where id = p_id and token = p_token) then raise exception 'Not your profile'; end if;
  delete from results where player_id = p_id;
end $$;

-- A player deletes their own cloud profile for good (results go with it through the foreign key).
create or replace function delete_player(p_id uuid, p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from players where id = p_id and token = p_token;
  if not found then raise exception 'Not your profile'; end if;
end $$;

-- Anyone who played in a match can delete it (Kicker → tap a recent match), for every player in it.
create or replace function delete_game(p_game uuid, p_id uuid, p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from players p join results r on r.player_id = p.id where p.id = p_id and p.token = p_token and r.game_id = p_game) then raise exception 'Not your match'; end if;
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

grant execute on function register_player, login_player, save_results, reset_results, delete_player, delete_game, send_feedback, reply_feedback, my_feedback to anon, authenticated;
