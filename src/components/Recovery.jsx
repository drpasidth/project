import { fmt } from '../lib/schedule.js';
import { uid, f1 } from './ui.jsx';

const TONE = {
  ontime: 'ok',
  late: 'bad',
  overdue: 'bad',
  draft: 'warn',
  pending: 'warn',
};

export default function Recovery({ data, setData, calc }) {
  const items = calc.episodes;

  const createPlan = (week) =>
    setData((d) => ({
      ...d,
      recoveries: [
        ...d.recoveries,
        { id: uid(), week, causes: '', actions: '', owner: '', targetDate: '', submittedOn: '', note: '' },
      ],
    }));

  const updatePlan = (id, field, value) =>
    setData((d) => ({
      ...d,
      recoveries: d.recoveries.map((r) => (r.id === id ? { ...r, [field]: value } : r)),
    }));

  const deletePlan = (id) => {
    if (!window.confirm('ลบแผนฟื้นฟูนี้?')) return;
    setData((d) => ({ ...d, recoveries: d.recoveries.filter((r) => r.id !== id) }));
  };

  return (
    <div className="stack">
      <div className="card">
        <h3>เงื่อนไขการจัดทำแผนฟื้นฟู</h3>
        <p>
          เมื่อ <b>ผลงานจริงสะสมต่ำกว่าแผนสะสมเกิน {calc.thr}%</b> (จุดร้อยละ) ต้องจัดทำแผนฟื้นฟูและเสนอคณะกรรมการ
          ภายใน <b>{calc.recDays} วัน</b> นับจากวันสิ้นสัปดาห์ที่วัดผลได้ระดับดังกล่าว
          (ระบบเปิดรายการใหม่เฉพาะสัปดาห์แรกของช่วงที่เข้าเกณฑ์)
        </p>
      </div>

      {items.length === 0 && (
        <div className="card ok-card">ไม่มีสัปดาห์ที่ผลงานต่ำกว่าแผนเกินเกณฑ์ ณ วันที่รายงาน</div>
      )}

      {items.map((ep) => {
        const plan = ep.plan;
        return (
          <div className="card" key={ep.week}>
            <div className="row between">
              <h3>
                {ep.label} · วัดผล {fmt(ep.measuredOn)} · ส่วนต่าง {f1(ep.gap)}%
              </h3>
              <span className={`pill ${TONE[ep.state.key]}`}>{ep.state.label}</span>
            </div>
            <p>
              กำหนดเสนอคณะกรรมการภายใน: <b>{fmt(ep.deadline)}</b>
            </p>

            {!plan ? (
              <button className="primary" onClick={() => createPlan(ep.week)}>
                + สร้างแผนฟื้นฟู
              </button>
            ) : (
              <div className="form-grid">
                <label>
                  สาเหตุความล่าช้า
                  <textarea
                    rows={3}
                    value={plan.causes}
                    onChange={(e) => updatePlan(plan.id, 'causes', e.target.value)}
                  />
                </label>
                <label>
                  มาตรการฟื้นฟู / แผนแก้ไข
                  <textarea
                    rows={3}
                    value={plan.actions}
                    onChange={(e) => updatePlan(plan.id, 'actions', e.target.value)}
                  />
                </label>
                <label>
                  ผู้รับผิดชอบ
                  <input value={plan.owner} onChange={(e) => updatePlan(plan.id, 'owner', e.target.value)} />
                </label>
                <label>
                  วันที่คาดว่าจะกลับเข้าแผน
                  <input
                    type="date"
                    value={plan.targetDate}
                    onChange={(e) => updatePlan(plan.id, 'targetDate', e.target.value)}
                  />
                </label>
                <label>
                  วันที่เสนอคณะกรรมการ
                  <input
                    type="date"
                    value={plan.submittedOn}
                    onChange={(e) => updatePlan(plan.id, 'submittedOn', e.target.value)}
                  />
                </label>
                <label>
                  หมายเหตุ / มติคณะกรรมการ
                  <textarea
                    rows={3}
                    value={plan.note}
                    onChange={(e) => updatePlan(plan.id, 'note', e.target.value)}
                  />
                </label>
                <div className="span-2">
                  <button className="danger small" onClick={() => deletePlan(plan.id)}>
                    ลบแผนฟื้นฟู
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
