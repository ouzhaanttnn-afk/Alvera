import { randomUUID } from 'node:crypto';
import { readDocument, mutateDocument, httpError } from './storage.js';
import { SITE, slugify } from './site.js';

// Sıra, sitedeki kategori menüsünün sırasıdır.
export const categories = { yuzuk: 'Yüzük', kupe: 'Küpe', kolye: 'Kolye', bileklik: 'Bileklik', bilezik: 'Bilezik', gerdanlik: 'Gerdanlık', cocuk: 'Çocuk', zincir: 'Zincir', kolyeucu: 'Kolye Ucu', alyans: 'Alyans', pirlanta: 'Pırlanta', yatirim: 'Yatırım Altınları', hediye: 'Hediye', ozel: 'Özel seçki' };
export const defaults = { schema: 1, revision: '', updatedAt: null, products: [], media: [], settings: { phone: '0312 390 24 25', whatsapp: '905334853040', address: "Cengizhan Mah., Natoyolu Cad. No:209/C, Mamak / Ankara", mapsUrl: "https://www.google.com/maps/search/?api=1&query=Cengizhan%20Mah.%2C%20Natoyolu%20Cad.%20No%3A209%2FC%2C%20Mamak%20%2F%20Ankara", instagram: 'alvera_kuyumculuk', hours: '', storeImage: '', heroSubtitle: "Altın ve pırlanta seçkimizi keşfedin. Kendiniz için bir parça, sevdikleriniz için anlamlı bir hediye.", introText: "Bir mücevherin görünümü kadar ayarı, ağırlığı ve kullanım rahatlığı da önemlidir. Modelleri mağazamızda karşılaştırabilir, ürün bilgilerini inceleyerek karar verebilirsiniz.", googleRating: '', googleReviewCount: '', siteUrl: SITE }, taxonomy: {} };
export const text = (value, max = 200) => String(value ?? '').trim().slice(0, max);
// Upgrade only the old built-in contact/copy values, never custom shop settings.
// Reads remain side-effect-free; a normal authorized save persists the upgrade.
function upgradeDefaults(value) {
  // Kategori yapısı (kapak + alt kategoriler) eski kayıtta yoksa boş başlar.
  if (!value.taxonomy || typeof value.taxonomy !== 'object') value.taxonomy = {};
  const settings = value.settings;
  if (!settings) return value;
  // Eski Vercel adresi asıl alan adına çevrilir (site haritası ve paylaşım bağlantıları doğru adresi göstersin).
  if (!settings.siteUrl || /\.vercel\.app$/i.test(settings.siteUrl.replace(/\/$/, '')) || /^https:\/\/alverakuyumculuk\.com\/?$/.test(settings.siteUrl)) settings.siteUrl = SITE;
  if (settings.address === 'Mamak, Natoyolu Cad. No:417, Ankara') {
    settings.address = defaults.settings.address;
    settings.mapsUrl = defaults.settings.mapsUrl;
  }
  if (settings.address === defaults.settings.address && settings.mapsUrl === 'https://www.google.com/maps/search/?api=1&query=Alvera%20Kuyumculuk%20Natoyolu%20Ankara') settings.mapsUrl = defaults.settings.mapsUrl;
  if (['Kendiniz için, sevdiğiniz biri için. Aradığınız parçayı birlikte seçelim.', "Günlük bir zarafet, özel bir hediye. Altın ve pırlanta seçkimizi yakından tanıyın."].includes(settings.heroSubtitle)) settings.heroSubtitle = defaults.settings.heroSubtitle;
  if (['Ne alacağınıza karar vermiş olmanız gerekmiyor. Mağazada birlikte bakabilir, modelleri karşılaştırabilir, aklınıza takılanları sorabilirsiniz.', "Mücevheri yakından görmek başka. Natoyolu’ndaki mağazamızda modelleri deneyin; ayarını, ağırlığını ve fiyatını birlikte konuşalım."].includes(settings.introText)) settings.introText = defaults.settings.introText;
  return value;
}
export async function catalog() { return upgradeDefaults((await readDocument('catalog.json'))?.value || structuredClone(defaults)); }
export function publicCatalog(value) {
  const products = value.products.filter(p => p.visible && !p.archived).sort((a, b) => a.order - b.order);
  const taxonomy = publicTaxonomy(value.taxonomy, value.media);
  const covers = Object.values(taxonomy).flatMap(t => [t.cover, ...t.subs.map(s => s.cover)]).filter(Boolean);
  const needed = new Set(products.flatMap(p => p.images).concat(value.settings.storeImage, covers));
  return { revision: value.revision, settings: value.settings, products, media: value.media.filter(m => needed.has(m.id)), categories, taxonomy };
}
export function validSettings(input, current, media) {
  const settings = { ...current };
  for (const key of ['phone', 'whatsapp', 'address', 'mapsUrl', 'instagram', 'hours', 'heroSubtitle', 'introText', 'googleRating', 'googleReviewCount', 'siteUrl', 'storeImage']) if (key in input) settings[key] = text(input[key], ['introText', 'heroSubtitle'].includes(key) ? 800 : 300);
  if (!/^\+?[0-9 ()-]{7,24}$/.test(settings.phone)) throw httpError(400, 'Telefon numarasını kontrol edin.');
  settings.whatsapp = settings.whatsapp.replace(/\D/g, '');
  if (!/^[1-9]\d{9,14}$/.test(settings.whatsapp)) throw httpError(400, 'WhatsApp numarası ülke koduyla girilmeli. Örnek: 90533…');
  settings.instagram = settings.instagram.replace(/^@/, '');
  if (!/^[\w.]{1,30}$/.test(settings.instagram)) throw httpError(400, 'Instagram kullanıcı adı geçersiz.');
  if (!settings.address) throw httpError(400, 'Mağaza adresi gerekli.');
  for (const key of ['mapsUrl', 'siteUrl']) {
    try { const url = new URL(settings[key]); if (url.protocol !== 'https:' || url.username || url.password) throw new Error(); if (key === 'siteUrl') settings[key] = url.origin; }
    catch { throw httpError(400, 'Harita ve site bağlantıları https:// ile başlamalı.'); }
  }
  if (settings.googleRating && (!/^\d(?:\.\d)?$/.test(settings.googleRating) || +settings.googleRating > 5)) throw httpError(400, 'Google puanı 0 ile 5 arasında olmalı.');
  if (settings.googleReviewCount && !/^\d{1,7}$/.test(settings.googleReviewCount)) throw httpError(400, 'Yorum sayısı geçersiz.');
  if (settings.storeImage && !media.some(m => m.id === settings.storeImage)) throw httpError(400, 'Mağaza fotoğrafı bulunamadı.');
  return upgradeDefaults({ settings }).settings;
}
export async function updateCatalog(revision, mutate) {
  return mutateDocument('catalog.json', defaults, async value => {
    if (revision !== value.revision) throw httpError(409, 'Başka bir sekmede değişiklik yapıldı. Sayfayı yenileyip yeniden deneyin; değişiklikleriniz kaydedilmedi.');
    upgradeDefaults(value);
    await mutate(value);
    value.revision = randomUUID(); value.updatedAt = new Date().toISOString();
    return value;
  });
}
// ---- Kategori kapakları ve alt kategoriler ----
// taxonomy = { yuzuk: { cover: '<fotoğraf kimliği>' | '', subs: [{ key: 'tektas', name: 'Tektaş', cover: '' }] } }
// Alt kategori anahtarı adresi belirler (/kategori/yuzuk/tektas) ve sonradan ad değişse de sabit kalır.
export const SUB_LIMIT = 24;
export function publicTaxonomy(taxonomy, media = []) {
  const known = new Set(media.map(m => m.id));
  const out = {};
  for (const key of Object.keys(categories)) {
    const item = taxonomy?.[key] || {};
    const subs = Array.isArray(item.subs) ? item.subs : [];
    out[key] = {
      cover: known.has(item.cover) ? item.cover : '',
      subs: subs.filter(s => s && /^[a-z0-9-]{1,40}$/.test(s.key) && s.name).map(s => ({ key: s.key, name: String(s.name), cover: known.has(s.cover) ? s.cover : '' })),
    };
  }
  return out;
}
export function validTaxonomy(input, current, media) {
  if (!input || typeof input !== 'object') throw httpError(400, 'Kategori bilgileri geçersiz.');
  const known = new Set(media.map(m => m.id));
  const out = {};
  for (const key of Object.keys(categories)) {
    const item = input[key] || {};
    const cover = text(item.cover, 40);
    if (cover && !known.has(cover)) throw httpError(400, 'Kategori kapak fotoğrafı bulunamadı.');
    const raw = Array.isArray(item.subs) ? item.subs : [];
    if (raw.length > SUB_LIMIT) throw httpError(400, `Bir kategoride en fazla ${SUB_LIMIT} alt kategori olabilir.`);
    const oldKeys = new Set((current?.[key]?.subs || []).map(s => s.key));
    const used = new Set();
    const subs = raw.map(sub => {
      const name = text(sub?.name, 40);
      if (!name) throw httpError(400, `${categories[key]} için alt kategori adı boş olamaz.`);
      const subCover = text(sub?.cover, 40);
      if (subCover && !known.has(subCover)) throw httpError(400, 'Alt kategori kapak fotoğrafı bulunamadı.');
      // Var olan alt kategori anahtarını korur (adres değişmesin); yenisi addan üretilir.
      let subKey = oldKeys.has(sub?.key) ? sub.key : slugify(name, 40);
      if (!subKey) throw httpError(400, `"${name}" adından adres üretilemedi; harf veya rakam kullanın.`);
      for (let n = 2; used.has(subKey); n++) subKey = `${slugify(name, 36)}-${n}`;
      used.add(subKey);
      return { key: subKey, name, cover: subCover };
    });
    out[key] = { cover, subs };
  }
  return out;
}

