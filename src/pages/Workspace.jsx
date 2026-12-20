import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { computeAll, fmt, OPEN_RECOVERY } from '../lib/schedule.js';
import { blankProject } from '../template.js';
import { TABS, deniedChanges } from '../../shared/perms.js';
import Dashboard from '../components/Dashboard.jsx';
import Gantt from '../components/Gantt.jsx';
import Activities from '../components/Activities.jsx';
import Progress from '../components/Progress.jsx';
import Milestones from '../components/Milestones.jsx';
import Recovery from '../components/Recovery.jsx';
import Settings from '../components/Settings.jsx';
import Members from '../components/Members.jsx';
import Consult from '../components/Consult.jsx';

const ROLE_LABEL = { superuser: 'Superuser', admin: 'Admin', user: 'User', monitor: 'Monitor' };
// แท็บที่มีข้อมูลให้เพิ่ม/แก้ไข/ลบ (แดชบอร์ด/Gantt เป็นมุมมองอย่างเดียว)
const DATA_TABS = ['activities', 'progress', 'milestones', 'consult', 'recovery'];

export default function Workspace({ projectId, onBack }) {
  const [meta, setMeta] = useState(null); // { id, name, myRole, myPerms, members }
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('dashboard');
  const [saveState, setSaveState] = useState('saved');
  const [saveMsg, setSaveMsg] = useState('');
  const [notice, setNotice] = useState('');
  const dirty = useRef(false);
  const dataRef = useRef(null); // ค่าล่าสุดของข้อมูล (ใช้ตรวจสิทธิ์ก่อนนำการแก้ไขไปใช้)
  const noticeTimer = useRef(null);

  // load project (its own data file)
  useEffect(() => {
    let alive = true;
    api(`/projects/${projectId}`)
      .then((r) => {
        if (!alive) return;
        setMeta({ id: r.id, name: r.name, myRole: r.myRole, myUserId: r.myUserId, myPerms: r.myPerms, members: r.members });
        dataRef.current = r.data;
        setData(r.data);
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [projectId]);

  // ตรวจสิทธิ์ก่อนรับการแก้ไข: ถ้าไม่มีสิทธิ์ จะไม่นำไปใช้และแจ้งเตือน
  const setDataTracked = (update) => {
    const prev = dataRef.current;
    if (!prev || !meta) return;
    const next = typeof update === 'function' ? update(prev) : update;
    if (next === prev) return;
    const denied = deniedChanges(prev, next, meta.myPerms);
    if (denied.length) {
      setNotice(`ไม่มีสิทธิ์: ${denied.join(', ')}`);
      clearTimeout(noticeTimer.current);
      noticeTimer.current = setTimeout(() => setNotice(''), 4000);
      return;
    }
    dirty.current = true;
    dataRef.current = next;
    setData(next);
  };

  // user edits mark data dirty; debounce save to server
  useEffect(() => {
    if (!data || !dirty.current) return;
    setSaveState('saving');
    const t = setTimeout(() => {
      api(`/projects/${projectId}/data`, { method: 'PUT', body: data })
        .then(() => setSaveState('saved'))
        .catch((e) => {
          setSaveMsg(e.message);
          setSaveState('error');
        });
    }, 600);
    return () => clearTimeout(t);
  }, [data, projectId]);

  const calc = useMemo(() => (data ? computeAll(data) : null), [data]);

  if (error)
    return (
      <div className="stack">
        <div className="alert bad">{error}</div>
        <button onClick={onBack}>← กลับไปหน้าโครงการ</button>
      </div>
    );
  if (!data || !calc || !meta) return <div className="card muted">กำลังโหลดโครงการ...</div>;

  const perms = meta.myPerms;
  const canManage = meta.myRole === 'admin' || meta.myRole === 'superuser';
  const isSuper = meta.myRole === 'superuser';
  // แสดงเฉพาะแท็บที่มีสิทธิ์ดู (r)
  const tabs = [...TABS.filter(([key]) => perms[key]?.r), ...(canManage ? [['members', 'สมาชิก']] : [])];
  const activeTab = tabs.some(([k]) => k === tab) ? tab : tabs[0]?.[0];
  const openCount = calc.episodes.filter((e) => OPEN_RECOVERY.includes(e.state.key)).length;
  const props = { data, setData: setDataTracked, calc };

  // ข้อความแจ้งสิทธิ์ของแท็บที่เปิดอยู่
  let banner = '';
  if (activeTab === 'settings' && !perms.settings.u) banner = 'หน้านี้แก้ไขได้เฉพาะ Superuser (อ่านอย่างเดียว)';
  else if (DATA_TABS.includes(activeTab) && !perms[activeTab].c && !perms[activeTab].u && !perms[activeTab].d)
    banner = 'แท็บนี้อ่านอย่างเดียว (สิทธิ์ของคุณกำหนดโดย Superuser)';

  return (
    <div className="stack">
      <div className="row between ws-head">
        <div className="row gap">
          <button onClick={onBack}>← โครงการ</button>
          <h2>{meta.name}</h2>
          <span className="pill muted">{ROLE_LABEL[meta.myRole]}</span>
          <span className="small muted">
            วันที่รายงาน: {fmt(calc.statusDate)} (W{calc.statusWeek + 1})
          </span>
          {calc.current.breach && <span className="pill bad">ผลจริงต่ำกว่าแผนเกินเกณฑ์</span>}
        </div>
        <span className="small">
          {saveState === 'saving' && <span className="muted">กำลังบันทึก…</span>}
          {saveState === 'saved' && <span className="ok-text">บันทึกแล้ว</span>}
          {saveState === 'error' && <span className="bad-text">บันทึกไม่สำเร็จ: {saveMsg || 'ตรวจสอบการเชื่อมต่อ'}</span>}
        </span>
      </div>

      {notice && <div className="alert bad">{notice}</div>}
      {banner && <div className="alert warn">{banner}</div>}

      <nav className="tabs">
        {tabs.map(([key, label]) => (
          <button key={key} className={activeTab === key ? 'active' : ''} onClick={() => setTab(key)}>
            {label}
            {key === 'recovery' && openCount > 0 && <span className="count">{openCount}</span>}
          </button>
        ))}
      </nav>

      <div>
        {activeTab === 'dashboard' && <Dashboard {...props} />}
        {activeTab === 'gantt' && <Gantt {...props} />}
        {activeTab === 'activities' && <Activities {...props} />}
        {activeTab === 'progress' && <Progress {...props} />}
        {activeTab === 'milestones' && <Milestones {...props} />}
        {activeTab === 'recovery' && <Recovery {...props} />}
        {activeTab === 'consult' && (
          <Consult
            data={data}
            setData={setDataTracked}
            me={{ id: meta.myUserId, role: meta.myRole }}
            members={meta.members}
          />
        )}
        {activeTab === 'settings' && (
          <Settings
            data={data}
            setData={setDataTracked}
            readOnly={!perms.settings.u}
            onReset={() =>
              setDataTracked((d) => blankProject({ name: d.project.name, start: d.project.start }))
            }
          />
        )}
        {activeTab === 'members' && canManage && (
          <Members
            projectId={projectId}
            members={meta.members}
            canManage={canManage}
            isSuper={isSuper}
            onChanged={(members) => setMeta((m) => ({ ...m, members }))}
          />
        )}
      </div>
    </div>
  );
}
