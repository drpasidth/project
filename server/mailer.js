// Sends OTP emails via SMTP (nodemailer). Configure with env vars:
//   SMTP_HOST, SMTP_PORT (default 587), SMTP_SECURE=1 (for port 465), SMTP_USER, SMTP_PASS, SMTP_FROM
// If SMTP_HOST is not set, the OTP is printed to the server console instead (development only).
import nodemailer from 'nodemailer';

const transporter = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === '1' || Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } : undefined,
    })
  : null;

export async function sendOtpMail(to, code, name) {
  const text =
    `สวัสดี ${name || ''}\n\n` +
    `รหัส OTP สำหรับรีเซ็ตรหัสผ่านของคุณคือ: ${code}\n` +
    `รหัสนี้ใช้ได้ 10 นาที หากคุณไม่ได้ขอรีเซ็ตรหัสผ่าน กรุณาเพิกเฉยต่ออีเมลนี้\n`;
  if (!transporter) {
    console.log(`[mail] SMTP not configured — OTP for ${to}: ${code} (ใช้ได้ 10 นาที)`);
    return;
  }
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: 'รหัส OTP สำหรับรีเซ็ตรหัสผ่าน',
    text,
  });
}
