import { STATUS } from '../lib/schedule.js';

export function Badge({ status }) {
  if (!status) return <span className="badge none">ยังไม่เริ่ม</span>;
  const s = STATUS[status];
  return (
    <span className="badge" style={{ background: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}

const MS_LABEL = {
  achieved: ['บรรลุ', 'ok'],
  missed: ['ไม่บรรลุ', 'bad'],
  pending: ['รอดำเนินการ', 'muted'],
};
export function MilestoneBadge({ state }) {
  const [label, tone] = MS_LABEL[state] || MS_LABEL.pending;
  return <span className={`pill ${tone}`}>{label}</span>;
}

export function Kpi({ title, value, sub, tone }) {
  return (
    <div className={`kpi ${tone || ''}`}>
      <div className="kpi-title">{title}</div>
      <div className="kpi-value">{value}</div>
      {sub && <div className="kpi-sub">{sub}</div>}
    </div>
  );
}

export const uid = () =>
  Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export const f1 = (v) => (v == null ? '-' : Number(v).toFixed(1));
