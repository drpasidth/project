import { useState } from 'react';
import { TABS, ACTIONS, ACTION_LABEL, isLockedCell, normalizePerms } from '../../shared/perms.js';

// ตารางกำหนดสิทธิ์ CRUD รายแท็บของสมาชิก (ใช้โดย Superuser เท่านั้น)
export default function PermEditor({ member, onSave, onCancel, busy }) {
  const [perms, setPerms] = useState(() => normalizePerms(member.perms));
  const toggle = (tab, a) =>
    setPerms((p) => ({ ...p, [tab]: { ...p[tab], [a]: !p[tab][a] } }));
  const setAll = (value) =>
    setPerms(() => normalizePerms(Object.fromEntries(TABS.map(([t]) => [t, { c: value, r: value, u: value, d: value }]))));
  const resetDefault = () => onSave(null);

  return (
    <div className="card stack">
      <div className="row between">
        <div>
          <h3>สิทธิ์การใช้งานรายแท็บ: {member.name || member.username} ({member.username})</h3>
          <p className="muted small">
            เพิ่ม (C) · ดู (R) · แก้ไข (U) · ลบ (D) — “ตั้งค่า / ข้อมูล” แก้ไขได้เฉพาะ Superuser จึงล็อกไว้
          </p>
        </div>
        <div className="row gap">
          <button type="button" className="small" onClick={() => setAll(true)}>เลือกทั้งหมด</button>
          <button type="button" className="small" onClick={() => setAll(false)}>ไม่กำหนดเลย</button>
        </div>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>แท็บ</th>
              {ACTIONS.map((a) => (
                <th key={a} className="num">{ACTION_LABEL[a]} ({a.toUpperCase()})</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TABS.map(([tab, label]) => (
              <tr key={tab}>
                <td>{label}</td>
                {ACTIONS.map((a) => {
                  const locked = isLockedCell(tab, a);
                  return (
                    <td key={a} className="num" style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        style={{ width: 16, height: 16 }}
                        checked={!!perms[tab][a]}
                        disabled={locked}
                        title={locked ? 'ล็อก (แท็บนี้ไม่มีข้อมูลให้เพิ่ม/แก้ไข/ลบ หรือแก้ไขได้เฉพาะ Superuser)' : ''}
                        onChange={() => toggle(tab, a)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="row gap">
        <button type="button" className="primary" disabled={busy} onClick={() => onSave(perms)}>
          บันทึกสิทธิ์
        </button>
        <button type="button" disabled={busy} onClick={resetDefault} title={`ค่าเริ่มต้นของ ${member.role}`}>
          คืนค่าเริ่มต้นตามบทบาท
        </button>
        <button type="button" onClick={onCancel}>ปิด</button>
      </div>
    </div>
  );
}
