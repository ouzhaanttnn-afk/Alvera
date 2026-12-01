// Altın fiyat servisi: kaynak biçimleri, geçersiz veri reddi ve "son başarılı fiyat" yedeği.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'alvera-prices-'));
process.env.ALPERA_LOCAL_STORAGE = '1';
process.env.ALPERA_DATA_DIR = dir;
delete process.env.VERCEL;

type Res = { status: number; body: any; headers: Record<string, string> };
let handler: (req: any, res: any) => Promise<any>;
let parsePrice: (v: unknown) => number | null;
let resetOzan: () => void = () => {};

// Beslemenin saati her zaman "şimdiden 1 saat önce" (İstanbul saati): 72 saatlik yedek sınırı testi sabit bir takvim gününe bağlı kalmasın.
const istanbul = new Date(Date.now() + 3 * 3600 * 1000 - 3600 * 1000).toISOString();
const STAMP = {
  display: `${istanbul.slice(8, 10)}.${istanbul.slice(5, 7)}.${istanbul.slice(0, 4)} ${istanbul.slice(11, 19)}`,
  iso: `${istanbul.slice(0, 19)}+03:00`,
};
const row = (Kod: string, Alis: string, Satis: string, GuncellenmeZamani = STAMP.display) => ({ Kod, Alis, Satis, Aciklama: Kod, GuncellenmeZamani });
const goldFeed = (over: Record<string, [string, string]> = {}) => {
  const base: Record<string, [string, string]> = {
    PGA: ['6.206', '6.350'], PC: ['9.972', '10.520'], PY: ['19.926', '21.035'], PA: ['40.978', '44.255'], PB: ['5.683', '6.105'], P18: ['4.298', '5.020'], P14: ['3.522', '3.995'], HH_T: ['6.633', '6.677'], ...over,
  };
  return [...Object.entries(base).map(([k, [a, s]]) => row(k, a, s)), row('AG_T', '73,00', '84,00')];
};

function call(): Promise<Res> {
  return new Promise((resolve) => {
    const out: Res = { status: 200, body: null, headers: {} };
    const res = {
      setHeader: (k: string, v: string) => { out.headers[k.toLowerCase()] = v; },
      status(code: number) { out.status = code; return res; },
      json(data: unknown) { out.body = data; resolve(out); return res; },
    };
    handler({ method: 'GET' }, res);
  });
}
type Ozan = 'down' | { gold?: unknown; sarrafiye?: unknown; goldStatus?: number };
// Altınkaynak (GET) ve ikinci kaynak (POST) adreslerine göre ayrı yanıt verir. Varsayılan: ikinci kaynak çalışmıyor.
const upstream = (body: unknown, ozan: Ozan = 'down', ok = true, status = 200) => {
  // Her yeni sahte ağ, ikinci kaynağın önbelleğini ve bekleme süresini sıfırlar.
  resetOzan();
  const fn = vi.fn(async (url: unknown, init?: { method?: string; body?: unknown }) => {
    const target = String(url);
    if (target.includes('altinkaynak')) return { ok, status, json: async () => body };
    if (ozan === 'down') return { ok: false, status: 500, json: async () => ({}) };
    if (target.includes('goldpagedataredis')) return { ok: (ozan.goldStatus ?? 200) < 400, status: ozan.goldStatus ?? 200, json: async () => ozan.gold };
    if (target.includes('onlinesarrafiyetlpagedataredis')) return { ok: true, status: 200, json: async () => ozan.sarrafiye };
    throw new Error('beklenmeyen adres: ' + target + ' ' + init?.method);
  });
  vi.stubGlobal('fetch', fn);
  return fn;
};
const ozanGold = (alis = '6632.38', satis = '6662.31') => ({ data: { USDTRY: { code: 'USD /TL', alis: '50.180', satis: '50.290' }, ALTIN: { code: 'HAS ALTIN /TL', alis, satis }, '995HAS': { code: '995 HAS', alis: '6599.22', satis: '6628.99' } } });
const ozanSarrafiye = (over: Record<string, [string, string]> = {}) => {
  const base: Record<string, [string, string]> = { 'Y. Çeyrek': ['10814.62', '10903.98'], 'Y. Yarım': ['21637.87', '21795.29'], 'Y. Ata Lira': ['43972.50', '44588.04'], 'E. Çeyrek': ['10711.67', '10807.91'], 'E. Yarım': ['21307.76', '21465.70'], 'E. Ata Lira': ['43972.50', '44283.80'], 'Y. Teklik': ['39537.10', '40231.01'], 'E. Teklik': ['39537.10', '40164.17'], ...over };
  return { data: Object.fromEntries(Object.entries(base).map(([code, [alis, satis]], i) => [`stl${i + 1}`, { code, alis, satis }])) };
};
// Altınkaynak'ın o günkü gerçek değerlerine yakın besleme: ikinci kaynakla çapraz kontrol bunlara bakar.
const market = () => goldFeed({ PGA: ['6.606', '6.750'], PC: ['10.677', '11.195'], PY: ['21.262', '22.390'], PA: ['43.678', '47.110'], PT: ['38.928', '41.115'] });
const find = (r: Res, code: string) => r.body.prices.find((p: any) => p.code === code);

