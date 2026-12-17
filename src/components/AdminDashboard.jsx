import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Download,
  Trash2,
  FolderCog,
  Lock,
  LogOut,
  Plus,
  Pencil,
  Check,
  X,
  Printer,
} from 'lucide-react';
import { supabase, uploadComplaintImage } from '../supabaseClient';
import { ADMIN_PASSCODE, STATUS_META } from '../constants/complaintMeta';

export default function AdminDashboard({ complaints, categories, onRefreshAll }) {
  const [isAdminAuth, setIsAdminAuth] = useState(
    () => sessionStorage.getItem('baanrao_admin_authed') === 'true'
  );
  const [authMode, setAuthMode] = useState('passcode'); // 'passcode' | 'email'
  const [passcodeInput, setPasscodeInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [adminSubTab, setAdminSubTab] = useState('complaints'); // 'complaints' | 'categories'
  const [adminSearch, setAdminSearch] = useState('');
  const [adminStatusFilter, setAdminStatusFilter] = useState('all');

  const [editingId, setEditingId] = useState(null);
  const [editStatus, setEditStatus] = useState('pending');
  const [editNotes, setEditNotes] = useState('');
  const [editImage, setEditImage] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCatId, setEditingCatId] = useState(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [catBusy, setCatBusy] = useState(false);

  async function handleAdminLogin(e) {
    e.preventDefault();
    setAuthError('');

    if (authMode === 'passcode') {
      if (passcodeInput === ADMIN_PASSCODE) {
        sessionStorage.setItem('baanrao_admin_authed', 'true');
        setIsAdminAuth(true);
        setPasscodeInput('');
      } else {
        setAuthError('รหัสผ่านผู้ดูแลระบบไม่ถูกต้อง');
      }
      return;
    }

    setAuthLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: emailInput.trim(),
        password: passwordInput,
      });
      if (error) throw error;
      sessionStorage.setItem('baanrao_admin_authed', 'true');
      setIsAdminAuth(true);
      setEmailInput('');
      setPasswordInput('');
    } catch (err) {
      setAuthError(err.message || 'เข้าสู่ระบบ Supabase Auth ไม่สำเร็จ');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleAdminLogout() {
    await supabase.auth.signOut().catch(() => {});
    sessionStorage.removeItem('baanrao_admin_authed');
    setIsAdminAuth(false);
    setEditingId(null);
  }

  function startEditComplaint(item) {
    setEditingId(item.id);
    setEditStatus(item.status);
    setEditNotes(item.progress_notes || '');
    setEditImage(null);
  }

  async function handleSaveAdminUpdate(item) {
    if (!isAdminAuth) return;
    setSavingEdit(true);
    try {
      let progressUrl = item.progress_image || null;
      if (editImage) {
        progressUrl = await uploadComplaintImage(editImage, 'progress');
      }

      const { error } = await supabase
        .from('complaints')
        .update({
          status: editStatus,
          progress_notes: editNotes.trim() || null,
          progress_image: progressUrl,
        })
        .eq('id', item.id);

      if (error) throw error;

      setEditingId(null);
      setEditImage(null);
      await onRefreshAll();
      alert('อัปเดตสถานะเรียบร้อยแล้ว');
    } catch (err) {
      alert(err.message || 'อัปเดตไม่สำเร็จ');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteComplaint(id) {
    if (!isAdminAuth) return;
    const ok = window.confirm('ยืนยันการลบรายการร้องเรียนนี้?');
    if (!ok) return;

    const { error } = await supabase.from('complaints').delete().eq('id', id);
    if (error) {
      alert(`ลบไม่สำเร็จ: ${error.message}`);
      return;
    }
    await onRefreshAll();
  }

  async function handleAddCategory(e) {
    e.preventDefault();
    if (!isAdminAuth) return;
    const name = newCategoryName.trim();
    if (!name) return;

    setCatBusy(true);
    try {
      const { error } = await supabase.from('categories').insert([{ category_name: name }]);
      if (error) throw error;
      setNewCategoryName('');
      await onRefreshAll();
    } catch (err) {
      alert(`เพิ่มหมวดหมู่ไม่สำเร็จ: ${err.message}`);
    } finally {
      setCatBusy(false);
    }
  }

  async function handleUpdateCategory(id) {
    if (!isAdminAuth) return;
    const name = editingCatName.trim();
    if (!name) return;

    setCatBusy(true);
    try {
      const { error } = await supabase
        .from('categories')
        .update({ category_name: name })
        .eq('id', id);
      if (error) throw error;
      setEditingCatId(null);
      setEditingCatName('');
      await onRefreshAll();
    } catch (err) {
      alert(`แก้ไขหมวดหมู่ไม่สำเร็จ: ${err.message}`);
    } finally {
      setCatBusy(false);
    }
  }

  async function handleDeleteCategory(id) {
    if (!isAdminAuth) return;
    const ok = window.confirm(
      'ลบหมวดหมู่นี้หรือไม่? (เรื่องร้องเรียนเดิมจะคงอยู่และตั้งหมวดหมู่เป็นว่าง)'
    );
    if (!ok) return;

    setCatBusy(true);
    try {
      const { error } = await supabase.from('categories').delete().eq('id', id);
      if (error) throw error;
      await onRefreshAll();
    } catch (err) {
      alert(`ลบหมวดหมู่ไม่สำเร็จ: ${err.message}`);
    } finally {
      setCatBusy(false);
    }
  }

  const categoryChartData = useMemo(() => {
    const map = new Map();
    categories.forEach((c) => map.set(c.category_name, 0));
    complaints.forEach((item) => {
      const key = item.categories?.category_name || item.custom_category || 'อื่นๆ';
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [categories, complaints]);

  const filteredComplaints = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return complaints.filter((item) => {
      const matchesStatus = adminStatusFilter === 'all' || item.status === adminStatusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      const catName = (item.categories?.category_name || item.custom_category || '').toLowerCase();
      return (
        String(item.ticket_code || '').toLowerCase().includes(q) ||
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.location_name || '').toLowerCase().includes(q) ||
        String(item.reporter_name || '').toLowerCase().includes(q) ||
        catName.includes(q)
      );
    });
  }, [complaints, adminSearch, adminStatusFilter]);

  function handleExportExcel() {
    const rows = filteredComplaints.map((item) => ({
      รหัสเรื่อง: item.ticket_code,
      หมวดหมู่: item.categories?.category_name || item.custom_category || '-',
      หัวข้อ: item.title,
      รายละเอียด: item.description,
      สถานที่: item.location_name || '-',
      คลอง: item.klong || '-',
      ตำบล: item.tambon || '-',
      อำเภอ: item.amphoe || '-',
      จังหวัด: item.province || '-',
      ละติจูด: item.latitude ?? '-',
      ลองจิจูด: item.longitude ?? '-',
      ผู้แจ้ง: item.reporter_name || '-',
      เบอร์โทร: item.reporter_phone || '-',
      สถานะ: STATUS_META[item.status]?.label || item.status,
      หมายเหตุความคืบหน้า: item.progress_notes || '-',
      วันที่แจ้ง: item.created_at ? new Date(item.created_at).toLocaleString('th-TH') : '-',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Complaints');
    XLSX.writeFile(wb, 'complaints_report.xlsx');
  }

  if (!isAdminAuth) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-neutral-200 bg-white p-6">
        <div className="mb-4 flex items-center gap-2 text-neutral-900">
          <Lock className="h-5 w-5" />
          <h2 className="text-lg font-bold">เข้าสู่ระบบผู้ดูแลระบบ</h2>
        </div>

        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setAuthMode('passcode');
              setAuthError('');
            }}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
              authMode === 'passcode'
                ? 'bg-neutral-900 text-white'
                : 'bg-neutral-100 text-neutral-700'
            }`}
          >
            รหัสผ่านด่วน
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('email');
              setAuthError('');
            }}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
              authMode === 'email'
                ? 'bg-neutral-900 text-white'
                : 'bg-neutral-100 text-neutral-700'
            }`}
          >
            Supabase Auth
          </button>
        </div>

        <form onSubmit={handleAdminLogin} className="space-y-3">
          {authMode === 'passcode' ? (
            <input
              type="password"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="กรอกรหัสผ่านผู้ดูแลระบบ"
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            />
          ) : (
            <>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="อีเมลแอดมินใน Supabase Auth"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="รหัสผ่าน"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </>
          )}

          {authError && <p className="text-xs font-medium text-neutral-800">{authError}</p>}

          <button
            type="submit"
            disabled={authLoading}
            className="w-full rounded-xl bg-neutral-900 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {authLoading ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* กราฟสรุปตามหมวดหมู่ */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-3 text-base font-bold text-neutral-900">สถิติจำนวนเรื่องแยกตามหมวดหมู่</h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" name="จำนวนเรื่อง" fill="#171717" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* แถบเมนูย่อยและปุ่มส่งออก / พิมพ์ / ออกจากระบบ */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-4">
        <div className="flex gap-2">
          <button
            onClick={() => setAdminSubTab('complaints')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              adminSubTab === 'complaints'
                ? 'bg-neutral-900 text-white'
                : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
            }`}
          >
            รายการเรื่องร้องเรียน ({complaints.length})
          </button>
          <button
            onClick={() => setAdminSubTab('categories')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              adminSubTab === 'categories'
                ? 'bg-neutral-900 text-white'
                : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
            }`}
          >
            <FolderCog className="h-4 w-4" />
            จัดการหมวดหมู่ ({categories.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {adminSubTab === 'complaints' && (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-100"
              >
                <Printer className="h-4 w-4" />
                พิมพ์ / PDF
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="flex items-center gap-1.5 rounded-lg border border-neutral-900 bg-neutral-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800"
              >
                <Download className="h-4 w-4" />
                ส่งออก Excel (.xlsx)
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleAdminLogout}
            className="flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
          >
            <LogOut className="h-4 w-4" />
            ออกจากระบบ
          </button>
        </div>
      </div>

      {adminSubTab === 'complaints' && (
        <>
          <div className="flex flex-wrap gap-3 rounded-2xl border border-neutral-200 bg-white p-4">
            <input
              type="text"
              value={adminSearch}
              onChange={(e) => setAdminSearch(e.target.value)}
              placeholder="ค้นหารหัสตั๋ว, หัวข้อ, สถานที่, ผู้แจ้ง..."
              className="min-w-[220px] flex-1 rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            />
            <select
              value={adminStatusFilter}
              onChange={(e) => setAdminStatusFilter(e.target.value)}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            >
              <option value="all">ทุกสถานะ</option>
              <option value="pending">รอดำเนินการ</option>
              <option value="in_progress">กำลังแก้ไข</option>
              <option value="resolved">เสร็จสิ้น</option>
              <option value="rejected">ปฏิเสธ</option>
            </select>
          </div>

          <div className="space-y-3">
            {filteredComplaints.length === 0 && (
              <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
                ไม่พบรายการที่ตรงกับเงื่อนไข
              </div>
            )}

            {filteredComplaints.map((item) => {
              const isEditing = editingId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-neutral-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-neutral-300 bg-neutral-100 px-2 py-0.5 font-mono text-xs font-bold">
                          #{item.ticket_code}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            STATUS_META[item.status]?.badge || 'bg-neutral-100'
                          }`}
                        >
                          {STATUS_META[item.status]?.label || item.status}
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-bold text-neutral-900">{item.title}</h3>
                      <p className="text-sm text-neutral-600">{item.description}</p>
                      <p className="mt-1 text-xs text-neutral-500">
                        หมวดหมู่:{' '}
                        {item.categories?.category_name || item.custom_category || '-'} |
                        สถานที่: {item.location_name || '-'} | ผู้แจ้ง:{' '}
                        {item.reporter_name || '-'} ({item.reporter_phone || '-'})
                      </p>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => (isEditing ? setEditingId(null) : startEditComplaint(item))}
                        className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100"
                      >
                        {isEditing ? 'ยกเลิก' : 'อัปเดตสถานะ'}
                      </button>
                      <button
                        onClick={() => handleDeleteComplaint(item.id)}
                        className="flex items-center gap-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-900 hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        ลบ
                      </button>
                    </div>
                  </div>

                  {(item.image_path || item.progress_image || item.progress_notes) && (
                    <div className="mt-4 flex flex-wrap gap-4 border-t border-neutral-100 pt-4">
                      {item.image_path && (
                        <div>
                          <p className="mb-1 text-xs text-neutral-500">ก่อนแก้ไข</p>
                          <img
                            src={item.image_path}
                            alt="ก่อนแก้ไข"
                            className="h-28 w-40 rounded-lg border border-neutral-200 object-cover"
                          />
                        </div>
                      )}
                      {item.progress_image && (
                        <div>
                          <p className="mb-1 text-xs text-neutral-500">หลังแก้ไข</p>
                          <img
                            src={item.progress_image}
                            alt="หลังแก้ไข"
                            className="h-28 w-40 rounded-lg border border-neutral-200 object-cover"
                          />
                        </div>
                      )}
                      {item.progress_notes && (
                        <div className="max-w-md text-xs text-neutral-700">
                          <p className="font-semibold text-neutral-500">บันทึกเจ้าหน้าที่:</p>
                          <p className="mt-1">{item.progress_notes}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {isEditing && (
                    <div className="mt-4 space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium">สถานะ</label>
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value)}
                            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                          >
                            <option value="pending">รอดำเนินการ (pending)</option>
                            <option value="in_progress">กำลังแก้ไข (in_progress)</option>
                            <option value="resolved">เสร็จสิ้น (resolved)</option>
                            <option value="rejected">ปฏิเสธ (rejected)</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium">
                            อัปโหลดรูปความคืบหน้า (ถ้ามี)
                          </label>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => setEditImage(e.target.files?.[0] || null)}
                            className="block w-full text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium">
                          บันทึกข้อความความคืบหน้า
                        </label>
                        <textarea
                          rows={2}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>

                      <button
                        onClick={() => handleSaveAdminUpdate(item)}
                        disabled={savingEdit}
                        className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
                      >
                        {savingEdit ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {adminSubTab === 'categories' && (
        <div className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6">
          <h2 className="text-base font-bold text-neutral-900">จัดการหมวดหมู่ปัญหา (Categories)</h2>

          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="ชื่อหมวดหมู่ใหม่ เช่น สัตว์จรจัด / ฝาท่อชำรุด"
              className="flex-1 rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={catBusy}
              className="flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              เพิ่มหมวดหมู่
            </button>
          </form>

          <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
            {categories.map((cat) => {
              const isEditingCat = editingCatId === cat.id;
              return (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  {isEditingCat ? (
                    <input
                      type="text"
                      value={editingCatName}
                      onChange={(e) => setEditingCatName(e.target.value)}
                      className="flex-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm focus:border-neutral-900 focus:outline-none"
                    />
                  ) : (
                    <div className="text-sm font-medium text-neutral-900">
                      <span className="mr-2 font-mono text-xs text-neutral-400">#{cat.id}</span>
                      {cat.category_name}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    {isEditingCat ? (
                      <>
                        <button
                          type="button"
                          disabled={catBusy}
                          onClick={() => handleUpdateCategory(cat.id)}
                          className="rounded-lg bg-neutral-900 p-1.5 text-white hover:bg-neutral-800"
                          title="บันทึก"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(null);
                            setEditingCatName('');
                          }}
                          className="rounded-lg border border-neutral-300 p-1.5 text-neutral-700 hover:bg-neutral-100"
                          title="ยกเลิก"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setEditingCatName(cat.category_name);
                          }}
                          className="rounded-lg border border-neutral-300 p-1.5 text-neutral-700 hover:bg-neutral-100"
                          title="แก้ไข"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={catBusy}
                          onClick={() => handleDeleteCategory(cat.id)}
                          className="rounded-lg border border-neutral-300 p-1.5 text-neutral-700 hover:bg-neutral-900 hover:text-white"
                          title="ลบ"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}