// Fiyat sayfası: sunucuda hazır gelen fiyatlar, sayfa açık ve görünürken 15 saniyede bir yenilenir.
(() => {
  'use strict';
  const root = document.querySelector('[data-k-live]');
  if (!root) return;
  const money = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const time = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Istanbul' });
  const status = root.querySelector('[data-k-status]');
  const amount = (v) => { const n = Number(String(v).replaceAll('.', '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null; };
  function paint(cell, value) {
    const n = amount(value);
    if (n === null || !cell) return;
    const text = money.format(n) + ' ₺';
    if (cell.textContent === text) return;
    const old = amount(cell.textContent.replace(/[^\d.,]/g, ''));
    cell.textContent = text;
    if (old !== null) { cell.classList.remove('rate-up', 'rate-down'); void cell.offsetWidth; cell.classList.add(n > old ? 'rate-up' : 'rate-down'); }
  }
  async function refresh() {
    if (document.hidden) return;
    try {
      const response = await fetch('/api/prices', { cache: 'no-store', signal: AbortSignal.timeout(9000) });
      if (!response.ok) return;
      const data = await response.json();
      for (const p of data.prices || []) {
        root.querySelectorAll(`[data-code="${p.code}"]`).forEach((el) => { paint(el.querySelector('[data-k-buy]'), p.buy); paint(el.querySelector('[data-k-sell]'), p.sell); });
      }
      const when = data.source_updated_at ? time.format(new Date(data.source_updated_at)) : '';
      if (status) status.textContent = data.stale ? `Kaynağa şu an ulaşılamıyor · Son alınan veri: ${when}` : `Son güncelleme: ${when} · Sayfa açıkken otomatik yenilenir`;
    } catch { /* ağ hatası: eldeki fiyatlar kalır, fiyat uydurulmaz */ }
  }
  setInterval(refresh, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
