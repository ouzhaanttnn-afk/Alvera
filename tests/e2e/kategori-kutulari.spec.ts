// Ana sayfadaki kategori kutuları: 14 kutu, hepsi kategori sayfasına gider; düzen ve ürün geldiğinde fotoğrafa dönüşme.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const KEYS = ['yuzuk', 'kupe', 'kolye', 'bileklik', 'bilezik', 'gerdanlik', 'cocuk', 'zincir', 'kolyeucu', 'alyans', 'pirlanta', 'yatirim', 'hediye', 'ozel'];

async function withProduct(page: Page, request: APIRequestContext, category: string) {
  const base = await (await request.get('/api/catalog')).json();
  const media = { id: '11111111-1111-4111-8111-111111111111', url: '/assets/alvera-logo.png', name: 'sentetik', type: 'image/png', width: 1010, height: 360 };
  const product = { id: '22222222-2222-4222-8222-222222222222', name: 'Sentetik hediye seti', category, images: [media.id], description: 'Test ürünü', metal: '', sku: '', visible: true, archived: false, order: 0 };
  await page.route('**/api/catalog', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...base, products: [product], media: [media] }) }));
}

test('14 kategori kutusu var; fotoğrafsız kutular markalı ve kategori sayfasına gider', async ({ page }) => {
  const catalog = page.waitForResponse('**/api/catalog');
  await page.goto('/');
  await catalog;
  const tiles = page.locator('.category-showcase [data-category-tile]');
  await expect(tiles).toHaveCount(14);
  expect(await tiles.evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.categoryTile))).toEqual(KEYS);

  for (const [key, label] of [['hediye', 'Hediye'], ['ozel', 'Koleksiyon']]) {
    const tile = page.locator(`[data-category-tile="${key}"]`);
    await expect(tile.locator('.category-label')).toHaveText(label);
    await expect(tile.locator('.category-action')).toHaveText('Modelleri incele');
    await expect(tile.locator('.category-photo')).toHaveClass(/is-placeholder/);
    await expect(tile).toHaveAttribute('href', `/kategori/${key}`);
  }
});

test('ürün yokken kutular ve kategori bağlantıları gizlidir; "yakında" bloğu görünür', async ({ page }) => {
  const catalog = page.waitForResponse('**/api/catalog');
  await page.goto('/');
  await catalog;
  await expect(page.locator('[data-cat-soon]')).toBeVisible();
  await expect(page.locator('.category-showcase')).toBeHidden();
  await expect(page.locator('.home-cats')).toBeHidden();
  await expect(page.locator('.search-toggle')).toBeHidden();
  await expect(page.locator('[data-soon-whatsapp]')).toHaveAttribute('href', /^https:\/\/wa\.me\//);
});

test('düzen: her kategoride ürün varken masaüstünde 7×2, telefonda yatay kaydırma; sayfa taşmaz', async ({ page, request, isMobile }) => {
  const base = await (await request.get('/api/catalog')).json();
  const media = { id: '11111111-1111-4111-8111-111111111111', url: '/assets/alvera-logo.png', name: 'sentetik', type: 'image/png', width: 1010, height: 360 };
  const products = KEYS.map((category, i) => ({ id: `0000000${i.toString(16)}-2222-4222-8222-222222222222`, name: 'Sentetik ' + category, category, images: [media.id], description: '', metal: '', sku: '', visible: true, archived: false, order: i }));
  await page.route('**/api/catalog', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...base, products, media: [media] }) }));
  const loaded = page.waitForResponse('**/api/catalog');
  await page.goto('/');
  await loaded;
  await expect(page.locator('.home-cats')).toBeVisible();
  await page.locator('.category-showcase').scrollIntoViewIfNeeded();
  const layout = await page.evaluate(() => {
    const box = document.querySelector('.category-showcase') as HTMLElement;
    const tops = [...box.querySelectorAll('.category-tile')].map((el) => Math.round(el.getBoundingClientRect().top));
    return { rows: new Set(tops).size, perFirstRow: tops.filter((t) => t === tops[0]).length, scrolls: box.scrollWidth > box.clientWidth + 1, pageFits: document.documentElement.scrollWidth <= window.innerWidth };
  });
  expect(layout.pageFits).toBe(true);
  if (isMobile) {
    expect(layout.scrolls).toBe(true);
    expect(layout.rows).toBe(1);
  } else {
    expect(layout.scrolls).toBe(false);
    expect(layout.rows).toBe(2);
    expect(layout.perFirstRow).toBe(7);
  }
});

test('Hediye kategorisine ürün gelince kutu fotoğrafa döner ve seçkiyi süzer; Koleksiyon aynı kalır', async ({ page, request }) => {
  await withProduct(page, request, 'hediye');
  const catalog = page.waitForResponse('**/api/catalog');
  await page.goto('/');
  await catalog;

  const gift = page.locator('[data-category-tile="hediye"]');
  await expect(gift.locator('.category-action')).toHaveText('Modelleri incele');
  await expect(gift.locator('.category-photo')).not.toHaveClass(/is-placeholder/);
  await expect(gift.locator('img')).toHaveAttribute('src', '/assets/alvera-logo.png');
  await expect(gift.locator('img')).toHaveAttribute('alt', 'Sentetik hediye seti');

  const special = page.locator('[data-category-tile="ozel"]');
  await expect(special).toBeHidden(); // ürünü olmayan kategori kutusu gösterilmez
  await expect(page.locator('.home-cats a[data-cat-link="hediye"]')).toBeVisible();
  await expect(page.locator('.home-cats a[data-cat-link="ozel"]')).toBeHidden();
  await expect(page.locator('[data-category="ozel"]')).toHaveCount(0); // boş kategori için filtre düğmesi çıkmaz

  // Ürünü olan kutu kategori sayfasına gider; ürünü olmayan mağazaya yönlendirir.
  await expect(gift).toHaveAttribute('href', '/kategori/hediye');
  await expect(special).toHaveAttribute('href', '/kategori/ozel');
});
