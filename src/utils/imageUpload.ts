import { ensureProfile, api } from '../lib/api';

export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('กรุณาเลือกไฟล์รูปภาพ');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('อ่านรูปไม่ได้ กรุณาเลือกไฟล์ภาพอื่น');
  });
  const canvas = document.createElement('canvas');
  try {
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('อุปกรณ์นี้ย่อภาพไม่ได้');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('แปลงรูปไม่สำเร็จ'))), 'image/webp', 0.86),
  );
}

export async function uploadImage(file: File): Promise<string> {
  const blob = await compressImage(file);
  await ensureProfile();
  return (await api<{url:string}>('upload',blob)).url;
}
