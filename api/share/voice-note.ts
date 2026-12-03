// Vercel Serverless Function: sube una nota de voz corta (<= 1 MB, solo audio) al bucket público `youapp-voice-notes`
import { randomBytes } from 'node:crypto';

const MAX_BYTES = 1024 * 1024; // 1 MB (~45-60 s de audio comprimido)
const MIN_BYTES = 256;
const BUCKET = 'youapp-voice-notes';

function resolveAudioExt(mimeType: string): { ext: string; cleanMime: string } | null {
  const clean = String(mimeType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (clean === 'audio/webm') return { ext: 'webm', cleanMime: 'audio/webm' };
  if (clean === 'audio/mp4' || clean === 'audio/x-m4a' || clean === 'audio/m4a') {
    return { ext: 'm4a', cleanMime: 'audio/mp4' };
  }
  if (clean === 'audio/ogg') return { ext: 'ogg', cleanMime: 'audio/ogg' };
  if (clean === 'audio/mpeg' || clean === 'audio/mp3') return { ext: 'mp3', cleanMime: 'audio/mpeg' };
  if (clean === 'audio/aac') return { ext: 'm4a', cleanMime: 'audio/aac' };
  if (clean === 'audio/wav' || clean === 'audio/wave') return { ext: 'wav', cleanMime: 'audio/wav' };
  return null;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ''
  ).trim();

  if (!supabaseUrl || !serviceKey) {
    res.status(503).json({ ok: false, error: 'Voice storage not configured' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const audioBase64 = String(body.audioBase64 || '').trim();
    const mimeInfo = resolveAudioExt(String(body.mimeType || 'audio/webm'));
    if (!audioBase64 || !mimeInfo) {
      res.status(400).json({ ok: false, error: 'Formato de audio inválido' });
      return;
    }

    const rawBase64 = audioBase64.replace(/^data:audio\/[^;]+;base64,/i, '');
    const buf = Buffer.from(rawBase64, 'base64');
    if (buf.length < MIN_BYTES || buf.length > MAX_BYTES) {
      res.status(413).json({ ok: false, error: 'El audio debe pesar menos de 1 MB (máx. 30 s)' });
      return;
    }

    const fileName = `v_${randomBytes(6).toString('hex')}.${mimeInfo.ext}`;
    const uploadUrl = `${supabaseUrl}/storage/v1/object/${BUCKET}/${fileName}`;

    const uploadRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': mimeInfo.cleanMime,
        'x-upsert': 'false'
      },
      body: buf
    });

    if (!uploadRes.ok) {
      const errText = await uploadRes.text().catch(() => '');
      res.status(502).json({ ok: false, error: `Error subiendo audio (${uploadRes.status})`, detail: errText.slice(0, 180) });
      return;
    }

    const publicUrl = `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${fileName}`;
    res.status(200).json({ ok: true, id: fileName, publicUrl });
  } catch {
    res.status(500).json({ ok: false, error: 'No se pudo procesar el mensaje de audio' });
  }
}
