import { useState } from 'react';

// แบบฟอร์มบันทึกการเข้าสถานประกอบการ (เก็บใน data.consult.reports)
// - แสดงเป็น modal: double click วันที่ที่มีนัดหมายในปฏิทิน หรือกดปุ่ม "+ สร้างรายงาน"
// - User เห็นเฉพาะรายงานของที่ปรึกษาตนเอง, Admin เห็นทั้งหมด

const emptyReport = (advisorId = '', date = '') => ({
  id: null,
  advisorId,
  establishmentId: '',
  sessionNo: 1,
  date,
  timeFrom: '09:00',
  timeTo: '16:00',
  manDay: '',
  reps: ['', '', ''],
  experts: [],
  prevActivity: '',
  prevResult: '',
  activity: '',
  problems: ['', ''],
  suggestions: ['', ''],
  nextSessionNo: '',
  nextDate: '',
});

const TA = { width: '100%', minHeight: 60 };
const LINE = { display: 'block', width: '100%', marginTop: 4 };

// อยู่นอก component เพื่อไม่ให้ input ถูก mount ใหม่ทุกครั้งที่พิมพ์
function Field({ label, children, span2 }) {
  return (
    <label style={span2 ? { gridColumn: '1 / -1' } : undefined}>
      {label}
      {children}
    </label>
  );
}

const overlayStyle = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(15,23,42,0.45)',
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'center',
  padding: '40px 16px',
  zIndex: 1000,
  overflowY: 'auto',
};
const panelStyle = {
  background: '#fff',
  borderRadius: 10,
  width: 'min(860px, 100%)',
  padding: 20,
  boxShadow: '0 10px 30px rgba(0,0,0,0.25)',
};

