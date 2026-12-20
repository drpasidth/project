// Backend: auth (login/sessions), users, projects (data stored in SQLite: server/data/app.db).
import './env.js'; // must be first: loads .env (SMTP settings) before other modules read process.env
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, migrateFromJson } from './db.js';
import { effectivePerms, memberPerms, normalizePerms, deniedChanges } from '../shared/perms.js';
import { sendOtpMail } from './mailer.js';

const PORT = Number(process.env.PORT) || 3001;
const TTL_MS = 12 * 60 * 60 * 1000;

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const ref = Buffer.from(hash, 'hex');
  const test = crypto.scryptSync(String(pw), salt, 64);
  return ref.length === test.length && crypto.timingSafeEqual(ref, test);
}

migrateFromJson();

// ---------- DB helpers ----------
const q = {
  userById: db.prepare('SELECT * FROM users WHERE id = ?'),
  userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
  userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
  allUsers: db.prepare('SELECT * FROM users ORDER BY created_at'),
  countUsers: db.prepare('SELECT COUNT(*) AS n FROM users'),
  insertUser: db.prepare(
    'INSERT INTO users (id, username, name, role, password_hash, created_at, email) VALUES (?,?,?,?,?,?,?)'
  ),
  updateProfile: db.prepare('UPDATE users SET username = ?, name = ?, role = ?, email = ? WHERE id = ?'),
  updatePassword: db.prepare('UPDATE users SET password_hash = ? WHERE id = ?'),
  deleteUser: db.prepare('DELETE FROM users WHERE id = ?'),
  projectById: db.prepare('SELECT * FROM projects WHERE id = ?'),
  allProjects: db.prepare('SELECT * FROM projects ORDER BY created_at'),
  insertProject: db.prepare('INSERT INTO projects (id, name, created_at, updated_at) VALUES (?,?,?,?)'),
  touchProject: db.prepare('UPDATE projects SET name = ?, updated_at = ? WHERE id = ?'),
  deleteProject: db.prepare('DELETE FROM projects WHERE id = ?'),
  membersOf: db.prepare(
    'SELECT pm.user_id AS userId, pm.role, pm.perms, u.username, u.name FROM project_members pm LEFT JOIN users u ON u.id = pm.user_id WHERE pm.project_id = ?'
  ),
  myRole: db.prepare('SELECT role FROM project_members WHERE project_id = ? AND user_id = ?'),
  memberRow: db.prepare('SELECT role, perms FROM project_members WHERE project_id = ? AND user_id = ?'),
  setPerms: db.prepare('UPDATE project_members SET perms = ? WHERE project_id = ? AND user_id = ?'),
  memberCount: db.prepare('SELECT COUNT(*) AS n FROM project_members WHERE project_id = ?'),
  deleteMembers: db.prepare('DELETE FROM project_members WHERE project_id = ?'),
  insertMember: db.prepare('INSERT INTO project_members (project_id, user_id, role, perms) VALUES (?,?,?,?)'),
  getData: db.prepare('SELECT data FROM project_data WHERE project_id = ?'),
  upsertData: db.prepare('INSERT INTO project_data (project_id, data) VALUES (?,?) ON CONFLICT(project_id) DO UPDATE SET data = excluded.data'),
};
const tx = (fn) => {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
};

if (q.countUsers.get().n === 0) {
  const fromEnv = !!process.env.ADMIN_PASSWORD;
  const pw = process.env.ADMIN_PASSWORD || 'admin1234';
  q.insertUser.run(uid(), 'admin', 'Superuser', 'superuser', hashPassword(pw), now(), null);
  console.log(
    `[seed] Superuser "admin" created — password ${
      fromEnv ? 'from ADMIN_PASSWORD' : '"admin1234" (เปลี่ยนทันที หรือตั้ง env ADMIN_PASSWORD ก่อนรันครั้งแรก)'
    }`
  );
}

const sessions = new Map(); // token -> { userId, exp }  (in memory, cleared on restart)
const dropSessions = (userId) => {
  for (const [t, s] of sessions) if (s.userId === userId) sessions.delete(t);
};
const toUser = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, email: u.email || '' });
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normEmail = (e) => String(e || '').trim().toLowerCase();
// returns an error message, or '' when the email is valid and not used by another account
function checkEmail(email, selfId = null) {
  if (!EMAIL_RE.test(email) || email.length > 254) return 'อีเมลไม่ถูกต้อง';
  const other = q.userByEmail.get(email);
  if (other && other.id !== selfId) return 'อีเมลนี้ถูกใช้แล้ว';
  return '';
}

