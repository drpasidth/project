import { useEffect, useState } from 'react';
import { api } from '../api.js';
import PasswordInput from '../components/PasswordInput.jsx';

const EMPTY = { username: '', name: '', email: '', password: '', role: 'user' };
const ROLE_LABEL = { user: 'ผู้ใช้งานทั่วไป', admin: 'Admin', superuser: 'Superuser' };

export default function Users() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [msg, setMsg] = useState('');

  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [editBusy, setEditBusy] = useState(false);

  const [resetId, setResetId] = useState(null);
  const [resetPwValue, setResetPwValue] = useState('');

  const load = () =>
    api('/users')
      .then(setList)
      .catch((e) => setMsg(e.message));
  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api('/users', { method: 'POST', body: form });
      setForm(EMPTY);
      setMsg('สร้างผู้ใช้แล้ว');
      load();
    } catch (err) {
      setMsg(err.message);
    }
  };

  // returns true on success
  const patch = async (u, body) => {
    try {
      await api(`/users/${u.id}`, { method: 'PATCH', body });
      setMsg('บันทึกแล้ว');
      load();
      return true;
    } catch (err) {
      alert(err.message);
      return false;
    }
  };

  const startEdit = (u) => {
    setResetId(null);
    setEditId(u.id);
    setEditForm({ username: u.username, name: u.name, email: u.email || '', role: u.role });
  };
  const saveEdit = async (u) => {
    if (!editForm.email.trim()) return alert('กรุณากรอกอีเมล (ใช้สำหรับรีเซ็ตรหัสผ่าน)');
    setEditBusy(true);
    const ok = await patch(u, editForm);
    setEditBusy(false);
    if (ok) setEditId(null);
  };

  const resetPw = (u) => {
    setEditId(null);
    setResetId(resetId === u.id ? null : u.id);
    setResetPwValue('');
  };
  const submitReset = async (u) => {
    if (!resetPwValue) return;
    if (await patch(u, { password: resetPwValue })) {
      setResetId(null);
      setResetPwValue('');
    }
  };
  const remove = async (u) => {
    if (!window.confirm(`ลบผู้ใช้ ${u.username}? (จะถูกถอดออกจากทุกโครงการ)`)) return;
    try {
      await api(`/users/${u.id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="stack">
      <form className="card form-grid" onSubmit={create}>
        <div className="span-2">
          <h3>สร้างผู้ใช้ใหม่</h3>
          <p className="muted small">
            อีเมลจำเป็นสำหรับการรีเซ็ตรหัสผ่านด้วย OTP · หลังสร้างแล้ว ให้ Admin ของแต่ละโครงการเพิ่มผู้ใช้นี้เข้าโครงการที่ต้องการ
          </p>
        </div>
        <label>
          Username
          <input
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            placeholder="a-z 0-9 . _ -"
          />
        </label>
        <label>
          ชื่อ-นามสกุล
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label>
          อีเมล
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="name@example.com"
          />
        </label>
        <label>
          รหัสผ่านเริ่มต้น
          <PasswordInput value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
        </label>
        <label>
          สิทธิ์ระบบ
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="user">ผู้ใช้งานทั่วไป</option>
            <option value="admin">Admin (สร้าง/แก้ไข/ลบโครงการได้)</option>
            <option value="superuser">Superuser (เข้าถึงทุกโครงการ)</option>
          </select>
        </label>
        <div className="span-2">
          <button className="primary">+ สร้างผู้ใช้</button>
          {msg && <span className="small muted" style={{ marginLeft: 10 }}>{msg}</span>}
        </div>
      </form>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Username</th>
              <th>ชื่อ</th>
              <th>อีเมล</th>
              <th>สิทธิ์ระบบ</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) =>
              editId === u.id && editForm ? (
                <tr key={u.id}>
                  <td>
                    <input value={editForm.username} onChange={(e) => setEditForm({ ...editForm, username: e.target.value })} />
                  </td>
                  <td>
                    <input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                  </td>
                  <td>
                    <input
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      placeholder="name@example.com"
                    />
                  </td>
                  <td>
                    <select value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}>
                      <option value="user">ผู้ใช้งานทั่วไป</option>
                      <option value="admin">Admin</option>
                      <option value="superuser">Superuser</option>
                    </select>
                  </td>
                  <td>
                    <div className="row gap">
                      <button className="primary small" disabled={editBusy} onClick={() => saveEdit(u)}>
                        บันทึก
                      </button>
                      <button className="small" onClick={() => setEditId(null)}>
                        ยกเลิก
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={u.id}>
                  <td>{u.username}</td>
                  <td>{u.name}</td>
                  <td>
                    {u.email || <span className="bad-text small">ยังไม่มีอีเมล (รีเซ็ตรหัสผ่านไม่ได้)</span>}
                  </td>
                  <td>{ROLE_LABEL[u.role] || u.role}</td>
                  <td>
                    <div className="row gap">
                      <button className="small" onClick={() => startEdit(u)}>
                        แก้ไข
                      </button>
                      <button className="small" onClick={() => resetPw(u)}>
                        ตั้งรหัสผ่านใหม่
                      </button>
                      <button className="danger small" onClick={() => remove(u)}>
                        ลบ
                      </button>
                    </div>
                    {resetId === u.id && (
                      <div className="row gap" style={{ marginTop: 6 }}>
                        <PasswordInput
                          value={resetPwValue}
                          onChange={(e) => setResetPwValue(e.target.value)}
                          placeholder="รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)"
                          autoComplete="new-password"
                          autoFocus
                        />
                        <button className="primary small" disabled={resetPwValue.length < 6} onClick={() => submitReset(u)}>
                          บันทึก
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
