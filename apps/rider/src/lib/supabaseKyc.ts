export type RiderKycDocType = 'rc' | 'dl' | 'pan' | 'aadhaar';

export interface RiderKycUploadResult {
  publicUrl: string;
  storagePath: string;
}

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://fyyilfwujicikshqfcul.supabase.co';
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ5eWlsZnd1amljaWtzaHFmY3VsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI4NTI5NDgsImV4cCI6MjA4ODQyODk0OH0.tBOFhir3vOME-Lc_O2KDqmS-w6ksamIviIXYKBZgev4';
const BUCKET = import.meta.env.VITE_SUPABASE_RIDER_DOCS_BUCKET || 'food-images';

/**
 * Reads and compresses an image file immediately on selection (avoids Android WebView
 * expiring `content://` file handles before form submission).
 */
export async function compressDocImage(file: File, maxSize = 1280, quality = 0.85): Promise<Blob> {
  // Primary path: load via Object URL (works reliably on Android WebView & avoids FileReader content:// failures)
  const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Invalid image file. Please select a JPG or PNG image.'));
      img.src = src;
    });

  let img: HTMLImageElement;
  const objUrl = URL.createObjectURL(file);
  try {
    img = await loadImage(objUrl);
  } catch {
    // Fallback to FileReader if Object URL fails
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Unable to read image file. Please re-select the photo.'));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
    img = await loadImage(dataUrl);
  } finally {
    URL.revokeObjectURL(objUrl);
  }

  let { width, height } = img;
  if (width > maxSize || height > maxSize) {
    if (width >= height) {
      height = Math.round((height * maxSize) / width);
      width = maxSize;
    } else {
      width = Math.round((width * maxSize) / height);
      height = maxSize;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported.');
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Failed to compress document image.'));
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Compresses (if not already a JPEG Blob) and uploads a Rider KYC document photo
 * (RC, DL, PAN, or Aadhaar) to Supabase Storage and returns its URL to persist in Cloudflare D1.
 */
export async function uploadRiderKycDocument(
  fileOrBlob: File | Blob,
  docType: RiderKycDocType,
  phoneOrKey: string,
  docNumber?: string
): Promise<RiderKycUploadResult> {
  const blob =
    fileOrBlob instanceof File
      ? await compressDocImage(fileOrBlob)
      : fileOrBlob;
  const safeKey = phoneOrKey.replace(/\D/g, '').slice(-10) || 'rider';
  const recordId = `rdoc_${docType}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const storagePath = `rider-kyc/${safeKey}/${recordId}.jpg`;

  const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${storagePath}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'image/jpeg',
      'x-upsert': 'true',
    },
    body: blob,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    throw new Error(
      `Document upload failed (HTTP ${uploadRes.status}): ${errText || 'Check Supabase Storage bucket permissions.'}`
    );
  }

  const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${storagePath}`;

  // Record metadata row in public.rider_documents (mirrors menu_item_images)
  const metaRes = await fetch(`${SUPABASE_URL}/rest/v1/rider_documents`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      id: recordId,
      rider_phone: safeKey,
      doc_type: docType,
      doc_number: (docNumber || '').trim(),
      storage_path: storagePath,
      public_url: publicUrl,
      content_type: 'image/jpeg',
      size_bytes: blob.size,
    }),
  });

  if (!metaRes.ok) {
    const errText = await metaRes.text().catch(() => '');
    console.warn('Supabase rider_documents insert warning:', metaRes.status, errText);
  }

  return { publicUrl, storagePath };
}
