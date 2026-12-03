import { available, mutateDocument, readDocument } from '../lib/storage.js';
import { DEFAULT_RULES, loadRules } from '../lib/price-rules.js';

const SOURCE = 'https://static.altinkaynak.com/public/Gold';
const PRODUCTS = [
  ['PGA', 'Gram Altın'],
  ['PC', 'Çeyrek Altın'],
  ['PY', 'Yarım Altın'],
  ['PA', 'Ata Cumhuriyet'],
  ['PB', '22 Ayar Bilezik']
];
// Tabloda gösterilir ama kaynakta yoksa yalnızca bu satır düşer (fiyat servisi çökmez).
const OPTIONAL = [['PT', 'Teklik Altın']];
// Tabloda gösterilmez; yalnızca gram hesaplayıcı için gram başına ayar fiyatlarıdır.
const EXTRA = [
  ['P18', '18 Ayar Altın'],
  ['P14', '14 Ayar Altın']
];
const SNAPSHOT = 'prices-last.json';
const SNAPSHOT_MAX_AGE = 72 * 60 * 60 * 1000;
// Kaynak fiyatları "6.206" (kuruşsuz) veya "6.206,50" (kuruşlu) biçiminde verebiliyor; ikisi de geçerli.
// Başka her biçim reddedilir: fiyat uydurulmaz, tahmin edilmez.
const PRICE_PATTERN = /^\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?$/;

function sourceTimestamp(value) {
  const parts = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(value || '');
  if (!parts) throw new Error('Kaynak güncelleme saati geçersiz');
  const iso = `${parts[3]}-${parts[2]}-${parts[1]}T${parts[4]}:${parts[5]}:${parts[6]}+03:00`;
  if (!Number.isFinite(Date.parse(iso))) throw new Error('Kaynak güncelleme saati geçersiz');
  return iso;
}

export function parsePrice(value) {
  const text = String(value ?? '');
  if (!PRICE_PATTERN.test(text)) return null;
  const number = Number(text.replaceAll('.', '').replace(',', '.'));
  return Number.isFinite(number) && number > 0 ? number : null;
}

export function buildPayload(feed) {
  if (!Array.isArray(feed)) throw new Error('Fiyat yanıtı biçimi geçersiz');
  const read = ([code, name]) => {
    const entry = feed.find((item) => item?.Kod === code);
    if (!entry) throw new Error(`Eksik altın türü: ${code}`);
    const buy = parsePrice(entry.Alis);
    const sell = parsePrice(entry.Satis);
    if (buy === null || sell === null) throw new Error(`Geçersiz fiyat: ${code}`);
    // Kaynaktaki gösterim biçimi aynen korunur; istemci iki biçimi de okuyabilir.
    return { code, name, buy: String(entry.Alis), sell: String(entry.Satis) };
  };
  const prices = PRODUCTS.map(read);
  const optional = OPTIONAL.flatMap((item) => { try { return [read(item)]; } catch { return []; } });
  let extra = [];
  try { extra = EXTRA.map(read); } catch { /* Hesaplayıcının 14/18 ayar satırları yoksa yalnızca onlar gizlenir. */ }
  // "Has Altın" satırı: ilk kaynakta varsa yedek olarak alınır; hiçbir kaynakta yoksa tabloda gösterilmez.
  let has = [];
  try { has = [{ ...read(['HH_T', 'Has Altın']), code: 'HAS' }]; } catch { /* Has satırı yoksa gösterilmez. */ }
  const source_updated_at = sourceTimestamp(feed.find((item) => item?.Kod === 'PGA')?.GuncellenmeZamani);
  return { source_updated_at, prices: [...prices, ...optional, ...extra, ...has] };
}

