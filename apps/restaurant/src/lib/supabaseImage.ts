export interface SupabaseUploadResult {
  publicUrl: string;
  storagePath: string;
  recordId: string;
}

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://fyyilfwujicikshqfcul.supabase.co';
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ5eWlsZnd1amljaWtzaHFmY3VsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI4NTI5NDgsImV4cCI6MjA4ODQyODk0OH0.tBOFhir3vOME-Lc_O2KDqmS-w6ksamIviIXYKBZgev4';
const BUCKET = 'food-images';

/**
 * Resizes and compresses an image file in the browser into a crisp JPEG Blob
 * (max 800x800, quality 0.82) for fast CDN uploads and quick customer loading.
 */
export async function compressImageToBlob(
  file: File,
  maxSize = 800,
  quality = 0.82
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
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
        if (!ctx) return reject(new Error('Canvas not supported.'));
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error('Failed to compress image.'));
            resolve(blob);
          },
          'image/jpeg',
          quality
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads a compressed food image to Supabase Storage (`food-images` bucket)
 * and records its metadata in `public.menu_item_images`.
 * Returns the fast public CDN URL to store in D1 `menu_items.image_url`.
 */
export async function uploadFoodImageToSupabase(
  file: File,
  meta: { restaurantId?: string | null; itemName?: string }
): Promise<SupabaseUploadResult> {
  const blob = await compressImageToBlob(file);
  const recordId = `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const folder = (meta.restaurantId || 'general').replace(/[^a-zA-Z0-9_-]/g, '_');
  const storagePath = `${folder}/${recordId}.jpg`;

  const uploadRes = await fetch(
    `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${storagePath}`,
    {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'image/jpeg',
        'x-upsert': 'true',
      },
      body: blob,
    }
  );

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    throw new Error(`Supabase Storage upload failed (HTTP ${uploadRes.status}): ${errText || 'Unknown error'}`);
  }

  const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${storagePath}`;

  // Record metadata in public.menu_item_images
  const metaRes = await fetch(`${SUPABASE_URL}/rest/v1/menu_item_images`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      id: recordId,
      restaurant_id: meta.restaurantId || 'general',
      item_name: meta.itemName || '',
      storage_path: storagePath,
      public_url: publicUrl,
      content_type: 'image/jpeg',
      size_bytes: blob.size,
    }),
  });

  if (!metaRes.ok) {
    const errText = await metaRes.text().catch(() => '');
    console.warn('Supabase menu_item_images insert warning:', metaRes.status, errText);
  }

  return { publicUrl, storagePath, recordId };
}
