// Sitenin herkese açık sayfaları için ortak yardımcılar: asıl adres, adres (slug) üretimi, HTML kaçışı.

// Asıl adres: arama motorlarına yalnızca bu adres bildirilir. Diğer adresler (eski Vercel adresi, www'suz alan adı)
// next.config.ts içinde buraya kalıcı yönlendirilir.
export const SITE = 'https://www.alverakuyumculuk.com';

const TR = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

// "Zarif Tektaş Yüzük (14 ayar)" → "zarif-tektas-yuzuk-14-ayar"
export function slugify(text, max = 60) {
  const lower = String(text ?? '').toLocaleLowerCase('tr-TR');
  const plain = [...lower].map((ch) => TR[ch] ?? ch).join('').normalize('NFKD').replace(/[̀-ͯ]/g, '');
  return plain.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/g, '');
}

// Ürün adresi: ad + kimliğin ilk 8 karakteri. Ad değişse de eski bağlantı kimlikten bulunur ve yenisine yönlenir.
export function productSlug(product) {
  const id = String(product?.id ?? '').slice(0, 8);
  const name = slugify(product?.name);
  return name ? `${name}-${id}` : id;
}
export const productPath = (product) => `/urun/${productSlug(product)}`;

export function findProductBySlug(products, slug) {
  const match = /(?:^|-)([0-9a-f]{8})$/.exec(String(slug ?? ''));
  if (!match) return null;
  return (products || []).find((p) => String(p.id).startsWith(match[1])) || null;
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

// JSON-LD gömerken </script> kaçışı.
export function jsonLd(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export const CATEGORY_ORDER = ['yuzuk', 'kupe', 'kolye', 'bileklik', 'bilezik', 'gerdanlik', 'cocuk', 'zincir', 'kolyeucu', 'alyans', 'pirlanta', 'yatirim', 'hediye', 'ozel'];

// Fiyat sayfaları: adres → fiyat kodu ve sayfa metinleri. Gramaj bilgileri piyasada kabul gören yaklaşık değerlerdir.
export const PRICE_PAGES = {
  'altin-fiyatlari': { code: null, title: 'Canlı Altın Fiyatları', short: 'Tüm fiyatlar' },
  'gram-altin-fiyati': { code: 'PGA', title: 'Gram Altın Fiyatı', short: 'Gram altın', note: '24 ayar, 1 gram.' },
  'ceyrek-altin-fiyati': { code: 'PC', title: 'Çeyrek Altın Fiyatı', short: 'Çeyrek altın', note: '22 ayar, yaklaşık 1,75 gram.' },
  'yarim-altin-fiyati': { code: 'PY', title: 'Yarım Altın Fiyatı', short: 'Yarım altın', note: '22 ayar, yaklaşık 3,5 gram.' },
  'tam-altin-fiyati': { code: 'PT', title: 'Tam (Teklik) Altın Fiyatı', short: 'Tam altın', note: '22 ayar, yaklaşık 7 gram.' },
  'ata-altin-fiyati': { code: 'PA', title: 'Ata Cumhuriyet Altını Fiyatı', short: 'Ata altın', note: '22 ayar, yaklaşık 7,2 gram.' },
  'has-altin-fiyati': { code: 'HAS', title: 'Has Altın Fiyatı', short: 'Has altın', note: 'Saf (995/1000) altının gram fiyatı.' },
  '22-ayar-bilezik-fiyati': { code: 'PB', title: '22 Ayar Bilezik Gram Fiyatı', short: '22 ayar bilezik', note: '22 ayar altının gram fiyatı; işçilik modele göre ayrıca eklenir.' },
};

