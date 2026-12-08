export const MAX_MEDIA_URL_LENGTH = 195000;

export function isValidMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_MEDIA_URL_LENGTH) return false;
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Compresses an uploaded QRIS or reference photo in the browser so QR codes
 * remain crisp and scannable while staying safely under Firestore document bounds.
 */
export function compressImageFileToDataUrl(
  file: File,
  maxDimension = 560,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      reject(new Error('Format gambar harus PNG, JPG, atau WebP.'));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('Ukuran file maksimal 8MB sebelum kompresi.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak dapat diproses.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
          return;
        }

        // Crisp white backdrop so transparent QR PNGs stay scannable
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);

        // Try WebP first for sharpness + tiny footprint, fallback to JPEG
        let output = canvas.toDataURL('image/webp', 0.86);
        if (!output.startsWith('data:image/webp') || output.length > MAX_MEDIA_URL_LENGTH) {
          output = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (output.length > MAX_MEDIA_URL_LENGTH) {
          output = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (output.length > MAX_MEDIA_URL_LENGTH) {
          reject(new Error('Gambar terlalu besar setelah kompresi. Gunakan gambar beresolusi lebih kecil.'));
          return;
        }
        resolve(output);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
