import { catalog, defaults, updateCatalog, validProduct, validSettings, validTaxonomy, text } from '../lib/catalog.js';
import { notifyIndexNow } from '../lib/indexnow.js';
import { productPath } from '../lib/site.js';
import { json, session, login, logout, changePassword, sameOrigin } from '../lib/security.js';
import { available, readDocument, savePhoto, httpError } from '../lib/storage.js';
import { summary } from '../lib/stats.js';
import { DEFAULT_RULES, RULE_LIMITS, readRulesDocument, saveRules, undoRules } from '../lib/price-rules.js';
import { fetchOzan } from './prices.js';

// Yayımlanan/değişen ürünün sayfalarını arama motorlarına bildirir (yalnızca canlı ortamda; hata akışı bozmaz).
async function announce(result, id) {
  const product = result?.products?.find(p => p.id === id);
  if (!product) return;
  await notifyIndexNow([productPath(product), '/kategori/' + product.category, product.sub ? '/kategori/' + product.category + '/' + product.sub : '', '/']);
}

export default async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store');
  try {
    const action = req.query.action || 'session';
    if (!['GET', 'POST'].includes(req.method)) { res.setHeader('Allow', 'GET, POST'); throw httpError(405, 'Yöntem desteklenmiyor.'); }
    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) : {};
    if (action === 'login' && req.method === 'POST') return json(res, 200, await login(req, res, body));
    const active = await session(req, req.method !== 'GET');
    if (action === 'session' && req.method === 'GET') return json(res, 200, { username: active.username, csrf: active.csrf, storage: available(), environment: process.env.VERCEL_ENV || 'local' });
    if (action === 'catalog' && req.method === 'GET') return json(res, 200, await catalog());
    if (action === 'stats' && req.method === 'GET') return json(res, 200, summary(available() ? (await readDocument('stats.json'))?.value : null));
    // Fiyat ayarları: kayıtlı ayarlar + önizleme için kaynağın o anki has ve sarrafiye fiyatları (kuruş).
    if (action === 'prices' && req.method === 'GET') {
      const [stored, source] = await Promise.all([readRulesDocument(), fetchOzan().catch(() => null)]);
      return json(res, 200, { ...stored, defaults: DEFAULT_RULES, limits: RULE_LIMITS, source });
    }
    if (action === 'export' && req.method === 'GET') { res.setHeader('Content-Disposition', 'attachment; filename="alvera-katalog-yedegi.json"'); return json(res, 200, await catalog()); }
    if (req.method !== 'POST') throw httpError(405, 'Bu işlem POST gerektirir.');
    sameOrigin(req);
    if (action === 'logout') { await logout(req, res, active); return json(res, 200, { ok: true }); }
    if (action === 'password') { await changePassword(req, res, active, body); return json(res, 200, { ok: true }); }
    if (action === 'upload') {
      if (typeof body.data !== 'string' || body.data.length > 2900000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.data)) throw httpError(400, 'Fotoğraf geçersiz veya çok büyük.');
      const bytes = Buffer.from(body.data, 'base64');
      const type = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'image/jpeg' : bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? 'image/png' : bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : '';
      if (!type || bytes.length > 2100000 || bytes.length < 32) throw httpError(400, 'Sadece JPEG, PNG veya WebP yüklenebilir (en fazla 2 MB).');
      const current = await catalog();
      if (current.media.length >= 600) throw httpError(400, '600 fotoğraf sınırına ulaşıldı.');
      const photo = { ...(await savePhoto(bytes, type)), type, name: text(body.name, 140), width: Math.min(4000, Math.max(1, +body.width || 1)), height: Math.min(4000, Math.max(1, +body.height || 1)), uploadedAt: new Date().toISOString() };
      const saved = await updateCatalog(current.revision, value => { value.media.push(photo); });
      return json(res, 200, { photo, revision: saved.revision });
    }
    if (action === 'save') {
      let savedId = '';
      const result = await updateCatalog(body.revision, value => {
        if (value.products.length >= 300 && !body.product?.id) throw httpError(400, '300 ürün sınırına ulaşıldı.');
        const product = validProduct(body.product || {}, value);
        savedId = product.id;
        const index = value.products.findIndex(p => p.id === product.id);
        if (index < 0) value.products.push(product); else value.products[index] = product;
      });
      await announce(result, savedId);
      return json(res, 200, result);
    }
    // Toplu ekleme: her biri tek fotoğraflı, taslak ürünler. Tek istek, tek revizyon kontrolü; ürünler yayımlanmaz.
    if (action === 'bulk') return json(res, 200, await updateCatalog(body.revision, value => {
      const items = Array.isArray(body.products) ? body.products : [];
      if (!items.length || items.length > 20) throw httpError(400, 'Tek seferde 1 ile 20 ürün eklenebilir.');
      if (value.products.length + items.length > 300) throw httpError(400, '300 ürün sınırı aşılıyor.');
      for (const item of items) {
        if (!item || typeof item !== 'object' || typeof item.image !== 'string') throw httpError(400, 'Toplu ürün verisi geçersiz.');
        value.products.push(validProduct({ name: item.name, sku: item.sku, category: item.category, images: [item.image], visible: false }, value));
      }
    }));
    if (action === 'visibility') {
      const result = await updateCatalog(body.revision, value => {
        const product = value.products.find(p => p.id === body.id);
        if (!product || product.archived) throw httpError(404, 'Ürün bulunamadı.');
        if (body.visible && !product.images.length) throw httpError(400, 'Yayımlamadan önce en az bir fotoğraf ekleyin.');
        product.visible = !!body.visible; product.updatedAt = new Date().toISOString();
      });
      await announce(result, body.id);
      return json(res, 200, result);
    }
    if (action === 'archive' || action === 'restore') {
      const result = await updateCatalog(body.revision, value => {
        const product = value.products.find(p => p.id === body.id); if (!product) throw httpError(404, 'Ürün bulunamadı.');
        product.archived = action === 'archive'; if (product.archived) product.visible = false;
      });
      await announce(result, body.id);
      return json(res, 200, result);
    }
    // Kategori kapakları ve alt kategoriler. Silinen alt kategorideki ürünler kategoride kalır, alt kategorisi boşalır.
    if (action === 'taxonomy') return json(res, 200, await updateCatalog(body.revision, value => {
      value.taxonomy = validTaxonomy(body.taxonomy, value.taxonomy, value.media);
      for (const product of value.products) {
        if (product.sub && !value.taxonomy[product.category]?.subs.some(s => s.key === product.sub)) product.sub = '';
      }
    }));
    if (action === 'order') return json(res, 200, await updateCatalog(body.revision, value => {
      if (!Array.isArray(body.ids) || body.ids.length !== value.products.length || new Set(body.ids).size !== value.products.length || body.ids.some(id => !value.products.some(p => p.id === id))) throw httpError(400, 'Ürün sırası geçersiz.');
      body.ids.forEach((id, order) => { value.products.find(p => p.id === id).order = order; });
    }));
    if (action === 'prices') return json(res, 200, await saveRules(body.rules, active.username));
    if (action === 'prices-undo') return json(res, 200, await undoRules(active.username));
    if (action === 'settings') return json(res, 200, await updateCatalog(body.revision, value => { value.settings = validSettings(body.settings || {}, value.settings, value.media); }));
    if (action === 'import') return json(res, 200, await updateCatalog(body.revision, value => {
      const backup = body.backup;
      if (backup?.schema !== 1 || !Array.isArray(backup.products) || backup.products.length > 300 || !Array.isArray(backup.media) || backup.media.length > 600) throw httpError(400, 'Bu dosya Alvera katalog yedeği değil.');
      const media = backup.media.map(m => {
        if (!/^[\da-f-]{36}$/.test(m.id) || !(m.url?.startsWith('https://') && new URL(m.url).hostname.endsWith('.public.blob.vercel-storage.com') || !process.env.VERCEL && /^\/local-media\/[\da-f-]+\.(jpg|png|webp)$/.test(m.url))) throw httpError(400, 'Yedekte geçersiz fotoğraf bağlantısı var.');
        return { id: m.id, url: m.url, name: text(m.name, 140), type: text(m.type, 30), width: +m.width || 1, height: +m.height || 1, uploadedAt: text(m.uploadedAt, 40) };
      });
      if (new Set(media.map(m => m.id)).size !== media.length) throw httpError(400, 'Yedekte tekrar eden fotoğraf var.');
      const taxonomy = validTaxonomy(backup.taxonomy || {}, backup.taxonomy || {}, media);
      const merged = { products: [], media, taxonomy };
      const products = backup.products.map((p, order) => ({ ...validProduct({ ...p, id: undefined }, merged), archived: !!p.archived, visible: !!p.visible && !p.archived, order }));
      value.settings = validSettings(backup.settings || {}, defaults.settings, media);
      value.media = media; value.products = products; value.taxonomy = taxonomy;
    }));
    throw httpError(404, 'İşlem bulunamadı.');
  } catch (error) {
    const status = error.status || (error instanceof SyntaxError ? 400 : 503);
    if (status === 503) console.error('[manage]', req.query.action, error?.name, error?.message);
    return json(res, status, { error: error.status ? error.message : status === 400 ? 'İstek verisi geçersiz.' : 'İşlem tamamlanamadı. Biraz sonra yeniden deneyin.' });
  }
}
