import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { SAMPLE_DATA } from '../data/sample.js';
import { blankProject } from '../template.js';
import { fmt, toISO } from '../lib/schedule.js';

const ROLE_LABEL = { superuser: 'Superuser', admin: 'Admin', user: 'User', monitor: 'Monitor' };
// "Admin" here also means the global admin role (creates/edits/deletes all projects)

export default function ProjectList({ user, onOpen }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [showNew, setShowNew] = useState(false);
  const isSuper = user.role === 'superuser' || user.role === 'admin'; // can create / delete projects

  const load = () =>
    api('/projects')
      .then((l) => {
        setList(l);
        setErr('');
      })
      .catch((e) => setErr(e.message));
  useEffect(() => {
    load();
  }, []);

  const remove = async (p) => {
    if (!window.confirm(`ลบโครงการ "${p.name}" และข้อมูลทั้งหมดถาวร?`)) return;
    try {
      await api(`/projects/${p.id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      alert(e.message);
    }
  };

  return (
    <div className="stack">
      <div className="card row between">
        <div>
          <h3>โครงการทั้งหมด</h3>
          <p className="muted small">
            แต่ละโครงการเก็บข้อมูลแยกอิสระ มี Admin / User ของตนเอง · Superuser เข้าถึงและแก้ไขได้ทุกโครงการ
          </p>
        </div>
        {isSuper && (
          <button className="primary" onClick={() => setShowNew(!showNew)}>
            + สร้างโครงการ
          </button>
        )}
      </div>

      {isSuper && showNew && (
        <NewProject
          onCreated={() => {
            setShowNew(false);
            load();
          }}
        />
      )}
      {err && <div className="alert bad">{err}</div>}
      {list && list.length === 0 && (
        <div className="card muted">
          ยังไม่มีโครงการ{isSuper ? ' — กด “สร้างโครงการ”' : ' — ติดต่อ Superuser เพื่อเพิ่มสิทธิ์เข้าโครงการ'}
        </div>
      )}

      <div className="project-grid">
        {(list || []).map((p) => (
          <div className="card project-card" key={p.id}>
            <div className="row between">
              <h3>{p.name}</h3>
              <span className={`pill ${p.myRole === 'user' ? 'muted' : 'ok'}`}>{ROLE_LABEL[p.myRole]}</span>
            </div>
            <div className="small muted">
              สมาชิก {p.memberCount} คน · แก้ไขล่าสุด {fmt(new Date(p.updatedAt))}
            </div>
            <div className="row gap" style={{ marginTop: 10 }}>
              <button className="primary" onClick={() => onOpen(p.id)}>
                เปิดโครงการ
              </button>
              {isSuper && (
                <button className="danger" onClick={() => remove(p)}>
                  ลบ
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function NewProject({ onCreated }) {
  const [name, setName] = useState('');
  const [start, setStart] = useState(toISO(new Date()));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const create = async (data) => {
    setBusy(true);
    setErr('');
    try {
      await api('/projects', { method: 'POST', body: { data } });
      onCreated();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const needName = () => {
    if (!name.trim()) {
      setErr('กรุณาระบุชื่อโครงการ');
      return false;
    }
    return true;
  };

  const createBlank = (e) => {
    e.preventDefault();
    if (needName()) create(blankProject({ name: name.trim(), start }));
  };
  const createSample = () => {
    if (!needName()) return;
    create({ ...structuredClone(SAMPLE_DATA), project: { ...SAMPLE_DATA.project, name: name.trim() } });
  };
  const importFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const obj = JSON.parse(r.result);
        if (!obj.project || !Array.isArray(obj.activities)) throw new Error('bad');
        create({
          progress: {},
          milestones: [],
          recoveries: [],
          ...obj,
          project: { ...obj.project, name: name.trim() || obj.project.name },
        });
      } catch {
        setErr('ไฟล์ JSON ไม่ถูกต้อง');
      }
    };
    r.readAsText(f);
    e.target.value = '';
  };

  return (
    <form className="card form-grid" onSubmit={createBlank}>
      <label>
        ชื่อโครงการ
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <label>
        วันเริ่มโครงการ
        <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      </label>
      <div className="span-2 row gap">
        <button className="primary" disabled={busy}>
          สร้างโครงการว่าง
        </button>
        <button type="button" onClick={createSample} disabled={busy}>
          สร้างพร้อมข้อมูลตัวอย่าง
        </button>
        <label className="file-btn">
          นำเข้าจากไฟล์ JSON
          <input type="file" accept="application/json" onChange={importFile} hidden />
        </label>
      </div>
      {err && <div className="alert bad span-2">{err}</div>}
    </form>
  );
}
