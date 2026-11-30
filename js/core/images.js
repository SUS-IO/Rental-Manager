import { sb } from './supabase.js';
import { BUCKET } from '../config.js';

const cache = new Map();

// Private bucket: photos are shown through short-lived signed links.
export async function signedUrl(path) {
  if (!path) return '';
  const hit = cache.get(path);
  if (hit && hit.exp > Date.now()) return hit.url;
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error || !data) return '';
  cache.set(path, { url: data.signedUrl, exp: Date.now() + 3300e3 });
  return data.signedUrl;
}

// Shrink on the phone first: big photos fail on weak networks.
export async function compress(file, max = 1280, quality = 0.72) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', quality));
}

export async function uploadPhoto(path, file, retries = 2) {
  const blob = await compress(file);
  for (let i = 0; ; i++) {
    const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
    if (!error) return path;
    if (i >= retries) throw error;
    await new Promise((r) => setTimeout(r, 800 * (i + 1)));
  }
}
