// Sunucuda hazırlanan sayfalar (api/sayfa.js), alt kategoriler ve site haritası: sentetik katalog, gerçek veri yok.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'alvera-sayfa-'));
process.env.ALPERA_LOCAL_STORAGE = '1';
process.env.ALPERA_DATA_DIR = dir;
delete process.env.VERCEL;

// Fiyat servisi taklit edilir: sayfa testleri ağa çıkmaz.
const priceState = vi.hoisted(() => ({ value: null as any }));
vi.mock('../api/prices.js', () => ({ currentPrices: async () => priceState.value }));

type Res = { status: number; body: string; headers: Record<string, string> };
function call(handler: any, query: Record<string, string>): Promise<Res> {
  return new Promise((resolve) => {
    const out: Res = { status: 200, body: '', headers: {} };
    const res = {
      setHeader: (k: string, v: string) => { out.headers[k.toLowerCase()] = v; },
      status(code: number) { out.status = code; return res; },
      send(body: string) { out.body = body; resolve(out); return res; },
      end() { resolve(out); return res; },
    };
    handler({ method: 'GET', query }, res);
  });
}

const M1 = '11111111-1111-4111-8111-111111111111';
const M2 = '22222222-2222-4222-8222-222222222222';
let handler: any, sitemap: any, lib: any, site: any;
let ring: any, hidden: any, chain: any;

