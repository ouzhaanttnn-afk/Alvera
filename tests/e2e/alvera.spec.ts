import { test, expect } from '@playwright/test';
test('Existing Alvera pages and catalog remain available', async ({ page, request }) => {
 await page.goto('/'); await expect(page).toHaveTitle(/Alvera Kuyumculuk/);
 // MASAK formuna açılır menüden ulaşılır (ana sayfadaki tanıtım kartı kaldırıldı).
 await expect(page.locator('#site-menu a[href="/masak-form"]')).toHaveCount(1);
 // Fiyat tablosu ilk ekranda; stok görsel ve 3D kitaplığı yok.
 await expect(page.locator('#fiyatlar .rates-panel')).toBeVisible();
 expect(await page.locator('img[src*="unsplash"]').count()).toBe(0);
 expect((await request.get('/assets/alvera-wordmark.svg')).status()).toBe(200);
 expect((await request.get('/api/catalog')).status()).toBe(200);
 expect((await request.get('/api/manage')).status()).toBe(401);
 expect((await request.get('/admin')).status()).toBe(200);
 await page.goto('/masak-form');
 await expect(page.getByRole('heading',{name:'Kimlik bilgileri',exact:true})).toBeVisible();
 await expect(page.locator('body')).not.toContainText(/Nostos/);
});
