// Ürün sayfası: küçük fotoğraflara dokununca büyük fotoğraf değişir; bağlantı paylaşılır.
(() => {
  'use strict';
  const main = document.querySelector('[data-k-photo]');
  document.querySelectorAll('.k-thumb').forEach((button) => {
    button.addEventListener('click', () => {
      if (main) main.src = button.dataset.src;
      document.querySelectorAll('.k-thumb').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    });
  });
  const share = document.querySelector('[data-k-share]');
  const status = document.querySelector('[data-k-share-status]');
  share?.addEventListener('click', async () => {
    const url = share.dataset.url || location.href;
    try {
      if (navigator.share) { await navigator.share({ title: share.dataset.title || document.title, url }); status.textContent = ''; }
      else { await navigator.clipboard.writeText(url); status.textContent = 'Bağlantı kopyalandı.'; }
    } catch (error) { if (error?.name !== 'AbortError') status.textContent = 'Bağlantı: ' + url; }
  });
})();
