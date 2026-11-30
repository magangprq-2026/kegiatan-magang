// Unggah foto/video langsung dari browser ke Vercel Blob (melewati batas 4,5 MB fungsi Vercel).
import { handleUpload } from '@vercel/blob/client';
import { currentUser } from '../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    // Hanya permintaan token dari browser yang butuh login.
    // Callback "upload selesai" datang dari server Vercel dan diverifikasi oleh handleUpload sendiri.
    if (req.body && req.body.type === 'blob.generate-client-token' && !(await currentUser(req)))
      return res.status(401).json({ error: 'Belum masuk' });

    const json = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async () => ({
        allowedContentTypes: ['image/jpeg', 'image/png', 'video/mp4'],
        maximumSizeInBytes: 10 * 1024 * 1024,
        addRandomSuffix: true,
      }),
      onUploadCompleted: async () => {},
    });
    res.status(200).json(json);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}
