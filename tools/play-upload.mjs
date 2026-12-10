// Uploads an .aab to a Google Play test track with a service account. No dependencies.
// usage: PLAY_SERVICE_ACCOUNT_JSON='{…}' node tools/play-upload.mjs Madhouse.aab internal
import {createSign} from 'node:crypto';
import {readFileSync} from 'node:fs';

const [file, track = 'internal'] = process.argv.slice(2), sa = JSON.parse(process.env.PLAY_SERVICE_ACCOUNT_JSON);
const PKG = 'app.madhouse.darts', HOST = 'https://androidpublisher.googleapis.com', status = process.env.PLAY_STATUS || 'completed';   // 'draft' while the app itself is still a draft
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const call = async (url, opt) => {
  const r = await fetch(url, opt), j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(`${r.status} ${j.error?.message || j.error_description || r.statusText}`);
  return j;
};

const now = Math.floor(Date.now() / 1000);
const head = `${b64({alg: 'RS256', typ: 'JWT'})}.${b64({iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: sa.token_uri, iat: now, exp: now + 600})}`;
const jwt = `${head}.${createSign('RSA-SHA256').update(head).sign(sa.private_key, 'base64url')}`;
const {access_token} = await call(sa.token_uri, {method: 'POST', body: new URLSearchParams({grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt})});

const auth = {Authorization: `Bearer ${access_token}`}, edits = `${HOST}/androidpublisher/v3/applications/${PKG}/edits`;
const {id} = await call(edits, {method: 'POST', headers: auth});
const {versionCode} = await call(`${HOST}/upload/androidpublisher/v3/applications/${PKG}/edits/${id}/bundles?uploadType=media`,
  {method: 'POST', headers: {...auth, 'Content-Type': 'application/octet-stream'}, body: readFileSync(file)});
await call(`${edits}/${id}/tracks/${track}`, {method: 'PUT', headers: {...auth, 'Content-Type': 'application/json'}, body: JSON.stringify({track, releases: [{status, versionCodes: [String(versionCode)]}]})});
await call(`${edits}/${id}:commit`, {method: 'POST', headers: auth});
console.log(`Build ${versionCode} is on the ${track} track (${status}).`);
