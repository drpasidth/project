import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar,
} from 'recharts';
import { STATUS, STATUS_KEYS, OPEN_RECOVERY, fmt } from '../lib/schedule.js';
import { Badge, Kpi, MilestoneBadge, f1 } from './ui.jsx';

export default function Dashboard({ calc }) {
  const { current, series, counts, weeks, statusWeek, activityRows, milestoneRows, episodes, thr, tol, recDays } =
    calc;

  const openItems = episodes.filter((e) => OPEN_RECOVERY.includes(e.state.key));
  const achieved = milestoneRows.filter((m) => m.state === 'achieved').length;

  const stackData = weeks.slice(0, statusWeek + 1).map((wk, i) => ({ label: `W${i + 1}`, ...counts[i] }));
  const barData = activityRows.map((r) => ({
    name: r.name.length > 26 ? r.name.slice(0, 26) + '…' : r.name,
    planned: Math.round(r.ev.planned * 10) / 10,
    actual: r.ev.actual,
  }));

  return (
    <div className="stack">
      {current.breach && (
        <div className="alert bad">
          ผลงานจริงสะสมต่ำกว่าแผนเกิน {thr}% (ส่วนต่าง {f1(current.gap)}%) ณ สัปดาห์ W{statusWeek + 1} —
          ต้องจัดทำแผนฟื้นฟูเสนอคณะกรรมการภายใน {recDays} วัน
        </div>
      )}
      {openItems.length > 0 && (
        <div className="alert warn">
          มี {openItems.length} รายการแผนฟื้นฟูที่ยังไม่ได้เสนอคณะกรรมการ — ดูที่หน้า “แผนฟื้นฟู”
        </div>
      )}

      <div className="kpis">
        <Kpi title="แผนสะสม ณ สัปดาห์รายงาน" value={`${f1(current.planned)}%`} />
        <Kpi title="ผลจริงสะสม" value={`${f1(current.actual)}%`} />
        <Kpi
          title="ส่วนต่าง (แผน − จริง)"
          value={`${f1(current.gap)}`}
          sub={`เกณฑ์แจ้งเตือน > ${thr} จุดร้อยละ`}
          tone={current.breach ? 'bad' : 'ok'}
        />
        <Kpi title="สัปดาห์รายงาน" value={`W${statusWeek + 1}`} sub={fmt(current.date)} />
        <Kpi title="Milestone บรรลุแล้ว" value={`${achieved} / ${milestoneRows.length}`} />
      </div>

      <div className="status-cards">
        {STATUS_KEYS.map((k) => (
          <div key={k} className="status-card" style={{ borderTopColor: STATUS[k].bar }}>
            <div className="num" style={{ color: STATUS[k].color }}>
              {current.counts[k]}
            </div>
            <div>{STATUS[k].label}</div>
            <div className="small muted">กิจกรรม ณ สัปดาห์ปัจจุบัน</div>
          </div>
        ))}
      </div>

      <div className="charts">
        <div className="card">
          <h3>S-Curve: แผนสะสม vs ผลจริงสะสม</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={series} margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={2} />
              <YAxis domain={[0, 100]} unit="%" />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="planned" name="แผนสะสม" stroke="#2563eb" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="actual" name="จริงสะสม" stroke="#16a34a" strokeWidth={2.5} connectNulls={false} />
              <Line
                type="monotone"
                dataKey="threshold"
                name={`เกณฑ์ (แผน − ${thr}%)`}
                stroke="#dc2626"
                strokeDasharray="5 4"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <h3>จำนวนกิจกรรมตามสถานะ (รายสัปดาห์)</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={stackData} margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={1} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              {STATUS_KEYS.map((k) => (
                <Bar key={k} dataKey={k} stackId="s" name={STATUS[k].label} fill={STATUS[k].bar} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card wide">
          <h3>ความก้าวหน้ารายกิจกรรม: แผน vs จริง ณ W{statusWeek + 1} (%)</h3>
          <ResponsiveContainer width="100%" height={Math.max(220, activityRows.length * 36 + 60)}>
            <BarChart data={barData} layout="vertical" margin={{ top: 5, right: 24, left: 10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" domain={[0, 100]} unit="%" />
              <YAxis type="category" dataKey="name" width={190} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="planned" name="แผน" fill="#93c5fd" />
              <Bar dataKey="actual" name="จริง" fill="#16a34a" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <h3>สถานะ Milestone รายเดือน</h3>
        <table className="table">
          <thead>
            <tr>
              <th>Milestone</th>
              <th>วันที่สิ้นเดือน</th>
              <th className="num">เป้า %</th>
              <th className="num">แผน %</th>
              <th className="num">จริง %</th>
              <th>ผล</th>
            </tr>
          </thead>
          <tbody>
            {milestoneRows.map((m) => (
              <tr key={m.index}>
                <td>{m.name}</td>
                <td>{fmt(m.date)}</td>
                <td className="num">{f1(m.targetPct)}</td>
                <td className="num">{f1(m.planned)}</td>
                <td className="num">{f1(m.actual)}</td>
                <td>
                  <MilestoneBadge state={m.state} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>เกณฑ์การประเมินสถานะ (รายกิจกรรม รายสัปดาห์)</h3>
        <ul className="legend-list">
          <li>
            <Badge status="completed" /> ผลงานจริงถึง 100%
          </li>
          <li>
            <Badge status="onplan" /> ผลงานจริง ≥ แผน (หรือไม่ล่าช้า)
          </li>
          <li>
            <Badge status="delayed" /> ล่าช้ากว่าแผน ไม่เกิน {tol} วัน
          </li>
          <li>
            <Badge status="critical" /> ล่าช้ากว่าแผนเกิน {tol} วัน
          </li>
        </ul>
        <p className="muted small">
          วันที่ล่าช้า = จำนวนวันตามแผนที่ยังไม่บรรลุ = วันตามแผน − (ผลจริง% × จำนวนวันของกิจกรรม)
        </p>
      </div>
    </div>
  );
}
