import { actualAt, clamp, num, fmt } from '../lib/schedule.js';
import { Badge } from './ui.jsx';

export default function Progress({ data, setData, calc }) {
  const { weeks, statusWeek, series, activityRows } = calc;

  const setVal = (id, w, raw) =>
    setData((d) => {
      const rec = { ...(d.progress[id] || {}) };
      if (raw === '') delete rec[w];
      else rec[w] = clamp(num(raw, 0), 0, 100);
      return { ...d, progress: { ...d.progress, [id]: rec } };
    });

  return (
    <div className="stack">
      <div className="card">
        <h3>บันทึกผลงานจริงสะสม (%) รายสัปดาห์</h3>
        <p className="muted small">
          กรอกร้อยละผลงานจริงสะสมของแต่ละกิจกรรม ณ วันสิ้นสัปดาห์ ระบบคำนวณสถานะ S-Curve และการแจ้งเตือนให้อัตโนมัติ
          ช่องที่ว่างจะแสดงค่าที่กรอกล่าสุดก่อนหน้า (ตัวอักษรจาง) สัปดาห์หลัง W{statusWeek + 1} ยังไม่นำมาคิดสถานะ
          (วันที่รายงาน: {fmt(weeks[statusWeek].end)})
        </p>
      </div>

      <div className="table-wrap">
        <table className="grid-table">
          <thead>
            <tr>
              <th className="sticky-col">กิจกรรม</th>
              {weeks.map((wk) => (
                <th
                  key={wk.index}
                  className={wk.index === statusWeek ? 'cur' : wk.index > statusWeek ? 'future' : ''}
                >
                  W{wk.index + 1}
                  <div className="small">{fmt(wk.end)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {activityRows.map((r) => (
              <tr key={r.id}>
                <td className="sticky-col">
                  <div className="g-name">{r.name}</div>
                  <Badge status={r.ev.status} />
                </td>
                {weeks.map((wk) => {
                  const raw = data.progress[r.id]?.[wk.index];
                  const carried = actualAt(data.progress, r.id, wk.index);
                  const cls = wk.index === statusWeek ? 'cur' : wk.index > statusWeek ? 'future' : '';
                  return (
                    <td key={wk.index} className={cls}>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={raw ?? ''}
                        placeholder={String(carried)}
                        onChange={(e) => setVal(r.id, wk.index, e.target.value)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="total">
              <td className="sticky-col">รวมถ่วงน้ำหนัก: แผนสะสม %</td>
              {series.map((s, i) => (
                <td key={i}>{s.planned}</td>
              ))}
            </tr>
            <tr className="total">
              <td className="sticky-col">รวมถ่วงน้ำหนัก: จริงสะสม %</td>
              {series.map((s, i) => (
                <td key={i}>{s.actual ?? '-'}</td>
              ))}
            </tr>
            <tr className="total">
              <td className="sticky-col">ส่วนต่าง (แผน − จริง)</td>
              {series.map((s, i) => (
                <td key={i} className={s.breach ? 'bad-cell' : ''}>
                  {s.gap == null ? '-' : s.gap}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