beforeAll(async () => {
  // @ts-ignore tip bildirimi olmayan düz JavaScript modülleri
  lib = await import('../lib/catalog.js');
  // @ts-ignore
  site = await import('../lib/site.js');
  // @ts-ignore
  handler = (await import('../api/sayfa.js')).default;
  // @ts-ignore
  sitemap = (await import('../api/sitemap.js')).sitemapXml;
  const media = [
    { id: M1, url: 'https://example.public.blob.vercel-storage.com/a.webp', name: 'a', type: 'image/webp', width: 800, height: 1000 },
    { id: M2, url: 'https://example.public.blob.vercel-storage.com/b.webp', name: 'b', type: 'image/webp', width: 800, height: 1000 },
  ];
  await lib.updateCatalog('', (value: any) => {
    value.media = media;
    value.taxonomy = lib.validTaxonomy({ yuzuk: { cover: M2, subs: [{ name: 'Tektaş' }, { name: 'Beştaş' }] } }, {}, media);
    ring = lib.validProduct({ name: 'Zarif Tektaş <script>alert(1)</script>', category: 'yuzuk', sub: 'tektas', images: [M1, M2], sku: 'YZ-1', metal: '14 ayar (sentetik)', description: 'Sentetik açıklama', visible: true }, value);
    value.products.push(ring);
    hidden = lib.validProduct({ name: 'Taslak yüzük', category: 'yuzuk', images: [M1], visible: false }, value);
    value.products.push(hidden);
    chain = lib.validProduct({ name: 'İnce zincir kolye', category: 'kolye', images: [M1], visible: true }, value);
    value.products.push(chain);
  });
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('Kategori sayfası', () => {
  it('içerik sunucuda hazır: başlık, kapak, alt kategoriler, ürün bağlantısı, kanonik adres', async () => {
    const r = await call(handler, { tur: 'kategori', k: 'yuzuk' });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('text/html');
    expect(r.body).toContain('<h1 class="k-title">Yüzük</h1>');
    expect(r.body).toContain('<link rel="canonical" href="https://www.alverakuyumculuk.com/kategori/yuzuk" />');
    expect(r.body).toContain('<div class="k-banner"><img src="https://example.public.blob.vercel-storage.com/b.webp"');
    expect(r.body).toContain('href="/kategori/yuzuk/tektas"');
    // Kart ürün koduyla görünür ve WhatsApp'a "<kod> kodlu ürün" mesajıyla gider.
    expect(r.body).toContain('<strong class="k-card-code">YZ-1</strong>');
    const wa = decodeURIComponent(r.body.match(/class="k-card" href="([^"]+)"/)![1].replaceAll('&amp;', '&'));
    expect(wa).toBe(`https://wa.me/905334853040?text=Merhaba, YZ-1 kodlu ürün hakkında bilgi almak istiyorum. https://www.alverakuyumculuk.com${site.productPath(ring)}`);
    expect(r.body).toContain('1 Ürün Bulundu');
    expect(r.body).not.toContain('Taslak yüzük'); // yayımlanmamış ürün görünmez
    expect(r.body).not.toContain('<script>alert(1)</script>'); // ürün adı kaçışlanır
    expect(r.body).toContain('&lt;script&gt;');
    expect(r.body).not.toContain('vercel.app"');
    expect(r.body).toContain('"@type":"BreadcrumbList"');
  });

  it('alt kategori yalnızca kendi ürünlerini gösterir; boş alt kategori arama motoruna kapalıdır', async () => {
    const tektas = await call(handler, { tur: 'kategori', k: 'yuzuk', alt: 'tektas' });
    expect(tektas.status).toBe(200);
    expect(tektas.body).toContain('<h1 class="k-title">Tektaş</h1>');
    expect(tektas.body).toContain('aria-current="page">Tektaş');
    expect(tektas.body).toContain('1 Ürün Bulundu');
    const bestas = await call(handler, { tur: 'kategori', k: 'yuzuk', alt: 'bestas' });
    expect(bestas.status).toBe(200);
    expect(bestas.body).toContain('modeller yakında burada');
    expect(bestas.body).toContain('<meta name="robots" content="noindex, follow" />');
  });

  it('olmayan kategori ve alt kategori 404 verir; eski ?urun= bağlantısı ürün sayfasına yönlenir', async () => {
    expect((await call(handler, { tur: 'kategori', k: 'olmayan' })).status).toBe(404);
    const sub = await call(handler, { tur: 'kategori', k: 'yuzuk', alt: 'olmayan' });
    expect(sub.status).toBe(404);
    expect(sub.body).toContain('noindex');
    const legacy = await call(handler, { tur: 'kategori', k: 'yuzuk', urun: ring.id });
    expect(legacy.status).toBe(301);
    expect(legacy.headers.location).toBe(site.productPath(ring));
  });
});

describe('Ürün sayfası', () => {
  it('ad, fotoğraflar, WhatsApp sorusu ve ürün işaretlemesiyle gelir', async () => {
    const slug = site.productSlug(ring);
    expect(slug).toMatch(/^zarif-tektas-script-alert-1-script-11111111$|^zarif-tektas-script-alert-1-script-[0-9a-f]{8}$/);
    const r = await call(handler, { tur: 'urun', u: slug });
    expect(r.status).toBe(200);
    expect(r.body).toContain('Zarif Tektaş &lt;script&gt;');
    expect(r.body).toContain('Yüzük / Tektaş');
    expect(r.body).toContain('class="k-thumb"');
    expect(r.body).toContain('"@type":"Product"');
    expect(r.body).toContain('https://wa.me/905334853040?text=');
    expect(r.body).not.toContain('"price"'); // fiyat uydurulmaz
    expect(r.body).toContain(`<link rel="canonical" href="https://www.alverakuyumculuk.com${site.productPath(ring)}" />`);
  });

  it('ad değişince eski adres yeni adrese yönlenir; yayımlanmamış ürün 404', async () => {
    const old = `eski-ad-${String(ring.id).slice(0, 8)}`;
    const r = await call(handler, { tur: 'urun', u: old });
    expect(r.status).toBe(301);
    expect(r.headers.location).toBe(site.productPath(ring));
    expect((await call(handler, { tur: 'urun', u: site.productSlug(hidden) })).status).toBe(404);
    expect((await call(handler, { tur: 'urun', u: 'yok' })).status).toBe(404);
  });
});

describe('Fiyat sayfaları', () => {
  const payload = { source_updated_at: '2026-12-03T10:00:00+03:00', prices: [
    { code: 'PGA', name: 'Gram Altın', buy: '6.030,07', sell: '6.112,07' },
    { code: 'PC', name: 'Çeyrek Altın', buy: '9.885,15', sell: '9.993,04' },
    { code: 'HAS', name: 'Has Altın', buy: '6.054,29', sell: '6.081,66' },
    { code: 'P18', name: '18 Ayar Altın', buy: '4.172', sell: '4.860' },
  ] };

  it('çeyrek sayfası fiyatı sunucuda yazılı getirir ve diğer fiyat sayfalarına bağlanır', async () => {
    priceState.value = payload;
    const r = await call(handler, { tur: 'fiyat', f: 'ceyrek-altin-fiyati' });
    expect(r.status).toBe(200);
    expect(r.body).toContain('<h1 class="k-title">Çeyrek Altın Fiyatı</h1>');
    expect(r.body).toMatch(/<strong data-k-buy>9\.885,15 ₺<\/strong>/);
    expect(r.body).toMatch(/<strong data-k-sell>9\.993,04 ₺<\/strong>/);
    expect(r.body).toContain('href="/gram-altin-fiyati"');
    expect(r.body).not.toContain('18 Ayar'); // tabloda yalnızca sayfa listesindeki türler
    expect(r.headers['cache-control']).toContain('s-maxage=15');
  });

  it('fiyat alınamazsa rakam uydurulmaz, açıklama gösterilir', async () => {
    priceState.value = null;
    const r = await call(handler, { tur: 'fiyat', f: 'altin-fiyatlari' });
    expect(r.status).toBe(200);
    expect(r.body).toContain('Fiyatlar şu anda alınamıyor');
    expect(r.body).not.toMatch(/\d ₺/);
  });

  it('eski fiyatlar "son alınan veri" diye açıkça işaretlenir', async () => {
    priceState.value = { ...payload, stale: true };
    const r = await call(handler, { tur: 'fiyat', f: 'gram-altin-fiyati' });
    expect(r.body).toContain('Kaynağa şu an ulaşılamıyor');
  });
});

describe('Alt kategoriler (panel kuralları)', () => {
  it('ad değişse de adres (anahtar) sabit kalır; aynı ad ikinci kez gelirse ayrı anahtar alır', () => {
    const current = { yuzuk: { cover: '', subs: [{ key: 'tektas', name: 'Tektaş', cover: '' }] } };
    const next = lib.validTaxonomy({ yuzuk: { subs: [{ key: 'tektas', name: 'Tek taşlı yüzük' }, { name: 'Alyans' }, { name: 'Alyans' }] } }, current, []);
    expect(next.yuzuk.subs.map((s: any) => s.key)).toEqual(['tektas', 'alyans', 'alyans-2']);
    expect(next.yuzuk.subs[0].name).toBe('Tek taşlı yüzük');
  });

  it('boş ad, olmayan kapak fotoğrafı ve sınırı aşan liste reddedilir; ürüne olmayan alt kategori verilemez', () => {
    expect(() => lib.validTaxonomy({ yuzuk: { subs: [{ name: '   ' }] } }, {}, [])).toThrow('boş');
    expect(() => lib.validTaxonomy({ yuzuk: { cover: 'yok' } }, {}, [])).toThrow('kapak');
    expect(() => lib.validTaxonomy({ yuzuk: { subs: Array.from({ length: 25 }, (_, i) => ({ name: 'A' + i })) } }, {}, [])).toThrow('en fazla');
    expect(() => lib.validProduct({ name: 'x', category: 'kolye', sub: 'tektas', images: [] }, { products: [], media: [], taxonomy: {} })).toThrow('alt kategori');
  });
});

describe('Site haritası', () => {
  it('asıl adresle fiyat, kategori, alt kategori ve ürün sayfalarını listeler; boş ve gizli olanları listelemez', async () => {
    const xml = sitemap(await lib.catalog());
    expect(xml).toContain('<loc>https://www.alverakuyumculuk.com/</loc>');
    expect(xml).toContain('<loc>https://www.alverakuyumculuk.com/altin-fiyatlari</loc>');
    expect(xml).toContain('<loc>https://www.alverakuyumculuk.com/kategori/yuzuk</loc>');
    expect(xml).toContain('<loc>https://www.alverakuyumculuk.com/kategori/yuzuk/tektas</loc>');
    expect(xml).not.toContain('/kategori/yuzuk/bestas');
    expect(xml).not.toContain('/kategori/kupe');
    expect(xml).toContain(`<loc>https://www.alverakuyumculuk.com${site.productPath(ring).replaceAll('&', '&amp;')}</loc>`);
    expect(xml).not.toContain(String(hidden.id).slice(0, 8));
  });

  it('panelde kayıtlı eski Vercel adresi okunurken asıl adrese çevrilir', async () => {
    await lib.updateCatalog((await lib.catalog()).revision, (value: any) => { value.settings.siteUrl = 'https://alvera-ashy.vercel.app'; });
    expect((await lib.catalog()).settings.siteUrl).toBe('https://www.alverakuyumculuk.com');
  });
});

describe('Kod öncelikli ürünler', () => {
  it('yalnızca ürün koduyla ürün kaydedilir, ad olarak kod kullanılır; kod da ad da yoksa reddedilir', () => {
    const value = { products: [], media: [{ id: M1 }], taxonomy: {} };
    const p = lib.validProduct({ sku: 'AY-1023', category: 'alyans', images: [M1], visible: true }, value);
    expect(p).toMatchObject({ sku: 'AY-1023', name: 'AY-1023', category: 'alyans' });
    expect(() => lib.validProduct({ category: 'yuzuk', images: [] }, value)).toThrow('Ürün kodu ya da ürün adı gerekli');
  });

  it('yeni kategoriler (Gerdanlık, Çocuk, Zincir, Kolye Ucu, Alyans, Yatırım Altınları) sayfa olarak açılır', async () => {
    for (const [k, label] of [['gerdanlik', 'Gerdanlık'], ['cocuk', 'Çocuk'], ['zincir', 'Zincir'], ['kolyeucu', 'Kolye Ucu'], ['alyans', 'Alyans'], ['yatirim', 'Yatırım Altınları']]) {
      const r = await call(handler, { tur: 'kategori', k });
      expect(r.status, k).toBe(200);
      expect(r.body, k).toContain(`<h1 class="k-title">${label}</h1>`);
      expect(r.body, k).toContain(`href="/kategori/${k}" aria-current="page"`);
    }
  });
});