// ---- İkinci kaynak: has altın ve sarrafiye TL fiyatları (Ozan Döviz'in sayfasının kendi yüklediği veri adresleri) ----
// "Has Altın" satırı kaynaktan aynen gösterilir.
// Fiyat motoru ayarları (milyemler ve işçilik farkları) yönetim panelinden değişir: lib/price-rules.js.
// 24 ayar gram: has × gram24Buy/1000 ve has × gram24Sell/1000; 22 ayar bilezik: has × bilezik22Buy/Sell/1000.
// Çeyrek/yarım/ata: kaynağın güncel fiyatı, satışa işçilik farkı eklenir (alışa eklenmez).
// Tam sayı kuruşla ve yarım kuruş yukarı yuvarlanarak hesaplanır.
const SELL_EXTRA = { PC: 'ceyrekSellExtra', PY: 'yarimSellExtra', PT: 'teklikSellExtra', PA: 'ataSellExtra' };
// Alış farkı: alışa eklenir (eksi değer düşürür). Alış satışı geçecekse o ürünün alış farkı uygulanmaz.
const BUY_EXTRA = { PC: 'ceyrekBuyExtra', PY: 'yarimBuyExtra', PT: 'teklikBuyExtra', PA: 'ataBuyExtra' };
const OZAN = 'https://ozandoviz.com/';
const OZAN_NUMBER = /^\d{1,7}(?:\.\d{1,2})?$/;
const trFormat = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true });
const formatCents = (cents) => trFormat.format(cents / 100);

export function parseOzanNumber(value) {
  const text = String(value ?? '').trim();
  if (!OZAN_NUMBER.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) && number > 0 ? number : null;
}

// Satırı koduna göre bulur; alış/satış geçerli, alış ≤ satış ve makas makul değilse null verir.
export function ozanRow(data, code) {
  const rows = Array.isArray(data) ? data : Object.values(data && typeof data === 'object' ? data : {});
  const wanted = code.toLocaleUpperCase('tr-TR');
  const row = rows.find((item) => String(item?.code ?? '').trim().toLocaleUpperCase('tr-TR') === wanted);
  const buy = parseOzanNumber(row?.alis);
  const sell = parseOzanNumber(row?.satis);
  if (buy === null || sell === null || sell < buy || sell / buy > 1.1) return null;
  return { buy: Math.round(buy * 100), sell: Math.round(sell * 100) };
}

const mid = (entry) => (parsePrice(entry.buy) + parsePrice(entry.sell)) / 2;
const near = (centsMid, entry, tolerance) => Math.abs(centsMid / 100 / mid(entry) - 1) <= tolerance;

// İkinci kaynağın değerlerini, ilk kaynakla çapraz kontrolden geçenler için üzerine yazar. Geçmeyen kalem ilk kaynakta kalır.
export function applyOzan(payload, ozan, rules = DEFAULT_RULES) {
  const prices = payload.prices.map((entry) => ({ ...entry }));
  const find = (code) => prices.find((entry) => entry.code === code);
  const used = [];
  const gram = find('PGA');
  if (ozan?.has && gram && near((ozan.has.buy + ozan.has.sell) / 2, gram, 0.04)) {
    gram.buy = formatCents(Math.round((ozan.has.buy * rules.gram24Buy) / 1000));
    gram.sell = formatCents(Math.round((ozan.has.sell * rules.gram24Sell) / 1000));
    used.push('PGA');
    const bilezik = find('PB');
    if (bilezik) {
      bilezik.buy = formatCents(Math.round((ozan.has.buy * rules.bilezik22Buy) / 1000));
      bilezik.sell = formatCents(Math.round((ozan.has.sell * rules.bilezik22Sell) / 1000));
      used.push('PB');
    }
    let hasEntry = find('HAS');
    if (!hasEntry) {
      hasEntry = { code: 'HAS', name: 'Has Altın' };
      prices.push(hasEntry);
    }
    hasEntry.buy = formatCents(ozan.has.buy);
    hasEntry.sell = formatCents(ozan.has.sell);
    used.push('HAS');
  }
  for (const [code, row] of Object.entries(ozan?.sarrafiye || {})) {
    const entry = find(code);
    if (!row || !entry || !near((row.buy + row.sell) / 2, entry, 0.08)) continue;
    const sell = row.sell + (SELL_EXTRA[code] ? rules[SELL_EXTRA[code]] || 0 : 0);
    const adjusted = row.buy + (BUY_EXTRA[code] ? rules[BUY_EXTRA[code]] || 0 : 0);
    entry.buy = formatCents(adjusted > 0 && adjusted <= sell ? adjusted : row.buy);
    entry.sell = formatCents(sell);
    used.push(code);
  }
  return { payload: { ...payload, prices }, used };
}

