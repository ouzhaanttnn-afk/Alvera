// Mağaza yönetimi: kategori kapakları ve alt kategoriler (yerel katalog, sentetik veri).
import { randomBytes, scryptSync } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const DIR = '.local/e2e-katalog';
const PASSWORD = 'Sentetik-Test-Parolasi-14';

test.describe.configure({ mode: 'serial' });
test.skip(({ isMobile }) => isMobile, 'Veri değiştiren akış masaüstü projesinde çalışır');

test.beforeAll(() => {
  mkdirSync(DIR, { recursive: true });
  rmSync(`${DIR}/catalog.json`, { force: true });
  const salt = randomBytes(24).toString('hex');
  writeFileSync(`${DIR}/security.json`, JSON.stringify({ credential: { username: 'alvera', salt, hash: scryptSync(PASSWORD, salt, 64).toString('hex') }, sessions: [], attempts: {}, createdAt: new Date().toISOString() }));
});
test.afterAll(() => rmSync(`${DIR}/catalog.json`, { force: true }));

test('alt kategori eklenir, sıralanır, ürün düzenleyicide seçilir ve sitede sayfası açılır; silinebilir', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.goto('/admin');
  await page.locator('#login-form input[name=username]').fill('alvera');
  await page.locator('#login-form input[name=password]').fill(PASSWORD);
  await page.getByRole('button', { name: /Giriş yap/ }).click();
  await expect(page.getByRole('heading', { name: 'Mağazanızın seçkisi.' })).toBeVisible();

  await page.getByRole('button', { name: 'Kategoriler' }).click();
  await expect(page.getByRole('heading', { name: 'Kategoriler.' })).toBeVisible();
  const ring = page.locator('.taxonomy-card[data-cat="yuzuk"]');
  await ring.getByRole('button', { name: '+ Alt kategori ekle' }).click();
  await ring.locator('.taxonomy-sub').nth(0).locator('input').fill('Tektaş');
  await ring.getByRole('button', { name: '+ Alt kategori ekle' }).click();
  await ring.locator('.taxonomy-sub').nth(1).locator('input').fill('Alyans');
  await ring.getByRole('button', { name: 'Alyans alt kategorisini yukarı taşı' }).click();
  await expect(ring.locator('.taxonomy-sub input').first()).toHaveValue('Alyans');
  await page.getByRole('button', { name: 'Kategorileri kaydet' }).click();
  await expect(page.locator('#notice')).toContainText('Kategoriler kaydedildi');

  // Boş ad kaydedilmez.
  await ring.getByRole('button', { name: '+ Alt kategori ekle' }).click();
  await page.getByRole('button', { name: 'Kategorileri kaydet' }).click();
  await expect(page.locator('#notice')).toContainText('boş olamaz');
  await ring.getByRole('button', { name: /alt kategorisini sil/ }).last().click();
  await page.getByRole('button', { name: 'Kategorileri kaydet' }).click();
  await expect(page.locator('#notice')).toContainText('Kategoriler kaydedildi');

  // Ürün düzenleyicide alt kategori seçimi kategoriye göre değişir.
  await page.getByRole('button', { name: 'Seçki' }).click();
  await page.getByRole('button', { name: /Yeni ürün/ }).click();
  const form = page.locator('#product-form');
  await form.locator('[name=category]').selectOption('kolye');
  await expect(page.locator('#product-sub-label')).toBeHidden(); // Kolye'nin alt kategorisi yok
  await form.locator('[name=category]').selectOption('yuzuk');
  await expect(page.locator('#product-sub-label')).toBeVisible();
  await expect(page.locator('#product-sub option')).toHaveText(['Seçilmedi', 'Alyans', 'Tektaş']);
  await form.locator('[name=name]').fill('Sentetik alyans');
  await page.locator('#product-sub').selectOption('alyans');
  await page.getByRole('button', { name: 'Ürünü kaydet' }).click();
  await expect(page.locator('#notice')).toContainText('taslak');
  await page.getByRole('button', { name: 'Düzenle' }).first().click();
  await expect(page.locator('#product-sub')).toHaveValue('alyans');
  await page.locator('#editor-cancel').click();

  // Sitede alt kategori sayfası açılır (henüz yayımlanmış ürün yok: "yakında" ve arama motoruna kapalı).
  const res = await page.goto('/kategori/yuzuk/alyans');
  expect(res?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Alyans');
  await expect(page.locator('.k-subs a')).toHaveText([/Tümü/, /Alyans/, /Tektaş/]);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');

  // Silinen alt kategorideki ürün kategoride kalır, alt kategorisi boşalır.
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Kategoriler' }).click();
  await page.locator('.taxonomy-card[data-cat="yuzuk"]').getByRole('button', { name: 'Alyans alt kategorisini sil' }).click();
  await page.getByRole('button', { name: 'Kategorileri kaydet' }).click();
  await expect(page.locator('#notice')).toContainText('Kategoriler kaydedildi');
  expect((await page.goto('/kategori/yuzuk/alyans'))?.status()).toBe(404);
});
