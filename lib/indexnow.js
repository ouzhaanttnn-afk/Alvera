// IndexNow: yayımlanan/değişen sayfaları Bing, Yandex ve IndexNow'u destekleyen arama motorlarına hesap gerektirmeden bildirir.
// Anahtar dosyası sitenin kökünde (/46f102562c2ff00f9e4f9405f4257923.txt) herkese açık durur; anahtar gizli değildir, alan adına aitliği kanıtlar.
import { SITE } from './site.js';

export const INDEXNOW_KEY = '46f102562c2ff00f9e4f9405f4257923';

export async function notifyIndexNow(paths) {
  if (process.env.VERCEL_ENV !== 'production') return false;
  const urlList = [...new Set((paths || []).filter(Boolean).map((p) => (p.startsWith('http') ? p : SITE + p)))].slice(0, 100);
  if (!urlList.length) return false;
  try {
    const response = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: new URL(SITE).host, key: INDEXNOW_KEY, keyLocation: SITE + '/' + INDEXNOW_KEY + '.txt', urlList }),
      signal: AbortSignal.timeout(2500),
    });
    return response.ok;
  } catch (error) {
    console.error('[indexnow]', error?.message);
    return false;
  }
}