async function postOzan(path) {
  const response = await fetch(OZAN + path, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'AlveraKuyumculuk/1.0' },
    body: 'select=true',
    signal: AbortSignal.timeout(3500)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json())?.data;
}

// Hata veya geçersiz veri sessizce ilk kaynağa döner; PRICES_OZAN=off ile tamamen kapatılabilir.
// İkinci kaynağı yormamak için: başarılı yanıt 20 sn yeniden kullanılır; yanıt gelmezse 2 dk hiç denenmez
// (her fiyat isteği zaman aşımını beklemesin). Bu sürede fiyatlar ilk kaynağın has/eski seri değerleriyle hesaplanır.
const OZAN_REUSE = 20 * 1000;
const OZAN_BACKOFF = 2 * 60 * 1000;
const ozanState = { value: null, at: 0, downUntil: 0 };
export function resetOzanState() { ozanState.value = null; ozanState.at = 0; ozanState.downUntil = 0; }

export async function fetchOzan() {
  if (process.env.PRICES_OZAN === 'off') return null;
  const now = Date.now();
  if (ozanState.value && now - ozanState.at < OZAN_REUSE) return ozanState.value;
  if (now < ozanState.downUntil) return null;
  const [gold, sarrafiye] = await Promise.allSettled([postOzan('goldpagedataredis.php'), postOzan('onlinesarrafiyetlpagedataredis.php')]);
  for (const result of [gold, sarrafiye]) if (result.status === 'rejected') console.error('[prices] ikinci kaynak', result.reason?.message);
  if (gold.status === 'rejected' && sarrafiye.status === 'rejected') { ozanState.downUntil = Date.now() + OZAN_BACKOFF; return null; }
  const has = gold.status === 'fulfilled' ? ozanRow(gold.value, 'HAS ALTIN /TL') : null;
  const table = sarrafiye.status === 'fulfilled' ? sarrafiye.value : null;
  // Çeyrek, yarım, teklik ve ata ESKİ seriden (E.) alınır; eski satır yoksa yeni seriye değil ilk kaynağa dönülür.
  const value = { has, sarrafiye: { PC: ozanRow(table, 'E. Çeyrek'), PY: ozanRow(table, 'E. Yarım'), PT: ozanRow(table, 'E. Teklik'), PA: ozanRow(table, 'E. Ata Lira') } };
  if (gold.status === 'fulfilled' && sarrafiye.status === 'fulfilled') { ozanState.value = value; ozanState.at = Date.now(); }
  return value;
}

// İlk kaynağın has (HH_T) ve eski seri sarrafiye (EC/EY/ET/EA) değerleri, kuruş cinsinden.
// İkinci kaynak yokken fiyat ayarları (milyem, işçilik) bunların üzerine uygulanır; böylece ayarlar devre dışı kalmaz.
export function primaryBase(feed) {
  const cents = (code) => {
    const entry = Array.isArray(feed) ? feed.find((item) => item?.Kod === code) : null;
    const buy = parsePrice(entry?.Alis), sell = parsePrice(entry?.Satis);
    if (buy === null || sell === null || sell < buy || sell / buy > 1.1) return null;
    return { buy: Math.round(buy * 100), sell: Math.round(sell * 100) };
  };
  return { has: cents('HH_T'), sarrafiye: { PC: cents('EC'), PY: cents('EY'), PT: cents('ET'), PA: cents('EA') } };
}