beforeAll(async () => {
  // @ts-ignore tip bildirimi olmayan düz JavaScript modülü
  const mod = await import('../api/prices.js');
  handler = mod.default;
  parsePrice = mod.parsePrice;
  resetOzan = mod.resetOzanState;
});
afterEach(async () => {
  vi.unstubAllGlobals();
  // @ts-ignore tip bildirimi olmayan düz JavaScript modülü
  (await import('../api/prices.js')).resetSnapshotThrottle();
  // @ts-ignore tip bildirimi olmayan düz JavaScript modülü
  (await import('../api/prices.js')).resetOzanState();
  // @ts-ignore tip bildirimi olmayan düz JavaScript modülü
  (await import('../lib/price-rules.js')).resetRulesCache();
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('Fiyat biçimleri', () => {
  it('kuruşsuz ve kuruşlu biçimleri okur, bozuk biçimleri reddeder', () => {
    expect(parsePrice('6.206')).toBe(6206);
    expect(parsePrice('3.100.023')).toBe(3100023);
    expect(parsePrice('6.475,28')).toBe(6475.28);
    expect(parsePrice('73,00')).toBe(73);
    for (const bad of ['', 'abc', '6,206.50', '6206', '1.23', '0', '0,00', null, undefined, '12.34.5', '-5,00']) expect(parsePrice(bad), String(bad)).toBeNull();
  });
});

describe('/api/prices', () => {
  it('Eylül öncesi (kuruşlu) ve yeni (kuruşsuz) kaynak biçimi ikisi de kabul edilir', async () => {
    upstream(goldFeed());
    const a = await call();
    expect(a.status).toBe(200);
    expect(a.body.prices.slice(0, 5).map((p: any) => p.code)).toEqual(['PGA', 'PC', 'PY', 'PA', 'PB']);
    expect(a.body.prices.map((p: any) => p.code)).toEqual(expect.arrayContaining(['P18', 'P14']));
    expect(a.body.source_updated_at).toBe(STAMP.iso);
    expect(a.body.stale).toBeUndefined();
    expect(a.body).not.toHaveProperty('source');
    expect(a.body).not.toHaveProperty('source_url');
    expect(JSON.stringify(a.body)).not.toMatch(/altınkaynak|ozan/i);
    // Kuruşlu biçim: ilk kaynaktan aynen gelen bir satırla doğrulanır (gram has fiyatından hesaplandığı için).
    upstream(goldFeed({ P18: ['4.298,50', '5.020,25'] }));
    expect(find(await call(), 'P18')).toMatchObject({ buy: '4.298,50', sell: '5.020,25' });
  });

  it('geçersiz veya eksik fiyat 503 verir; fiyat uydurulmaz', async () => {
    // yedek henüz yok: önce temiz bir veri klasörü
    rmSync(join(dir, 'prices-last.json'), { force: true });
    upstream(goldFeed({ PGA: ['yaklaşık 6200', '6.350'] }));
    expect((await call()).status).toBe(503);
    upstream(goldFeed().filter((e) => e.Kod !== 'PC'));
    expect((await call()).status).toBe(503);
    upstream({ hata: true });
    expect((await call()).status).toBe(503);
    upstream({}, 'down', false, 500);
    expect((await call()).status).toBe(503);
  });

  it('14/18 ayar satırları yoksa yalnızca hesaplayıcı satırları eksik kalır, tablo çalışır', async () => {
    upstream(goldFeed().filter((e) => !['P18', 'P14'].includes(e.Kod)));
    const r = await call();
    expect(r.status).toBe(200);
    expect(r.body.prices.map((p: any) => p.code)).toEqual(['PGA', 'PC', 'PY', 'PA', 'PB', 'HAS']);
  });

  it('kaynak çökerse son başarılı fiyatlar kendi saatiyle ve eski işaretiyle verilir', async () => {
    upstream(goldFeed());
    expect((await call()).status).toBe(200); // yedeği yazar
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ağ hatası'); }));
    const r = await call();
    expect(r.status).toBe(200);
    expect(r.body.stale).toBe(true);
    expect(r.body.source_updated_at).toBe(STAMP.iso);
    expect(r.body.prices[0]).toMatchObject({ code: 'PGA', buy: '6.206', sell: '6.350' });
    expect(r.body.snapshot_saved_at).toMatch(/^\d{4}-/);
    expect(r.headers['cache-control']).toContain('s-maxage=60');
  });

  it('72 saatten eski yedek gösterilmez', async () => {
    upstream(goldFeed().map((e) => ({ ...e, GuncellenmeZamani: '01.01.2026 10:00:00' })));
    expect((await call()).status).toBe(200); // eski saatli yedek yazılır
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ağ hatası'); }));
    expect((await call()).status).toBe(503);
  });

  it('yalnızca GET kabul edilir', async () => {
    const out: Res = { status: 200, body: null, headers: {} };
    await new Promise<void>((resolve) => {
      const res = { setHeader: (k: string, v: string) => { out.headers[k.toLowerCase()] = v; }, status(c: number) { out.status = c; return res; }, json(d: unknown) { out.body = d; resolve(); return res; } };
      handler({ method: 'POST' }, res);
    });
    expect(out.status).toBe(405);
  });
});

describe('İkinci kaynak: has altın ve sarrafiye', () => {
  it('24 ayar gram: alış has × 1,001, satış has satış × 1,010; çeyrek/yarım/ata doğrudan; kalanlar ilk kaynaktan', async () => {
    upstream(market(), { gold: ozanGold(), sarrafiye: ozanSarrafiye() });
    const r = await call();
    expect(r.status).toBe(200);
    // alış 6632,38 × 1,001 = 6639,0124 → 6639,01; satış 6662,31 × 1,010 = 6728,9331 → 6728,93
    expect(find(r, 'PGA')).toMatchObject({ buy: '6.639,01', sell: '6.728,93' });
    expect(find(r, 'PC')).toMatchObject({ buy: '10.711,67', sell: '10.827,91' }); // ESKİ çeyrek; satışa +20 TL (E.); yeni çeyrek (10.814,62) kullanılmaz
    expect(find(r, 'PY')).toMatchObject({ buy: '21.307,76', sell: '21.465,70' }); // eski yarım; yeni yarım (21.637,87) kullanılmaz
    expect(find(r, 'PA')).toMatchObject({ buy: '43.972,50', sell: '44.283,80' }); // eski ata; yeni ata satışı (44.588,04) kullanılmaz
    // 22 ayar bilezik: alış 912 milyem 6632,38 × 0,912 = 6048,7306 → 6048,73; satış 922 milyem 6662,31 × 0,922 = 6142,6498 → 6142,65
    expect(find(r, 'PB')).toMatchObject({ buy: '6.048,73', sell: '6.142,65' });
    expect(find(r, 'HAS')).toMatchObject({ name: 'Has Altın', buy: '6.632,38', sell: '6.662,31' }); // has kaynaktan aynen
    expect(find(r, 'P18')).toMatchObject({ buy: '4.298', sell: '5.020' });
    expect(r.body.prices.map((p: any) => p.code)).toEqual(['PGA', 'PC', 'PY', 'PA', 'PB', 'PT', 'P18', 'P14', 'HAS']);
    expect(r.body).not.toHaveProperty('source');
    expect(JSON.stringify(r.body)).not.toMatch(/altınkaynak|ozan/i);
  });

  it('kuruş yuvarlaması tam sayıyla yapılır (yarım kuruş yukarı)', async () => {
    upstream(goldFeed({ PGA: ['4,90', '5,10'] }), { gold: ozanGold('4.90', '5.00'), sarrafiye: ozanSarrafiye() });
    let gram = find(await call(), 'PGA');
    expect(gram.sell).toBe('5,05'); // 500 kuruş × 1,010 = 505
    expect(gram.buy).toBe('4,90'); // 490 × 1,001 = 490,49 → 490
    upstream(goldFeed({ PGA: ['99', '101'] }), { gold: ozanGold('99.50', '100.15'), sarrafiye: ozanSarrafiye() });
    gram = find(await call(), 'PGA');
    expect(gram.sell).toBe('101,15'); // 100,15 × 1,010 = 101,1515 → 101,15
    expect(gram.buy).toBe('99,60'); // 99,50 × 1,001 = 99,5995 → 99,60
    expect(find(await call(), 'PB')).toMatchObject({ buy: '90,74', sell: '92,34' }); // 99,50 × 0,912 = 90,744 → 90,74; 100,15 × 0,922 = 92,3383 → 92,34
    upstream(goldFeed({ PGA: ['4,90', '5,10'] }), { gold: ozanGold('5.00', '5.00'), sarrafiye: ozanSarrafiye() });
    expect(find(await call(), 'PGA').buy).toBe('5,01'); // 500 × 1,001 = 500,5 → 501 (yarım kuruş yukarı)
  });

  it('ikinci kaynak POST ile ve yalnızca iki adrese istek atar', async () => {
    const fn = upstream(market(), { gold: ozanGold(), sarrafiye: ozanSarrafiye() });
    await call();
    const posts = fn.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(posts.map(([url]) => String(url)).sort()).toEqual(['https://ozandoviz.com/goldpagedataredis.php', 'https://ozandoviz.com/onlinesarrafiyetlpagedataredis.php']);
    expect(posts.every(([, init]) => String(init?.body) === 'select=true')).toBe(true);
    expect(fn.mock.calls).toHaveLength(3);
  });

  it('ikinci kaynak çökerse ya da bozuk gelirse fiyat ayarları ilk kaynağın has değerine uygulanır', async () => {
    const cases: [string, Ozan][] = [
      ['HTTP hatası', 'down'],
      ['has satırı yok', { gold: { data: {} }, sarrafiye: { data: {} } }],
      ['bozuk sayı', { gold: ozanGold('yaklaşık 6600', '6.662,31'), sarrafiye: ozanSarrafiye({ 'E. Çeyrek': ['-5', 'abc'] }) }],
      ['alış satıştan büyük', { gold: ozanGold('6700.00', '6600.00'), sarrafiye: ozanSarrafiye({ 'E. Çeyrek': ['11000.00', '10000.00'] }) }],
      ['beklenmeyen biçim', { gold: 'html döndü', sarrafiye: null }],
    ];
    for (const [label, ozan] of cases) {
      upstream(market(), ozan);
      const r = await call();
      expect(r.status, label).toBe(200);
      // Gram ve bilezik ilk kaynağın has satırından (HH_T 6.633 / 6.677) milyemlerle hesaplanır.
      expect(find(r, 'PGA'), label).toMatchObject({ buy: '6.639,63', sell: '6.743,77' });
      expect(find(r, 'PB'), label).toMatchObject({ buy: '6.049,30', sell: '6.156,19' });
      expect(find(r, 'HAS'), label).toMatchObject({ buy: '6.633,00', sell: '6.677,00' });
      // İlk kaynakta eski seri (EC) yoksa çeyrek ilk kaynağın kendi değerinde kalır.
      expect(find(r, 'PC'), label).toMatchObject({ buy: '10.677', sell: '11.195' });
    }
  });

  it('çeyrek, yarım ve ata yalnızca ESKİ seriden alınır; eski satır yoksa yeni seriye değil ilk kaynağa dönülür', async () => {
    // helper sırası: stl4 = E. Çeyrek, stl5 = E. Yarım, stl6 = E. Ata Lira
    for (const [row, code, expected] of [['stl4', 'PC', { buy: '10.677', sell: '11.195' }], ['stl5', 'PY', { buy: '21.262', sell: '22.390' }], ['stl6', 'PA', { buy: '43.678', sell: '47.110' }]] as const) {
      const without = ozanSarrafiye();
      delete (without.data as Record<string, unknown>)[row];
      upstream(market(), { gold: ozanGold(), sarrafiye: without });
      const r = await call();
      expect(find(r, code), code).toMatchObject(expected); // yeni seri satırı durduğu hâlde kullanılmaz
    }
  });

  it('ilk kaynakla uyuşmayan (aşırı sapan) değer kullanılmaz; diğer kalemler etkilenmez', async () => {
    upstream(market(), { gold: ozanGold('9999.00', '9999.50'), sarrafiye: ozanSarrafiye() });
    let r = await call();
    expect(find(r, 'PGA')).toMatchObject({ buy: '6.606', sell: '6.750' }); // has %50 sapıyor → ilk kaynak
    expect(find(r, 'PB')).toMatchObject({ buy: '5.683', sell: '6.105' });
    expect(find(r, 'HAS')).toMatchObject({ buy: '6.633', sell: '6.677' });
    expect(find(r, 'PC')).toMatchObject({ buy: '10.711,67' });              // sarrafiye geçerli → ikinci kaynak (eski çeyrek)
    upstream(market(), { gold: ozanGold(), sarrafiye: ozanSarrafiye({ 'E. Çeyrek': ['1.00', '1.10'] }) });
    r = await call();
    expect(find(r, 'PC')).toMatchObject({ buy: '10.677', sell: '11.195' }); // çeyrek sapıyor → ilk kaynak
    expect(find(r, 'PGA')).toMatchObject({ buy: '6.639,01', sell: '6.728,93' });
  });

  it('ilk kaynakta Has satırı yoksa: ikinci kaynak çalışıyorsa has gösterilir, çalışmıyorsa satır hiç çıkmaz (fiyat uydurulmaz)', async () => {
    const noHas = market().filter((e) => e.Kod !== 'HH_T');
    upstream(noHas, 'down');
    let r = await call();
    expect(r.status).toBe(200);
    expect(r.body.prices.some((p: any) => p.code === 'HAS')).toBe(false);
    upstream(noHas, { gold: ozanGold(), sarrafiye: ozanSarrafiye() });
    r = await call();
    expect(find(r, 'HAS')).toMatchObject({ name: 'Has Altın', buy: '6.632,38', sell: '6.662,31' });
    expect(r.body.prices.at(-1).code).toBe('HAS');
  });

  it('PRICES_OZAN=off ikinci kaynağı tamamen kapatır (istek bile atılmaz)', async () => {
    vi.stubEnv('PRICES_OZAN', 'off');
    const fn = upstream(market(), { gold: ozanGold(), sarrafiye: ozanSarrafiye() });
    try {
      const r = await call();
      expect(find(r, 'PGA')).toMatchObject({ buy: '6.639,63', sell: '6.743,77' });
      expect(fn.mock.calls).toHaveLength(1);
    } finally { vi.unstubAllEnvs(); }
  });

  it('kaynaklar çökünce son başarılı (ikinci kaynaklı) fiyatlar eski işaretiyle verilir', async () => {
    upstream(market(), { gold: ozanGold(), sarrafiye: ozanSarrafiye() });
    expect((await call()).status).toBe(200); // yedeği yazar
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ağ hatası'); }));
    const r = await call();
    expect(r.status).toBe(200);
    expect(r.body.stale).toBe(true);
    expect(find(r, 'PGA')).toMatchObject({ buy: '6.639,01', sell: '6.728,93' });
    expect(r.body).not.toHaveProperty('source');
  });
});

describe('Panelden değişen fiyat ayarları', () => {
  // @ts-ignore tip bildirimi olmayan düz JavaScript modülü
  const rulesModule = () => import('../lib/price-rules.js');
  const custom = { gram24Buy: 1003, gram24Sell: 1015, bilezik22Buy: 915, bilezik22Sell: 925, ceyrekSellExtra: 3000, yarimSellExtra: 1500, teklikSellExtra: 5000, ataSellExtra: 0, ceyrekBuyExtra: -2500, yarimBuyExtra: 1000, teklikBuyExtra: 0, ataBuyExtra: 400000 };

  it('kaydedilen milyem ve işçilik farkları fiyatlara uygulanır; geri alınca eskiye döner', async () => {
    const { saveRules, undoRules, readRulesDocument, DEFAULT_RULES } = await rulesModule();
    await saveRules(custom, 'test');
    upstream(market(), { gold: ozanGold(), sarrafiye: ozanSarrafiye() });
    const r = await call();
    expect(find(r, 'PGA')).toMatchObject({ buy: '6.652,28', sell: '6.762,24' });
    expect(find(r, 'PB')).toMatchObject({ buy: '6.068,63', sell: '6.162,64' });
    // Alış farkı: çeyrek -25 TL, yarım +10 TL; atada +4.000 TL alışı satışın üstüne çıkaracağı için uygulanmaz.
    expect(find(r, 'PC')).toMatchObject({ buy: '10.686,67', sell: '10.837,91' });
    expect(find(r, 'PY')).toMatchObject({ buy: '21.317,76', sell: '21.480,70' });
    expect(find(r, 'PA')).toMatchObject({ buy: '43.972,50', sell: '44.283,80' });
    // Teklik: eski seri (E. Teklik), satışa 50 TL işçilik.
    expect(find(r, 'PT')).toMatchObject({ name: 'Teklik Altın', buy: '39.537,10', sell: '40.214,17' });
    expect(find(r, 'HAS')).toMatchObject({ buy: '6.632,38', sell: '6.662,31' });
    expect(r.headers['cache-control']).toContain('s-maxage=10');

    const back = await undoRules('test');
    expect(back.rules).toEqual(DEFAULT_RULES);
    expect(back.previous).toEqual(custom);
    expect((await readRulesDocument()).updatedBy).toBe('test');
  });

  it('aralık dışı, ondalıklı veya satışı alıştan küçük ayar kaydedilmez', async () => {
    const { saveRules, validRules, DEFAULT_RULES } = await rulesModule();
    for (const bad of [
      { ...DEFAULT_RULES, gram24Sell: 10100 },
      { ...DEFAULT_RULES, gram24Buy: 1001.5 },
      { ...DEFAULT_RULES, gram24Buy: 1020, gram24Sell: 1010 },
      { ...DEFAULT_RULES, bilezik22Buy: 930, bilezik22Sell: 920 },
      { ...DEFAULT_RULES, ceyrekSellExtra: -100 },
      { ...DEFAULT_RULES, ceyrekBuyExtra: -100001 },
      { ...DEFAULT_RULES, ataBuyExtra: 2.5 },
      { ...DEFAULT_RULES, ataSellExtra: '0' },
      { ...DEFAULT_RULES, yarimSellExtra: undefined },
    ]) {
      expect(() => validRules(bad), JSON.stringify(bad)).toThrow();
      await expect(saveRules(bad, 'test')).rejects.toThrow();
    }
    expect(validRules({ ...DEFAULT_RULES })).toEqual(DEFAULT_RULES);
  });

  it('ayar belgesi bozuksa fiyatlar varsayılan ayarlarla hesaplanır', async () => {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(dir, 'price-rules.json'), JSON.stringify({ rules: { gram24Buy: 'bozuk' } }));
    upstream(market(), { gold: ozanGold(), sarrafiye: ozanSarrafiye() });
    const r = await call();
    // Varsayılan: 24 ayar ×1,001 / ×1,010, çeyrek satış +20 TL.
    expect(find(r, 'PGA')).toMatchObject({ buy: '6.639,01', sell: '6.728,93' });
    expect(find(r, 'PC')).toMatchObject({ sell: '10.827,91' });
  });
});

describe('Teklik altın', () => {
  it('ilk kaynakta teklik yoksa yalnızca o satır düşer; diğer fiyatlar gelir', async () => {
    upstream(goldFeed());
    const r = await call();
    expect(r.status).toBe(200);
    expect(find(r, 'PT')).toBeUndefined();
    expect(find(r, 'PGA')).toBeDefined();
  });

  it('ikinci kaynak yokken teklik ilk kaynaktan aynen gelir', async () => {
    upstream(market());
    const r = await call();
    expect(find(r, 'PT')).toMatchObject({ buy: '38.928', sell: '41.115' });
  });

  it('teklik alanı olmayan eski kayıtta diğer ayarlar korunur, teklik 0 TL olur', async () => {
    const { writeFileSync } = await import('node:fs');
    // @ts-ignore tip bildirimi olmayan düz JavaScript modülü
    const { readRulesDocument } = await import('../lib/price-rules.js');
    writeFileSync(join(dir, 'price-rules.json'), JSON.stringify({ rules: { gram24Buy: 1000, gram24Sell: 1008, bilezik22Buy: 912, bilezik22Sell: 922, ceyrekSellExtra: 6500, yarimSellExtra: 7500, ataSellExtra: 0 } }));
    const stored = await readRulesDocument();
    expect(stored.rules).toMatchObject({ gram24Buy: 1000, gram24Sell: 1008, ceyrekSellExtra: 6500, yarimSellExtra: 7500, teklikSellExtra: 0 });
    upstream(market(), { gold: ozanGold(), sarrafiye: ozanSarrafiye() });
    const r = await call();
    expect(find(r, 'PGA')).toMatchObject({ buy: '6.632,38' });
    expect(find(r, 'PT')).toMatchObject({ sell: '40.164,17' });
  });
});

describe('İkinci kaynak yokken', () => {
  // Önceki testlerin kaydettiği fiyat ayarları taşınmasın: varsayılan ayarlarla başlanır.
  beforeEach(() => rmSync(join(dir, 'price-rules.json'), { force: true }));

  it('çeyrek ilk kaynağın eski serisinden (EC) alınır ve işçilik farkı eklenir', async () => {
    upstream(goldFeed({ PGA: ['6.606', '6.750'], PC: ['10.677', '11.195'], EC: ['10.650', '10.900'] }));
    const r = await call();
    expect(find(r, 'PC')).toMatchObject({ buy: '10.650,00', sell: '10.920,00' });
  });

  it('ikinci kaynak yanıt vermeyince 2 dakika yeniden denenmez; fiyatlar yine gelir', async () => {
    const fn = upstream(market());
    expect((await call()).status).toBe(200);
    const ozanCalls = () => fn.mock.calls.filter(([url]) => String(url).includes('ozandoviz')).length;
    const before = ozanCalls();
    expect(before).toBe(2);
    expect((await call()).status).toBe(200);
    expect(ozanCalls()).toBe(before);
  });
});
