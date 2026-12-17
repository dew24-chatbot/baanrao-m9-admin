import React, { useState } from 'react';
import { supabase } from '../supabaseClient';
import { STATUS_META } from '../constants/complaintMeta';

export default function TrackStatus() {
  const [searchCode, setSearchCode] = useState('');
  const [trackedItem, setTrackedItem] = useState(null);
  const [trackSearched, setTrackSearched] = useState(false);

  async function handleTrackSearch(e) {
    e.preventDefault();
    const code = searchCode.trim();
    if (!code) return;

    setTrackSearched(true);
    const { data } = await supabase
      .from('complaints')
      .select('*, categories(category_name)')
      .eq('ticket_code', code)
      .maybeSingle();

    setTrackedItem(data || null);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="rounded-2xl border border-neutral-200 bg-white p-6">
        <h2 className="mb-3 text-lg font-bold text-neutral-900">ติดตามสถานะเรื่องร้องเรียน</h2>
        <form onSubmit={handleTrackSearch} className="flex gap-2">
          <input
            type="text"
            value={searchCode}
            onChange={(e) => setSearchCode(e.target.value)}
            placeholder="กรอกรหัสตั๋ว 8 หลัก (เช่น 86817436)"
            className="flex-1 rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg bg-neutral-900 px-5 py-2 text-sm font-medium text-white hover:bg-neutral-800"
          >
            ค้นหา
          </button>
        </form>
      </div>

      {trackSearched && !trackedItem && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-500">
          ไม่พบข้อมูลเรื่องร้องเรียนสำหรับรหัสนี้
        </div>
      )}

      {trackedItem && (
        <div className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="font-mono text-xs font-semibold text-neutral-500 select-all">
                รหัสเรื่อง: {trackedItem.ticket_code}
              </span>
              <h3 className="text-lg font-bold text-neutral-900">{trackedItem.title}</h3>
              <p className="text-xs text-neutral-500">
                หมวดหมู่:{' '}
                {trackedItem.categories?.category_name || trackedItem.custom_category || '-'}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                STATUS_META[trackedItem.status]?.badge || 'bg-neutral-100'
              }`}
            >
              {STATUS_META[trackedItem.status]?.label || trackedItem.status}
            </span>
          </div>

          <p className="text-sm text-neutral-700">{trackedItem.description}</p>
          <p className="text-xs text-neutral-500">สถานที่: {trackedItem.location_name || '-'}</p>

          {(trackedItem.image_path || trackedItem.progress_image) && (
            <div className="grid gap-4 sm:grid-cols-2">
              {trackedItem.image_path && (
                <div>
                  <p className="mb-1 text-xs font-medium text-neutral-500">ก่อนแก้ไข (รูปแจ้งเรื่อง)</p>
                  <img
                    src={trackedItem.image_path}
                    alt="ก่อนแก้ไข"
                    className="h-48 w-full rounded-xl border border-neutral-200 object-cover"
                  />
                </div>
              )}
              {trackedItem.progress_image && (
                <div>
                  <p className="mb-1 text-xs font-medium text-neutral-500">หลังแก้ไข (รูปความคืบหน้า)</p>
                  <img
                    src={trackedItem.progress_image}
                    alt="หลังแก้ไข"
                    className="h-48 w-full rounded-xl border border-neutral-200 object-cover"
                  />
                </div>
              )}
            </div>
          )}

          {trackedItem.progress_notes && (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
              <p className="text-xs font-semibold text-neutral-800">บันทึกความคืบหน้าจากเจ้าหน้าที่</p>
              <p className="mt-1 text-sm text-neutral-700">{trackedItem.progress_notes}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}