// Her kalem için önce ikinci kaynak, yoksa ilk kaynağın karşılığı.
export function mergeBases(ozan, base) {
  const sarrafiye = {};
  for (const code of ['PC', 'PY', 'PT', 'PA']) sarrafiye[code] = ozan?.sarrafiye?.[code] || base?.sarrafiye?.[code] || null;
  return { has: ozan?.has || base?.has || null, sarrafiye };
}

async function fetchPrimary() {
  const upstream = await fetch(SOURCE, {
    headers: { Accept: 'application/json', 'User-Agent': 'AlveraKuyumculuk/1.0' },
    signal: AbortSignal.timeout(7000)
  });
  if (!upstream.ok) throw new Error(`Fiyat kaynağı HTTP ${upstream.status}`);
  const feed = await upstream.json();
  return { payload: buildPayload(feed), base: primaryBase(feed) };
}

// Yedek en fazla 10 dakikada bir yazılır: fiyatlar sık yenilense de depolama işlemi sınırı aşılmaz.
const SNAPSHOT_EVERY = 10 * 60 * 1000;
let lastSnapshotAt = 0;
// Testler arasında sayaç sıfırlanır.
export function resetSnapshotThrottle() { lastSnapshotAt = 0; }
async function saveSnapshot(payload) {
  if (!available() || Date.now() - lastSnapshotAt < SNAPSHOT_EVERY) return;
  lastSnapshotAt = Date.now();
  try {
    await mutateDocument(SNAPSHOT, {}, (value) => {
      for (const key of Object.keys(value)) delete value[key];
      Object.assign(value, payload, { saved_at: new Date().toISOString() });
    });
  } catch (error) {
    console.error('[prices] yedek kaydedilemedi', error?.message);
  }
}

async function loadSnapshot() {
  if (!available()) return null;
  try {
    const document = await readDocument(SNAPSHOT);
    const value = document?.value;
    if (!value?.prices || !value.source_updated_at) return null;
    if (Date.now() - Date.parse(value.source_updated_at) > SNAPSHOT_MAX_AGE) return null;
    return value;
  } catch {
    return null;
  }
}

// Fiyatları hesaplar; kaynaklara ulaşılamazsa son başarılı fiyatları "eski" işaretiyle verir, o da yoksa null.
// Fiyat sayfaları (api/sayfa.js) da aynı hesabı kullanır.
export async function currentPrices() {
  try {
    const [primary, ozan, rules] = await Promise.all([fetchPrimary(), fetchOzan().catch(() => null), loadRules()]);
    const payload = applyOzan(primary.payload, mergeBases(ozan, primary.base), rules).payload;
    await saveSnapshot(payload);
    return payload;
  } catch (error) {
    console.error('[prices]', error?.message);
    const snapshot = await loadSnapshot();
    if (!snapshot) return null;
    const { saved_at, ...payload } = snapshot;
    return { ...payload, stale: true, snapshot_saved_at: saved_at };
  }
}

export default async function handler(request, response) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'Yalnızca GET desteklenir' });
  }
  const payload = await currentPrices();
  if (!payload) {
    response.setHeader('Cache-Control', 'no-store');
    return response.status(503).json({ error: 'Fiyatlara şu anda ulaşılamıyor.' });
  }
  // Sayfa fiyatları 15 saniyede bir ister; sunucu önbelleği bunu 10 saniyede bir kaynağa yansıtır.
  // Kaynağa ulaşılamadığında son başarılı fiyatlar daha uzun (60 sn) önbellekte tutulur.
  response.setHeader('Cache-Control', payload.stale ? 'public, s-maxage=60' : 'public, s-maxage=10, stale-while-revalidate=10');
  return response.status(200).json(payload);
}
