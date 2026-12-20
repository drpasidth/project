// SQLite storage (built-in node:sqlite, Node >= 22.5). File: server/data/app.db
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(here, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
export const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'app.db');

export const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('superuser','user')),
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS project_members (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin','user','monitor')),
  perms TEXT,
  PRIMARY KEY (project_id, user_id)
);
CREATE TABLE IF NOT EXISTS project_data (
  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  data TEXT NOT NULL
);
`);

// ---- schema upgrade: allow global role 'admin' in users.role (SQLite needs a table rebuild for CHECK changes)
{
  const sql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get()?.sql || '';
  if (!sql.includes("'admin'")) {
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN');
    db.exec(`
      CREATE TABLE users_new (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('superuser','admin','user')),
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      INSERT INTO users_new SELECT * FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
    db.exec('COMMIT');
    db.exec('PRAGMA foreign_keys = ON');
    console.log('[schema] users.role now supports "admin"');
  }
}

// ---- schema upgrade: project member role 'monitor' + per-tab permissions column (perms JSON)
{
  const sql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='project_members'").get()?.sql || '';
  if (!sql.includes("'monitor'") || !sql.includes('perms')) {
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN');
    db.exec(`
      CREATE TABLE project_members_new (
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('admin','user','monitor')),
        perms TEXT,
        PRIMARY KEY (project_id, user_id)
      );
      INSERT INTO project_members_new (project_id, user_id, role, perms)
        SELECT project_id, user_id, role, NULL FROM project_members;
      DROP TABLE project_members;
      ALTER TABLE project_members_new RENAME TO project_members;
    `);
    db.exec('COMMIT');
    db.exec('PRAGMA foreign_keys = ON');
    console.log('[schema] project_members: added role "monitor" and perms column');
  }
}

// ---- schema upgrade: users.email (used for forgot-password OTP); unique when set ----
{
  const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (!cols.includes('email')) {
    db.exec('ALTER TABLE users ADD COLUMN email TEXT');
    console.log('[schema] users.email added');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_email_uq ON users(email)');
}

// ---- one-time migration from the old JSON files (only when tables are empty) ----
export function migrateFromJson() {
  if (process.env.MIGRATE_JSON === '0') return;
  const usersFile = path.join(DATA_DIR, 'users.json');
  const projectsFile = path.join(DATA_DIR, 'projects.json');
  const projDir = path.join(DATA_DIR, 'projects');
  const readJSON = (f, fb) => {
    try {
      return JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch {
      return fb;
    }
  };
  const userCount = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (userCount === 0 && fs.existsSync(usersFile)) {
    const users = readJSON(usersFile, []);
    const ins = db.prepare(
      'INSERT OR IGNORE INTO users (id, username, name, role, password_hash, created_at) VALUES (?,?,?,?,?,?)'
    );
    for (const u of users)
      ins.run(u.id, u.username, u.name || u.username, u.role === 'superuser' ? 'superuser' : 'user', u.passwordHash, u.createdAt || new Date().toISOString());
    console.log(`[migrate] imported ${users.length} users from users.json`);
  }
  const projCount = db.prepare('SELECT COUNT(*) AS n FROM projects').get().n;
  if (projCount === 0 && fs.existsSync(projectsFile)) {
    const projects = readJSON(projectsFile, []);
    for (const p of projects) {
      db.prepare('INSERT OR IGNORE INTO projects (id, name, created_at, updated_at) VALUES (?,?,?,?)').run(
        p.id, p.name, p.createdAt, p.updatedAt || p.createdAt
      );
      for (const m of p.members || [])
        db.prepare('INSERT OR IGNORE INTO project_members (project_id, user_id, role) VALUES (?,?,?)').run(p.id, m.userId, m.role);
      const data = readJSON(path.join(projDir, `${p.id}.json`), null);
      if (data) db.prepare('INSERT OR REPLACE INTO project_data (project_id, data) VALUES (?,?)').run(p.id, JSON.stringify(data));
    }
    console.log(`[migrate] imported ${projects.length} projects from JSON`);
  }
}
