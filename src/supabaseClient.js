import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function uploadComplaintImage(file, folderPrefix = 'report') {
  if (!file) return null;

  const ext = file.name.split('.').pop() || 'jpg';
  const filePath = `${folderPrefix}/${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('complaints-images')
    .upload(filePath, file, { upsert: false });

  if (uploadError) {
    throw new Error(`อัปโหลดรูปไม่สำเร็จ: ${uploadError.message}`);
  }

  const { data } = supabase.storage
    .from('complaints-images')
    .getPublicUrl(filePath);

  return data.publicUrl;
}