// ---- forgot password: OTP store (in memory, hashed, cleared on restart) ----
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const otpSecret = crypto.randomBytes(32);
const otpStore = new Map(); // email -> { hash, exp, attempts, userId, sentAt }
const otpHash = (email, code) => crypto.createHmac('sha256', otpSecret).update(`${email}:${code}`).digest('hex');
const isSuper = (u) => u.role === 'superuser';
// global admin or superuser: can create / edit / delete any project
const isProjectManager = (u) => u.role === 'superuser' || u.role === 'admin';

// role in a project: 'superuser' | 'admin' | 'user' | null
function roleIn(user, projectId) {
  if (isSuper(user)) return 'superuser';
  if (user.role === 'admin') return 'admin';
  return q.myRole.get(projectId, user.id)?.role || null;
}
const enrichMembers = (projectId) =>
  q.membersOf.all(projectId).map((m) => ({
    userId: m.userId,
    role: m.role,
    perms: memberPerms(m.role, m.perms), // สิทธิ์ที่มีผลจริงของสมาชิกแต่ละคน
    username: m.username || '(deleted)',
    name: m.name || '',
  }));
const MEMBER_ROLES = ['admin', 'user', 'monitor'];
// สิทธิ์รายแท็บของผู้ใช้ในโครงการ (null = ไม่มีสิทธิ์เข้าถึง)
function permsIn(user, projectId) {
  if (isSuper(user)) return effectivePerms(null, null, true);
  const role = roleIn(user, projectId);
  if (!role) return null;
  if (role === 'admin') return effectivePerms('admin', null, false);
  const m = q.memberRow.get(projectId, user.id);
  return effectivePerms(m?.role || 'user', m?.perms, false);
}
const validData = (d) => d && typeof d === 'object' && d.project && typeof d.project === 'object' && Array.isArray(d.activities);

function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  const s = sessions.get(token);
  if (!s || s.exp < Date.now()) {
    sessions.delete(token);
    return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบ' });
  }
  const user = q.userById.get(s.userId);
  if (!user) return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบ' });
  req.user = user;
  req.token = token;
  next();
}
const requireSuper = (req, res, next) =>
  isSuper(req.user) ? next() : res.status(403).json({ error: 'เฉพาะ Superuser เท่านั้น' });
const requireProjectManager = (req, res, next) =>
  isProjectManager(req.user) ? next() : res.status(403).json({ error: 'เฉพาะ Superuser หรือ Admin ระบบเท่านั้น' });
const validRole = (r) => (['superuser', 'admin', 'user'].includes(r) ? r : 'user');

const app = express();
app.use(express.json({ limit: '50mb' })); // รองรับรูปภาพในรายละเอียดกิจกรรม (ถูกย่อขนาดในเบราว์เซอร์แล้ว)

// ---------- auth ----------
app.post('/api/login', (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const u = q.userByName.get(username);
  if (!u || !verifyPassword(password, u.password_hash)) {
    return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  }
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { userId: u.id, exp: Date.now() + TTL_MS });
  res.json({ token, user: toUser(u) });
});
app.post('/api/logout', auth, (req, res) => {
  sessions.delete(req.token);
  res.json({ ok: true });
});
app.get('/api/me', auth, (req, res) => res.json(toUser(req.user)));
app.post('/api/me/password', auth, (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!verifyPassword(oldPassword || '', req.user.password_hash))
    return res.status(400).json({ error: 'รหัสผ่านเดิมไม่ถูกต้อง' });
  if (String(newPassword || '').length < 6)
    return res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' });
  q.updatePassword.run(hashPassword(String(newPassword)), req.user.id);
  res.json({ ok: true });
});

