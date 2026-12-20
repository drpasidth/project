import { fmt } from '../lib/schedule.js';
import { MilestoneBadge, f1 } from './ui.jsx';

export default function Milestones({ data, setData, calc }) {
  const rows = calc.milestoneRows;

  // Save the full list (materialised from the currently shown rows so defaults are kept)
  const commit = (list) => setData((d) => ({ ...d, milestones: list }));
  const current = () =>
    rows.map((r) => ({ name: r.name, targetPct: r.targetPct, date: r.dateISO }));

  const update = (i, field, value) => {
    const list = current();
    list[i] = { ...list[i], [field]: value };
    commit(list);
  };

  const add = () => {
    const list = current();
    const last = rows[rows.length - 1];
    const base = last ? last.date : new Date();
    // end of the month after the last milestone
    const next = new Date(base.getFullYear(), base.getMonth() + 2, 0);
    const iso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(
      next.getDate()
    ).padStart(2, '0')}`;
    list.push({ name: `Milestone ${list.length + 1}`, targetPct: 100, date: iso });
    commit(list);
  };

  const remove = (i) => {
    if (!window.confirm(`ลบ M${i + 1}?`)) return;
    commit(current().filter((_, k) => k !== i));
  };

  return (
    <div className="stack">
      <div className="card">
        <div className="row between">
          <div>
            <h3>Milestone</h3>
            <p className="muted small">
              กำหนด Milestone (วันที่สิ้นสุดของแต่ละ Milestone) เป้าหมายคือ “ผลงานจริงสะสมรวม (ถ่วงน้ำหนัก) %” ณ สัปดาห์ที่
              Milestone นั้น บรรลุ = ผลจริง ≥ เป้า · ไม่บรรลุ = เลยกำหนดแล้วแต่ยังไม่ถึงเป้า
            </p>
          </div>
          <button className="primary" onClick={add}>
            + เพิ่ม Milestone
          </button>
        </div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>ชื่อ Milestone</th>
              <th>วันที่ครบกำหนด</th>
              <th>สัปดาห์</th>
              <th className="num">เป้าสะสม %</th>
              <th className="num">แผนสะสม %</th>
              <th className="num">จริงสะสม %</th>
              <th>ผลการประเมิน</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.index}>
                <td>M{m.index + 1}</td>
                <td>
                  <input value={m.name} onChange={(e) => update(m.index, 'name', e.target.value)} />
                </td>
                <td>
                  <input
                    type="date"
                    value={m.dateISO}
                    onChange={(e) => e.target.value && update(m.index, 'date', e.target.value)}
                  />
                </td>
                <td>W{m.weekIndex + 1}</td>
                <td className="num">
                  <input
                    type="number"
                    className="w-80"
                    min="0"
                    max="100"
                    step="0.5"
                    value={m.targetPct}
                    onChange={(e) => update(m.index, 'targetPct', e.target.value === '' ? 0 : Number(e.target.value))}
                  />
                </td>
                <td className="num">{f1(m.planned)}</td>
                <td className="num">{f1(m.actual)}</td>
                <td>
                  <MilestoneBadge state={m.state} />
                </td>
                <td>
                  <button className="danger small" onClick={() => remove(m.index)}>
                    ลบ
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
