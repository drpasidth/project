import { useEffect, useState } from 'react';
import { api } from '../api.js';
import PasswordInput from './PasswordInput.jsx';
import PermEditor from './PermEditor.jsx';

const ROLE_TEXT = {
  admin: 'Admin (จัดการสมาชิก + ข้อมูล)',
  user: 'User (บันทึกข้อมูลตามสิทธิ์)',
  monitor: 'Monitor (ดูข้อมูลได้ ตามสิทธิ์ที่กำหนด)',
};

export default function Members({ projectId, members, canManage, isSuper, onChanged }) {
  const [dir, setDir] = useState([]);
  const [permFor, setPermFor] = useState(null); // userId ที่กำลังตั้งสิทธิ์รายแท็บ
  const [permBusy, setPermBusy] = useState(false);
  const [pick, setPick] = useState('');
  const [role, setRole] = useState('user');
  const [msg, setMsg] = useState('');
  const [dirErr, setDirErr] = useState('');

  useEffect(() => {
    api('/users/directory')
      .then((l) => {
        setDir(l);
        setDirErr('');
      })
      .catch((e) => setDirErr(`โหลดรายชื่อผู้ใช้ไม่สำเร็จ: ${e.message} (ลองรีสตาร์ท server)`));
  }, []);

  const save = async (list) => {
    try {
      const r = await api(`/projects/${projectId}/members`, {
        method: 'PUT',
        body: { members: list.map((m) => ({ userId: m.userId, role: m.role })) },
      });
      onChanged(r.members);
      setMsg('บันทึกสมาชิกแล้ว');
    } catch (e) {
      setMsg(e.message);
    }
  };

  const savePerms = async (userId, perms) => {
    setPermBusy(true);
    try {
      const r = await api(`/projects/${projectId}/members/${userId}/perms`, { method: 'PUT', body: { perms } });
      onChanged(r.members);
      setMsg(perms ? 'บันทึกสิทธิ์รายแท็บแล้ว' : 'คืนค่าเริ่มต้นตามบทบาทแล้ว');
    } catch (e) {
      setMsg(e.message);
    } finally {
      setPermBusy(false);
    }
  };

  // ---- แก้ไขสมาชิก: ชื่อ, อีเมล, รหัสผ่าน, สิทธิ์ระบบ (Superuser) + บทบาทในโครงการ ----
  const [accounts, setAccounts] = useState([]); // ข้อมูลบัญชีเต็ม (Superuser เท่านั้น)
  const [editUserId, setEditUserId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [editBusy, setEditBusy] = useState(false);

  useEffect(() => {
    if (!isSuper) return;
    api('/users')
      .then(setAccounts)
      .catch(() => {});
  }, [isSuper]);

  const startEdit = (m) => {
    setPermFor(null);
    const acc = accounts.find((a) => a.id === m.userId) || {};
    setEditForm({
      name: m.name || '',
      email: acc.email || '',
      password: '',
      role: acc.role || 'user', // สิทธิ์ระบบ
      projRole: m.role, // บทบาทในโครงการ
    });
    setEditUserId(m.userId);
  };

  const saveEdit = async (m) => {
    const f = editForm;
    if (isSuper) {
      if (!f.name.trim()) return alert('กรุณากรอกชื่อ');
      if (!f.email.trim()) return alert('กรุณากรอกอีเมล (ใช้สำหรับรีเซ็ตรหัสผ่าน)');
      if (f.password && f.password.length < 6) return alert('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
    }
    setEditBusy(true);
    try {
      if (isSuper) {
        const body = { name: f.name.trim(), email: f.email.trim(), role: f.role };
        if (f.password) body.password = f.password;
        await api(`/users/${m.userId}`, { method: 'PATCH', body });
        api('/users').then(setAccounts).catch(() => {});
        api('/users/directory').then(setDir).catch(() => {});
      }
      if (f.projRole !== m.role) {
        // บันทึกผ่าน save() แล้ว server ส่งรายชื่อสมาชิกล่าสุด (รวมชื่อใหม่) กลับมา
        await save(members.map((x) => (x.userId === m.userId ? { ...x, role: f.projRole } : x)));
      } else if (isSuper) {
        onChanged(members.map((x) => (x.userId === m.userId ? { ...x, name: f.name.trim() } : x)));
      }
      setMsg('บันทึกข้อมูลสมาชิกแล้ว');
      setEditUserId(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setEditBusy(false);
    }
  };

  const available = dir.filter((u) => !members.some((m) => m.userId === u.id));
  const permMember = members.find((m) => m.userId === permFor);

  const EMPTY_NU = { username: '', name: '', email: '', password: '', role: 'user' };
  const [nu, setNu] = useState(EMPTY_NU);
  const [nuBusy, setNuBusy] = useState(false);
  const createUser = async (e) => {
    e.preventDefault();
    setNuBusy(true);
    try {
      const r = await api(`/projects/${projectId}/users`, { method: 'POST', body: nu });
      onChanged(r.members);
      setNu(EMPTY_NU);
      setMsg(`สร้างผู้ใช้ ${nu.username} และเพิ่มเข้าโครงการแล้ว`);
      api('/users/directory').then(setDir).catch(() => {});
    } catch (err) {
      setMsg(err.message);
    } finally {
      setNuBusy(false);
    }
  };

  return (
    <div className="stack">
      <div className="card">
        <h3>สมาชิกโครงการ</h3>
        <p className="muted small">
          Admin: จัดการสมาชิกและแก้ไขข้อมูลโครงการ · User: บันทึกข้อมูลตามสิทธิ์ที่กำหนด · Monitor: ดูข้อมูลเป็นหลัก
          · สิทธิ์รายแท็บ (เพิ่ม/ดู/แก้ไข/ลบ) กำหนดโดย Superuser เท่านั้น
        </p>
        {msg && <div className="small">{msg}</div>}
        {dirErr && <div className="small bad-text">{dirErr}</div>}
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Username</th>
              <th>ชื่อ</th>
              <th>บทบาทในโครงการ</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {members.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  ยังไม่มีสมาชิก (Superuser เข้าถึงได้ทุกโครงการโดยไม่ต้องเพิ่ม)
                </td>
              </tr>
            )}
            {members.map((m) =>
              editUserId === m.userId ? (
                <tr key={m.userId}>
                  <td colSpan={4}>
                    <div className="form-grid" style={{ padding: '8px 0' }}>
                      <label>
                        Username
                        <input value={m.username} disabled />
                      </label>
                      <label>
                        ชื่อ-นามสกุล
                        <input
                          value={editForm.name}
                          disabled={!isSuper}
                          onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        />
                      </label>
                      <label>
                        อีเมล
                        <input
                          type="email"
                          value={editForm.email}
                          disabled={!isSuper}
                          onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                          placeholder="name@example.com"
                        />
                      </label>
                      <label>
                        รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)
                        <PasswordInput
                          value={editForm.password}
                          disabled={!isSuper}
                          autoComplete="new-password"
                          onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                        />
                      </label>
                      <label>
                        ประเภทผู้ใช้ (สิทธิ์ระบบ)
                        <select
                          value={editForm.role}
                          disabled={!isSuper}
                          onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                        >
                          <option value="user">ผู้ใช้งานทั่วไป</option>
                          <option value="admin">Admin (สร้าง/แก้ไข/ลบโครงการได้)</option>
                          <option value="superuser">Superuser (เข้าถึงทุกโครงการ)</option>
                        </select>
                      </label>
                      <label>
                        บทบาทในโครงการนี้
                        <select
                          value={editForm.projRole}
                          onChange={(e) => setEditForm({ ...editForm, projRole: e.target.value })}
                        >
                          <option value="admin">{ROLE_TEXT.admin}</option>
                          <option value="user">{ROLE_TEXT.user}</option>
                          <option value="monitor">{ROLE_TEXT.monitor}</option>
                        </select>
                      </label>
                      <div className="span-2 row gap">
                        <button className="primary small" disabled={editBusy} onClick={() => saveEdit(m)}>
                          บันทึก
                        </button>
                        <button className="small" onClick={() => setEditUserId(null)}>
                          ยกเลิก
                        </button>
                        {!isSuper && (
                          <span className="muted small">แก้ไขชื่อ/อีเมล/รหัสผ่าน/ประเภทผู้ใช้ได้เฉพาะ Superuser</span>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={m.userId}>
                  <td>{m.username}</td>
                  <td>{m.name}</td>
                  <td>{ROLE_TEXT[m.role] || m.role}</td>
                  <td>
                    <div className="row gap">
                      {canManage && (
                        <button className="small" onClick={() => startEdit(m)}>
                          แก้ไข
                        </button>
                      )}
                      {isSuper && m.role !== 'admin' && (
                        <button
                          className="small"
                          onClick={() => setPermFor(permFor === m.userId ? null : m.userId)}
                        >
                          {permFor === m.userId ? 'ปิดสิทธิ์' : 'ตั้งสิทธิ์รายแท็บ'}
                        </button>
                      )}
                      {canManage && (
                        <button
                          className="danger small"
                          onClick={() => save(members.filter((x) => x.userId !== m.userId))}
                        >
                          นำออก
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </div>

      {isSuper && permMember && permMember.role !== 'admin' && (
        <PermEditor
          key={permMember.userId}
          member={permMember}
          busy={permBusy}
          onSave={(perms) => savePerms(permMember.userId, perms)}
          onCancel={() => setPermFor(null)}
        />
      )}

      {canManage && (
        <form className="card form-grid" onSubmit={createUser}>
          <h3 className="span-2">สร้างผู้ใช้ใหม่ในโครงการนี้</h3>
          <label>
            Username (a-z 0-9 . _ -)
            <input required value={nu.username} onChange={(e) => setNu({ ...nu, username: e.target.value })} />
          </label>
          <label>
            ชื่อที่แสดง
            <input value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} />
          </label>
          <label>
            อีเมล (ใช้รีเซ็ตรหัสผ่าน)
            <input
              type="email"
              required
              value={nu.email}
              onChange={(e) => setNu({ ...nu, email: e.target.value })}
              placeholder="name@example.com"
            />
          </label>
          <label>
            รหัสผ่านเริ่มต้น (อย่างน้อย 6 ตัว)
            <PasswordInput
              value={nu.password}
              autoComplete="new-password"
              onChange={(e) => setNu({ ...nu, password: e.target.value })}
            />
          </label>
          <label>
            บทบาทในโครงการ
            <select value={nu.role} onChange={(e) => setNu({ ...nu, role: e.target.value })}>
              <option value="user">User</option>
              <option value="monitor">Monitor</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          <div className="span-2">
            <button className="primary" disabled={nuBusy}>
              + สร้างผู้ใช้และเพิ่มเข้าโครงการ
            </button>
          </div>
        </form>
      )}

      {canManage && (
        <div className="card members-add">
          <select value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">— เลือกผู้ใช้ —</option>
            {available.map((u) => (
              <option key={u.id} value={u.id}>
                {u.username} ({u.name})
              </option>
            ))}
          </select>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="user">User</option>
            <option value="monitor">Monitor</option>
            <option value="admin">Admin</option>
          </select>
          <button
            className="primary"
            disabled={!pick}
            onClick={() => {
              save([...members, { userId: pick, role }]);
              setPick('');
            }}
          >
            + เพิ่มเข้าโครงการ
          </button>
          {available.length === 0 && !dirErr && (
            <span className="muted small">ไม่มีผู้ใช้อื่นให้เพิ่ม (Superuser สร้างผู้ใช้ใหม่ได้ที่หน้า “ผู้ใช้”)</span>
          )}
        </div>
      )}
    </div>
  );
}
