// สิทธิ์การใช้งานรายแท็บ (CRUD) ใช้ร่วมกันทั้ง server (Node) และ client (Vite)
//
// บทบาทในโครงการ:
// - superuser (ระบบ)  : สิทธิ์เต็มทุกแท็บ รวม “ตั้งค่า / ข้อมูล”
// - admin             : สิทธิ์เต็ม ยกเว้น “ตั้งค่า / ข้อมูล” (อ่านได้อย่างเดียว)
// - user              : อ่านทุกแท็บ, เพิ่ม/แก้ไข/ลบได้ในแท็บข้อมูล (ค่าเริ่มต้น) — Superuser ปรับรายแท็บได้
// - monitor           : อ่านได้อย่างเดียวเป็นค่าเริ่มต้น — Superuser ปรับรายแท็บได้
// “ตั้งค่า / ข้อมูล” แก้ไขได้เฉพาะ Superuser เท่านั้น (บังคับทั้งฝั่ง UI และ server)

export const TABS = [
  ['dashboard', 'แดชบอร์ด'],
  ['gantt', 'Gantt Chart'],
  ['activities', 'แผนกิจกรรม'],
  ['progress', 'บันทึกความก้าวหน้า'],
  ['milestones', 'Milestone'],
  ['consult', 'ให้คำปรึกษา'],
  ['recovery', 'แผนฟื้นฟู'],
  ['settings', 'ตั้งค่า / ข้อมูล'],
];
export const TAB_KEYS = TABS.map(([k]) => k);
export const TAB_LABEL = Object.fromEntries(TABS);
export const ACTIONS = ['c', 'r', 'u', 'd'];
export const ACTION_LABEL = { c: 'เพิ่ม', r: 'ดู', u: 'แก้ไข', d: 'ลบ' };

// แท็บที่มีข้อมูลของตัวเอง (แท็บแดชบอร์ด/Gantt เป็นเพียงมุมมอง)
const DATA_TABS = ['activities', 'progress', 'milestones', 'consult', 'recovery'];
// ส่วนของข้อมูล (key ใน data) -> แท็บที่เป็นเจ้าของ
const SECTION_TAB = {
  activities: 'activities',
  progress: 'progress',
  milestones: 'milestones',
  consult: 'consult',
  recoveries: 'recovery',
  project: 'settings',
};

// ช่องที่ไม่สามารถให้สิทธิ์ได้ (ดูได้อย่างเดียว / ล็อกไว้เฉพาะ Superuser)
export const isLockedCell = (tab, a) =>
  a !== 'r' && (tab === 'dashboard' || tab === 'gantt' || tab === 'settings');

const parse = (x) => {
  if (x == null) return null;
  if (typeof x === 'string') {
    try {
      return JSON.parse(x);
    } catch {
      return null;
    }
  }
  return x;
};

const blank = () => Object.fromEntries(TAB_KEYS.map((t) => [t, { c: false, r: false, u: false, d: false }]));

export function allPerms() {
  return Object.fromEntries(TAB_KEYS.map((t) => [t, { c: true, r: true, u: true, d: true }]));
}

export function defaultPerms(role) {
  const m = blank();
  for (const t of TAB_KEYS) {
    const rw = role === 'admin' || (role === 'user' && DATA_TABS.includes(t));
    m[t] = { c: rw, r: true, u: rw, d: rw };
  }
  return m;
}

// ทำความสะอาดสิทธิ์ที่รับเข้ามา: เฉพาะแท็บ/การกระทำที่รู้จัก และบังคับช่องที่ล็อก
export function normalizePerms(input) {
  const src = parse(input);
  const m = blank();
  for (const t of TAB_KEYS)
    for (const a of ACTIONS) m[t][a] = !!src?.[t]?.[a] && !isLockedCell(t, a);
  return m;
}

// สิทธิ์ของสมาชิกโครงการ (ไม่รวม superuser ระบบ)
export function memberPerms(role, stored) {
  if (role === 'admin') return normalizePerms(defaultPerms('admin'));
  const src = parse(stored);
  return normalizePerms(src ?? defaultPerms(role));
}

// สิทธิ์ที่มีผลจริงของผู้ใช้ในโครงการ
export function effectivePerms(role, stored, globalSuper) {
  if (globalSuper) return allPerms();
  return memberPerms(role, stored);
}

// ---------- ตรวจการเปลี่ยนแปลงของข้อมูล ----------
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const idOf = (x) => (isObj(x) && x.id != null ? String(x.id) : null);
const hasOwn = (o, k) => isObj(o) && Object.prototype.hasOwnProperty.call(o, k);

// ระบุว่าการเปลี่ยนแปลงเป็น c (เพิ่มรายการ) / d (ลบรายการ) / u (แก้ไข)
// depth 0 = ส่วนหลักของข้อมูล (เช่น progress[activityId] เพิ่ม = c)
function diffValue(a, b, acts, depth) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  if (Array.isArray(a) && Array.isArray(b)) {
    const ka = a.map(idOf);
    const kb = b.map(idOf);
    if (ka.every((k) => k !== null) && kb.every((k) => k !== null)) {
      const sa = new Set(ka);
      const sb = new Set(kb);
      if (kb.some((k) => !sa.has(k))) acts.add('c');
      if (ka.some((k) => !sb.has(k))) acts.add('d');
      const oldOrder = ka.filter((k) => sb.has(k)).join('\u0001');
      const newOrder = kb.filter((k) => sa.has(k)).join('\u0001');
      if (oldOrder !== newOrder) acts.add('u'); // การเรียงลำดับใหม่ถือเป็นการแก้ไข
      const mapA = new Map(a.map((x) => [idOf(x), x]));
      for (const x of b) if (mapA.has(idOf(x))) diffValue(mapA.get(idOf(x)), x, acts, depth + 1);
    } else {
      if (a.length !== b.length) acts.add('u');
      for (let i = 0; i < Math.min(a.length, b.length); i++) diffValue(a[i], b[i], acts, depth + 1);
    }
    return;
  }
  if (isObj(a) && isObj(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!hasOwn(a, k)) acts.add(depth === 0 ? 'c' : 'u');
      else if (!hasOwn(b, k)) acts.add(depth === 0 ? 'd' : 'u');
      else diffValue(a[k], b[k], acts, depth + 1);
    }
    return;
  }
  acts.add('u');
}

// ส่วนของข้อมูลที่เปลี่ยน -> Set ของการกระทำ
export function changedSections(prev, next) {
  const res = new Map();
  for (const k of new Set([...Object.keys(prev || {}), ...Object.keys(next || {})])) {
    const acts = new Set();
    if (!hasOwn(prev, k)) acts.add('c');
    else if (!hasOwn(next, k)) acts.add('d');
    else diffValue(prev[k], next[k], acts, 0);
    if (acts.size) res.set(k, acts);
  }
  return res;
}

// รายการสิทธิ์ที่ขาด (ว่าง = ทำได้ทั้งหมด)
export function deniedChanges(prev, next, perms) {
  const out = new Set();
  for (const [section, acts] of changedSections(prev, next)) {
    const tab = SECTION_TAB[section] || 'settings'; // ส่วนที่ไม่รู้จัก ให้ Superuser เท่านั้น
    for (const a of acts) {
      if (!perms?.[tab]?.[a]) out.add(`${TAB_LABEL[tab]} (${ACTION_LABEL[a]})`);
    }
  }
  return [...out];
}
