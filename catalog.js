(() => {
  'use strict';
  // Ürün sayfası adresi (sunucudaki lib/site.js productSlug ile aynı kural): tıklanınca pencere açılır,
  // arama motorları ise bağlantıyı ürünün kendi sayfası olarak görür.
  const TRMAP={'ç':'c','ğ':'g','ı':'i','ö':'o','ş':'s','ü':'u','â':'a','î':'i','û':'u'};
  const slugify=t=>[...String(t||'').toLocaleLowerCase('tr-TR')].map(c=>TRMAP[c]??c).join('').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/g,'');
  const productHref=p=>{const id=String(p.id).slice(0,8),name=slugify(p.name);return '/urun/'+(name?name+'-'+id:id);};
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let catalog, filter='all', query='', dialog, activeProduct, lastFocus;
  const gallery=document.querySelector('.gallery');
  const arrow='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
  const wa=(message)=>'https://wa.me/'+(catalog?.settings.whatsapp||'905334853040')+'?text='+encodeURIComponent(message);
  function applySettings(s) {
    document.querySelectorAll('a[href^="tel:"]').forEach(a=>{a.href='tel:+'+s.phone.replace(/\D/g,'').replace(/^0/,'90');if(a.closest('.visit-actions'))a.textContent=s.phone;});
    document.querySelectorAll('a[href^="https://wa.me/"]').forEach(a=>{a.href='https://wa.me/'+s.whatsapp;});
    document.querySelectorAll('a[href*="google.com/maps"],a[href*="maps.app.goo.gl"]').forEach(a=>{a.href=s.mapsUrl;});
    const address=document.querySelector('.address-link');if(address)address.textContent=s.address;
    document.querySelectorAll('a[href*="instagram.com/"]').forEach(a=>{a.href='https://www.instagram.com/'+s.instagram+'/';if(a.closest('.footer-top'))a.textContent='@'+s.instagram;});
    const hero=document.querySelector('.hero-description');if(hero)hero.textContent=s.heroSubtitle;
    const intro=document.querySelector('.intro .body-copy');if(intro)intro.textContent=s.introText;
    const answer=document.querySelector('.visitor-question-list details:last-child .visitor-answer p');if(answer)answer.textContent=s.address+' adresindeyiz. '+(s.hours?'Çalışma saatlerimiz: '+s.hours:'Gelmeden önce çalışma saatlerini öğrenmek için bizi arayabilirsiniz.');
    const visit=document.querySelector('.visit-copy');if(s.hours&&visit){const hours=document.createElement('p');hours.className='store-hours';hours.textContent='Çalışma saatleri · '+s.hours;visit.append(hours);}
    const note=document.querySelector('.visit-note p');if(note){note.replaceChildren();if(s.googleRating){const strong=document.createElement('strong');strong.textContent=s.googleRating+' / 5';note.append('Google Haritalar’da ',strong,s.googleReviewCount?' · '+s.googleReviewCount+' yorum':'');}else note.textContent='Mağazamızı Google Haritalar’da bulabilir, müşteri yorumlarına göz atabilirsiniz.';}
    const store=catalog.media.find(m=>m.id===s.storeImage);if(store&&visit){const image=document.createElement('img');image.src=store.url;image.alt='Alvera Kuyumculuk mağazası';image.className='store-photo';image.loading='lazy';image.width=store.width;image.height=store.height;visit.append(image);}
    const canonical=document.querySelector('link[rel=canonical]');if(canonical)canonical.href=s.siteUrl+'/';
    let schema=document.querySelector('#store-schema');if(!schema){schema=document.createElement('script');schema.type='application/ld+json';schema.id='store-schema';document.head.append(schema);}
    // Sabit işaretleme HTML'de zaten var; yönetim panelinden değişen bilgiler burada güncellenir. Saat ve puan uydurulmaz.
    const digits=s.phone.replace(/\D/g,'');const phone=/^0\d{10}$/.test(digits)?'+90 '+digits.slice(1,4)+' '+digits.slice(4,7)+' '+digits.slice(7,9)+' '+digits.slice(9):s.phone;
    const parts=s.address.match(/^(.*?),?\s*([^,/]+?)\s*\/\s*([^,/]+)$/);
    const postal={'@type':'PostalAddress',streetAddress:parts?parts[1]:s.address,addressLocality:parts?parts[2]:'Ankara',...(parts?{addressRegion:parts[3]}:{}),addressCountry:'TR'};
    const data={'@context':'https://schema.org','@type':'JewelryStore',name:'Alvera Kuyumculuk',description:'Ankara Mamak’ta altın ve pırlanta seçkisi, güncel altın fiyatları ve mağaza bilgileri.',url:s.siteUrl,telephone:phone,image:store?store.url:s.siteUrl+'/assets/alvera-logo.png',logo:s.siteUrl+'/assets/alvera-wordmark.svg',address:postal,sameAs:['https://www.instagram.com/'+s.instagram+'/'],hasMap:s.mapsUrl};
    schema.textContent=JSON.stringify(data);
    for(const [property,value] of [['og:url',s.siteUrl+'/']]){const tag=document.querySelector('meta[property="'+property+'"]');if(tag)tag.content=value;}
    const select=document.querySelector('#visitor-category');const link=document.querySelector('#visitor-request-link');
    if(select&&link){const update=()=>{const option=select.options[select.selectedIndex];link.href=wa('Merhaba, '+(select.value?option.textContent+' seçenekleri':'mağazanızdaki modeller')+' hakkında bilgi almak istiyorum.');};select.addEventListener('change',update);update();}
  }
  function categoryNavigation() {
    let representative = false;
    document.querySelectorAll('[data-category-tile]').forEach(tile => {
      const key = tile.dataset.categoryTile;
      const label = tile.dataset.categoryLabel;
      const product = catalog.products.find(p => p.category === key && p.images.length);
      // Panelden seçilen kategori kapağı önceliklidir; yoksa kategorinin ilk ürününün fotoğrafı.
      const coverId = catalog.taxonomy?.[key]?.cover;
      const cover = coverId && catalog.media.find(m => m.id === coverId);
      const photo = cover || (product && catalog.media.find(m => m.id === product.images[0]));
      // Kapak (panelden) ya da kategorinin ilk ürününün fotoğrafı; ikisi de yoksa kutudaki temsilî görsel kalır.
      if (photo) {
        const image = tile.querySelector('img');
        image.closest('.category-photo')?.classList.remove('is-placeholder');
        image.src = photo.url;
        image.removeAttribute('srcset');
        image.alt = cover ? label : product.name;
      } else representative = true;
      // Ürünü olmayan kategorinin kutusu gösterilmez (boş sayfaya çıkmasın); ilk ürün yayımlanınca kendiliğinden görünür.
      tile.hidden = !product;
      tile.href = '/kategori/' + key;
      tile.removeAttribute('target');
      tile.removeAttribute('rel');
    });
    // Boş kategori bağlantıları (üst şerit, menü) ve arama, ürün olana kadar gizli kalır.
    const used = new Set(catalog.products.map(p => p.category));
    document.querySelectorAll('[data-cat-link]').forEach(link => { link.hidden = !used.has(link.dataset.catLink); });
    const any = used.size > 0;
    const bar = document.querySelector('.home-cats'); if (bar) bar.hidden = !any;
    const label = document.querySelector('[data-cat-label]'); if (label) label.hidden = !any;
    const showcase = document.querySelector('.category-showcase'); if (showcase) showcase.hidden = !any;
    const soon = document.querySelector('[data-cat-soon]'); if (soon) soon.hidden = any;
    const search = document.querySelector('.search-toggle'); if (search) search.hidden = !any;
    const discover = document.querySelector('.hero-link[href="#koleksiyon"]'); if (discover && !any) { discover.textContent = "WHATSAPP'TAN YAZIN"; discover.href = wa('Merhaba, bilgi almak istiyorum.'); discover.target = '_blank'; discover.rel = 'noopener noreferrer'; }
    const note = document.querySelector('.category-photo-note');
    if (note) note.hidden = !representative;
  }
  function render() {
    const products=catalog.products.filter(p=>(filter==='all'||p.category===filter)&&(!query||(p.name+' '+p.description+' '+p.metal+' '+p.sku).toLocaleLowerCase('tr-TR').includes(query)));
    gallery.classList.add('has-products');
    gallery.innerHTML=products.map(p=>{const photo=catalog.media.find(m=>m.id===p.images[0]);return `<a href="${productHref(p)}" class="gallery-card is-visible" data-product="${p.id}" aria-label="${escape(p.name)} detaylarını aç"><span class="gallery-image"><img src="${escape(photo?.url)}" alt="${escape(p.name)}" width="${photo?.width||800}" height="${photo?.height||1000}" loading="lazy" decoding="async" /></span><span class="card-details"><span>${escape(catalog.categories[p.category])}${p.sku?' / '+escape(p.sku):''}</span><strong>${escape(p.name)}</strong>${p.metal?'<small>'+escape(p.metal)+'</small>':''}</span></a>`;}).join('')||(query||filter!=='all'?'<div class="catalog-empty"><p>Bu aramada ürün bulunamadı.</p><button class="catalog-reset" type="button">Tüm seçkiye dön</button></div>':'');
    document.querySelector('.catalog-count').textContent=products.length+' parça';
    gallery.querySelector('.catalog-reset')?.addEventListener('click',()=>{filter='all';query='';const tools=document.querySelector('.catalog-tools');tools.querySelector('input').value='';tools.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category==='all')));document.querySelectorAll('[data-category-tile]').forEach(t=>t.removeAttribute('aria-current'));render();tools.querySelector('input').focus({preventScroll:true});});
    document.body.classList.remove('gallery-focused');
  }
  function createTools() {
    const tools=document.createElement('div');tools.className='catalog-tools';tools.innerHTML='<div class="catalog-filters" aria-label="Ürün kategorileri"><button type="button" data-category="all" aria-pressed="true">Tümü</button>'+Object.entries(catalog.categories).filter(([key])=>catalog.products.some(p=>p.category===key)).map(([key,label])=>`<button type="button" data-category="${key}" aria-pressed="false">${escape(label)}</button>`).join('')+'</div><label><span class="sr-only">Seçkide ürün ara</span><input type="search" class="catalog-search" placeholder="Seçkide ara" aria-label="Seçkide ürün ara" /></label>';
    gallery.before(tools);const count=document.createElement('p');count.className='catalog-count';count.setAttribute('role','status');count.setAttribute('aria-live','polite');gallery.after(count);
    tools.addEventListener('click',event=>{const button=event.target.closest('[data-category]');if(!button)return;filter=button.dataset.category;document.querySelectorAll('[data-category-tile]').forEach(tile=>{if(tile.dataset.categoryTile===filter)tile.setAttribute('aria-current','true');else tile.removeAttribute('aria-current');});tools.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));render();});
    tools.querySelector('input').addEventListener('input',event=>{query=event.target.value.trim().toLocaleLowerCase('tr-TR');render();});
    gallery.addEventListener('click',event=>{const card=event.target.closest('[data-product]');if(!card)return;event.preventDefault();showProduct(card.dataset.product,true);});
    gallery.addEventListener('pointerover',event=>{if(!matchMedia('(hover:hover)').matches)return;const card=event.target.closest('.gallery-card');if(!card)return;gallery.querySelectorAll('.is-active').forEach(c=>c.classList.remove('is-active'));card.classList.add('is-active');document.body.classList.add('gallery-focused');});
    gallery.addEventListener('pointerleave',()=>{document.body.classList.remove('gallery-focused');gallery.querySelectorAll('.is-active').forEach(c=>c.classList.remove('is-active'));});
  }
  function ensureDialog() {
    if(dialog)return;dialog=document.createElement('dialog');dialog.className='product-dialog';dialog.setAttribute('aria-labelledby','product-dialog-title');dialog.innerHTML='<header class="product-dialog-header"><img src="/assets/alvera-wordmark.svg" alt="Alvera Kuyumculuk" width="1010" height="360" /><button type="button" class="product-dialog-close" aria-label="Ürün detayını kapat">×</button></header><div class="product-dialog-content"></div>';document.body.append(dialog);
    dialog.querySelector('.product-dialog-close').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',event=>{if(event.target===dialog){const bounds=dialog.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();}});
    dialog.addEventListener('close',()=>{document.body.classList.remove('product-dialog-open','gallery-focused');document.dispatchEvent(new Event('alvera:overlay'));const url=new URL(location.href);url.searchParams.delete('urun');history.replaceState({},'',url);lastFocus?.focus({preventScroll:true});});
  }
  function showProduct(id, push) {
    const p=catalog.products.find(p=>p.id===id);if(!p)return;ensureDialog();activeProduct=p;lastFocus=document.activeElement;
    const photos=p.images.map(id=>catalog.media.find(m=>m.id===id)).filter(Boolean);const url=catalog.settings.siteUrl+'/?urun='+p.id+'#koleksiyon';
    dialog.querySelector('.product-dialog-content').innerHTML=`<div class="product-dialog-grid"><div class="product-photo-area"><img class="product-main-photo" src="${escape(photos[0]?.url)}" alt="${escape(p.name)}" /><div class="product-thumbnails">${photos.length>1?photos.map((m,index)=>`<button type="button" data-image="${index}" aria-label="${index+1}. fotoğrafı göster" aria-pressed="${index===0}"><img src="${escape(m.url)}" alt="" /></button>`).join(''):''}</div></div><div class="product-dialog-copy"><p class="eyebrow">${escape(catalog.categories[p.category])}${p.sku?' / '+escape(p.sku):''}</p><h2 id="product-dialog-title">${escape(p.name)}</h2>${p.metal?'<p class="product-metal">'+escape(p.metal)+'</p>':''}${p.description?'<p class="product-description">'+escape(p.description)+'</p>':''}<a class="product-enquiry" href="${escape(wa('Merhaba, '+p.name+(p.sku?' ('+p.sku+')':'')+' hakkında bilgi almak istiyorum. '+url))}" target="_blank" rel="noopener noreferrer">Bu ürünü mağazaya sor ${arrow}</a><p class="product-price-note">Güncel fiyat ve mağazadaki seçenekler için bize yazın. Bu işlem sipariş oluşturmaz.</p><button type="button" class="product-share">Ürün bağlantısını paylaş</button><span class="product-share-status" role="status"></span></div></div>`;
    dialog.querySelectorAll('[data-image]').forEach(b=>b.addEventListener('click',()=>{dialog.querySelector('.product-main-photo').src=photos[+b.dataset.image].url;dialog.querySelectorAll('[data-image]').forEach(item=>item.setAttribute('aria-pressed',String(item===b)));}));
    dialog.querySelector('.product-share').addEventListener('click',async()=>{try{if(navigator.share)await navigator.share({title:p.name,url});else{await navigator.clipboard.writeText(url);dialog.querySelector('.product-share-status').textContent='Bağlantı kopyalandı.';}}catch(error){if(error.name!=='AbortError')dialog.querySelector('.product-share-status').textContent='Adres çubuğundaki bağlantıyı paylaşabilirsiniz.';}});
    if(push){const path=new URL(location.href);path.searchParams.set('urun',p.id);path.hash='koleksiyon';history.pushState({},'',path);}
    document.body.classList.add('product-dialog-open');document.dispatchEvent(new Event('alvera:overlay'));document.body.classList.remove('gallery-focused');if(!dialog.open)dialog.showModal();
  }
  document.addEventListener('alvera:category',event=>{
    const key=event.detail;
    if(catalog?.products.some(p=>p.category===key)){
      filter=key;query='';
      const tools=document.querySelector('.catalog-tools');
      tools.querySelector('input').value='';
      tools.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===key)));
      document.querySelectorAll('[data-category-tile]').forEach(t=>{if(t.dataset.categoryTile===key)t.setAttribute('aria-current','true');else t.removeAttribute('aria-current');});
      render();
      tools.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'start'});
    }else{
      const select=document.querySelector('#visitor-category');
      if(select&&[...select.options].some(option=>option.value===key)){select.value=key;select.dispatchEvent(new Event('change')); }
    }
  });
  document.addEventListener('alvera:product',event=>{if(catalog)showProduct(event.detail,true);});
  window.addEventListener('popstate',()=>{const id=new URL(location.href).searchParams.get('urun');if(id&&catalog)showProduct(id,false);else if(dialog?.open)dialog.close();});
  fetch('/api/catalog',{signal:AbortSignal.timeout(10000)}).then(response=>{if(!response.ok)throw new Error();return response.json();}).then(value=>{catalog=value;applySettings(value.settings);if(value.products.length){createTools();render();const id=new URL(location.href).searchParams.get('urun');if(id)showProduct(id,false);} categoryNavigation();document.dispatchEvent(new CustomEvent('alvera:catalog-ready',{detail:value})); }).catch(()=>{document.dispatchEvent(new Event('alvera:catalog-unavailable'));/* Keep the original site and prices available if the catalog is offline. */});
})();
// Katalog alınamazsa da bölüm boş kalmasın: "yakında / WhatsApp'tan sorun" bloğu gösterilir.
document.addEventListener('alvera:catalog-unavailable', () => { const soon = document.querySelector('[data-cat-soon]'); if (soon) soon.hidden = false; });
