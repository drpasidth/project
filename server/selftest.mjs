// Quick API permission test: node server/selftest.mjs  (starts its own server on port 3055)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// use a temporary SQLite file so the real server/data/app.db is untouched
const tmpDb = path.join(os.tmpdir(), `pm-selftest-${Date.now()}.db`);
const env = { ...process.env, PORT: '3055', DB_FILE: tmpDb, MIGRATE_JSON: '0', ADMIN_PASSWORD: 'admin1234' };
delete env.SMTP_HOST; // no real mail in tests: OTP is printed to the server log instead
env.NO_DOTENV = '1'; // ignore project .env so tests never send real mail
const srv = spawn(process.execPath, ['server/index.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let logs = '';
srv.stdout.on('data', (d) => (logs += d));
srv.stderr.on('data', (d) => (logs += d));
// latest OTP the server "sent" to this email (from the [mail] console line)
const otpFor = (email) => [...logs.matchAll(new RegExp(`OTP for ${email}: (\\d{6})`, 'g'))].map((m) => m[1]).pop();
const B = 'http://192.168.1.21:3055/api';
const call = async (p, m = 'GET', body, t) => {
  const r = await fetch(B + p, {
    method: m,
    headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { s: r.status, b: await r.json().catch(() => ({})) };
};
const out = [];
const check = (label, got, want) => out.push(`${got === want ? 'PASS' : 'FAIL'} ${label} (got ${got}, want ${want})`);

try {
  await new Promise((r) => setTimeout(r, 1000));
  const su = (await call('/login', 'POST', { username: 'admin', password: 'admin1234' })).b.token;
  const pid = (await call('/projects', 'POST', { data: { project: { name: 'Test A' }, activities: [] } }, su)).b.id;
  check('create user without email rejected', (await call('/users', 'POST', { username: 'noemail', name: 'N', password: 'nope1234', role: 'user' }, su)).s, 400);
  await call('/users', 'POST', { username: 'alice', name: 'Alice', email: 'alice@example.com', password: 'alice123', role: 'user' }, su);
  await call('/users', 'POST', { username: 'bob', name: 'Bob', email: 'bob@example.com', password: 'bob12345', role: 'user' }, su);
  check('duplicate email rejected', (await call('/users', 'POST', { username: 'dup', name: 'D', email: 'ALICE@example.com', password: 'dup12345', role: 'user' }, su)).s, 400);
  check('invalid email rejected', (await call('/users', 'POST', { username: 'bad', name: 'B', email: 'not-an-email', password: 'bad12345', role: 'user' }, su)).s, 400);
  check('superuser lists emails', (await call('/users', 'GET', null, su)).b.find((u) => u.username === 'alice')?.email, 'alice@example.com');
  const alice = (await call('/login', 'POST', { username: 'alice', password: 'alice123' })).b.token;
  const bob = (await call('/login', 'POST', { username: 'bob', password: 'bob12345' })).b.token;
  const aId = (await call('/users/directory', 'GET', null, su)).b.find((u) => u.username === 'alice').id;

  check('alice list before membership', (await call('/projects', 'GET', null, alice)).b.length, 0);
  check('add alice as user', (await call(`/projects/${pid}/members`, 'PUT', { members: [{ userId: aId, role: 'user' }] }, su)).s, 200);
  check('alice reads project', (await call(`/projects/${pid}`, 'GET', null, alice)).s, 200);
  check('alice cannot manage members', (await call(`/projects/${pid}/members`, 'PUT', { members: [] }, alice)).s, 403);
  check('alice cannot delete', (await call(`/projects/${pid}`, 'DELETE', null, alice)).s, 403);
  check('bob cannot read', (await call(`/projects/${pid}`, 'GET', null, bob)).s, 404);
  check('alice saves unchanged data', (await call(`/projects/${pid}/data`, 'PUT', { project: { name: 'Test A' }, activities: [] }, alice)).s, 200);
  check('alice cannot change settings', (await call(`/projects/${pid}/data`, 'PUT', { project: { name: 'Test A2' }, activities: [] }, alice)).s, 403);
  check('alice adds activity (user default CRUD)', (await call(`/projects/${pid}/data`, 'PUT', { project: { name: 'Test A' }, activities: [{ id: 'a1', name: 'x' }] }, alice)).s, 200);
  check('bob cannot save', (await call(`/projects/${pid}/data`, 'PUT', { project: {}, activities: [] }, bob)).s, 404);

  // monitor: read-only by default
  await call('/users', 'POST', { username: 'carol', name: 'Carol', email: 'carol@example.com', password: 'carol123', role: 'user' }, su);
  const carol = (await call('/login', 'POST', { username: 'carol', password: 'carol123' })).b.token;
  const cId = (await call('/users/directory', 'GET', null, su)).b.find((u) => u.username === 'carol').id;
  check('add carol as monitor', (await call(`/projects/${pid}/members`, 'PUT', { members: [{ userId: aId, role: 'user' }, { userId: cId, role: 'monitor' }] }, su)).s, 200);
  check('monitor reads project', (await call(`/projects/${pid}`, 'GET', null, carol)).s, 200);
  check('monitor cannot add activity', (await call(`/projects/${pid}/data`, 'PUT', { project: { name: 'Test A' }, activities: [{ id: 'c1', name: 'y' }] }, carol)).s, 403);
  check('superuser grants monitor activities C', (await call(`/projects/${pid}/members/${cId}/perms`, 'PUT', { perms: { activities: { c: true, r: true, u: false, d: false } } }, su)).s, 200);
  check('monitor cannot manage perms', (await call(`/projects/${pid}/members/${cId}/perms`, 'PUT', { perms: {} }, carol)).s, 403);
  check('monitor adds activity with C', (await call(`/projects/${pid}/data`, 'PUT', { project: { name: 'Test A' }, activities: [{ id: 'a1', name: 'x' }, { id: 'c1', name: 'y' }] }, carol)).s, 200);
  check('monitor cannot edit activity (no U)', (await call(`/projects/${pid}/data`, 'PUT', { project: { name: 'Test A' }, activities: [{ id: 'a1', name: 'changed' }, { id: 'c1', name: 'y' }] }, carol)).s, 403);
  check('superuser changes settings', (await call(`/projects/${pid}/data`, 'PUT', { project: { name: 'Test A3' }, activities: [{ id: 'a1', name: 'x' }, { id: 'c1', name: 'y' }] }, su)).s, 200);
  check('bob project list', (await call('/projects', 'GET', null, bob)).b.length, 0);
  check('wrong password', (await call('/login', 'POST', { username: 'alice', password: 'x' })).s, 401);
  check('no token', (await call('/projects')).s, 401);
  check('alice cannot create project', (await call('/projects', 'POST', { data: { project: {}, activities: [] } }, alice)).s, 403);
  // ---- forgot password (OTP by email) ----
  check('forgot: unknown email gets same reply', (await call('/password/forgot', 'POST', { email: 'nobody@example.com' })).s, 200);
  check('forgot: alice requests OTP', (await call('/password/forgot', 'POST', { email: 'Alice@example.com' })).s, 200);
  await new Promise((r) => setTimeout(r, 200));
  const code = otpFor('alice@example.com');
  check('forgot: OTP was sent', !!code, true);
  check('forgot: resend within cooldown blocked', (await call('/password/forgot', 'POST', { email: 'alice@example.com' })).s, 429);
  const wrong = code === '000000' ? '111111' : '000000';
  check('reset: wrong OTP rejected', (await call('/password/reset', 'POST', { email: 'alice@example.com', code: wrong, newPassword: 'newalice1' })).s, 400);
  check('reset: correct OTP sets new password', (await call('/password/reset', 'POST', { email: 'alice@example.com', code, newPassword: 'newalice1' })).s, 200);
  check('reset: old password no longer works', (await call('/login', 'POST', { username: 'alice', password: 'alice123' })).s, 401);
  check('reset: new password works', (await call('/login', 'POST', { username: 'alice', password: 'newalice1' })).s, 200);
  check('reset: OTP cannot be reused', (await call('/password/reset', 'POST', { email: 'alice@example.com', code, newPassword: 'again1234' })).s, 400);
  check('reset: OTP for unknown email rejected', (await call('/password/reset', 'POST', { email: 'nobody@example.com', code: '123456', newPassword: 'x12345678' })).s, 400);

  // ---- superuser edits user info ----
  const aliceId = (await call('/users', 'GET', null, su)).b.find((u) => u.username === 'alice').id;
  check('edit user: superuser changes email/name', (await call(`/users/${aliceId}`, 'PATCH', { username: 'alice', name: 'Alice B', email: 'alice.new@example.com', role: 'user' }, su)).s, 200);
  check('edit user: duplicate email rejected', (await call(`/users/${aliceId}`, 'PATCH', { email: 'bob@example.com' }, su)).s, 400);
  check('edit user: duplicate username rejected', (await call(`/users/${aliceId}`, 'PATCH', { username: 'bob' }, su)).s, 409);
  check('edit user: empty email rejected', (await call(`/users/${aliceId}`, 'PATCH', { email: '' }, su)).s, 400);
  const alice2 = (await call('/login', 'POST', { username: 'alice', password: 'newalice1' })).b.token; // old session dropped by reset
  check('edit user: non-superuser cannot edit', (await call(`/users/${aliceId}`, 'PATCH', { name: 'hack' }, alice2)).s, 403);
  check('reset: old session dropped', (await call('/projects', 'GET', null, alice)).s, 401);
  const aliceRow = (await call('/users', 'GET', null, su)).b.find((u) => u.id === aliceId);
  check('edit user: changes saved', `${aliceRow.name}|${aliceRow.email}`, 'Alice B|alice.new@example.com');

  check('superuser deletes project', (await call(`/projects/${pid}`, 'DELETE', null, su)).s, 200);
} catch (e) {
  out.push('ERROR ' + e.message);
} finally {
  srv.kill();
  await new Promise((r) => setTimeout(r, 500)); // let the server release the file
  for (const f of [tmpDb, tmpDb + '-wal', tmpDb + '-shm']) {
    try { fs.rmSync(f, { force: true }); } catch { /* temp file, OS cleans up later */ }
  }
  console.log(out.join('\n'));
}