// ลืมรหัสผ่าน: ขอ OTP ทางอีเมล (ตอบเหมือนกันทุกกรณี เพื่อไม่เปิดเผยว่าอีเมลนี้มีในระบบหรือไม่)
app.post('/api/password/forgot', async (req, res) => {
  const email = normEmail(req.body?.email);
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'กรุณากรอกอีเมลให้ถูกต้อง' });
  const prev = otpStore.get(email);
  if (prev && Date.now() - prev.sentAt < OTP_COOLDOWN_MS)
    return res.status(429).json({ error: 'กรุณารอ 1 นาทีก่อนขอรหัสใหม่' });
  const user = q.userByEmail.get(email);
  const reply = { ok: true, message: 'หากอีเมลนี้มีอยู่ในระบบ เราได้ส่งรหัส OTP ให้แล้ว (ใช้ได้ 10 นาที)' };
  if (!user) {
    otpStore.set(email, { hash: '', exp: 0, attempts: 0, userId: null, sentAt: Date.now() });
    return res.json(reply);
  }
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  otpStore.set(email, { hash: otpHash(email, code), exp: Date.now() + OTP_TTL_MS, attempts: 0, userId: user.id, sentAt: Date.now() });
  try {
    await sendOtpMail(email, code, user.name);
  } catch (e) {
    console.error('[mail] send failed:', e.message);
    otpStore.delete(email);
    return res.status(500).json({ error: 'ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่หรือแจ้งผู้ดูแลระบบ' });
  }
  res.json(reply);
});

