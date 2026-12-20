import { useState } from 'react';
import { ReportModal, ReportList } from './ConsultReport.jsx';

// แผนย่อยการให้คำปรึกษาเชิงลึก (เก็บใน data.consult ของโครงการ)
// - Admin / Superuser: เห็นและจัดการทุกนัดหมาย, จัดการรายชื่อที่ปรึกษาและสถานประกอบการ
// - User: เห็นเฉพาะนัดหมายของตนเอง (ที่ปรึกษาที่ผูกกับบัญชีของตน) และเลือกสีของนัดหมายได้
const WEEK = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const MONTH = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];
const STATUS_TEXT = { scheduled: 'นัดแล้ว', cancelled: 'ยกเลิก' };
const DEFAULT_COLOR = '#2563eb';

const pad = (n) => String(n).padStart(2, '0');
const isoOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayISO = () => {
  const d = new Date();
  return isoOf(d.getFullYear(), d.getMonth(), d.getDate());
};
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const emptyConsult = () => ({ sessionCount: 4, advisors: [], establishments: [], appointments: [] });

export default function Consult({ data, setData, me, members = [] }) {
  const isAdmin = me.role === 'admin' || me.role === 'superuser';
  const seesAll = isAdmin || me.role === 'monitor'; // Monitor เห็นข้อมูลทั้งหมด (การแก้ไขควบคุมด้วยสิทธิ์ CRUD)
  const c = { ...emptyConsult(), ...(data.consult || {}) };
  const update = (patch) => setData({ ...data, consult: { ...c, ...patch } });

  const advisorOf = (id) => c.advisors.find((a) => a.id === id);
  const isOwn = (a) => advisorOf(a.advisorId)?.userId === me.id;
  const canEdit = (a) => isAdmin || isOwn(a);
  const myAdvisor = c.advisors.find((a) => a.userId === me.id);

  // user เห็นเฉพาะของตนเอง, admin เห็นทั้งหมด
  const visible = seesAll ? c.appointments : c.appointments.filter(isOwn);
  // user เห็นเฉพาะสถานประกอบการที่จับคู่กับตนเอง, admin/monitor เห็นทั้งหมด
  const visibleEst = seesAll
    ? c.establishments
    : c.establishments.filter((e) => !!myAdvisor && e.advisorId === myAdvisor.id);
  const byDate = {};
  for (const a of visible) (byDate[a.date] ||= []).push(a);

  const blank = (date = '') => ({
    id: null,
    date,
    sessionNo: 1,
    advisorId: isAdmin ? '' : myAdvisor?.id || '',
    establishmentId: '',
    note: '',
    status: 'scheduled',
    color: DEFAULT_COLOR,
  });

  const [view, setView] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [selected, setSelected] = useState(todayISO());
  const [form, setForm] = useState(blank(todayISO()));
  const [err, setErr] = useState('');
  const [advF, setAdvF] = useState({ userId: '', name: '', expertise: '' });
  const [estEdit, setEstEdit] = useState(null); // {id, name, address, contact, advisorId, repsText}
  const startEstEdit = (e) =>
    setEstEdit({ id: e.id, name: e.name || '', address: e.address || '', contact: e.contact || '', advisorId: e.advisorId || '', repsText: (e.reps || []).join(', ') });
  const saveEstEdit = () => {
    if (!estEdit.name.trim()) return;
    update({
      establishments: c.establishments.map((x) =>
        x.id === estEdit.id
          ? {
              ...x,
              name: estEdit.name.trim(),
              address: estEdit.address.trim(),
              contact: estEdit.contact.trim(),
              advisorId: estEdit.advisorId || null,
              reps: estEdit.repsText.split(',').map((s) => s.trim()).filter(Boolean),
            }
          : x,
      ),
    });
    setEstEdit(null);
  };
  const [reportOpen, setReportOpen] = useState(null); // {key, date, report}
  const openReport = (date, report = null) =>
    setReportOpen({ key: `${date}-${report?.id || 'new'}-${Date.now()}`, date, report });
  const [estF, setEstF] = useState({ name: '', address: '', contact: '', advisorId: '', reps: '' });
  const setEstAdvisor = (id, advisorId) =>
    update({ establishments: c.establishments.map((e) => (e.id === id ? { ...e, advisorId: advisorId || null } : e)) });

  const advName = (id) => advisorOf(id)?.name || '(ถูกลบ)';
  const estName = (id) => c.establishments.find((e) => e.id === id)?.name || '(ถูกลบ)';

  const booked = new Set(visible.filter((a) => a.status === 'scheduled').map((a) => a.sessionNo)).size;
  const sorted = [...visible].sort((a, b) => a.date.localeCompare(b.date) || a.sessionNo - b.sessionNo);
  const editing = !!form.id;

  // ---------- appointments ----------
  const saveAppt = (e) => {
    e.preventDefault();
    setErr('');
    if (!form.date) return setErr('กรุณาเลือกวันที่นัดหมาย');
    if (!form.advisorId) return setErr('กรุณาเลือกที่ปรึกษา');
    if (!form.establishmentId) return setErr('กรุณาเลือกสถานประกอบการ');
    const adv = advisorOf(form.advisorId);
    if (!isAdmin && adv?.userId !== me.id) return setErr('ทำได้เฉพาะนัดหมายของตนเอง');
    if (editing && !canEdit(form)) return setErr('ไม่มีสิทธิ์แก้ไขนัดหมายนี้');
    const rec = {
      id: form.id || newId(),
      date: form.date,
      sessionNo: Number(form.sessionNo),
      advisorId: form.advisorId,
      establishmentId: form.establishmentId,
      note: form.note.trim(),
      status: form.status || 'scheduled',
      color: form.color || DEFAULT_COLOR,
    };
    const list = editing ? c.appointments.map((a) => (a.id === form.id ? rec : a)) : [...c.appointments, rec];
    update({ appointments: list });
    setForm(blank(form.date));
  };

  const editAppt = (a) => {
    setErr('');
    setSelected(a.date);
    setForm({ ...a, note: a.note || '', color: a.color || DEFAULT_COLOR });
  };

  const setAppt = (id, patch) =>
    update({ appointments: c.appointments.map((a) => (a.id === id ? { ...a, ...patch } : a)) });

  const removeAppt = (a) => {
    if (!window.confirm('ลบรายการนัดหมายนี้?')) return;
    update({ appointments: c.appointments.filter((x) => x.id !== a.id) });
    if (form.id === a.id) setForm(blank(selected));
  };

  const pickDay = (d) => {
    setSelected(d);
    setForm((f) => ({ ...f, date: d }));
    setErr('');
  };

  const shiftMonth = (delta) =>
    setView((v) => {
      const d = new Date(v.y, v.m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  // ---------- calendar ----------
  const firstWeekday = new Date(view.y, view.m, 1).getDay();
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const dayAppts = byDate[selected] || [];

  // ---------- advisors / establishments (admin manages lists) ----------
  const linkable = members.filter((m) => !c.advisors.some((a) => a.userId === m.userId));

  return (
    <div className="stack">
      {/* ----- summary + session count ----- */}
      <div className="card row between">
        <div>
          <h3>แผนให้คำปรึกษาเชิงลึก</h3>
          <p className="muted small">
            {isAdmin ? 'ทั้งหมด' : 'ของฉัน'}: นัดแล้ว {booked} / {c.sessionCount} ครั้ง · เหลือ{' '}
            {Math.max(0, c.sessionCount - booked)} ครั้ง
          </p>
        </div>
        {isAdmin ? (
          <label>
            จำนวนครั้งของโครงการนี้
            <input
              type="number"
              min={1}
              max={50}
              value={c.sessionCount}
              onChange={(e) => update({ sessionCount: Math.min(50, Math.max(1, Number(e.target.value) || 1)) })}
            />
          </label>
        ) : (
          <span className="small muted">จำนวนครั้ง: {c.sessionCount}</span>
        )}
      </div>

      {!isAdmin && !myAdvisor && (
        <div className="alert bad">
          บัญชีของคุณยังไม่ได้ผูกกับรายชื่อที่ปรึกษา — ให้ Admin เพิ่มคุณในรายชื่อที่ปรึกษาก่อน
        </div>
      )}

      {/* ----- Gantt ของนัดหมาย (user เห็นของตนเอง, admin เห็นทั้งหมด) ----- */}
      <div className="card">
        <h3>Gantt นัดหมายให้คำปรึกษา</h3>
        {sorted.length === 0 ? (
          <p className="muted small">ยังไม่มีนัดหมาย</p>
        ) : (
          (() => {
            const toDay = (iso) => {
              const [y, m, d] = iso.split('-').map(Number);
              return Math.round(Date.UTC(y, m - 1, d) / 86400000);
            };
            const DAY_W = 28;
            const LABEL_W = 260;
            const days = sorted.map((a) => toDay(a.date));
            const d0 = Math.min(...days);
            const span = Math.max(...days) - d0 + 1;
            const dayLabels = Array.from({ length: span }, (_, i) => {
              const dt = new Date((d0 + i) * 86400000);
              return { day: dt.getUTCDate(), first: dt.getUTCDate() === 1 || i === 0, month: dt.getUTCMonth() + 1 };
            });
            const gridBg = `repeating-linear-gradient(to right, #e5e7eb 0 1px, transparent 1px ${DAY_W}px)`;
            return (
              <div style={{ overflowX: 'auto' }}>
                <div style={{ width: LABEL_W + span * DAY_W, fontSize: 12 }}>
                  <div style={{ display: 'flex', borderBottom: '1px solid #d1d5db' }}>
                    <div style={{ width: LABEL_W, flex: 'none', fontWeight: 600, padding: '2px 4px' }}>
                      ที่ปรึกษา · ครั้งที่ · สถานประกอบการ
                    </div>
                    {dayLabels.map((d, i) => (
                      <div
                        key={i}
                        style={{ width: DAY_W, flex: 'none', textAlign: 'center', color: '#6b7280' }}
                        title={`${d.day}/${d.month}`}
                      >
                        {d.first ? `${d.day}/${d.month}` : d.day}
                      </div>
                    ))}
                  </div>
                  {sorted.map((a) => {
                    const left = (toDay(a.date) - d0) * DAY_W;
                    const cancelled = a.status === 'cancelled';
                    return (
                      <div key={a.id} style={{ display: 'flex', alignItems: 'center', minHeight: 26, borderBottom: '1px solid #f3f4f6' }}>
                        <div style={{ width: LABEL_W, flex: 'none', padding: '2px 4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {advName(a.advisorId)} · #{a.sessionNo} · {estName(a.establishmentId)}
                        </div>
                        <div style={{ position: 'relative', width: span * DAY_W, height: 22, backgroundImage: gridBg }}>
                          <div
                            title={`${a.date} ${advName(a.advisorId)} ${estName(a.establishmentId)}#${a.sessionNo}${cancelled ? ' (ยกเลิก)' : ''}`}
                            style={{
                              position: 'absolute',
                              left: left + 2,
                              top: 3,
                              width: DAY_W - 4,
                              height: 16,
                              borderRadius: 4,
                              background: a.color || DEFAULT_COLOR,
                              opacity: cancelled ? 0.35 : 1,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()
        )}
      </div>

      {/* ----- รายงานการเข้าสถานประกอบการ ----- */}
      <div className="card">
        <div className="row between">
          <h3 style={{ margin: 0 }}>รายงานการเข้าสถานประกอบการ</h3>
          <button className="primary small" onClick={() => openReport(todayISO())}>+ สร้างรายงานเข้าสถานประกอบการ</button>
        </div>
        <p className="muted small">ดับเบิลคลิกวันที่ที่มีนัดหมายในปฏิทินเพื่อสร้างรายงาน</p>
        <ReportList c={c} isAdmin={seesAll} myAdvisor={myAdvisor} advName={advName} onEdit={(r) => openReport(r.date, r)} />
      </div>
      {reportOpen && (
        <ReportModal
          key={reportOpen.key}
          c={c}
          update={update}
          projectName={data.project?.name || ''}
          fiscalYear={data.project?.fiscalYear || ''}
          isAdmin={isAdmin}
          myAdvisor={myAdvisor}
          visibleEst={visibleEst}
          advName={advName}
          newId={newId}
          initialDate={reportOpen.date}
          initial={reportOpen.report}
          onClose={() => setReportOpen(null)}
        />
      )}

      {/* ----- advisors & establishments ----- */}
      <div className="form-grid">
        <div className="card">
          <h3>รายชื่อที่ปรึกษา</h3>
          <ul className="small">
            {c.advisors.length === 0 && <li className="muted">ยังไม่มีที่ปรึกษา</li>}
            {c.advisors
              .filter((a) => isAdmin || a.userId === me.id)
              .map((a) => (
                <li key={a.id} className="row between">
                  <span>
                    {a.name} {a.expertise && <span className="muted">({a.expertise})</span>}
                  </span>
                  {isAdmin && (
                    <button
                      className="danger small"
                      onClick={() => update({ advisors: c.advisors.filter((x) => x.id !== a.id) })}
                    >
                      ลบ
                    </button>
                  )}
                </li>
              ))}
          </ul>
          {isAdmin && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const m = members.find((x) => x.userId === advF.userId);
                const name = m ? m.name || m.username : advF.name.trim();
                if (!name) return;
                update({
                  advisors: [
                    ...c.advisors,
                    { id: newId(), name, expertise: advF.expertise.trim(), userId: m ? m.userId : null },
                  ],
                });
                setAdvF({ userId: '', name: '', expertise: '' });
              }}
            >
              <select value={advF.userId} onChange={(e) => setAdvF({ ...advF, userId: e.target.value })}>
                <option value="">— ผูกกับสมาชิกโครงการ (ไม่บังคับ) —</option>
                {linkable.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name || m.username} ({m.username})
                  </option>
                ))}
              </select>
              <div className="row gap">
                <input
                  placeholder="ชื่อที่ปรึกษา (ถ้าไม่ผูกสมาชิก)"
                  disabled={!!advF.userId}
                  value={advF.name}
                  onChange={(e) => setAdvF({ ...advF, name: e.target.value })}
                />
                <input
                  placeholder="ความเชี่ยวชาญ"
                  value={advF.expertise}
                  onChange={(e) => setAdvF({ ...advF, expertise: e.target.value })}
                />
                <button className="primary">+ เพิ่ม</button>
              </div>
            </form>
          )}
        </div>

        <div className="card">
          <h3>รายชื่อสถานประกอบการ</h3>
          <ul className="small">
            {visibleEst.length === 0 && <li className="muted">ยังไม่มีสถานประกอบการ</li>}
            {visibleEst.map((e) => (
              <li key={e.id} className="row between">
                {estEdit?.id === e.id ? (
                  <div className="stack" style={{ flex: 1 }}>
                    <input placeholder="ชื่อสถานประกอบการ" value={estEdit.name} onChange={(ev) => setEstEdit({ ...estEdit, name: ev.target.value })} />
                    <select value={estEdit.advisorId} onChange={(ev) => setEstEdit({ ...estEdit, advisorId: ev.target.value })}>
                      <option value="">— ไม่จับคู่ —</option>
                      {c.advisors.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                    <input placeholder="ที่อยู่" value={estEdit.address} onChange={(ev) => setEstEdit({ ...estEdit, address: ev.target.value })} />
                    <input placeholder="ผู้ติดต่อ / เบอร์" value={estEdit.contact} onChange={(ev) => setEstEdit({ ...estEdit, contact: ev.target.value })} />
                    <input placeholder="ตัวแทนบริษัท (คั่นด้วย ,)" value={estEdit.repsText} onChange={(ev) => setEstEdit({ ...estEdit, repsText: ev.target.value })} />
                    <div className="row gap">
                      <button type="button" className="primary small" onClick={saveEstEdit}>บันทึก</button>
                      <button type="button" className="small" onClick={() => setEstEdit(null)}>ยกเลิก</button>
                    </div>
                  </div>
                ) : (
                <>
                <span>
                  {e.name} {e.contact && <span className="muted">· {e.contact}</span>}
                  {e.address && <div className="muted">{e.address}</div>}
                  <div className="muted">
                    ที่ปรึกษาที่จับคู่: {e.advisorId ? advName(e.advisorId) : '—'}
                  </div>
                </span>
                {isAdmin && (
                  <span className="row gap">
                    <button type="button" className="small" onClick={() => startEstEdit(e)}>แก้ไข</button>
                    <select
                      className="small"
                      value={e.advisorId || ''}
                      onChange={(ev) => setEstAdvisor(e.id, ev.target.value)}
                    >
                      <option value="">— ไม่จับคู่ —</option>
                      {c.advisors.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                    <button
                      className="danger small"
                      onClick={() => update({ establishments: c.establishments.filter((x) => x.id !== e.id) })}
                    >
                      ลบ
                    </button>
                  </span>
                )}
                </>
                )}
              </li>
            ))}
          </ul>
          {isAdmin && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (!estF.name.trim()) return;
                update({
                  establishments: [
                    ...c.establishments,
                    {
                    id: newId(),
                    name: estF.name.trim(),
                    address: estF.address.trim(),
                    contact: estF.contact.trim(),
                    advisorId: estF.advisorId || null,
                    reps: estF.reps.split(',').map((x) => x.trim()).filter(Boolean),
                  },
                  ],
                });
                setEstF({ name: '', address: '', contact: '', advisorId: '', reps: '' });
              }}
            >
              <input placeholder="ชื่อสถานประกอบการ" value={estF.name} onChange={(e) => setEstF({ ...estF, name: e.target.value })} />
              <select value={estF.advisorId} onChange={(e) => setEstF({ ...estF, advisorId: e.target.value })}>
                <option value="">— จับคู่ที่ปรึกษา (ไม่บังคับ) —</option>
                {c.advisors.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
              <input placeholder="ที่อยู่" value={estF.address} onChange={(e) => setEstF({ ...estF, address: e.target.value })} />
              <div className="row gap">
                <input placeholder="ผู้ติดต่อ / เบอร์" value={estF.contact} onChange={(e) => setEstF({ ...estF, contact: e.target.value })} />
                <input placeholder="ตัวแทนบริษัท (คั่นด้วย ,)" value={estF.reps} onChange={(e) => setEstF({ ...estF, reps: e.target.value })} />
                <button className="primary">+ เพิ่ม</button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* ----- calendar + day panel ----- */}
      <div className="form-grid">
        <div className="card">
          <div className="row between">
            <button onClick={() => shiftMonth(-1)}>‹</button>
            <strong>
              {MONTH[view.m]} {view.y + 543}
            </strong>
            <button onClick={() => shiftMonth(1)}>›</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginTop: 8 }}>
            {WEEK.map((w) => (
              <div key={w} className="small muted" style={{ textAlign: 'center' }}>
                {w}
              </div>
            ))}
            {cells.map((d, i) => {
              if (d === null) return <div key={`e${i}`} />;
              const iso = isoOf(view.y, view.m, d);
              const active = (byDate[iso] || []).filter((a) => a.status === 'scheduled');
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => pickDay(iso)}
                  onDoubleClick={() => {
                    // ถ้าวันนั้นมีรายงานของเราอยู่แล้ว 1 ฉบับ ให้เปิดฉบับนั้นเพื่อแก้ไข (ไม่สร้างฟอร์มว่างทับ)
                    const mine = (c.reports || []).filter(
                      (r) => r.date === iso && (isAdmin || r.advisorId === myAdvisor?.id),
                    );
                    if (mine.length === 1) openReport(iso, mine[0]);
                    else if ((byDate[iso] || []).length > 0) openReport(iso);
                  }}
                  style={{
                    minHeight: 64,
                    textAlign: 'left',
                    padding: 4,
                    outline: iso === selected ? '2px solid #2563eb' : 'none',
                    background: iso === todayISO() ? '#eff6ff' : undefined,
                  }}
                >
                  <div className="small">{d}</div>
                  {active.slice(0, 2).map((a) => (
                    <div
                      key={a.id}
                      className="small"
                      style={{
                        background: a.color || DEFAULT_COLOR,
                        color: '#fff',
                        borderRadius: 4,
                        padding: '0 4px',
                        marginTop: 2,
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis',
                      }}
                      title={`${estName(a.establishmentId)}#${a.sessionNo}`}
                    >
                      {estName(a.establishmentId)}#{a.sessionNo}
                    </div>
                  ))}
                  {active.length > 2 && <div className="small muted">+{active.length - 2}</div>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="card stack">
          <h3>วันที่ {selected}</h3>
          {dayAppts.length === 0 && <div className="muted small">ไม่มีนัดหมายในวันนี้</div>}
          {dayAppts.map((a) => (
            <div key={a.id} className="row between small">
              <span
                className={a.status === 'cancelled' ? 'muted' : ''}
                style={a.status === 'cancelled' ? { textDecoration: 'line-through' } : {}}
              >
                <span
                  style={{
                    display: 'inline-block',
                    width: 10,
                    height: 10,
                    borderRadius: 2,
                    background: a.color || DEFAULT_COLOR,
                    marginRight: 4,
                  }}
                />
                ครั้งที่ {a.sessionNo} · {advName(a.advisorId)} @ {estName(a.establishmentId)}
                {a.status === 'cancelled' && ' (ยกเลิก)'}
              </span>
              {canEdit(a) && (
                <span className="row gap">
                  <input
                    type="color"
                    value={a.color || DEFAULT_COLOR}
                    title="เปลี่ยนสีนัดหมาย"
                    onChange={(e) => setAppt(a.id, { color: e.target.value })}
                  />
                  <button className="small" onClick={() => editAppt(a)}>เปลี่ยน</button>
                  {a.status === 'scheduled' ? (
                    <button className="small" onClick={() => setAppt(a.id, { status: 'cancelled' })}>ยกเลิก</button>
                  ) : (
                    <button className="small" onClick={() => setAppt(a.id, { status: 'scheduled' })}>กลับมานัด</button>
                  )}
                  <button className="danger small" onClick={() => removeAppt(a)}>ลบ</button>
                </span>
              )}
            </div>
          ))}

          {(isAdmin || myAdvisor) && (
            <form className="form-grid" onSubmit={saveAppt}>
              <div className="span-2 small">
                <strong>{editing ? 'เปลี่ยนนัดหมาย' : 'กำหนดนัดหมายใหม่'}</strong>
                {editing && <span className="muted"> — คลิกวันในปฏิทินเพื่อย้ายวัน แล้วกดบันทึก</span>}
              </div>
              <label>
                วันที่
                <input type="date" value={form.date} onChange={(e) => pickDay(e.target.value)} />
              </label>
              <label>
                ครั้งที่
                <select value={form.sessionNo} onChange={(e) => setForm({ ...form, sessionNo: e.target.value })}>
                  {Array.from({ length: c.sessionCount }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      ครั้งที่ {n}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                ที่ปรึกษา
                <select
                  value={form.advisorId}
                  disabled={!isAdmin}
                  onChange={(e) => setForm({ ...form, advisorId: e.target.value })}
                >
                  <option value="">— เลือก —</option>
                  {c.advisors
                    .filter((a) => isAdmin || a.userId === me.id)
                    .map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                </select>
              </label>
              <label>
                สถานประกอบการ
                <select
                  value={form.establishmentId}
                  onChange={(e) => {
                    const est = c.establishments.find((x) => x.id === e.target.value);
                    // admin: เลือกสถานประกอบการที่จับคู่ไว้แล้ว ให้ที่ปรึกษาเติมให้อัตโนมัติ
                    setForm({
                      ...form,
                      establishmentId: e.target.value,
                      advisorId: isAdmin && est?.advisorId ? est.advisorId : form.advisorId,
                    });
                  }}
                >
                  <option value="">— เลือก —</option>
                  {visibleEst.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
              </label>
              <label>
                สีในปฏิทิน
                <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
              </label>
              <label>
                หมายเหตุ
                <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              </label>
              {err && <div className="alert bad span-2">{err}</div>}
              <div className="span-2 row gap">
                <button className="primary">{editing ? 'บันทึกการเปลี่ยนแปลง' : '+ นัดหมาย'}</button>
                {editing && <button type="button" onClick={() => setForm(blank(selected))}>ยกเลิกการแก้ไข</button>}
              </div>
            </form>
          )}
        </div>
      </div>

      {/* ----- appointments table ----- */}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>ครั้งที่</th>
              <th>วันที่</th>
              <th>ที่ปรึกษา</th>
              <th>สถานประกอบการ</th>
              <th>สถานะ</th>
              <th>หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">ยังไม่มีนัดหมาย</td>
              </tr>
            )}
            {sorted.map((a) => (
              <tr key={a.id}>
                <td>{a.sessionNo}</td>
                <td>{a.date}</td>
                <td>{advName(a.advisorId)}</td>
                <td>{estName(a.establishmentId)}</td>
                <td>{STATUS_TEXT[a.status] || a.status}</td>
                <td>{a.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
