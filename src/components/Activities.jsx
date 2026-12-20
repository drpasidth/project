import { useState } from 'react';
import { parseISO, addDays, toISO, daysBetween } from '../lib/schedule.js';
import { Badge, uid, f1 } from './ui.jsx';
import ActivityDetail from './ActivityDetail.jsx';

export default function Activities({ data, setData, calc }) {
  const { activityRows, totalWeight } = calc;
  const [detailId, setDetailId] = useState(null);
  const detailAct = detailId ? data.activities.find((a) => a.id === detailId) : null;
  const hasDetail = (id) => {
    const det = data.activities.find((a) => a.id === id)?.detail;
    return !!(det?.text || det?.images?.length);
  };

  const update = (id, field, value) =>
    setData((d) => ({
      ...d,
      activities: d.activities.map((a) => (a.id === id ? { ...a, [field]: value } : a)),
    }));

  const add = () =>
    setData((d) => {
      const s = d.project.start;
      return {
        ...d,
        activities: [
          ...d.activities,
          {
            id: uid(),
            name: 'กิจกรรมใหม่',
            phase: '',
            owner: '',
            start: s,
            end: toISO(addDays(parseISO(s), 30)),
            weight: 0,
          },
        ],
      };
    });

  // ย้ายกิจกรรมขึ้น/ลง (dir = -1 | 1)
  const move = (idx, dir) =>
    setData((d) => {
      const j = idx + dir;
      if (j < 0 || j >= d.activities.length) return d;
      const acts = [...d.activities];
      [acts[idx], acts[j]] = [acts[j], acts[idx]];
      return { ...d, activities: acts };
    });

  // แทรกกิจกรรมใหม่ต่อจากแถวที่ระบุ (start = วันสิ้นสุดของแถวนั้น)
  const insertAfter = (idx) =>
    setData((d) => {
      const prev = d.activities[idx];
      const s = prev?.end || d.project.start;
      const acts = [...d.activities];
      acts.splice(idx + 1, 0, {
        id: uid(),
        name: 'กิจกรรมใหม่',
        phase: prev?.phase || '',
        owner: '',
        start: s,
        end: toISO(addDays(parseISO(s), 30)),
        weight: 0,
      });
      return { ...d, activities: acts };
    });

  const remove = (id) => {
    if (!window.confirm('ลบกิจกรรมนี้และข้อมูลความก้าวหน้าทั้งหมดของกิจกรรมนี้?')) return;
    setData((d) => {
      const progress = { ...d.progress };
      delete progress[id];
      return { ...d, activities: d.activities.filter((a) => a.id !== id), progress };
    });
  };

  return (
    <div className="stack">
      <div className="card">
        <div className="row between">
          <div>
            <h3>แผนกิจกรรม (Plan)</h3>
            <p className="muted small">
              กำหนดกิจกรรม ช่วงเวลา ผู้รับผิดชอบ และน้ำหนักถ่วง (รวมควรเท่ากับ 100%)
            </p>
          </div>
          <button className="primary" onClick={add}>
            + เพิ่มกิจกรรม
          </button>
        </div>
        {totalWeight !== 100 && (
          <div className="alert warn">น้ำหนักรวมของกิจกรรมคือ {totalWeight}% (ควรเป็น 100%)</div>
        )}
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>ชื่อกิจกรรม</th>
              <th>Phase</th>
              <th>ผู้รับผิดชอบ</th>
              <th>เริ่ม</th>
              <th>สิ้นสุด</th>
              <th className="num">วัน</th>
              <th className="num">วันสะสม</th>
              <th className="num">น้ำหนัก %</th>
              <th className="num">แผน %</th>
              <th className="num">จริง %</th>
              <th>สถานะ</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {activityRows.map((r, i) => {
              const S = parseISO(r.start);
              const E = parseISO(r.end);
              const bad = S && E && E < S;
              const days = S && E ? daysBetween(S, E) + 1 : 0;
              // วันสะสม: นับวันที่ 1 = วันเริ่มของกิจกรรมที่ 1, นับถึงวันสิ้นสุดของกิจกรรมนี้
              const origin = activityRows[0] && parseISO(activityRows[0].start);
              const cum = origin && E ? daysBetween(origin, E) + 1 : 0;
              return (
                <tr key={r.id} className={bad ? 'bad-row' : ''}>
                  <td>{i + 1}</td>
                  <td>
                    <input value={r.name} onChange={(e) => update(r.id, 'name', e.target.value)} />
                  </td>
                  <td>
                    <input value={r.phase || ''} onChange={(e) => update(r.id, 'phase', e.target.value)} />
                  </td>
                  <td>
                    <input value={r.owner || ''} onChange={(e) => update(r.id, 'owner', e.target.value)} />
                  </td>
                  <td>
                    <input type="date" value={r.start} onChange={(e) => update(r.id, 'start', e.target.value)} />
                  </td>
                  <td>
                    <input type="date" value={r.end} onChange={(e) => update(r.id, 'end', e.target.value)} />
                  </td>
                  <td className="num">{bad ? 'ผิด' : days}</td>
                  <td className="num">{bad ? '-' : cum}</td>
                  <td>
                    <input
                      type="number"
                      className="w-80"
                      min="0"
                      max="100"
                      step="0.5"
                      value={r.weight}
                      onChange={(e) => update(r.id, 'weight', e.target.value === '' ? 0 : Number(e.target.value))}
                    />
                  </td>
                  <td className="num">{f1(r.ev.planned)}</td>
                  <td className="num">{r.ev.actual}</td>
                  <td>
                    <Badge status={r.ev.status} />
                  </td>
                  <td>
                    <div className="row gap">
                      <button className="small" title="ย้ายขึ้น" disabled={i === 0} onClick={() => move(i, -1)}>
                        ↑
                      </button>
                      <button
                        className="small"
                        title="ย้ายลง"
                        disabled={i === activityRows.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        ↓
                      </button>
                      <button className="small" title="แทรกกิจกรรมด้านล่าง" onClick={() => insertAfter(i)}>
                        + แทรก
                      </button>
                      <button
                        className="small"
                        title="ใส่รายละเอียด รูปภาพ และพิมพ์ PDF"
                        onClick={() => setDetailId(r.id)}
                      >
                        รายละเอียด{hasDetail(r.id) ? ' ●' : ''}
                      </button>
                      <button className="danger small" onClick={() => remove(r.id)}>
                        ลบ
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={7} style={{ textAlign: 'right', fontWeight: 600 }}>
                ผลรวมน้ำหนัก
              </td>
              <td className="num" style={{ fontWeight: 600 }}>
                {totalWeight}
              </td>
              <td colSpan={4}>
                {totalWeight !== 100 && <span className="small muted">ควรเท่ากับ 100</span>}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="muted small">แผน % / จริง % / สถานะ คำนวณ ณ วันที่รายงาน (ตั้งค่าในหน้า “ตั้งค่า / ข้อมูล”)</p>

      {detailAct && (
        <ActivityDetail
          activity={detailAct}
          project={data.project}
          onSave={(detail) => update(detailAct.id, 'detail', detail)}
          onClose={() => setDetailId(null)}
        />
      )}
    </div>
  );
}
