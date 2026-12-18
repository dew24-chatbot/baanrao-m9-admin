import React, { useRef, useState } from 'react';
import { CheckCircle2, PenTool, Eraser, Megaphone, Clock } from 'lucide-react';
import { supabase } from '../supabaseClient';
import NotificationBell from './NotificationBell';

export default function ReceiverDashboard({ complaints = [], onRefreshAll }) {
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [receiverName, setReceiverName] = useState('');
  const [receiverRole, setReceiverRole] = useState('ผู้ใหญ่บ้าน หมู่ 9');
  const [isSaving, setIsSaving] = useState(false);

  // สำหรับฟอร์มประกาศข่าวสารในนามผู้ใหญ่บ้าน/ผู้ช่วย
  const [newsTitle, setNewsTitle] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [isPostingNews, setIsPostingNews] = useState(false);

  // สำหรับกระดานเซ็นชื่อดิจิทัล (Canvas)
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSigned, setHasSigned] = useState(false);

  const getCoordinates = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const startDrawing = (e) => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1c1917';
    setIsDrawing(true);
    setHasSigned(true);
  };

  const draw = (e) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSigned(false);
  };

  const handleAcknowledge = async (e) => {
    e.preventDefault();
    if (!selectedComplaint) return;
    if (!receiverName.trim()) {
      alert('กรุณากรอกชื่อผู้รับเรื่อง');
      return;
    }
    if (!hasSigned) {
      alert('กรุณาเซ็นชื่อยืนยันรับเรื่องในกรอบลายเซ็น');
      return;
    }

    setIsSaving(true);
    const signatureDataUrl = canvasRef.current.toDataURL('image/png');

    const { error } = await supabase
      .from('complaints')
      .update({
        receiver_name: receiverName.trim(),
        receiver_role: receiverRole,
        acknowledged_at: new Date().toISOString(),
        receiver_signature: signatureDataUrl,
        status: selectedComplaint.status === 'pending' ? 'in_progress' : selectedComplaint.status,
      })
      .eq('id', selectedComplaint.id);

    if (!error) {
      // ส่งแจ้งเตือนจุดสีแดงกลับไปฝั่งประชาชน
      await supabase.from('notifications').insert([
        {
          target_role: 'citizen',
          category: 'status_update',
          title: `ผู้รับเรื่องยืนยันแล้ว (#${selectedComplaint.ticket_code || selectedComplaint.id})`,
          message: `${receiverRole} (${receiverName.trim()}) ได้ลงชื่อรับเรื่อง "${selectedComplaint.title}" เรียบร้อยแล้ว`,
          ref_id: String(selectedComplaint.ticket_code || selectedComplaint.id),
        },
      ]);

      alert('ยืนยันรับเรื่องและบันทึกลายเซ็นเรียบร้อยแล้ว');
      setSelectedComplaint(null);
      setReceiverName('');
      clearSignature();
      if (onRefreshAll) await onRefreshAll();
    } else {
      alert('เกิดข้อผิดพลาด: ' + error.message);
    }
    setIsSaving(false);
  };

  const handlePostOfficialNews = async (e) => {
    e.preventDefault();
    if (!newsTitle.trim() || !newsContent.trim()) return;

    setIsPostingNews(true);
    const { error } = await supabase.from('community_posts').insert([
      {
        title: newsTitle.trim(),
        content: newsContent.trim(),
        author_name: `${receiverRole} ${receiverName.trim() || ''}`.trim(),
        category: 'ประกาศ',
        is_official: true,
      },
    ]);

    if (!error) {
      // แจ้งเตือนประชาชนว่ามีข่าวสารชุมชนใหม่
      await supabase.from('notifications').insert([
        {
          target_role: 'citizen',
          category: 'community_news',
          title: 'ประกาศจากผู้ใหญ่บ้าน/ผู้ช่วย หมู่ 9',
          message: newsTitle.trim(),
        },
      ]);
      alert('ประกาศข่าวสารชุมชนเรียบร้อยแล้ว');
      setNewsTitle('');
      setNewsContent('');
    } else {
      alert('โพสต์ไม่สำเร็จ: ' + error.message);
    }
    setIsPostingNews(false);
  };

  return (
    <div className="space-y-6">
      {/* ส่วนหัวหน้าผู้รับเรื่อง พร้อมกระดิ่งแจ้งเตือนจุดสีแดงเฉพาะเหตุแจ้งปัญหา */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-5">
        <div>
          <h2 className="text-lg font-bold text-stone-900">
            ระบบผู้รับเรื่อง (ผู้ใหญ่บ้าน / ผู้ช่วย)
          </h2>
          <p className="text-xs text-stone-500">
            หมู่ 9 ตำบลคลองห้า อำเภอคลองหลวง จังหวัดปทุมธานี
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-stone-600">แจ้งเตือนเหตุใหม่</span>
          <NotificationBell role="receiver" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* รายการเรื่องร้องเรียนที่รอรับเรื่อง */}
        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-stone-900">
            <Clock className="h-4 w-4" />
            รายการแจ้งปัญหา ({complaints.length})
          </h3>
          <div className="max-h-[460px] space-y-3 overflow-y-auto pr-1">
            {complaints.length === 0 ? (
              <p className="py-8 text-center text-sm text-stone-400">ยังไม่มีรายการแจ้งปัญหา</p>
            ) : (
              complaints.map((c) => {
                const isAck = Boolean(c.acknowledged_at);
                const active = selectedComplaint?.id === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedComplaint(c)}
                    className={`cursor-pointer rounded-xl border p-4 transition ${
                      active
                        ? 'border-stone-900 bg-stone-50'
                        : 'border-stone-200 bg-white hover:border-stone-400'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-stone-900">{c.title}</p>
                        <p className="mt-0.5 text-xs text-stone-500">
                          รหัส: {c.ticket_code || c.id} • {new Date(c.created_at).toLocaleString('th-TH')}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          isAck
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isAck ? 'รับเรื่องแล้ว' : 'รอลงชื่อรับเรื่อง'}
                      </span>
                    </div>
                    {isAck && (
                      <p className="mt-2 text-xs text-stone-600">
                        ผู้รับเรื่อง: {c.receiver_role} {c.receiver_name}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* ฟอร์มลงชื่อยืนยันรับเรื่อง */}
        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-stone-900">
            <PenTool className="h-4 w-4" />
            เซ็นชื่อ / ยืนยันรับเรื่อง
          </h3>

          {!selectedComplaint ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-stone-300 text-sm text-stone-400">
              กรุณาเลือกเรื่องร้องเรียนจากรายการทางซ้ายเพื่อลงชื่อรับเรื่อง
            </div>
          ) : (
            <form onSubmit={handleAcknowledge} className="space-y-4">
              <div className="rounded-xl bg-stone-50 p-3 text-sm">
                <p className="font-semibold text-stone-900">{selectedComplaint.title}</p>
                <p className="mt-1 text-xs text-stone-600">{selectedComplaint.description}</p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-700">
                    ตำแหน่ง
                  </label>
                  <select
                    value={receiverRole}
                    onChange={(e) => setReceiverRole(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="ผู้ใหญ่บ้าน หมู่ 9">ผู้ใหญ่บ้าน หมู่ 9</option>
                    <option value="ผู้ช่วยผู้ใหญ่บ้าน หมู่ 9">ผู้ช่วยผู้ใหญ่บ้าน หมู่ 9</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-700">
                    ชื่อ-นามสกุล ผู้รับเรื่อง
                  </label>
                  <input
                    type="text"
                    value={receiverName}
                    onChange={(e) => setReceiverName(e.target.value)}
                    placeholder="เช่น นายสมชาย ใจดี"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-stone-700">
                    ลายเซ็นยืนยันรับเรื่อง
                  </label>
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    ล้างลายเซ็น
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={460}
                  height={160}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                  className="w-full touch-none rounded-xl border border-stone-300 bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {isSaving ? 'กำลังบันทึก...' : 'ยืนยันรับเรื่องและบันทึกลายเซ็น'}
              </button>
            </form>
          )}
        </section>
      </div>

      {/* ฟอร์มประกาศข่าวสารชุมชนในนามผู้ใหญ่บ้าน/ผู้ช่วย */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-stone-900">
          <Megaphone className="h-4 w-4" />
          ประกาศข่าวสารชุมชน (แจ้งเตือนถึงประชาชนทันที)
        </h3>
        <form onSubmit={handlePostOfficialNews} className="space-y-3">
          <input
            type="text"
            value={newsTitle}
            onChange={(e) => setNewsTitle(e.target.value)}
            placeholder="หัวข้อประกาศ เช่น แจ้งปิดปรับปรุงระบบน้ำประปา หมู่ 9"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            required
          />
          <textarea
            rows={3}
            value={newsContent}
            onChange={(e) => setNewsContent(e.target.value)}
            placeholder="รายละเอียดประกาศ..."
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            required
          />
          <button
            type="submit"
            disabled={isPostingNews}
            className="rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
          >
            {isPostingNews ? 'กำลังส่งประกาศ...' : 'เผยแพร่ประกาศข่าวสาร'}
          </button>
        </form>
      </section>
    </div>
  );
}