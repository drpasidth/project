import { useRef, useState } from 'react';
import { uid } from './ui.jsx';

// รายละเอียดของกิจกรรม (เก็บใน activity.detail = { text, images: [{id, src, caption}] })
// - ใส่ข้อความ และแนบรูปภาพได้หลายรูป (ย่อขนาดในเบราว์เซอร์ก่อนเก็บ)
// - กด "พิมพ์ / บันทึกเป็น PDF" เพื่อพิมพ์ออกมาเป็นเอกสาร

const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
function thDate(iso) {
  if (!iso) return '-';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${TH_MONTHS[m - 1] || ''} ${y + 543}`;
}

// ย่อรูปให้ด้านยาวไม่เกิน maxSide และบีบอัดเป็น JPEG เพื่อให้ข้อมูลโครงการไม่ใหญ่เกินไป
function compressImage(file, maxSide = 1200, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`อ่านไฟล์รูปไม่ได้: ${file.name}`));
    };
    img.src = url;
  });
}

const overlayStyle = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(15,23,42,0.45)',
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'center',
  padding: '40px 16px',
  zIndex: 1000,
  overflowY: 'auto',
};
const panelStyle = {
  background: '#fff',
  borderRadius: 10,
  width: 'min(860px, 100%)',
  padding: 20,
  boxShadow: '0 10px 30px rgba(0,0,0,0.25)',
};

export default function ActivityDetail({ activity, project, onSave, onClose }) {
  const [draft, setDraft] = useState(() => ({
    text: activity.detail?.text || '',
    images: activity.detail?.images || [],
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef(null);

  const setImages = (fn) => setDraft((d) => ({ ...d, images: fn(d.images) }));

  const addFiles = async (e) => {
    const files = [...(e.target.files || [])].filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    setErr('');
    try {
      const added = [];
      for (const f of files) added.push({ id: uid(), src: await compressImage(f), caption: '' });
      setImages((imgs) => [...imgs, ...added]);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const moveImg = (i, dir) =>
    setImages((imgs) => {
      const j = i + dir;
      if (j < 0 || j >= imgs.length) return imgs;
      const c = [...imgs];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
  const removeImg = (id) => setImages((imgs) => imgs.filter((x) => x.id !== id));
  const setCaption = (id, caption) =>
    setImages((imgs) => imgs.map((x) => (x.id === id ? { ...x, caption } : x)));

  const save = () => {
    onSave({ text: draft.text, images: draft.images });
    onClose();
  };

  const projectName = project?.name || '';

  return (
    <>
      <PrintSheet activity={activity} draft={draft} projectName={projectName} />
      <div style={overlayStyle} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div style={panelStyle} role="dialog" aria-modal="true">
          <div className="row between" style={{ marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>รายละเอียดกิจกรรม: {activity.name}</h3>
            <button type="button" className="small" onClick={onClose}>
              ปิด ✕
            </button>
          </div>

          <div className="muted small" style={{ marginBottom: 12 }}>
            Phase: {activity.phase || '-'} · ผู้รับผิดชอบ: {activity.owner || '-'} · ระยะเวลา: {thDate(activity.start)} ถึง{' '}
            {thDate(activity.end)} · น้ำหนัก: {activity.weight ?? 0}%
          </div>

          <div className="stack">
            <label className="form-grid" style={{ display: 'block' }}>
              <span style={{ display: 'block', marginBottom: 4 }}>รายละเอียดกิจกรรม</span>
              <textarea
                rows={8}
                style={{ width: '100%' }}
                value={draft.text}
                placeholder="พิมพ์รายละเอียดของกิจกรรม..."
                onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
              />
            </label>

            <div>
              <div className="row between" style={{ marginBottom: 6 }}>
                <strong>รูปภาพประกอบ ({draft.images.length})</strong>
                <div className="row gap">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={addFiles}
                  />
                  <button type="button" className="small" disabled={busy} onClick={() => fileRef.current?.click()}>
                    {busy ? 'กำลังประมวลผลรูป...' : '+ เพิ่มรูปภาพ'}
                  </button>
                </div>
              </div>
              {draft.images.length === 0 && <div className="muted small">ยังไม่มีรูปภาพ</div>}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                {draft.images.map((img, i) => (
                  <div key={img.id} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 6 }}>
                    <img
                      src={img.src}
                      alt={img.caption || `รูปที่ ${i + 1}`}
                      style={{ width: '100%', height: 140, objectFit: 'contain', background: '#f8fafc', borderRadius: 4 }}
                    />
                    <input
                      style={{ marginTop: 6 }}
                      placeholder={`คำอธิบายรูปที่ ${i + 1}`}
                      value={img.caption}
                      onChange={(e) => setCaption(img.id, e.target.value)}
                    />
                    <div className="row gap" style={{ marginTop: 6, justifyContent: 'space-between' }}>
                      <div className="row gap">
                        <button type="button" className="small" disabled={i === 0} onClick={() => moveImg(i, -1)}>
                          ↑
                        </button>
                        <button
                          type="button"
                          className="small"
                          disabled={i === draft.images.length - 1}
                          onClick={() => moveImg(i, 1)}
                        >
                          ↓
                        </button>
                      </div>
                      <button type="button" className="danger small" onClick={() => removeImg(img.id)}>
                        ลบรูป
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {err && <div className="alert bad">{err}</div>}

            <div className="row gap">
              <button type="button" className="primary" disabled={busy} onClick={save}>
                บันทึก
              </button>
              <button type="button" onClick={onClose}>
                ยกเลิก
              </button>
              <button type="button" onClick={() => window.print()}>
                พิมพ์ / บันทึกเป็น PDF
              </button>
            </div>
            <div className="muted small">
              ในหน้าต่างพิมพ์ ให้เลือกปลายทาง "Save as PDF" หรือ "Microsoft Print to PDF"
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// แบบพิมพ์ (ซ่อนบนหน้าจอ แสดงเฉพาะตอนพิมพ์) — ใช้ข้อมูลล่าสุดในฟอร์ม (รวมที่ยังไม่บันทึก)
function PrintSheet({ activity, draft, projectName }) {
  const images = draft.images || [];
  return (
    <div className="act-print">
      <style>{`
        @font-face { font-family: 'TH Sarabun PSK'; font-weight: 400; src: local('TH Sarabun PSK'), local('THSarabunPSK'), url('/fonts/THSarabun.ttf') format('truetype'); }
        @font-face { font-family: 'TH Sarabun PSK'; font-weight: 700; src: local('TH Sarabun PSK Bold'), url('/fonts/THSarabun%20Bold.ttf') format('truetype'); }
        .act-print { display: none; }
        @media print {
          body * { visibility: hidden; }
          .act-print, .act-print * { visibility: visible; }
          .act-print {
            display: block; position: absolute; left: 0; top: 0; width: 100%; padding: 0; color: #000; background: #fff;
            font-family: 'TH Sarabun PSK', 'Sarabun', 'Tahoma', sans-serif; font-size: 16pt; line-height: 1.5;
          }
          @page { size: A4; margin: 15mm; }
        }
      `}</style>
      <div style={{ textAlign: 'center', marginBottom: 10 }}>
        <div style={{ fontWeight: 700, fontSize: '18pt' }}>รายละเอียดกิจกรรม</div>
        <div>{projectName}</div>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 10 }}>
        <tbody>
          <tr>
            <td style={{ width: '20%', fontWeight: 700, verticalAlign: 'top' }}>ชื่อกิจกรรม</td>
            <td colSpan={3}>{activity.name}</td>
          </tr>
          <tr>
            <td style={{ fontWeight: 700 }}>Phase</td>
            <td style={{ width: '30%' }}>{activity.phase || '-'}</td>
            <td style={{ width: '20%', fontWeight: 700 }}>ผู้รับผิดชอบ</td>
            <td>{activity.owner || '-'}</td>
          </tr>
          <tr>
            <td style={{ fontWeight: 700 }}>ระยะเวลา</td>
            <td>
              {thDate(activity.start)} – {thDate(activity.end)}
            </td>
            <td style={{ fontWeight: 700 }}>น้ำหนัก</td>
            <td>{activity.weight ?? 0}%</td>
          </tr>
        </tbody>
      </table>

      <div style={{ fontWeight: 700, marginBottom: 4 }}>รายละเอียด</div>
      <div style={{ whiteSpace: 'pre-wrap', minHeight: 24, marginBottom: 12 }}>{draft.text || '-'}</div>

      {images.length > 0 && (
        <>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>รูปภาพประกอบ</div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {Array.from({ length: Math.ceil(images.length / 2) }, (_, r) => (
                <tr key={r} style={{ pageBreakInside: 'avoid' }}>
                  {[0, 1].map((c) => {
                    const img = images[r * 2 + c];
                    return (
                      <td key={c} style={{ width: '50%', verticalAlign: 'top', padding: 6, textAlign: 'center' }}>
                        {img && (
                          <>
                            <img src={img.src} alt="" style={{ maxWidth: '100%', maxHeight: '90mm', objectFit: 'contain' }} />
                            <div>{img.caption || `รูปที่ ${r * 2 + c + 1}`}</div>
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
