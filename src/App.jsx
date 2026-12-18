import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { supabase } from './supabaseClient';
import AdminDashboard from './components/AdminDashboard';

export default function App() {
  const [categories, setCategories] = useState([]);
  const [complaints, setComplaints] = useState([]);

  useEffect(() => {
    refreshAllData();
  }, []);

  async function fetchCategories() {
    const { data, error } = await supabase.from('categories').select('*').order('id');
    if (!error && data) setCategories(data);
  }

  async function fetchComplaints() {
    const { data, error } = await supabase
      .from('complaints')
      .select('*, categories(category_name)')
      .order('created_at', { ascending: false });
    if (!error && data) setComplaints(data);
  }

  async function refreshAllData() {
    await Promise.all([fetchCategories(), fetchComplaints()]);
  }

  return (
    <div className="min-h-screen bg-[#f6f6f4] text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4">
          <ShieldCheck className="h-6 w-6 text-stone-900" />
          <div>
            <h1 className="text-lg font-bold">ระบบผู้ดูแลระบบ (Admin Portal)</h1>
            <p className="text-xs text-stone-500">
              กรณีศึกษา หมู่ 9 ตำบลคลองห้า อำเภอคลองหลวง จังหวัดปทุมธานี
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-7">
        <AdminDashboard
          complaints={complaints}
          categories={categories}
          onRefreshAll={refreshAllData}
        />
      </main>
    </div>
  );
}