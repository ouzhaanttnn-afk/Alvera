// Kategori sayfası: içerik sunucuda hazır gelir (api/sayfa.js). Bu betik yalnızca kartları yeniden sıralar.
(() => {
  'use strict';
  document.querySelector('.k-nav-link[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  const grid = document.querySelector('[data-k-grid]');
  const select = document.querySelector('[data-k-sort]');
  if (!grid || !select) return;
  const cards = [...grid.children];
  const sorters = {
    onerilen: (a, b) => (+a.dataset.order || 0) - (+b.dataset.order || 0),
    yeni: (a, b) => String(b.dataset.created || '').localeCompare(String(a.dataset.created || '')),
    az: (a, b) => String(a.dataset.name || '').localeCompare(String(b.dataset.name || ''), 'tr'),
  };
  function apply(value) {
    const sort = sorters[value] ? value : 'onerilen';
    select.value = sort;
    grid.replaceChildren(...[...cards].sort(sorters[sort]));
  }
  let saved = 'onerilen';
  try { saved = sessionStorage.getItem('alvera.kategori.sort') || 'onerilen'; } catch { /* depolama kapalı olabilir */ }
  apply(saved);
  select.addEventListener('change', () => {
    try { sessionStorage.setItem('alvera.kategori.sort', select.value); } catch { /* depolama kapalı olabilir */ }
    apply(select.value);
  });
})();
