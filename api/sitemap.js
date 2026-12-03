// Site haritası: yalnızca asıl adres (www.alverakuyumculuk.com) ve gerçekten içeriği olan sayfalar listelenir.
import { catalog, publicCatalog } from '../lib/catalog.js';
import { SITE, PRICE_PAGES, productPath } from '../lib/site.js';

const xml = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const iso = (value) => (value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : '');

export function sitemapXml(value) {
  const data = value ? publicCatalog(value) : { products: [], taxonomy: {} };
  const urls = [];
  const add = (path, lastmod = '', changefreq = '', priority = '') => urls.push(`<url><loc>${xml(SITE + path)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${changefreq ? `<changefreq>${changefreq}</changefreq>` : ''}${priority ? `<priority>${priority}</priority>` : ''}</url>`);
  // Son değişiklik tarihi yalnızca katalogda gerçek bir kayıt varsa yazılır; tarih uydurulmaz.
  add('/', iso(value?.updatedAt), 'daily', '1.0');
  for (const slug of Object.keys(PRICE_PAGES)) add('/' + slug, '', 'hourly', slug === 'altin-fiyatlari' ? '0.9' : '0.8');
  const categoriesUsed = [...new Set(data.products.map((p) => p.category))].filter((key) => /^[a-z]+$/.test(key));
  for (const key of categoriesUsed) {
    const items = data.products.filter((p) => p.category === key);
    add('/kategori/' + key, iso(items.map((p) => p.updatedAt).sort().at(-1)), 'weekly', '0.7');
    for (const sub of data.taxonomy?.[key]?.subs || []) {
      const inSub = items.filter((p) => p.sub === sub.key);
      if (inSub.length) add(`/kategori/${key}/${sub.key}`, iso(inSub.map((p) => p.updatedAt).sort().at(-1)), 'weekly', '0.6');
    }
  }
  for (const p of data.products) add(productPath(p), iso(p.updatedAt), 'monthly', '0.6');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const value = await catalog().catch(() => null);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600');
  return res.status(200).send(sitemapXml(value));
}