export function validProduct(input, value) {
  const old = input.id && value.products.find(p => p.id === input.id);
  if (input.id && !old) throw httpError(404, 'Ürün bulunamadı.');
  const images = [...new Set(Array.isArray(input.images) ? input.images : [])].slice(0, 8);
  if (images.some(id => !value.media.some(m => m.id === id))) throw httpError(400, 'Ürün fotoğrafı bulunamadı.');
  // Ürün kodu ya da ad: en az biri gerekli. Yalnızca kod girilirse ad olarak kod kullanılır.
  const sku = text(input.sku, 60);
  const name = text(input.name, 120) || sku;
  if (!name) throw httpError(400, 'Ürün kodu ya da ürün adı gerekli.');
  if (!categories[input.category]) throw httpError(400, 'Ürün kategorisini seçin.');
  if (input.visible && !images.length) throw httpError(400, 'Yayımlamadan önce en az bir fotoğraf ekleyin.');
  const sub = text(input.sub, 40);
  if (sub && !(value.taxonomy?.[input.category]?.subs || []).some(s => s.key === sub)) throw httpError(400, 'Seçilen alt kategori bu kategoride yok.');
  return { id: old?.id || randomUUID(), name, category: input.category, sub, metal: text(input.metal, 100), description: text(input.description, 1600), sku, images, visible: !!input.visible, archived: old?.archived || false, order: old?.order ?? value.products.length, createdAt: old?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
}
