import { useEffect, useState } from 'react';
import { api } from '../api.js';
import PasswordInput from '../components/PasswordInput.jsx';

// Step 1: enter email -> OTP is sent. Step 2: enter OTP + new password.
export default function ForgotPassword({ onBack }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendOtp = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await api('/password/forgot', { method: 'POST', body: { email } });
      setMsg(r.message);
      setStep('reset');
      setCooldown(60);
    } catch (ex) {
      setErr(ex.message);
      if (ex.message.includes('รอ')) setCooldown(60); // server cooldown (429)
    } finally {
      setBusy(false);
    }
  };

  const reset = async (e) => {
    e.preventDefault();
    if (pw !== pw2) return setErr('รหัสผ่านใหม่ไม่ตรงกัน');
    setBusy(true);
    setErr('');
    try {
      await api('/password/reset', { method: 'POST', body: { email, code, newPassword: pw } });
      setStep('done');
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  if (step === 'done') {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <h2>ตั้งรหัสผ่านใหม่แล้ว</h2>
          <div className="alert">คุณสามารถเข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที</div>
          <button className="primary" onClick={onBack}>
            กลับไปหน้าเข้าสู่ระบบ
          </button>
        </div>
      </div>
    );
  }

  if (step === 'email') {
    return (
      <div className="login-wrap">
        <form className="login-card" onSubmit={sendOtp}>
          <h2>ลืมรหัสผ่าน</h2>
          <div className="muted small">กรอกอีเมลที่ผูกกับบัญชี เราจะส่งรหัส OTP 6 หลักไปให้</div>
          <label>
            อีเมล
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus autoComplete="email" />
          </label>
          {err && <div className="alert bad">{err}</div>}
          <button className="primary" disabled={busy || !email}>
            {busy ? 'กำลังส่ง...' : 'ส่งรหัส OTP'}
          </button>
          <button type="button" className="link" onClick={onBack}>
            ← กลับไปเข้าสู่ระบบ
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={reset}>
        <h2>ตั้งรหัสผ่านใหม่</h2>
        {msg && <div className="muted small">{msg}</div>}
        <label>
          รหัส OTP (6 หลัก)
          <input
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            autoFocus
            autoComplete="one-time-code"
          />
        </label>
        <label>
          รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)
          <PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        </label>
        <label>
          ยืนยันรหัสผ่านใหม่
          <PasswordInput value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
        </label>
        {err && <div className="alert bad">{err}</div>}
        <button className="primary" disabled={busy || code.length !== 6 || pw.length < 6 || !pw2}>
          {busy ? 'กำลังบันทึก...' : 'ยืนยันและตั้งรหัสผ่านใหม่'}
        </button>
        <button type="button" className="link" disabled={cooldown > 0 || busy} onClick={sendOtp}>
          {cooldown > 0 ? `ส่งรหัสอีกครั้งได้ใน ${cooldown} วินาที` : 'ยังไม่ได้รับรหัส? ส่งอีกครั้ง'}
        </button>
        <button type="button" className="link" onClick={onBack}>
          ← กลับไปเข้าสู่ระบบ
        </button>
      </form>
    </div>
  );
}
