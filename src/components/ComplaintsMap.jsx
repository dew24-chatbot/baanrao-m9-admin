//แผนที่,ปักหมุด,สถานที่ร้องเรียน,รหัสแอดมิน,รหัสเรื่องร้องเรียน,รหัสผู้ร้องเรียน,รหัสผู้รับผิดชอบ,รหัสผู้ตรวจสอบ,รหัสผู้อนุมัติ,รหัสผู้ปฏิบัติงาน,รหัสผู้ติดตาม,รหัสผู้แจ้งเตือน,รหัสผู้รายงาน,รหัสผู้ประสานงาน,รหัสผู้จัดการ,รหัสผู้ดูแลระบบ
import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { STATUS_META, escapeHtml } from '../constants/complaintMeta';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

export default function ComplaintsMap({ complaints }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);

  const mappedItems = useMemo(
    () =>
      complaints.filter(
        (c) =>
          c.latitude !== null &&
          c.longitude !== null &&
          !Number.isNaN(Number(c.latitude)) &&
          !Number.isNaN(Number(c.longitude))
      ),
    [complaints]
  );

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const defaultCenter =
      mappedItems.length > 0
        ? [Number(mappedItems[0].latitude), Number(mappedItems[0].longitude)]
        : [14.0373132, 100.7308388];

    const map = L.map(mapContainerRef.current).setView(defaultCenter, 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds = [];

    mappedItems.forEach((item) => {
      const lat = Number(item.latitude);
      const lng = Number(item.longitude);
      bounds.push([lat, lng]);

      const catLabel = item.categories?.category_name || item.custom_category || 'ไม่ระบุหมวดหมู่';
      const statusLabel = STATUS_META[item.status]?.label || item.status;

      const popupHtml = `
        <div style="min-width:200px;font-family:sans-serif;">
          <div style="font-size:11px;color:#525252;font-weight:700;">#${item.ticket_code} • ${statusLabel}</div>
          <div style="font-size:14px;font-weight:700;color:#111;margin:2px 0;">${escapeHtml(item.title)}</div>
          <div style="font-size:12px;color:#404040;">หมวดหมู่: ${escapeHtml(catLabel)}</div>
          <div style="font-size:12px;color:#525252;margin-top:2px;">สถานที่: ${escapeHtml(item.location_name || '-')}</div>
          <a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" rel="noreferrer"
             style="display:inline-block;margin-top:6px;font-size:11px;font-weight:600;color:#111;text-decoration:underline;">
            เปิดใน Google Maps
          </a>
        </div>
      `;

      L.marker([lat, lng]).bindPopup(popupHtml).addTo(layer);
    });

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }
  }, [mappedItems]);

  return (
    <div className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-5">
      <div>
        <h2 className="text-base font-bold text-neutral-900">แผนที่จุดแจ้งปัญหาชุมชน</h2>
        <p className="text-xs text-neutral-500">
          แสดงหมุดที่มีพิกัดละติจูดและลองจิจูดทั้งหมด ({mappedItems.length} รายการจาก{' '}
          {complaints.length} เรื่อง)
        </p>
      </div>
      <div
        ref={mapContainerRef}
        className="z-0 h-[440px] w-full overflow-hidden rounded-xl border border-neutral-200"
      />
    </div>
  );
}