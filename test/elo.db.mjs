// Compares the ratings of the database (supabase/schema.sql) with those of the app (elo.js, kicker.js): node test/elo.db.mjs "<psql command>" [results.json]
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
globalThis.localStorage = {getItem: () => null, setItem() {}}; globalThis.document = {documentElement: {}};
const E = await import('../www/js/elo.js'), K = await import('../www/js/kicker.js');
const [cmd, ...args] = process.argv[2].split(' '), sql = s => execFileSync(cmd, args, {input: s, encoding: 'utf8', maxBuffer: 1e8});
const put = rows => sql(`insert into results (game_id, player_id, mode, played_at, won, stats) select game_id, player_id, mode, played_at, won, stats from jsonb_populate_recordset(null::results, $x$${JSON.stringify(rows)}$x$)`);
let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n, pick = a => a[rnd(a.length)], uid = n => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const people = [1, 2, 3, 4, 5].map(uid), file = process.argv[3] && JSON.parse(readFileSync(process.argv[3]));
function game(i) {
  const mode = pick([...E.RATED, 'kicker', 'doubles']), ids = [...people].sort(() => rnd(3) - 1).slice(0, 1 + rnd(4)), base = {game_id: uid(1000 + i), mode, played_at: new Date(Date.UTC(2026, 10, 1) + i * 36e5).toISOString()};
  if (mode === 'kicker') {
    if (ids.length < 2) return [];
    const teams = [ids.slice(0, ids.length >> 1), ids.slice(ids.length >> 1)], a = rnd(10), goals = rnd(2) ? [10, a] : [a, 10];
    return ids.map(p => ({...base, player_id: p, won: goals[+teams[1].includes(p)] === 10, stats: {teams, goals}}));
  }
  const win = rnd(ids.length), legs = 1 + 2 * rnd(2), out = pick(['straight', 'double', 'master', undefined]), variant = pick(['standard', 'cutthroat', 'noscore']), old = !rnd(3), warm = !rnd(9);
  return ids.map((p, j) => ({...base, player_id: p, won: j === win, stats: {...(warm && {warm}), ...{
    x01: {...(!old && {left: rnd(501), co: rnd(2)}), pts: rnd(501), cfg: {start: 501, legs, out}}, cricket: {got: rnd(4) * 20, ...(!old && {marks: rnd(5)}), cfg: {variant}}, shanghai: {score: rnd(6)},
    atc: old ? {num: {1: [1, 1], [2 + rnd(9)]: [0, 2]}} : {at: rnd(9)}, elimination: old ? {pts: rnd(4), deaths: rnd(2)} : {score: rnd(4)}, doubles: {}}[mode]}}));
}
function compare(rows, what) {
  const db = Object.fromEntries(sql('select game_id, player_id, elo, elo_d from results where elo is not null').trim().split('\n').map(l => l.split('|')).map(([g, p, r, d]) => [g + p, [+r, +d]])), n = Object.keys(db).length;
  let seen = 0; const R = {}, same = (g, p, d, k) => { R[k + p] = (R[k + p] ?? 1000) + d; const x = db[g + p]; assert.ok(x && Math.abs(x[0] - R[k + p]) < 1e-6 && Math.abs(x[1] - d) < 1e-6, `${what}: ${g} ${p} database ${x} app ${R[k + p]} ${d}`); seen++; };
  const gs = E.games(rows), ms = K.matches(rows), e = E.ratings(gs).delta, k = K.ratings(ms).delta;
  for (const g of gs) for (const [p, d] of Object.entries(e.get(g.id))) same(g.id, p, d, 'd');
  for (const m of ms) for (const [p, d] of Object.entries(k.get(m.id))) same(m.id, p, d, 'k');
  assert.equal(seen, n, what); return n;
}
const strip = rs => rs.map(({elo, elo_d, ...r}) => r);
sql(`delete from results; insert into players (id, name, pass_hash) select x::uuid, 'elo ' || x, 'x' from unnest(array['${(file ? [...new Set(file.map(r => r.player_id))] : people).join("','")}']) x on conflict do nothing`);
if (file) { const rows = strip(file); put(rows); console.log(`same ratings for ${compare(rows, 'file')} real rows`); }
else {
  const all = Array.from({length: 160}, (_, i) => game(i)), late = all.splice(40, 5), rows = all.flat();
  put(rows.slice(0, 200)); put(rows.slice(200)); compare(rows, 'in order');
  put(late.flat()); rows.push(...late.flat()); const n = compare(rows, 'late upload');
  const g = all[60][0].game_id; sql(`delete from results where game_id = '${g}'`); compare(rows.filter(r => r.game_id !== g), 'deleted match');
  // the app shows the ratings of the database, also if it does not know the opponent's other matches
  const mine = JSON.parse(sql(`select json_agg(r) from results r where game_id in (select game_id from results where player_id = '${people[0]}')`)), full = rows.filter(r => r.game_id !== g);
  for (const f of [x => E.ratings(E.games(x)), x => K.ratings(K.matches(x))]) assert.ok(Math.abs(f(mine).R[people[0]] - f(full).R[people[0]]) < 1e-6, 'one player only');
  sql(`insert into results (game_id, player_id, mode, played_at, won, stats) values ('${uid(9)}', '${people[0]}', 'kicker', now(), true, '{"teams": 5}'), ('${uid(9)}', '${people[1]}', 'kicker', now(), false, '{"teams": 5}')`);
  assert.equal(sql(`select count(*) from results where game_id = '${uid(9)}' and elo is null`).trim(), '2', 'broken row is stored, not rated');
  sql(`delete from players where id = any(array['${people.join("','")}']::uuid[])`);
  console.log(`same ratings for ${n} rows`);
}
