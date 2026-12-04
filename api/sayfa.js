// Sunucuda hazırlanan herkese açık sayfalar: kategori, alt kategori, ürün ve fiyat sayfaları.
// Arama motorları içeriği JavaScript çalıştırmadan görür. Ürün ve fiyat uydurulmaz: yalnızca yayımlanmış ürünler
// ve fiyat servisinin hesapladığı fiyatlar gösterilir.
import { catalog, defaults, categories, publicCatalog } from '../lib/catalog.js';
import { SITE, CATEGORY_ORDER, PRICE_PAGES, escapeHtml as e, jsonLd, productPath, productSlug, findProductBySlug } from '../lib/site.js';
import { currentPrices } from './prices.js';

const ASSET_V = '20261205';
const trMoney = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const trTime = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

async function loadCatalog() {
  try { return publicCatalog(await catalog()); }
  catch (error) { console.error('[sayfa] katalog', error?.message); return publicCatalog(structuredClone(defaults)); }
}

// ---------- Ortak parçalar ----------
function page({ title, description, path, body, jsonld = [], robots = '', image = '', scripts = [] }) {
  const url = SITE + path;
  const og = image || SITE + '/assets/alvera-og.png';
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="theme-color" content="#EFE4D8" />
<title>${e(title)}</title>
<meta name="description" content="${e(description)}" />
${robots ? `<meta name="robots" content="${e(robots)}" />` : `<link rel="canonical" href="${e(url)}" />`}
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Alvera Kuyumculuk" />
<meta property="og:locale" content="tr_TR" />
<meta property="og:title" content="${e(title)}" />
<meta property="og:description" content="${e(description)}" />
<meta property="og:url" content="${e(url)}" />
<meta property="og:image" content="${e(og)}" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" href="/assets/alvera-monogram.svg" type="image/svg+xml" />
<link rel="preload" href="/assets/fonts/manrope-latin.woff2" as="font" type="font/woff2" crossorigin />
<link rel="stylesheet" href="/fonts.css?v=20261101-order" />
<link rel="stylesheet" href="/kategori.css?v=${ASSET_V}" />
${jsonld.map((d) => `<script type="application/ld+json">${jsonLd(d)}</script>`).join('\n')}
${scripts.map((src) => `<script src="${e(src)}?v=${ASSET_V}" defer></script>`).join('\n')}
</head>
<body>
<a class="k-skip" href="#k-main">İçeriğe geç</a>
${body}
</body>
</html>`;
}

function header(settings) {
  const wa = 'https://wa.me/' + e(settings.whatsapp || '905334853040');
  return `<header class="k-header">
  <a class="k-back" href="/"><span aria-hidden="true">←</span> Ana sayfa</a>
  <a class="k-brand" href="/" aria-label="Alvera Kuyumculuk ana sayfa"><img src="/assets/alvera-wordmark.svg" alt="Alvera Kuyumculuk" width="1010" height="360" /></a>
  <a class="k-call" href="${wa}" target="_blank" rel="noopener noreferrer">Mağazaya yaz</a>
</header>`;
}

function tabs(data, current) {
  // Yalnızca yayımlanmış ürünü olan kategoriler (ve açık olan sayfa) menüde görünür: boş sayfaya bağlantı verilmez.
  const links = CATEGORY_ORDER.filter((k) => categories[k] && (k === current || data.products.some((p) => p.category === k))).map((k) => {
    const count = data.products.filter((p) => p.category === k).length;
    return `<a class="k-nav-link" href="/kategori/${k}"${k === current ? ' aria-current="page"' : ''}>${e(categories[k])}${count ? `<span class="k-nav-count">${count}</span>` : ''}</a>`;
  }).join('');
  return `<nav class="k-nav" aria-label="Kategoriler"><div class="k-nav-inner">${links}<a class="k-nav-link k-nav-price" href="/altin-fiyatlari">Altın fiyatları</a></div></nav>`;
}

function crumbs(items) {
  const html = items.map(([name, href], i) => (i < items.length - 1 ? `<a href="${e(href)}">${e(name)}</a><span aria-hidden="true">›</span>` : `<span aria-current="page">${e(name)}</span>`)).join('');
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + href })) };
  return { html: `<nav class="k-crumbs" aria-label="Sayfa yolu">${html}</nav>`, ld };
}

function priceLinks(current = '') {
  const links = Object.entries(PRICE_PAGES).map(([slug, p]) => `<a href="/${slug}"${slug === current ? ' aria-current="page"' : ''}>${e(p.short)}</a>`).join('');
  return `<nav class="k-pricelinks" aria-label="Altın fiyat sayfaları"><p class="k-eyebrow">ALTIN FİYATLARI</p><div>${links}</div></nav>`;
}

function dock(settings) {
  const tel = String(settings.phone || '').replace(/[^\d+]/g, '');
  return `<nav class="k-dock" aria-label="Mağazaya hızlı ulaşın">
  <a class="k-dock-primary" href="https://wa.me/${e(settings.whatsapp || '905334853040')}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
  <a href="tel:${e(tel)}">Ara</a>
  <a href="${e(settings.mapsUrl || defaults.settings.mapsUrl)}" target="_blank" rel="noopener noreferrer">Yol tarifi</a>
</nav>`;
}

function footer(settings, priceSlug) {
  return dock(settings) + `<footer class="k-footer k-footer-rich">
  ${priceLinks(priceSlug)}
  <div class="k-store">
    <p class="k-eyebrow">MAĞAZAMIZ</p>
    <p><strong>Alvera Kuyumculuk</strong><br />${e(settings.address || defaults.settings.address)}</p>
    <p><a href="tel:${e(String(settings.phone || '').replace(/[^\d+]/g, ''))}">${e(settings.phone || '')}</a>${settings.hours ? ` · ${e(settings.hours)}` : ''}</p>
    <p><a href="${e(settings.mapsUrl || defaults.settings.mapsUrl)}" target="_blank" rel="noopener noreferrer">Yol tarifi</a> · <a href="https://www.instagram.com/${e(settings.instagram || 'alvera_kuyumculuk')}/" target="_blank" rel="noopener noreferrer">Instagram</a> · <a href="/">Ana sayfa</a></p>
  </div>
</footer>`;
}

const photoOf = (data, id) => data.media.find((m) => m.id === id);

// Ürün kartı: büyük fotoğraf + ürün kodu. Dokununca WhatsApp'ta "<kod> kodlu ürün" mesajı hazır açılır.
function card(data, p, i) {
  const photo = photoOf(data, p.images[0]);
  const code = p.sku || p.name;
  const message = `Merhaba, ${code} kodlu ürün hakkında bilgi almak istiyorum. ${SITE}${productPath(p)}`;
  const wa = 'https://wa.me/' + (data.settings.whatsapp || '905334853040') + '?text=' + encodeURIComponent(message);
  const img = photo
    ? `<img src="${e(photo.url)}" alt="${e(p.name)}" width="${+photo.width || 800}" height="${+photo.height || 1000}" ${i < 4 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" />`
    : '<img src="/assets/alvera-monogram.svg" alt="" width="480" height="420" />';
  const showName = p.sku && p.name && p.name !== p.sku;
  return `<a class="k-card" href="${e(wa)}" target="_blank" rel="noopener noreferrer" aria-label="${e(code)} kodlu ürünü WhatsApp'tan sor" data-product="${e(productSlug(p))}" data-order="${+p.order || 0}" data-created="${e(p.createdAt || '')}" data-name="${e(code)}">
<span class="k-card-photo">${img}</span>
<span class="k-card-copy"><strong class="k-card-code">${e(code)}</strong>${showName ? `<span class="k-card-name">${e(p.name)}</span>` : ''}${p.metal ? `<span class="k-card-metal">${e(p.metal)}</span>` : ''}<span class="k-card-ask">WhatsApp'tan bilgi al</span></span>
</a>`;
}

function notFound(data, message = 'Aradığınız sayfa bulunamadı.') {
  return page({
    title: 'Sayfa bulunamadı | Alvera Kuyumculuk',
    description: message,
    path: '/',
    robots: 'noindex',
    body: `${header(data.settings)}${tabs(data, '')}<main id="k-main" class="k-main"><div class="k-head"><p class="k-eyebrow">404</p><h1 class="k-title">Bulunamadı</h1><p class="k-lead">${e(message)} Kategorilerden birini seçebilir ya da ana sayfaya dönebilirsiniz.</p></div><p><a class="k-button" href="/">Ana sayfaya dön</a></p></main>${footer(data.settings)}`,
  });
}

// ---------- Kategori ve alt kategori ----------
function categoryPage(data, key, subKey) {
  const label = categories[key];
  const tax = data.taxonomy?.[key] || { cover: '', subs: [] };
  const sub = subKey ? tax.subs.find((s) => s.key === subKey) : null;
  const all = data.products.filter((p) => p.category === key);
  const products = sub ? all.filter((p) => p.sub === sub.key) : all;
  const name = sub ? `${sub.name}` : label;
  const path = sub ? `/kategori/${key}/${sub.key}` : `/kategori/${key}`;
  const items = [['Ana sayfa', '/'], [label, `/kategori/${key}`]];
  if (sub) items.push([sub.name, path]);
  const bc = crumbs(items);
  const coverId = (sub && sub.cover) || (!sub && tax.cover) || '';
  const cover = coverId ? photoOf(data, coverId) : null;
  const chips = tax.subs.length
    ? `<nav class="k-subs" aria-label="${e(label)} alt kategorileri"><a href="/kategori/${key}"${!sub ? ' aria-current="page"' : ''}>Tümü <span>${all.length}</span></a>${tax.subs.map((s) => `<a href="/kategori/${key}/${s.key}"${sub?.key === s.key ? ' aria-current="page"' : ''}>${e(s.name)} <span>${all.filter((p) => p.sub === s.key).length}</span></a>`).join('')}</nav>`
    : '';
  const title = sub ? `${sub.name} – ${label} Modelleri | Alvera Kuyumculuk Mamak` : `${label} Modelleri | Alvera Kuyumculuk Mamak, Ankara`;
  const description = `Alvera Kuyumculuk ${name.toLocaleLowerCase('tr-TR')} modelleri${products.length ? ` (${products.length} model)` : ''}. Natoyolu, Mamak/Ankara. Ayar, gram ve güncel fiyat için mağazamıza danışın.`;
  const wa = 'https://wa.me/' + (data.settings.whatsapp || '905334853040') + '?text=' + encodeURIComponent(`Merhaba, ${name} modelleri hakkında bilgi almak istiyorum.`);
  const list = products.length
    ? `<div class="k-tools"><p class="k-count">${products.length} Ürün Bulundu</p><label class="k-sort">Sırala <select data-k-sort><option value="onerilen">Önerilen sıra</option><option value="yeni">En yeni</option><option value="az">A'dan Z'ye</option></select></label></div><div class="k-grid" data-k-grid>${products.map((p, i) => card(data, p, i)).join('')}</div>`
    : `<section class="k-empty"><h2>Bu ${sub ? 'bölümdeki' : 'kategorideki'} modeller yakında burada.</h2><p>Mağazamızdaki güncel modelleri sormak için bize yazabilir ya da uğrayabilirsiniz.</p><a class="k-button" href="${e(wa)}" target="_blank" rel="noopener noreferrer">WhatsApp'tan sor</a><a class="k-link" href="/#iletisim">Mağaza bilgileri</a></section>`;
  const itemList = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${name} modelleri`, url: SITE + path, isPartOf: { '@type': 'WebSite', name: 'Alvera Kuyumculuk', url: SITE }, mainEntity: { '@type': 'ItemList', numberOfItems: products.length, itemListElement: products.slice(0, 50).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + productPath(p), name: p.name })) } };
  const body = `${header(data.settings)}${tabs(data, key)}
${cover ? `<div class="k-banner"><img src="${e(cover.url)}" alt="${e(name)}" width="${+cover.width || 1600}" height="${+cover.height || 500}" fetchpriority="high" /></div>` : ''}
<main id="k-main" class="k-main k-catalog">
${bc.html}
<div class="k-head"><h1 class="k-title">${e(name)}</h1>
${products.length ? '<p class="k-lead">Beğendiğiniz modelin üzerine dokunun; ürün kodu WhatsApp mesajına hazır yazılır.</p>' : ''}</div>
${chips}
${list}
</main>
${footer(data.settings)}`;
  return page({ title, description, path, body, jsonld: [bc.ld, itemList], image: cover?.url || (products[0] && photoOf(data, products[0].images[0])?.url) || '', robots: products.length ? '' : 'noindex, follow', scripts: ['/kategori.js'] });
}

// ---------- Ürün ----------
function productPage(data, p) {
  const label = categories[p.category] || 'Seçki';
  const sub = p.sub ? data.taxonomy?.[p.category]?.subs.find((s) => s.key === p.sub) : null;
  const items = [['Ana sayfa', '/'], [label, `/kategori/${p.category}`]];
  if (sub) items.push([sub.name, `/kategori/${p.category}/${sub.key}`]);
  items.push([p.name, productPath(p)]);
  const bc = crumbs(items);
  const photos = p.images.map((id) => photoOf(data, id)).filter(Boolean);
  const main = photos[0];
  const link = SITE + productPath(p);
  const wa = 'https://wa.me/' + (data.settings.whatsapp || '905334853040') + '?text=' + encodeURIComponent(`Merhaba, ${p.name}${p.sku ? ` (${p.sku})` : ''} hakkında bilgi almak istiyorum. ${link}`);
  const related = data.products.filter((x) => x.category === p.category && x.id !== p.id).slice(0, 4);
  const description = (p.description || `${p.name}. ${label} modeli.`).replace(/\s+/g, ' ').slice(0, 155) + ' Alvera Kuyumculuk, Mamak/Ankara.';
  const ld = { '@context': 'https://schema.org', '@type': 'Product', name: p.name, url: link, image: photos.map((m) => m.url), description: p.description || undefined, sku: p.sku || undefined, category: sub ? `${label} > ${sub.name}` : label, brand: { '@type': 'Brand', name: 'Alvera Kuyumculuk' }, material: p.metal || undefined };
  const body = `${header(data.settings)}${tabs(data, p.category)}
<main id="k-main" class="k-main">
${bc.html}
<article class="k-product">
  <div class="k-product-media">
    ${main ? `<img class="k-product-photo" data-k-photo src="${e(main.url)}" alt="${e(p.name)}" width="${+main.width || 800}" height="${+main.height || 1000}" fetchpriority="high" />` : '<img class="k-product-photo" src="/assets/alvera-monogram.svg" alt="" width="480" height="420" />'}
    ${photos.length > 1 ? `<div class="k-thumbs">${photos.map((m, i) => `<button type="button" class="k-thumb" data-src="${e(m.url)}" aria-label="${i + 1}. fotoğrafı göster" aria-pressed="${i === 0}"><img src="${e(m.url)}" alt="" loading="lazy" /></button>`).join('')}</div>` : ''}
  </div>
  <div class="k-product-copy">
    <p class="k-eyebrow">${e(sub ? `${label} / ${sub.name}` : label)}${p.sku ? ` / ${e(p.sku)}` : ''}</p>
    <h1 class="k-title k-product-title">${e(p.name)}</h1>
    ${p.metal ? `<p class="k-metal">${e(p.metal)}</p>` : ''}
    ${p.description ? `<p class="k-desc">${e(p.description)}</p>` : ''}
    <a class="k-button" href="${e(wa)}" target="_blank" rel="noopener noreferrer">Bu ürünü mağazaya sor <span aria-hidden="true">→</span></a>
    <p class="k-note">Güncel fiyat ve mağazadaki seçenekler için bize yazın. Bu işlem sipariş oluşturmaz.</p>
    <button class="k-share" type="button" data-k-share data-url="${e(link)}" data-title="${e(p.name)}">Ürün bağlantısını paylaş</button>
    <span class="k-share-status" data-k-share-status role="status"></span>
  </div>
</article>
${related.length ? `<section class="k-related"><h2>Benzer modeller</h2><div class="k-grid">${related.map((x, i) => card(data, x, i + 4)).join('')}</div><p><a class="k-link" href="/kategori/${p.category}">Tüm ${e(label.toLocaleLowerCase('tr-TR'))} modelleri →</a></p></section>` : ''}
</main>
${footer(data.settings)}`;
  return page({ title: `${p.name} | ${label} | Alvera Kuyumculuk`, description, path: productPath(p), body, jsonld: [bc.ld, ld], image: main?.url, scripts: ['/urun.js'] });
}

// ---------- Fiyat sayfaları ----------
const amount = (v) => { const n = Number(String(v).replaceAll('.', '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null; };
const money = (v) => { const n = amount(v); return n === null ? '—' : trMoney.format(n) + ' ₺'; };
const ROW_ORDER = ['HAS', 'PGA', 'PC', 'PY', 'PT', 'PA', 'PB'];
const ROW_SLUG = Object.fromEntries(Object.entries(PRICE_PAGES).filter(([, p]) => p.code).map(([slug, p]) => [p.code, slug]));

function pricePage(data, slug, prices) {
  const meta = PRICE_PAGES[slug];
  const rows = (prices?.prices || []).filter((p) => ROW_ORDER.includes(p.code)).sort((a, b) => ROW_ORDER.indexOf(a.code) - ROW_ORDER.indexOf(b.code));
  const focus = meta.code ? rows.find((r) => r.code === meta.code) : null;
  const when = prices?.source_updated_at ? trTime.format(new Date(prices.source_updated_at)) : '';
  const status = !prices ? 'Fiyatlar şu anda alınamıyor. Lütfen biraz sonra yeniden deneyin ya da mağazamıza sorun.'
    : prices.stale ? `Kaynağa şu an ulaşılamıyor · Son alınan veri: ${when}` : `Son güncelleme: ${when} · Sayfa açıkken otomatik yenilenir`;
  const bc = crumbs(meta.code ? [['Ana sayfa', '/'], ['Altın fiyatları', '/altin-fiyatlari'], [meta.title, '/' + slug]] : [['Ana sayfa', '/'], ['Altın fiyatları', '/altin-fiyatlari']]);
  const table = rows.length
    ? `<table class="k-ptable"><thead><tr><th scope="col">Altın türü</th><th scope="col">Alış</th><th scope="col">Satış</th></tr></thead><tbody>${rows.map((r) => `<tr data-code="${e(r.code)}"${r.code === meta.code ? ' class="is-focus"' : ''}><th scope="row">${ROW_SLUG[r.code] ? `<a href="/${ROW_SLUG[r.code]}">${e(r.name)}</a>` : e(r.name)}</th><td data-k-buy>${money(r.buy)}</td><td data-k-sell>${money(r.sell)}</td></tr>`).join('')}</tbody></table>`
    : '';
  const hero = focus
    ? `<div class="k-pcard" data-code="${e(focus.code)}"><div><span>Alış</span><strong data-k-buy>${money(focus.buy)}</strong></div><div><span>Satış</span><strong data-k-sell>${money(focus.sell)}</strong></div></div>`
    : '';
  const lead = meta.code
    ? `Alvera Kuyumculuk'ta bugünkü ${meta.short.toLocaleLowerCase('tr-TR')} alış ve satış fiyatı. ${meta.note || ''}`
    : 'Gram, çeyrek, yarım, tam, ata ve has altının güncel alış ve satış fiyatları. Natoyolu, Mamak/Ankara.';
  const title = meta.code ? `${meta.title} Bugün – Canlı | Alvera Kuyumculuk Mamak` : 'Canlı Altın Fiyatları – Gram, Çeyrek, Tam | Alvera Kuyumculuk Mamak';
  const description = meta.code
    ? `Bugünkü ${meta.short.toLocaleLowerCase('tr-TR')} fiyatı: canlı alış ve satış. ${meta.note || ''} Alvera Kuyumculuk, Natoyolu Mamak/Ankara.`
    : 'Canlı altın fiyatları: gram, çeyrek, yarım, tam, ata ve has altın alış-satış. Otomatik yenilenir. Alvera Kuyumculuk, Natoyolu Mamak/Ankara.';
  const wa = 'https://wa.me/' + (data.settings.whatsapp || '905334853040') + '?text=' + encodeURIComponent(meta.code ? `Merhaba, ${meta.short} fiyatı hakkında bilgi almak istiyorum.` : 'Merhaba, altın fiyatları hakkında bilgi almak istiyorum.');
  const webpage = { '@context': 'https://schema.org', '@type': 'WebPage', name: meta.title, url: SITE + '/' + slug, dateModified: prices?.source_updated_at || undefined, about: { '@type': 'JewelryStore', name: 'Alvera Kuyumculuk', address: data.settings.address, telephone: data.settings.phone, url: SITE } };
  const body = `${header(data.settings)}
<main id="k-main" class="k-main k-pricepage" data-k-live>
${bc.html}
<div class="k-head"><p class="k-eyebrow">CANLI FİYAT · MAMAK / ANKARA</p><h1 class="k-title">${e(meta.title)}</h1><p class="k-lead">${e(lead)}</p></div>
${hero}
<p class="k-pstatus" data-k-status role="status">${e(status)}</p>
${table}
<p class="k-note">Gösterilen değerler bilgilendirme amaçlıdır ve anlık değişebilir. İşlem anındaki kesin fiyat için mağazamıza danışın. Ziynet ve takılarda işçilik ayrıca eklenebilir.</p>
<p class="k-cta"><a class="k-button" href="${e(wa)}" target="_blank" rel="noopener noreferrer">WhatsApp'tan fiyat sor</a> <a class="k-link" href="tel:${e(String(data.settings.phone || '').replace(/[^\d+]/g, ''))}">Mağazayı ara</a></p>
<section class="k-info">
  <h2>${e(meta.code ? meta.short : 'Altın')} fiyatı nasıl oluşur?</h2>
  <p>Altın fiyatları, uluslararası ons altın fiyatına ve dolar kuruna bağlı olarak gün içinde değişir. <strong>Alış</strong>, mağazanın sizden aldığı fiyattır; <strong>satış</strong>, mağazanın size sattığı fiyattır. ${e(meta.note || 'Gram altın 24 ayar, bilezik ve ziynet altınları 22 ayardır.')}</p>
  <h2>Mamak'ta ${e(meta.code ? meta.short.toLocaleLowerCase('tr-TR') : 'altın')} almak ya da bozdurmak için</h2>
  <p>Alvera Kuyumculuk, ${e(data.settings.address || defaults.settings.address)} adresindedir. Buradaki fiyatlar bilgilendirme amaçlıdır; işlem anındaki kesin fiyatı ve stok durumunu öğrenmek için ${e(data.settings.phone || '')} numarasını arayabilir ya da WhatsApp'tan yazabilirsiniz.</p>
</section>
</main>
${footer(data.settings, slug)}`;
  return page({ title, description, path: '/' + slug, body, jsonld: [bc.ld, webpage], scripts: prices ? ['/fiyat-sayfa.js'] : [] });
}

function send(res, status, html, cache) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  return res.status(status).send(html);
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return res.status(405).end(); }
  const q = req.query || {};
  const data = await loadCatalog();
  const cache = 'public, s-maxage=60, stale-while-revalidate=300';

  if (q.tur === 'kategori') {
    const key = String(q.k || '');
    if (!categories[key]) return send(res, 404, notFound(data, 'Bu kategori bulunamadı.'), cache);
    // Eski paylaşım bağlantısı (?urun=<kimlik>) ürün sayfasına yönlenir.
    const legacy = q.urun && data.products.find((p) => p.id === String(q.urun));
    if (legacy) { res.setHeader('Location', productPath(legacy)); res.setHeader('Cache-Control', cache); return res.status(301).end(); }
    const sub = q.alt ? String(q.alt) : '';
    if (sub && !data.taxonomy?.[key]?.subs.some((s) => s.key === sub)) return send(res, 404, notFound(data, 'Bu alt kategori bulunamadı.'), cache);
    return send(res, 200, categoryPage(data, key, sub), cache);
  }
  if (q.tur === 'urun') {
    const slug = String(q.u || '');
    const product = findProductBySlug(data.products, slug);
    if (!product) return send(res, 404, notFound(data, 'Bu ürün bulunamadı ya da artık sergilenmiyor.'), cache);
    if (productSlug(product) !== slug) { res.setHeader('Location', productPath(product)); res.setHeader('Cache-Control', cache); return res.status(301).end(); }
    return send(res, 200, productPage(data, product), cache);
  }
  if (q.tur === 'fiyat') {
    const slug = String(q.f || '');
    if (!PRICE_PAGES[slug]) return send(res, 404, notFound(data), cache);
    const prices = await currentPrices().catch(() => null);
    return send(res, 200, pricePage(data, slug, prices), prices && !prices.stale ? 'public, s-maxage=15, stale-while-revalidate=30' : 'public, s-maxage=60');
  }
  return send(res, 404, notFound(data), cache);
}
