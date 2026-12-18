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
drop policy if exists results_read on results;
create policy results_read on results for select using (true);

create or replace function register_player(p_id uuid, p_name text, p_pass text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r players;
begin
  if length(trim(p_name)) < 2 or length(p_pass) < 4 then
    raise exception 'Name needs 2+ characters, password 4+';
  end if;
  insert into players (id, name, pass_hash) values (p_id, trim(p_name), crypt(p_pass, gen_salt('bf')))
  returning * into r;
  return json_build_object('id', r.id, 'name', r.name, 'token', r.token);
exception when unique_violation then
  raise exception 'That name is already taken';
end $$;

create or replace function login_player(p_name text, p_pass text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r players;
begin
  select * into r from players where lower(name) = lower(trim(p_name)) and pass_hash = crypt(p_pass, pass_hash);
  if not found then raise exception 'Wrong name or password'; end if;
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

grant execute on function register_player, login_player, save_results, reset_results, delete_player, delete_game to anon, authenticated;
