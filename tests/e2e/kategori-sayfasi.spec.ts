// Sunucuda hazırlanan kategori, ürün ve fiyat sayfaları (yerel katalog, sentetik ürünler; gerçek ürün verisi yok).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const DIR = '.local/e2e-katalog';
const M1 = '11111111-1111-4111-8111-111111111111';
const M2 = '22222222-2222-4222-8222-222222222222';
const media = [M1, M2].map((id, i) => ({ id, url: i ? '/assets/alvera-og.png' : '/assets/alvera-logo.png', name: 'sentetik', type: 'image/png', width: 1010, height: 360 }));
const product = (n: number, name: string, category: string, createdAt: string, extra: Record<string, unknown> = {}) => ({
  id: `0000000${n}-2222-4222-8222-222222222222`, name, category, sub: '', images: [M1], description: 'Sentetik açıklama', metal: '', sku: '', visible: true, archived: false, order: n, createdAt, updatedAt: createdAt, ...extra,
});

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(`${DIR}/catalog.json`, JSON.stringify({
    schema: 1, revision: 'e2e', updatedAt: '2026-12-01T10:00:00.000Z', media,
    settings: { phone: '0312 390 24 25', whatsapp: '905334853040', address: 'Cengizhan Mah., Natoyolu Cad. No:209/C, Mamak / Ankara', mapsUrl: 'https://maps.app.goo.gl/MzQeLnT6hsroANom6', instagram: 'alvera_kuyumculuk', hours: '', storeImage: '', heroSubtitle: 'x', introText: 'x', googleRating: '', googleReviewCount: '', siteUrl: 'https://www.alverakuyumculuk.com' },
    taxonomy: { yuzuk: { cover: M2, subs: [{ key: 'tektas', name: 'Tektaş', cover: '' }] } },
    products: [
      product(1, 'Zarif yüzük', 'yuzuk', '2026-11-01T10:00:00Z', { sku: 'YZ-1', metal: '14 ayar (sentetik)', sub: 'tektas', images: [M1, M2] }),
      product(2, 'Asma yüzük', 'yuzuk', '2026-11-20T10:00:00Z'),
      product(3, 'Çizgi yüzük', 'yuzuk', '2026-11-10T10:00:00Z'),
      product(4, 'Gizli yüzük', 'yuzuk', '2026-11-11T10:00:00Z', { visible: false }),
    ],
  }));
});
test.afterAll(() => rmSync(`${DIR}/catalog.json`, { force: true }));

const names = (page: import('@playwright/test').Page) => page.locator('[data-k-grid] .k-card-code').allTextContents();

test('kategori sayfası sunucuda hazır gelir; sıralama çalışır ve hatırlanır', async ({ page }) => {
  const response = await page.goto('/kategori/yuzuk');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('Yüzük Modelleri | Alvera Kuyumculuk Mamak, Ankara');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Yüzük');
  await expect(page.locator('.k-count')).toHaveText('3 Ürün Bulundu');
  expect(await names(page)).toEqual(['YZ-1', 'Asma yüzük', 'Çizgi yüzük']);
  await page.locator('[data-k-sort]').selectOption('yeni');
  expect(await names(page)).toEqual(['Asma yüzük', 'Çizgi yüzük', 'YZ-1']);
  await page.locator('[data-k-sort]').selectOption('az');
  await page.reload();
  await expect(page.locator('[data-k-sort]')).toHaveValue('az');
  expect(await names(page)).toEqual(['Asma yüzük', 'Çizgi yüzük', 'YZ-1']);
  await expect(page.locator('.k-subs [aria-current]')).toContainText('Tümü');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("alt kategori yalnızca kendi ürünlerini gösterir; kart ürün koduyla WhatsApp'a gider; ürün sayfası açılır", async ({ page }) => {
  await page.goto('/kategori/yuzuk/tektas');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tektaş');
  await expect(page.locator('[data-k-grid] .k-card')).toHaveCount(1);
  const card = page.locator('.k-card', { hasText: 'YZ-1' });
  await expect(card).toContainText('Zarif yüzük');
  await expect(card).toHaveAttribute('target', '_blank');
  expect(decodeURIComponent((await card.getAttribute('href'))!)).toBe('https://wa.me/905334853040?text=Merhaba, YZ-1 kodlu ürün hakkında bilgi almak istiyorum. https://www.alverakuyumculuk.com/urun/zarif-yuzuk-00000001');
  await page.goto('/urun/zarif-yuzuk-00000001');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zarif yüzük');
  await expect(page.locator('.k-crumbs')).toContainText('Yüzük');
  await expect(page.locator('.k-crumbs')).toContainText('Tektaş');
  await page.locator('.k-thumb').nth(1).click();
  await expect(page.locator('[data-k-photo]')).toHaveAttribute('src', '/assets/alvera-og.png');
  const ask = decodeURIComponent((await page.getByRole('link', { name: /Bu ürünü mağazaya sor/ }).getAttribute('href'))!);
  expect(ask).toContain('Merhaba, Zarif yüzük (YZ-1) hakkında bilgi almak istiyorum. https://www.alverakuyumculuk.com/urun/zarif-yuzuk-00000001');
});

test('gizli ürün, olmayan kategori ve olmayan ürün 404 verir; eski ürün bağlantısı yeni adrese gider', async ({ page }) => {
  expect((await page.goto('/urun/gizli-yuzuk-00000004'))?.status()).toBe(404);
  expect((await page.goto('/kategori/olmayan'))?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bulunamadı');
  await page.goto('/kategori/yuzuk?urun=00000003-2222-4222-8222-222222222222');
  await expect(page).toHaveURL(/\/urun\/cizgi-yuzuk-00000003$/);
});

test('fiyat sayfası açılır, başlığı ve diğer fiyat sayfalarına bağlantıları vardır', async ({ page }) => {
  const response = await page.goto('/ceyrek-altin-fiyati');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Çeyrek Altın Fiyatı');
  await expect(page.locator('.k-pricelinks a[href="/gram-altin-fiyati"]')).toBeVisible();
  await expect(page.locator('[data-k-status]')).not.toBeEmpty();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
