import { useState } from 'react';
import { api, setToken } from '../api.js';
import PasswordInput from '../components/PasswordInput.jsx';
import ForgotPassword from './ForgotPassword.jsx';

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await api('/login', { method: 'POST', body: { username, password } });
      setToken(r.token);
      onLogin(r.user);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  if (forgot) return <ForgotPassword onBack={() => setForgot(false)} />;

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <h2>Project Management</h2>
        <div className="muted small">เข้าสู่ระบบเพื่อจัดการโครงการ</div>
        <label>
          ชื่อผู้ใช้
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" />
        </label>
        <label>
          รหัสผ่าน
          <PasswordInput
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {err && <div className="alert bad">{err}</div>}
        <button className="primary" disabled={busy || !username || !password}>
          {busy ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
        </button>
        <button type="button" className="link" onClick={() => setForgot(true)}>
          ลืมรหัสผ่าน?
        </button>
      </form>
    </div>
  );
}
