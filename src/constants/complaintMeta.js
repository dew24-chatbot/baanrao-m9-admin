import { Clock, Wrench, CheckCircle2, XCircle } from 'lucide-react';

export const ADMIN_PASSCODE = import.meta.env.VITE_ADMIN_PASSCODE || 'admin1234';
export const DISCORD_WEBHOOK_URL = import.meta.env.VITE_DISCORD_WEBHOOK_URL || '';
export const LINE_WEBHOOK_URL = import.meta.env.VITE_LINE_NOTIFY_WEBHOOK_URL || '';

export const STATUS_META = {
  pending: {
    label: 'รอดำเนินการ',
    badge: 'bg-neutral-100 text-neutral-800 border border-neutral-300',
    icon: Clock,
  },
  in_progress: {
    label: 'กำลังแก้ไข',
    badge: 'bg-neutral-200 text-neutral-900 border border-neutral-400',
    icon: Wrench,
  },
  resolved: {
    label: 'เสร็จสิ้น',
    badge: 'bg-neutral-900 text-white border border-neutral-900',
    icon: CheckCircle2,
  },
  rejected: {
    label: 'ปฏิเสธ',
    badge: 'bg-white text-neutral-500 border border-neutral-300 line-through',
    icon: XCircle,
  },
};

export function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export async function notifyNewComplaint(item, categoryName) {
  const messageText = [
    `แจ้งปัญหาชุมชนใหม่ #${item.ticket_code}`,
    `หมวดหมู่: ${categoryName || item.custom_category || '-'}`,
    `หัวข้อ: ${item.title}`,
    `สถานที่: ${item.location_name || '-'}`,
    item.latitude && item.longitude
      ? `พิกัด: https://www.google.com/maps?q=${item.latitude},${item.longitude}`
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  if (DISCORD_WEBHOOK_URL) {
    try {
      await fetch(DISCORD_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: messageText }),
      });
    } catch {
      // ไม่ให้ขัดจังหวะการบันทึกข้อมูลหลัก
    }
  }

  if (LINE_WEBHOOK_URL) {
    try {
      await fetch(LINE_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: messageText, ticket_code: item.ticket_code }),
      });
    } catch {
      // ไม่ให้ขัดจังหวะการบันทึกข้อมูลหลัก
    }
  }
}