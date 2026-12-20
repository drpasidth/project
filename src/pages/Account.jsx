import { useState } from 'react';
import { api } from '../api.js';
import PasswordInput from '../components/PasswordInput.jsx';

export default function Account() {
  const [oldPassword, setOld] = useState('');
  const [newPassword, setNew] = useState('');
  const [msg, setMsg] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api('/me/password', { method: 'POST', body: { oldPassword, newPassword } });
      setMsg('เปลี่ยนรหัสผ่านแล้ว');
      setOld('');
      setNew('');
    } catch (err) {
      setMsg(err.message);
    }
  };

  return (
    <form className="card narrow stack" onSubmit={submit}>
      <h3>เปลี่ยนรหัสผ่าน</h3>
      <label>
        รหัสผ่านเดิม
        <PasswordInput value={oldPassword} onChange={(e) => setOld(e.target.value)} autoComplete="current-password" />
      </label>
      <label>
        รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)
        <PasswordInput value={newPassword} onChange={(e) => setNew(e.target.value)} autoComplete="new-password" />
      </label>
      <div>
        <button className="primary" disabled={!oldPassword || !newPassword}>
          บันทึก
        </button>
      </div>
      {msg && <div className="small">{msg}</div>}
    </form>
  );
}
