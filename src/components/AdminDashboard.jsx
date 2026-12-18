import React, { useEffect, useMemo, useState } from 'react';
import ExcelJS from 'exceljs';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LabelList,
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
  MessageSquare,
  Store,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { supabase, uploadComplaintImage } from '../supabaseClient';
import { ADMIN_PASSCODE, STATUS_META } from '../constants/complaintMeta';
import BeforeAfterGallery from './BeforeAfterGallery';

function isOfficialPost(post) {
  if (post?.is_official === true) return true;
  const author = String(post?.author_name || '').trim();
  return (
    author.startsWith('ผู้ใหญ่บ้าน') ||
    author.startsWith('ผู้ช่วยผู้ใหญ่บ้าน') ||
    author.startsWith('คณะกรรมการหมู่บ้าน') ||
    Boolean(post?.official_role)
  );
}

function getWeekKey(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function buildPeriodSeries(complaints, period) {
  const now = new Date();
  const buckets = new Map();

  if (period === 'day') {
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      buckets.set(key, {
        key,
        label: d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' }),
        count: 0,
      });
    }
    complaints.forEach((item) => {
      if (!item.created_at) return;
      const d = new Date(item.created_at);
      if (Number.isNaN(d.getTime())) return;
      const key = d.toISOString().slice(0, 10);
      if (buckets.has(key)) buckets.get(key).count += 1;
    });
  } else if (period === 'week') {
    for (let i = 7; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * 7);
      const key = getWeekKey(d);
      buckets.set(key, {
        key,
        label: `ส.${key.split('-W')[1]}`,
        count: 0,
      });
    }
    complaints.forEach((item) => {
      if (!item.created_at) return;
      const d = new Date(item.created_at);
      if (Number.isNaN(d.getTime())) return;
      const key = getWeekKey(d);
      if (buckets.has(key)) buckets.get(key).count += 1;
    });
  } else {
    const startYear = now.getFullYear() - 4;
    for (let y = startYear; y <= now.getFullYear(); y += 1) {
      const key = String(y);
      buckets.set(key, {
        key,
        label: `${y + 543}`,
        count: 0,
      });
    }
    complaints.forEach((item) => {
      if (!item.created_at) return;
      const d = new Date(item.created_at);
      if (Number.isNaN(d.getTime())) return;
      const key = String(d.getFullYear());
      if (buckets.has(key)) buckets.get(key).count += 1;
    });
  }

  return Array.from(buckets.values());
}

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

  const [adminSubTab, setAdminSubTab] = useState('complaints'); // 'complaints' | 'categories' | 'posts' | 'market'
  const [chartPeriod, setChartPeriod] = useState('day'); // 'day' | 'week' | 'year'
  const [adminSearch, setAdminSearch] = useState('');
  const [adminStatusFilter, setAdminStatusFilter] = useState('all');

  const [posts, setPosts] = useState([]);
  const [marketItems, setMarketItems] = useState([]);
  const [modLoading, setModLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editStatus, setEditStatus] = useState('pending');
  const [editNotes, setEditNotes] = useState('');
  const [editImage, setEditImage] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCatId, setEditingCatId] = useState(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [catBusy, setCatBusy] = useState(false);

  async function fetchModerationData() {
    setModLoading(true);
    try {
      const [postsRes, marketRes] = await Promise.all([
        supabase.from('community_posts').select('*').order('created_at', { ascending: false }),
        supabase.from('market_items').select('*').order('created_at', { ascending: false }),
      ]);
      if (!postsRes.error && postsRes.data) setPosts(postsRes.data);
      if (!marketRes.error && marketRes.data) setMarketItems(marketRes.data);
    } finally {
      setModLoading(false);
    }
  }

  useEffect(() => {
    if (isAdminAuth) {
      fetchModerationData();
    }
  }, [isAdminAuth]);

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

  async function handleDeletePost(id) {
    if (!isAdminAuth) return;
    const ok = window.confirm('ยืนยันการลบโพสต์ข่าวสารนี้?');
    if (!ok) return;

    const { error } = await supabase.from('community_posts').delete().eq('id', id);
    if (error) {
      alert(`ลบโพสต์ไม่สำเร็จ: ${error.message}`);
      return;
    }
    setPosts((prev) => prev.filter((p) => p.id !== id));
  }

  async function handleDeleteMarketItem(id) {
    if (!isAdminAuth) return;
    const ok = window.confirm('ยืนยันการลบประกาศตลาดนัดนี้?');
    if (!ok) return;

    const { error } = await supabase.from('market_items').delete().eq('id', id);
    if (error) {
      alert(`ลบประกาศไม่สำเร็จ: ${error.message}`);
      return;
    }
    setMarketItems((prev) => prev.filter((m) => m.id !== id));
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

  const periodChartData = useMemo(
    () => buildPeriodSeries(complaints, chartPeriod),
    [complaints, chartPeriod]
  );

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
        String(item.reporter_phone || '').toLowerCase().includes(q) ||
        catName.includes(q)
      );
    });
  }, [complaints, adminSearch, adminStatusFilter]);

  async function handleExportExcel() {
    setExporting(true);
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'BaanRao Admin';
      const sheet = workbook.addWorksheet('Complaints', {
        views: [{ state: 'frozen', ySplit: 2 }],
      });

      const columns = [
        { header: 'รหัสเรื่อง', width: 14, align: 'center' },
        { header: 'หมวดหมู่', width: 24, align: 'left' },
        { header: 'หัวข้อ', width: 26, align: 'left' },
        { header: 'รายละเอียด', width: 42, align: 'left' },
        { header: 'สถานที่', width: 22, align: 'left' },
        { header: 'หมู่', width: 12, align: 'center' },
        { header: 'ตำบล', width: 15, align: 'center' },
        { header: 'อำเภอ', width: 15, align: 'center' },
        { header: 'จังหวัด', width: 15, align: 'center' },
        { header: 'ละติจูด', width: 14, align: 'right' },
        { header: 'ลองจิจูด', width: 15, align: 'right' },
        { header: 'ผู้แจ้ง', width: 24, align: 'left' },
        { header: 'เบอร์โทร', width: 16, align: 'center' },
        { header: 'อุปกรณ์ผู้แจ้ง', width: 32, align: 'left' },
        { header: 'สถานะ', width: 16, align: 'center' },
        { header: 'หมายเหตุความคืบหน้า', width: 30, align: 'left' },
        { header: 'วันที่แจ้ง', width: 22, align: 'center' },
      ];

      sheet.columns = columns.map((c) => ({ width: c.width }));

      sheet.mergeCells(1, 1, 1, columns.length);
      const titleCell = sheet.getCell(1, 1);
      titleCell.value = 'รายงานเรื่องร้องเรียนชุมชน — หมู่ 9 ตำบลคลองห้า อำเภอคลองหลวง จังหวัดปทุมธานี';
      titleCell.font = { name: 'Tahoma', size: 13, bold: true, color: { argb: 'FF111827' } };
      titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
      titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
      sheet.getRow(1).height = 30;

      const headerRow = sheet.getRow(2);
      headerRow.height = 28;
      columns.forEach((col, idx) => {
        const cell = headerRow.getCell(idx + 1);
        cell.value = col.header;
        cell.font = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF171717' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF171717' } },
          bottom: { style: 'thin', color: { argb: 'FF171717' } },
          left: { style: 'thin', color: { argb: 'FF404040' } },
          right: { style: 'thin', color: { argb: 'FF404040' } },
        };
      });

      filteredComplaints.forEach((item, rowIndex) => {
        const values = [
          String(item.ticket_code || '-'),
          item.categories?.category_name || item.custom_category || '-',
          item.title || '-',
          item.description || '-',
          item.location_name || '-',
          item.klong || 'หมู่ 9',
          item.tambon || 'คลองห้า',
          item.amphoe || 'คลองหลวง',
          item.province || 'ปทุมธานี',
          item.latitude !== null && item.latitude !== undefined ? Number(item.latitude) : '-',
          item.longitude !== null && item.longitude !== undefined ? Number(item.longitude) : '-',
          item.reporter_name || '-',
          item.reporter_phone ? String(item.reporter_phone) : '-',
          item.reporter_device || '-',
          STATUS_META[item.status]?.label || item.status,
          item.progress_notes || '-',
          item.created_at ? new Date(item.created_at).toLocaleString('th-TH') : '-',
        ];

        const row = sheet.addRow(values);
        const zebraFill =
          rowIndex % 2 === 1
            ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAFAFA' } }
            : { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };

        const descLines = Math.max(1, Math.ceil(String(values[3]).length / 36));
        const titleLines = Math.max(1, Math.ceil(String(values[2]).length / 22));
        row.height = Math.min(110, Math.max(descLines, titleLines) * 19 + 8);

        columns.forEach((col, colIdx) => {
          const cell = row.getCell(colIdx + 1);
          cell.font = { name: 'Tahoma', size: 10, color: { argb: 'FF1F2937' } };
          cell.fill = zebraFill;
          cell.alignment = {
            vertical: 'middle',
            horizontal: col.align,
            wrapText: true,
          };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
            right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
          };
        });
      });

      sheet.autoFilter = {
        from: { row: 2, column: 1 },
        to: { row: Math.max(2, filteredComplaints.length + 2), column: columns.length },
      };

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'complaints_report.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(`ส่งออก Excel ไม่สำเร็จ: ${err.message}`);
    } finally {
      setExporting(false);
    }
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
      {/* กราฟแนวโน้ม รายวัน / สัปดาห์ / ปี */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-neutral-900">
              สถิติจำนวนเรื่องตามช่วงเวลา
            </h2>
            <p className="text-xs text-neutral-500">
              {chartPeriod === 'day' && 'ย้อนหลัง 7 วัน'}
              {chartPeriod === 'week' && 'ย้อนหลัง 8 สัปดาห์'}
              {chartPeriod === 'year' && 'ย้อนหลัง 5 ปี (พ.ศ.)'}
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-neutral-200 bg-neutral-50 p-1 text-xs">
            {[
              { id: 'day', label: 'รายวัน' },
              { id: 'week', label: 'รายสัปดาห์' },
              { id: 'year', label: 'รายปี' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setChartPeriod(p.id)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                  chartPeriod === p.id
                    ? 'bg-neutral-900 text-white'
                    : 'text-neutral-700 hover:bg-neutral-200/70'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={periodChartData} margin={{ top: 16, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#262626' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" name="จำนวนเรื่อง" fill="#171717" radius={[6, 6, 0, 0]}>
                <LabelList dataKey="count" position="top" fontSize={11} fill="#171717" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* กราฟสรุปทุกหมวดหมู่ + สรุปสถานะ */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-neutral-900">
              สถิติจำนวนเรื่องแยกตามหมวดหมู่ ({categoryChartData.length} หมวด)
            </h2>
            <span className="text-xs text-neutral-500">รวมทั้งหมด {complaints.length} เรื่อง</span>
          </div>

          <div
            className="w-full"
            style={{ height: Math.max(240, categoryChartData.length * 44) }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryChartData}
                layout="vertical"
                margin={{ top: 4, right: 36, left: 16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={190}
                  tick={{ fontSize: 11, fill: '#262626' }}
                />
                <Tooltip />
                <Bar dataKey="count" name="จำนวนเรื่อง" fill="#171717" radius={[0, 6, 6, 0]}>
                  <LabelList dataKey="count" position="right" fontSize={11} fill="#171717" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5">
          <div>
            <h3 className="mb-3 text-base font-bold text-neutral-900">สรุปตามสถานะ</h3>
            <div className="space-y-2.5 text-sm">
              {[
                { key: 'pending', label: 'รอดำเนินการ' },
                { key: 'in_progress', label: 'กำลังแก้ไข' },
                { key: 'resolved', label: 'เสร็จสิ้น' },
                { key: 'rejected', label: 'ปฏิเสธ' },
              ].map((st) => {
                const count = complaints.filter((c) => c.status === st.key).length;
                return (
                  <div
                    key={st.key}
                    className="flex items-center justify-between rounded-xl border border-neutral-100 bg-neutral-50 px-3.5 py-2.5"
                  >
                    <span className="text-neutral-700">{st.label}</span>
                    <span className="font-mono text-sm font-bold text-neutral-900">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="mt-4 text-[11px] text-neutral-400">
            อิงข้อมูลจากตาราง categories และ complaints แบบเรียลไทม์
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-4">
        <div className="flex flex-wrap gap-2">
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
          <button
            onClick={() => {
              setAdminSubTab('posts');
              fetchModerationData();
            }}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              adminSubTab === 'posts'
                ? 'bg-neutral-900 text-white'
                : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            จัดการข่าวสาร ({posts.length})
          </button>
          <button
            onClick={() => {
              setAdminSubTab('market');
              fetchModerationData();
            }}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              adminSubTab === 'market'
                ? 'bg-neutral-900 text-white'
                : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
            }`}
          >
            <Store className="h-4 w-4" />
            จัดการตลาดนัด ({marketItems.length})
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
                disabled={exporting}
                onClick={handleExportExcel}
                className="flex items-center gap-1.5 rounded-lg border border-neutral-900 bg-neutral-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {exporting ? 'กำลังสร้างไฟล์...' : 'ส่งออก Excel (.xlsx)'}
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
              placeholder="ค้นหารหัสตั๋ว, หัวข้อ, สถานที่, ผู้แจ้ง, เบอร์โทร..."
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
                      {item.reporter_device && (
                        <p className="mt-0.5 max-w-2xl truncate text-[11px] text-neutral-400">
                          อุปกรณ์: {item.reporter_device}
                        </p>
                      )}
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

                  <div className="mt-4">
                    <BeforeAfterGallery
                      beforeImage={item.image_path}
                      afterImage={item.progress_image}
                      notes={item.progress_notes}
                      emptyAfterText='ยังไม่มีรูปหลังแก้ไข (กด "อัปเดตสถานะ" เพื่อเพิ่มรูป)'
                    />
                  </div>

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

      {adminSubTab === 'posts' && (
        <div className="space-y-3">
          {modLoading ? (
            <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
              กำลังโหลดโพสต์ข่าวสาร...
            </div>
          ) : posts.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
              ยังไม่มีโพสต์ข่าวสารในระบบ
            </div>
          ) : (
            posts.map((post) => {
              const official = isOfficialPost(post);
              return (
                <div
                  key={post.id}
                  className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-l-4 p-5 ${
                    official
                      ? 'border-blue-200 border-l-blue-700 bg-blue-50/40'
                      : 'border-neutral-200 border-l-neutral-300 bg-white'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {official ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          ประกาศทางการ
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-neutral-100 px-2.5 py-0.5 text-xs font-medium text-neutral-700">
                          <Users className="h-3.5 w-3.5" />
                          โพสต์ชาวบ้าน
                        </span>
                      )}
                      <span className="rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-neutral-800">
                        {post.tag || 'ทั่วไป'}
                      </span>
                      <span className="text-xs text-neutral-500">
                        ผู้โพสต์:{' '}
                        <strong className="text-neutral-800">{post.author_name || '-'}</strong> | โทร:{' '}
                        <strong className="text-neutral-800">{post.author_phone || '-'}</strong>
                      </span>
                      <span className="text-xs text-neutral-400">
                        • {post.created_at ? new Date(post.created_at).toLocaleString('th-TH') : ''}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-neutral-900">
                      {post.title || 'ไม่มีหัวข้อ'}
                    </h3>
                    <p className="whitespace-pre-line text-xs text-neutral-700">{post.content}</p>
                    {post.author_device && (
                      <p className="max-w-2xl truncate text-[11px] text-neutral-400">
                        อุปกรณ์: {post.author_device}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeletePost(post.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    ลบโพสต์
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {adminSubTab === 'market' && (
        <div className="space-y-3">
          {modLoading ? (
            <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
              กำลังโหลดประกาศตลาดนัด...
            </div>
          ) : marketItems.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
              ยังไม่มีประกาศตลาดนัดในระบบ
            </div>
          ) : (
            marketItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-800">
                      {item.post_type || 'ประกาศ'}
                    </span>
                    <span className="text-xs text-neutral-500">
                      ผู้ขาย:{' '}
                      <strong className="text-neutral-800">{item.seller_name || '-'}</strong> | โทร:{' '}
                      <strong className="text-neutral-800">
                        {item.seller_phone || item.contact_phone || '-'}
                      </strong>
                    </span>
                    <span className="text-xs text-neutral-400">
                      • {item.created_at ? new Date(item.created_at).toLocaleString('th-TH') : ''}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-neutral-900">
                    {item.title || 'ไม่มีชื่อสินค้า'} —{' '}
                    {item.post_type === 'แจกฟรี' || Number(item.price) === 0
                      ? 'ฟรี'
                      : `${Number(item.price).toLocaleString('th-TH')} บาท`}
                  </h3>
                  {item.description && (
                    <p className="whitespace-pre-line text-xs text-neutral-700">{item.description}</p>
                  )}
                  {item.seller_device && (
                    <p className="max-w-2xl truncate text-[11px] text-neutral-400">
                      อุปกรณ์: {item.seller_device}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteMarketItem(item.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ลบประกาศ
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}