// ตั้งรหัสผ่านใหม่ด้วย OTP
app.post('/api/password/reset', (req, res) => {
  const email = normEmail(req.body?.email);
  const code = String(req.body?.code || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  const entry = otpStore.get(email);
  const invalid = 'รหัส OTP ไม่ถูกต้องหรือหมดอายุ';
  if (!entry || !entry.userId || entry.exp < Date.now()) {
    otpStore.delete(email);
    return res.status(400).json({ error: invalid });
  }
  entry.attempts += 1;
  const ok = /^\d{6}$/.test(code) && crypto.timingSafeEqual(Buffer.from(entry.hash), Buffer.from(otpHash(email, code)));
  if (!ok) {
    if (entry.attempts >= OTP_MAX_ATTEMPTS) otpStore.delete(email);
    return res.status(400).json({ error: invalid });
  }
  if (newPassword.length < 6) return res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' });
  const user = q.userById.get(entry.userId);
  otpStore.delete(email);
  if (!user) return res.status(400).json({ error: invalid });
  q.updatePassword.run(hashPassword(newPassword), user.id);
  dropSessions(user.id);
  res.json({ ok: true });
});

// ---------- projects ----------
app.get('/api/projects', auth, (req, res) => {
  const list = q.allProjects
    .all()
    .filter((p) => roleIn(req.user, p.id))
    .map((p) => ({
      id: p.id,
      name: p.name,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      myRole: roleIn(req.user, p.id),
      memberCount: q.memberCount.get(p.id).n,
    }));
  res.json(list);
});

app.post('/api/projects', auth, requireProjectManager, (req, res) => {
  const data = req.body?.data;
  if (!validData(data)) return res.status(400).json({ error: 'ข้อมูลโครงการไม่ถูกต้อง' });
  const id = uid();
  const name = String(data.project.name || 'โครงการใหม่');
  const t = now();
  tx(() => {
    q.insertProject.run(id, name, t, t);
    q.upsertData.run(id, JSON.stringify(data));
  });
  res.status(201).json({ id, name });
});

app.get('/api/projects/:id', auth, (req, res) => {
  const p = q.projectById.get(req.params.id);
  const role = p && roleIn(req.user, p.id);
  if (!role) return res.status(404).json({ error: 'ไม่พบโครงการ หรือไม่มีสิทธิ์เข้าถึง' });
  const row = q.getData.get(p.id);
  res.json({
    id: p.id,
    name: p.name,
    myRole: role,
    myUserId: req.user.id,
    myPerms: permsIn(req.user, p.id),
    members: enrichMembers(p.id),
    data: row ? JSON.parse(row.data) : null,
  });
});

// การบันทึกข้อมูล: ตรวจสิทธิ์ CRUD ของแต่ละแท็บจากส่วนของข้อมูลที่เปลี่ยนจริง
app.put('/api/projects/:id/data', auth, (req, res) => {
  const p = q.projectById.get(req.params.id);
  const perms = p && permsIn(req.user, p.id);
  if (!perms) return res.status(404).json({ error: 'ไม่พบโครงการ' });
  if (!validData(req.body)) return res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง' });
  const stored = q.getData.get(p.id);
  if (stored) {
    const denied = deniedChanges(JSON.parse(stored.data), req.body, perms);
    if (denied.length) return res.status(403).json({ error: `ไม่มีสิทธิ์: ${denied.join(', ')}` });
  }
  const t = now();
  tx(() => {
    q.upsertData.run(p.id, JSON.stringify(req.body));
    q.touchProject.run(String(req.body.project.name || p.name), t, p.id);
  });
  res.json({ ok: true, updatedAt: t });
});

app.delete('/api/projects/:id', auth, requireProjectManager, (req, res) => {
  const p = q.projectById.get(req.params.id);
  if (!p) return res.status(404).json({ error: 'ไม่พบโครงการ' });
  q.deleteProject.run(p.id); // cascades to members and data
  res.json({ ok: true });
});

// minimal user list so project admins can pick users to add (no password data)
app.get('/api/users/directory', auth, (req, res) => {
  const rows = db.prepare('SELECT id, username, name FROM users ORDER BY username').all();
  res.json(rows);
});

// project admin (or superuser) manages members of one project
app.put('/api/projects/:id/members', auth, (req, res) => {
  const p = q.projectById.get(req.params.id);
  if (!p) return res.status(404).json({ error: 'ไม่พบโครงการ' });
  const role = roleIn(req.user, p.id);
  if (role !== 'admin' && role !== 'superuser') return res.status(403).json({ error: 'เฉพาะ Admin ของโครงการ' });
  // (global admin's role here is 'admin', so they can manage members too)
  const list = Array.isArray(req.body?.members) ? req.body.members : [];
  const before = new Map(q.membersOf.all(p.id).map((m) => [m.userId, m]));
  const seen = new Set();
  const clean = [];
  for (const m of list) {
    if (!q.userById.get(m.userId) || seen.has(m.userId)) continue;
    if (!MEMBER_ROLES.includes(m.role)) continue;
    seen.add(m.userId);
    // คงสิทธิ์รายแท็บเดิมไว้ถ้าบทบาทไม่เปลี่ยน; ถ้าเปลี่ยนบทบาทให้กลับเป็นค่าเริ่มต้นของบทบาทใหม่
    const old = before.get(m.userId);
    clean.push({ userId: m.userId, role: m.role, perms: old && old.role === m.role ? old.perms : null });
  }
  tx(() => {
    q.deleteMembers.run(p.id);
    for (const m of clean) q.insertMember.run(p.id, m.userId, m.role, m.perms);
    q.touchProject.run(p.name, now(), p.id);
  });
  res.json({ members: enrichMembers(p.id) });
});

// project admin creates a new account and adds it straight into this project
app.post('/api/projects/:id/users', auth, (req, res) => {
  const p = q.projectById.get(req.params.id);
  if (!p) return res.status(404).json({ error: 'ไม่พบโครงการ' });
  const role = roleIn(req.user, p.id);
  if (role !== 'admin' && role !== 'superuser') return res.status(403).json({ error: 'เฉพาะ Admin ของโครงการ' });
  const username = String(req.body?.username || '').trim().toLowerCase();
  const name = String(req.body?.name || '').trim() || username;
  const password = String(req.body?.password || '');
  const email = normEmail(req.body?.email);
  const memberRole = MEMBER_ROLES.includes(req.body?.role) ? req.body.role : 'user';
  if (!USERNAME_RE.test(username))
    return res.status(400).json({ error: 'username ใช้ได้เฉพาะ a-z 0-9 . _ - (3-32 ตัว)' });
  if (password.length < 6) return res.status(400).json({ error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' });
  if (q.userByName.get(username)) return res.status(409).json({ error: 'username นี้ถูกใช้แล้ว' });
  const emailErr = checkEmail(email);
  if (emailErr) return res.status(400).json({ error: emailErr });
  const id = uid();
  tx(() => {
    q.insertUser.run(id, username, name, 'user', hashPassword(password), now(), email);
    q.insertMember.run(p.id, id, memberRole, null);
    q.touchProject.run(p.name, now(), p.id);
  });
  res.status(201).json({ members: enrichMembers(p.id) });
});

// Superuser กำหนดสิทธิ์ CRUD รายแท็บของ User / Monitor ในโครงการ (body.perms = null -> กลับเป็นค่าเริ่มต้น)
app.put('/api/projects/:id/members/:userId/perms', auth, requireSuper, (req, res) => {
  const p = q.projectById.get(req.params.id);
  if (!p) return res.status(404).json({ error: 'ไม่พบโครงการ' });
  const m = q.memberRow.get(p.id, req.params.userId);
  if (!m) return res.status(404).json({ error: 'ผู้ใช้นี้ไม่ได้เป็นสมาชิกโครงการ' });
  if (m.role === 'admin') return res.status(400).json({ error: 'Admin มีสิทธิ์เต็มทุกแท็บ จึงไม่ต้องกำหนดสิทธิ์' });
  const stored = req.body?.perms == null ? null : JSON.stringify(normalizePerms(req.body.perms));
  tx(() => {
    q.setPerms.run(stored, p.id, req.params.userId);
    q.touchProject.run(p.name, now(), p.id);
  });
  res.json({ members: enrichMembers(p.id) });
});

// ---------- users ----------
app.get('/api/users/directory', auth, (req, res) =>
  res.json(q.allUsers.all().map((u) => ({ id: u.id, username: u.username, name: u.name })))
);

app.get('/api/users', auth, requireSuper, (req, res) =>
  res.json(q.allUsers.all().map((u) => ({ ...toUser(u), createdAt: u.created_at })))
);

app.post('/api/users', auth, requireSuper, (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const name = String(req.body?.name || '').trim() || username;
  const password = String(req.body?.password || '');
  const role = validRole(req.body?.role);
  const email = normEmail(req.body?.email);
  if (!USERNAME_RE.test(username))
    return res.status(400).json({ error: 'username ใช้ได้เฉพาะ a-z 0-9 . _ - (3-32 ตัว)' });
  if (password.length < 6) return res.status(400).json({ error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' });
  if (q.userByName.get(username)) return res.status(409).json({ error: 'username นี้ถูกใช้แล้ว' });
  const emailErr = checkEmail(email);
  if (emailErr) return res.status(400).json({ error: emailErr });
  const id = uid();
  q.insertUser.run(id, username, name, role, hashPassword(password), now(), email);
  res.status(201).json({ id, username, name, role, email });
});

// Superuser แก้ไขข้อมูลผู้ใช้: username, ชื่อ, อีเมล, สิทธิ์ระบบ (และรหัสผ่านถ้าส่งมา)
app.patch('/api/users/:id', auth, requireSuper, (req, res) => {
  const u = q.userById.get(req.params.id);
  if (!u) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
  const b = req.body || {};
  let username = u.username;
  let name = u.name;
  let role = u.role;
  let email = u.email || null;
  if (b.username !== undefined) {
    username = String(b.username).trim().toLowerCase();
    if (!USERNAME_RE.test(username))
      return res.status(400).json({ error: 'username ใช้ได้เฉพาะ a-z 0-9 . _ - (3-32 ตัว)' });
    const other = q.userByName.get(username);
    if (other && other.id !== u.id) return res.status(409).json({ error: 'username นี้ถูกใช้แล้ว' });
  }
  if (b.name !== undefined) name = String(b.name).trim() || u.name;
  if (b.role !== undefined) {
    if (u.id === req.user.id && b.role !== 'superuser')
      return res.status(400).json({ error: 'ไม่สามารถลดสิทธิ์ของตนเองได้' });
    role = validRole(b.role);
  }
  if (b.email !== undefined) {
    email = normEmail(b.email);
    const emailErr = checkEmail(email, u.id);
    if (emailErr) return res.status(400).json({ error: emailErr });
  }
  if (b.password) {
    if (String(b.password).length < 6) return res.status(400).json({ error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' });
    q.updatePassword.run(hashPassword(String(b.password)), u.id);
    dropSessions(u.id);
  }
  q.updateProfile.run(username, name, role, email, u.id);
  res.json(toUser({ ...u, username, name, role, email }));
});

app.delete('/api/users/:id', auth, requireSuper, (req, res) => {
  const id = req.params.id;
  if (id === req.user.id) return res.status(400).json({ error: 'ไม่สามารถลบบัญชีของตนเองได้' });
  if (!q.userById.get(id)) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
  q.deleteUser.run(id); // cascades to project_members
  dropSessions(id);
  res.json({ ok: true });
});

// ---------- frontend (built by `npm run build` into dist/) ----------
// Serves the React app on the same port as the API, so one hostname/tunnel works.
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
app.use(express.static(DIST));
app.get(/^\/(?!api\/).*/, (req, res, next) => {
  res.sendFile(path.join(DIST, 'index.html'), (err) => (err ? next() : undefined));
});

const HOST = process.env.API_HOST || '192.168.1.21';
app.listen(PORT, '0.0.0.0', () => console.log(`API server listening on all interfaces, port ${PORT} (http://${HOST}:${PORT}) — SQLite: server/data/app.db`));