// ---------- modal ----------
// ใช้ key ที่ parent เพื่อให้ form reset ทุกครั้งที่เปิด
export function ReportModal({ c, update, projectName, fiscalYear, isAdmin, myAdvisor, visibleEst, advName, newId, initialDate = '', initial = null, onClose }) {
  const all = c.reports || [];
  const [form, setForm] = useState(() => {
    if (initial) return { ...emptyReport(initial.advisorId), ...initial, reps: [...(initial.reps || []), '', ''].slice(0, Math.max(3, (initial.reps || []).length)), problems: initial.problems?.length ? initial.problems : ['', ''], suggestions: initial.suggestions?.length ? initial.suggestions : ['', ''] };
    // เติมสถานประกอบการ/ครั้งที่ จากนัดหมายของวันนั้น (ถ้ามีรายการเดียว)
    const appts = (c.appointments || []).filter(
      (a) => a.date === initialDate && a.status === 'scheduled' && (isAdmin || a.advisorId === myAdvisor?.id),
    );
    const base = emptyReport(myAdvisor?.id || '', initialDate);
    if (appts.length === 1) {
      const a = appts[0];
      return { ...base, establishmentId: a.establishmentId, advisorId: a.advisorId, sessionNo: a.sessionNo };
    }
    return base;
  });
  const [extraName, setExtraName] = useState('');
  const [pickAdv, setPickAdv] = useState('');
  const [err, setErr] = useState('');
  const editing = !!form.id;

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setArr = (key, i, val) => setForm((f) => ({ ...f, [key]: f[key].map((x, j) => (j === i ? val : x)) }));

  const est = c.establishments.find((e) => e.id === form.establishmentId);
  const repOptions = est?.reps || [];
  const expertOptions = c.advisors.map((a) => a.name).filter((n) => !form.experts.includes(n));

  const addExpert = (name) => {
    const n = (name || '').trim();
    if (!n || form.experts.includes(n)) return;
    set({ experts: [...form.experts, n] });
  };

  const save = (e) => {
    e.preventDefault();
    setErr('');
    if (!form.advisorId) return setErr('กรุณาเลือกผู้รายงาน (ที่ปรึกษา)');
    if (!form.establishmentId) return setErr('กรุณาเลือกชื่อบริษัท/โรงงาน');
    if (!form.date) return setErr('กรุณาระบุวันที่');
    const rec = {
      ...form,
      id: form.id || newId(),
      sessionNo: Number(form.sessionNo),
      reps: form.reps.map((x) => x.trim()).filter(Boolean),
      problems: form.problems.map((x) => x.trim()),
      suggestions: form.suggestions.map((x) => x.trim()),
    };
    const list = editing ? all.map((r) => (r.id === form.id ? rec : r)) : [...all, rec];
    update({ reports: list });
    onClose();
  };

  const remove = () => {
    if (!editing || !window.confirm('ลบแบบฟอร์มบันทึกนี้?')) return;
    update({ reports: all.filter((x) => x.id !== form.id) });
    onClose();
  };

  const estName = est?.name || '';
  return (
    <>
    <PrintSheet c={c} form={form} estName={estName} advName={advName} projectName={projectName} fiscalYear={fiscalYear} />
    <div style={overlayStyle} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div style={panelStyle} role="dialog" aria-modal="true">
        <div className="row between" style={{ marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>{editing ? 'แก้ไขแบบฟอร์มบันทึกการเข้าสถานประกอบการ' : 'สร้างรายงานเข้าสถานประกอบการ'}</h3>
          <button type="button" className="small" onClick={onClose}>ปิด ✕</button>
        </div>

        <div className="form-grid">
          <Field label="ชื่อโครงการ">
            <input value={projectName} disabled />
          </Field>
          <Field label="ปีงบประมาณ">
            <input value={fiscalYear} disabled />
          </Field>
        </div>

        <form className="stack" onSubmit={save}>
          <div className="form-grid">
            <Field label="ชื่อบริษัท/โรงงาน">
              <select value={form.establishmentId} onChange={(e) => set({ establishmentId: e.target.value, reps: ['', '', ''] })}>
                <option value="">— เลือก —</option>
                {visibleEst.map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
            </Field>
            {isAdmin && (
              <Field label="ที่ปรึกษาผู้รายงาน">
                <select value={form.advisorId} onChange={(e) => set({ advisorId: e.target.value })}>
                  <option value="">— เลือก —</option>
                  {c.advisors.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="ครั้งที่">
              <select value={form.sessionNo} onChange={(e) => set({ sessionNo: e.target.value })}>
                {Array.from({ length: c.sessionCount }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>ครั้งที่ {n}</option>
                ))}
              </select>
            </Field>
            <Field label="วันที่">
              <input type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} />
            </Field>
            <Field label="เวลา (ตั้งแต่)">
              <input type="time" value={form.timeFrom} onChange={(e) => set({ timeFrom: e.target.value })} />
            </Field>
            <Field label="เวลา (ถึง)">
              <input type="time" value={form.timeTo} onChange={(e) => set({ timeTo: e.target.value })} />
            </Field>
            <Field label="จำนวน Man-day">
              <input value={form.manDay} onChange={(e) => set({ manDay: e.target.value })} />
            </Field>
          </div>

          <div className="form-grid">
            <div>
              <strong>รายชื่อตัวแทนบริษัทในวันนี้</strong>
              {form.reps.map((r, i) => (
                <select key={i} style={LINE} value={r} disabled={!est} onChange={(e) => setArr('reps', i, e.target.value)}>
                  <option value="">— เลือก —</option>
                  {r && !repOptions.includes(r) && <option value={r}>{r}</option>}
                  {repOptions.map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              ))}
              {!est && <div className="muted small">เลือกชื่อบริษัทก่อน</div>}
            </div>

            <div>
              <strong>รายชื่อทีมผู้เชี่ยวชาญในวันนี้</strong>
              <div className="row gap" style={{ marginTop: 4 }}>
                <select value={pickAdv} onChange={(e) => setPickAdv(e.target.value)}>
                  <option value="">— เลือกที่ปรึกษา —</option>
                  {expertOptions.map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
                <button type="button" className="small" onClick={() => { addExpert(pickAdv); setPickAdv(''); }}>+ เพิ่ม</button>
              </div>
              <div className="row gap" style={{ marginTop: 4 }}>
                <input placeholder="หรือพิมพ์ชื่อเอง" value={extraName} onChange={(e) => setExtraName(e.target.value)} />
                <button type="button" className="small" onClick={() => { addExpert(extraName); setExtraName(''); }}>+ เพิ่ม</button>
              </div>
              <ol className="small" style={{ marginTop: 4 }}>
                {form.experts.map((n, i) => (
                  <li key={n} className="row between">
                    <span>{i + 1}. {n}</span>
                    <button type="button" className="danger small" onClick={() => set({ experts: form.experts.filter((x) => x !== n) })}>ลบ</button>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <Field label="1. กิจกรรมที่ได้รับมอบหมายไปครั้งที่แล้ว" span2>
            <textarea style={TA} value={form.prevActivity} onChange={(e) => set({ prevActivity: e.target.value })} />
          </Field>
          <Field label="2. สรุปผลที่ได้รับมอบหมายไปครั้งที่แล้ว" span2>
            <textarea style={TA} value={form.prevResult} onChange={(e) => set({ prevResult: e.target.value })} />
          </Field>
          <Field label="3. กิจกรรมที่ทำในครั้งนี้" span2>
            <textarea style={TA} value={form.activity} onChange={(e) => set({ activity: e.target.value })} />
          </Field>

          <div className="form-grid">
            <div>
              <strong>4. ปัญหาและอุปสรรค</strong>
              {form.problems.map((p, i) => (
                <input key={i} style={LINE} placeholder={`${i + 1}) `} value={p} onChange={(e) => setArr('problems', i, e.target.value)} />
              ))}
            </div>
            <div>
              <strong>5. ข้อเสนอแนะ/แนวทางแก้ไข</strong>
              {form.suggestions.map((s, i) => (
                <input key={i} style={LINE} placeholder={`${i + 1}) `} value={s} onChange={(e) => setArr('suggestions', i, e.target.value)} />
              ))}
            </div>
          </div>

          <div className="row gap">
            <strong>6. แผนการนัดหมายครั้งต่อไป : ครั้งที่</strong>
            <select value={form.nextSessionNo} onChange={(e) => set({ nextSessionNo: e.target.value })}>
              <option value="">—</option>
              {Array.from({ length: c.sessionCount }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <strong>วันที่</strong>
            <input type="date" value={form.nextDate} onChange={(e) => set({ nextDate: e.target.value })} />
          </div>
          <div className="muted small">
            หมายเหตุ : แผนการนัดหมายครั้งต่อไปในการเข้าให้คำปรึกษาแนะนำ อาจมีการปรับเปลี่ยนตามความเหมาะสม
          </div>

          <div className="form-grid">
            <div>
              <div>รายงานโดย (นักวินิจฉัย/ผู้เชี่ยวชาญ)</div>
              <div className="muted small">({form.advisorId ? advName(form.advisorId) : '—'})</div>
            </div>
            <div>
              <div>รับทราบโดย (สถานประกอบการ)</div>
              <div className="muted small">({form.reps[0] || '—'})</div>
            </div>
          </div>

          {err && <div className="alert bad">{err}</div>}
          <div className="row gap">
            <button className="primary">{editing ? 'บันทึกการแก้ไข' : '+ บันทึกแบบฟอร์ม'}</button>
            <button type="button" onClick={onClose}>ยกเลิก</button>
            {editing && <button type="button" className="danger" onClick={remove}>ลบ</button>}
            <button type="button" onClick={() => window.print()}>พิมพ์ / บันทึกเป็น PDF</button>
          </div>
        </form>
      </div>
    </div>
    </>
  );
}

// ---------- แบบพิมพ์ตาม Daily Report.docx (ซ่อนบนหน้าจอ, แสดงเฉพาะตอนพิมพ์) ----------
const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
function thaiDate(iso) {
  if (!iso) return { d: '', m: '', y: '' };
  const [y, m, d] = iso.split('-').map(Number);
  return { d: String(d), m: TH_MONTHS[m - 1] || '', y: String(y + 543) };
}

function PrintSheet({ c, form, estName, advName, projectName, fiscalYear }) {
  const dt = thaiDate(form.date);
  const nd = thaiDate(form.nextDate);
  const L = (v, w = 180) => <span className="pf-line" style={{ minWidth: w }}>{v || '\u00a0'}</span>;
  const reps = [...form.reps.filter(Boolean)];
  while (reps.length < 3) reps.push('');
  const experts = [...form.experts];
  while (experts.length < 2) experts.push('');
  const probs = [form.problems[0] || '', form.problems[1] || ''];
  const sugg = [form.suggestions[0] || '', form.suggestions[1] || ''];
  const advisorName = form.advisorId ? advName(form.advisorId) : '';
  const repName = form.reps.find(Boolean) || '';
  return (
    <div className="print-sheet">
      <style>{`
        @font-face { font-family: 'TH Sarabun PSK'; font-weight: 400; src: local('TH Sarabun PSK'), local('THSarabunPSK'), url('/fonts/THSarabun.ttf') format('truetype'); }
        @font-face { font-family: 'TH Sarabun PSK'; font-weight: 700; src: local('TH Sarabun PSK Bold'), url('/fonts/THSarabun%20Bold.ttf') format('truetype'); }
        .print-sheet { display: none; }
        .pf-line { display: inline-block; padding: 0 2px; text-align: center; }
        .pf-block { white-space: pre-wrap; min-height: 22px; padding: 0 2px; margin-bottom: 6px; }
        @media print {
          body * { visibility: hidden; }
          .print-sheet, .print-sheet * { visibility: visible; }
          .print-sheet { display: block; position: absolute; left: 0; top: 0; width: 100%; padding: 0; color: #000; background: #fff; font-family: 'TH Sarabun New', 'Sarabun', 'Tahoma', sans-serif; font-size: 16pt; line-height: 1.6; }
          @page { size: A4; margin: 18mm 18mm 15mm 20mm; }
        }
      `}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
        <img src="/images/diprom-logo.png" alt="DIPROM" style={{ height: 80, flex: '0 0 auto' }} />
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontWeight: 700, fontSize: '18pt' }}>รายงานการให้คำปรึกษาแนะนำ (Daily Report)</div>
          <div>{projectName || ''}</div>
          <div>ประจำปีงบประมาณ พ.ศ. {fiscalYear || ''}</div>
          <div>โดย กรมส่งเสริมอุตสาหกรรม กระทรวงอุตสาหกรรม</div>
        </div>
      </div>
      <div>ชื่อบริษัท/โรงงาน {L(estName, 480)}</div>
      <div>
        ครั้งที่ {L(form.sessionNo, 30)} วันที่ {L(dt.d, 30)} เดือน {L(dt.m, 100)} พ.ศ. {L(dt.y, 55)}
        เวลา {L(form.timeFrom, 50)} ถึง {L(form.timeTo, 50)} น. จำนวน {L(form.manDay, 35)} Man-day
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 10 }}>
        <tbody>
          <tr>
            <td style={{ width: '50%', verticalAlign: 'top', paddingRight: 12 }}>
              <strong>รายชื่อตัวแทนบริษัทในวันนี้</strong>
              {reps.map((r, i) => <div key={i} className="pf-block">{i + 1}. {r}</div>)}
            </td>
            <td style={{ width: '50%', verticalAlign: 'top', paddingLeft: 12 }}>
              <strong>รายชื่อทีมผู้เชี่ยวชาญในวันนี้</strong>
              {experts.map((n, i) => <div key={i} className="pf-block">{i + 1}. {n}</div>)}
            </td>
          </tr>
        </tbody>
      </table>

      <div style={{ marginTop: 10 }}><strong>1. กิจกรรมที่ได้รับมอบหมายไปครั้งที่แล้ว</strong></div>
      <div className="pf-block">{form.prevActivity}</div>
      <div><strong>2. สรุปผลที่ได้รับมอบหมายไปครั้งที่แล้ว</strong></div>
      <div className="pf-block">{form.prevResult}</div>
      <div><strong>3. กิจกรรมที่ทำในครั้งนี้</strong></div>
      <div className="pf-block">{form.activity}</div>

      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <tbody>
          <tr>
            <td style={{ width: '50%', verticalAlign: 'top', paddingRight: 12 }}>
              <strong>4. ปัญหาและอุปสรรค</strong>
              <div className="pf-block">1) {probs[0]}</div>
              <div className="pf-block">2) {probs[1]}</div>
            </td>
            <td style={{ width: '50%', verticalAlign: 'top', paddingLeft: 12 }}>
              <strong>5. ข้อเสนอแนะ/แนวทางแก้ไข</strong>
              <div className="pf-block">1) {sugg[0]}</div>
              <div className="pf-block">2) {sugg[1]}</div>
            </td>
          </tr>
        </tbody>
      </table>

      <div style={{ marginTop: 10 }}>
        <strong>6. แผนการนัดหมายครั้งต่อไป : ครั้งที่</strong> {L(form.nextSessionNo, 60)}{' '}
        <strong>วันที่</strong> {L(nd.d ? `${nd.d} ${nd.m} ${nd.y}` : '', 240)}
      </div>
      <div className="small" style={{ fontSize: '13pt' }}>
        หมายเหตุ : แผนการนัดหมายครั้งต่อไปในการเข้าให้คำปรึกษาแนะนำ อาจมีการปรับเปลี่ยนตามความเหมาะสม
      </div>

      <table style={{ width: '100%', marginTop: 30, textAlign: 'center' }}>
        <tbody>
          <tr>
            <td style={{ width: '50%' }}>
              <div>รายงานโดย (นักวินิจฉัย/ผู้เชี่ยวชาญ)</div>
              <div style={{ marginTop: 28 }}>(&nbsp;&nbsp;{advisorName}&nbsp;&nbsp;)</div>
              <div>........../.........../...............</div>
            </td>
            <td style={{ width: '50%' }}>
              <div>รับทราบโดย (สถานประกอบการ)</div>
              <div style={{ marginTop: 28 }}>(&nbsp;&nbsp;{repName}&nbsp;&nbsp;)</div>
              <div>........../.........../...............</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// ---------- รายการรายงานที่บันทึกไว้ ----------
export function ReportList({ c, isAdmin, myAdvisor, advName, onEdit }) {
  const all = c.reports || [];
  const mine = isAdmin ? all : all.filter((r) => r.advisorId === myAdvisor?.id);
  return (
    <ul className="small">
      {mine.length === 0 && <li className="muted">ยังไม่มีรายงาน</li>}
      {[...mine]
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
        .map((r) => (
          <li key={r.id} className="row between">
            <span>
              {r.date} · ครั้งที่ {r.sessionNo} · {advName(r.advisorId)} @ {c.establishments.find((e) => e.id === r.establishmentId)?.name || '(ถูกลบ)'}
            </span>
            <button className="small" onClick={() => onEdit(r)}>แก้ไข</button>
          </li>
        ))}
    </ul>
  );
}
