// readOnly = ไม่ใช่ Superuser: ดูค่าได้ แต่แก้ไข/นำเข้า/ล้างข้อมูลไม่ได้
export default function Settings({ data, setData, onReset, readOnly = false }) {
  const p = data.project;
  const set = (key, value) => setData((d) => ({ ...d, project: { ...d.project, [key]: value } }));

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${p.name || 'project'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importJson = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const obj = JSON.parse(reader.result);
        if (!obj.project || !Array.isArray(obj.activities)) throw new Error('invalid');
        setData({ progress: {}, milestones: [], recoveries: [], ...obj });
      } catch {
        window.alert('ไฟล์ไม่ถูกต้อง');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const field = (key, label, type = 'text') => (
    <label>
      {label}
      <input
        type={type}
        disabled={readOnly}
        value={p[key] ?? ''}
        onChange={(e) => set(key, type === 'number' ? Number(e.target.value) : e.target.value)}
      />
    </label>
  );

  return (
    <div className="stack">
      <div className="card">
        <h3>ข้อมูลโครงการ</h3>
        {readOnly && <p className="muted small">อ่านอย่างเดียว — เฉพาะ Superuser เท่านั้นที่แก้ไขหน้านี้ได้</p>}
        <div className="form-grid">
          {field('name', 'ชื่อโครงการ')}
          {field('fiscalYear', 'ปีงบประมาณ (พ.ศ.)')}
          {field('client', 'เจ้าของโครงการ / ลูกค้า')}
          {field('consultant', 'ที่ปรึกษา')}
          {field('manager', 'ผู้จัดการโครงการ')}
          {field('start', 'วันเริ่มโครงการ (แผน 8 เดือน)', 'date')}
          {field('statusDate', 'วันที่รายงาน (as-of date)', 'date')}
        </div>
      </div>

      <div className="card">
        <h3>เกณฑ์การควบคุม</h3>
        <div className="form-grid">
          {field('thresholdPct', 'เกณฑ์ส่วนต่างแผน−จริง (จุดร้อยละ) ให้จัดทำแผนฟื้นฟู', 'number')}
          {field('delayTolerance', 'ล่าช้าไม่เกิน (วัน) = สถานะ “ล่าช้า” มิฉะนั้น “วิกฤต”', 'number')}
          {field('recoveryDays', 'กำหนดเสนอแผนฟื้นฟูต่อคณะกรรมการ (วัน)', 'number')}
        </div>
      </div>

      <div className="card">
        <h3>ข้อมูล / การสำรองข้อมูล</h3>
        <p className="muted small">ข้อมูลถูกบันทึกอัตโนมัติในเบราว์เซอร์ (localStorage) สามารถส่งออกเป็นไฟล์ JSON เพื่อนำไปใช้ที่อื่นได้</p>
        <div className="row gap">
          <button className="primary" onClick={exportJson}>
            ส่งออก JSON
          </button>
          {!readOnly && (
            <>
              <label className="file-btn">
                นำเข้า JSON
                <input type="file" accept="application/json" onChange={importJson} hidden />
              </label>
              <button
                className="danger"
                onClick={() => {
                  if (window.confirm('ล้างกิจกรรม ความก้าวหน้า และแผนฟื้นฟูทั้งหมดของโครงการนี้? (ไม่ลบโครงการ)')) onReset();
                }}
              >
                ล้างข้อมูลโครงการ
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
