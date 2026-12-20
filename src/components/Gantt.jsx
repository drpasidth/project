import { STATUS, STATUS_KEYS, parseISO, fmt } from '../lib/schedule.js';
import { Badge } from './ui.jsx';

const CELL_W = 30;

export default function Gantt({ data, calc }) {
  const { weeks, months, statusGrid, statusWeek, N, milestoneRows, activityRows } = calc;
  const template = { gridTemplateColumns: `270px repeat(${N}, ${CELL_W}px)` };

  // week span of each month (inclusive) -> grid columns
  const monthSpan = (i) => {
    const s = i === 0 ? 0 : months[i - 1].weekIndex + 1;
    const e = months[i].weekIndex;
    return [s, Math.max(s, e)];
  };

  return (
    <div className="stack">
      <div className="card">
        <h3>Gantt Chart (ติดตามรายสัปดาห์ 4 ระดับสถานะ)</h3>
        <div className="legend-inline">
          {STATUS_KEYS.map((k) => (
            <span key={k} className="legend-item">
              <i style={{ background: STATUS[k].bar }} /> {STATUS[k].label}
            </span>
          ))}
          <span className="legend-item">
            <i className="swatch-plan" /> แผน (ยังไม่ถึงการวัดผล)
          </span>
          <span className="legend-item">◆ Milestone (สิ้นเดือน)</span>
          <span className="legend-item muted">ตัวเลขในช่อง = ผลจริงสะสม %</span>
        </div>
      </div>

      <div className="gantt-scroll">
        <div className="gantt" style={{ width: 270 + N * CELL_W }}>
          {/* month header */}
          <div className="g-row" style={template}>
            <div className="g-label g-head">เดือน</div>
            {months.map((m, i) => {
              const [s, e] = monthSpan(i);
              return (
                <div key={i} className="g-month" style={{ gridColumn: `${s + 2} / ${e + 3}` }}>
                  {m.label}
                </div>
              );
            })}
          </div>

          {/* week header */}
          <div className="g-row" style={template}>
            <div className="g-label g-head">สัปดาห์ (วันสิ้นสัปดาห์)</div>
            {weeks.map((wk) => (
              <div key={wk.index} className={`g-week ${wk.index === statusWeek ? 'cur' : ''}`} title={fmt(wk.end)}>
                <div>W{wk.index + 1}</div>
                <div className="g-date">{wk.end.getDate()}/{wk.end.getMonth() + 1}</div>
              </div>
            ))}
          </div>

          {/* milestones */}
          <div className="g-row" style={template}>
            <div className="g-label">
              <b>◆ Milestone รายเดือน</b>
            </div>
            {weeks.map((wk) => {
              const ms = milestoneRows.filter((m) => m.weekIndex === wk.index);
              return (
                <div key={wk.index} className={`g-cell ms-cell ${wk.index === statusWeek ? 'cur' : ''}`}>
                  {ms.map((m) => (
                    <span
                      key={m.index}
                      className={`diamond ${m.state}`}
                      title={`${m.name}\nเป้า ${m.targetPct}% | แผน ${m.planned}% | จริง ${m.actual ?? '-'}%`}
                    >
                      ◆
                    </span>
                  ))}
                </div>
              );
            })}
          </div>

          {/* activities */}
          {activityRows.map((a) => {
            const S = parseISO(a.start);
            const E = parseISO(a.end);
            const grid = statusGrid[a.id] || [];
            return (
              <div key={a.id} className="g-row" style={template}>
                <div className="g-label">
                  <div className="g-name">{a.name}</div>
                  <div className="g-sub">
                    {a.owner || '-'} · {fmt(S)} – {fmt(E)} · น้ำหนัก {a.weight}%
                  </div>
                  <div className="g-sub">
                    แผน {a.ev.planned.toFixed(0)}% · จริง {a.ev.actual}% · <Badge status={a.ev.status} />
                  </div>
                </div>
                {weeks.map((wk) => {
                  const ev = grid[wk.index];
                  const inRange = S && E && wk.end >= S && wk.start <= E;
                  let cls = 'g-cell';
                  let text = '';
                  let title = `W${wk.index + 1} (${fmt(wk.end)})`;
                  if (ev && ev.status) {
                    cls += ` st-${ev.status}`;
                    text = `${ev.actual}`;
                    title += `\n${STATUS[ev.status].label}\nแผนสะสม ${ev.planned.toFixed(1)}% | จริงสะสม ${ev.actual}%` +
                      (ev.delay > 0 ? `\nล่าช้า ${ev.delay} วัน` : '');
                  } else if (inRange) {
                    cls += ' planned';
                  }
                  if (wk.index === statusWeek) cls += ' cur';
                  if (wk.index > statusWeek) cls += ' future';
                  return (
                    <div key={wk.index} className={cls} title={title}>
                      {text}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <p className="muted small">
        คอลัมน์ที่มีกรอบหนาคือสัปดาห์รายงานปัจจุบัน สัปดาห์หลังจากนั้นแสดงเฉพาะแผน
      </p>
    </div>
  );
}
