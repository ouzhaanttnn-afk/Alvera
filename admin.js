(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const names = {yuzuk:'Yüzük',kupe:'Küpe',kolye:'Kolye',bileklik:'Bileklik',bilezik:'Bilezik',gerdanlik:'Gerdanlık',cocuk:'Çocuk',zincir:'Zincir',kolyeucu:'Kolye Ucu',alyans:'Alyans',pirlanta:'Pırlanta',yatirim:'Yatırım Altınları',hediye:'Hediye',ozel:'Özel seçki'};
  let csrf = '', data = null, photos = [], editing = false, dirty = false, pendingBackup = null, uploading = false, noticeTimer;
  function notice(message, error = false) { const box = $('#notice'); box.textContent = message; box.classList.toggle('error', error); box.hidden = false; clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { box.hidden = true; }, error ? 10000 : 5000); }
  async function api(action, body) {
    const response = await fetch('/api/manage?action=' + action, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store', headers: body === undefined ? {} : {'Content-Type':'application/json','X-CSRF-Token':csrf}, ...(body === undefined ? {} : {body:JSON.stringify(body)}), signal: AbortSignal.timeout(30000) });
    const result = await response.json();
    if (!response.ok) { if (response.status === 401 && action !== 'login') showLogin(); throw new Error(result.error || 'İşlem tamamlanamadı.'); }
    return result;
  }
  function showLogin() { $('#workspace').hidden = true; $('#login-screen').hidden = false; csrf = ''; }
  function setData(result) { data = result; renderProducts(); renderMedia(); $('#save-state').textContent = 'Kaydedildi · ' + (data.updatedAt ? new Date(data.updatedAt).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}) : 'Kalıcı depolama bağlı'); }
  async function start(active) { csrf = active.csrf; try { localStorage.setItem('alvera.owner', '1'); } catch { /* Depolama kapalı olabilir. */ } data = await api('catalog'); $('#login-screen').hidden = true; $('#workspace').hidden = false; $('#environment-note').textContent = active.environment === 'preview' ? 'Önizleme · ayrı katalog' : active.environment === 'local' ? 'Yerel geliştirme · ayrı katalog' : 'Canlı mağaza'; setData(data); fillSettings(); }
  function view(name) {
    if (dirty && !confirm('Kaydedilmemiş değişiklikler var. Bu değişikliklerden vazgeçmek istiyor musunuz?')) return;
    dirty = false;
    document.querySelectorAll('.view').forEach(el => { el.hidden = el.id !== 'view-' + name; });
    document.querySelectorAll('[data-view]').forEach(el => { if (el.dataset.view === name) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current'); });
    $('#view-kicker').textContent = {products:'SEÇKİ',media:'FOTOĞRAFLAR',stats:'ZİYARETLER',settings:'MAĞAZA BİLGİLERİ',prices:'FİYAT AYARLARI',categories:'KATEGORİLER',security:'GÜVENLİK VE YEDEK'}[name];
    if (name === 'settings') fillSettings();
    if (name === 'stats') loadStats();
    if (name === 'prices') loadPrices();
    if (name === 'categories') { draft = null; renderTaxonomy(); }
  }
  const number = value => Number(value || 0).toLocaleString('tr-TR');
  async function loadStats() {
    try {
      const result = await api('stats');
      const set = (key, value) => { const el = document.querySelector('[data-stat="' + key + '"]'); if (el) el.textContent = number(value); };
      set('views7', result.totals7.view); set('views30', result.totals30.view); set('whatsapp30', result.totals30.whatsapp); set('call30', result.totals30.call);
      const rows = result.days.slice(0, 14).map(day => {
        const tr = document.createElement('tr');
        const [year, month, date] = day.day.split('-');
        const th = document.createElement('th'); th.scope = 'row'; th.textContent = date + '.' + month + '.' + year; tr.append(th);
        for (const key of ['view', 'whatsapp', 'call', 'directions', 'instagram', 'calculator']) { const td = document.createElement('td'); td.textContent = number(day[key]); tr.append(td); }
        return tr;
      });
      $('#stats-body').replaceChildren(...rows);
      $('#stats-empty').hidden = Object.values(result.totals30).some(value => value > 0);
    } catch (error) { notice(error.message || 'Ziyaret bilgileri alınamadı.', true); }
  }

  function renderProducts() {
    const all = data.products.filter(p => !p.archived), live = all.filter(p => p.visible);
    $('#stat-total').textContent = all.length; $('#nav-count').textContent = all.length; $('#stat-live').textContent = live.length; $('#stat-draft').textContent = all.length - live.length; $('#stat-media').textContent = data.media.length;
    const search = $('#product-search').value.toLocaleLowerCase('tr-TR'), status = $('#product-status').value;
    const products = data.products.filter(p => (status === 'archive' ? p.archived : !p.archived) && (status !== 'live' || p.visible) && (status !== 'draft' || !p.visible) && (p.name + ' ' + p.sku).toLocaleLowerCase('tr-TR').includes(search)).sort((a,b) => a.order-b.order);
    $('#products-empty').hidden = data.products.length > 0;
    $('#product-list').innerHTML = products.map(p => {
      const photo = data.media.find(m => m.id === p.images[0]);
      return `<article class="product-row" data-id="${p.id}"><img class="product-thumb" src="${escape(photo?.url || '/assets/alvera-monogram.svg')}" alt="${escape(p.name)}" loading="lazy" /><div class="product-info"><strong>${escape(p.name)}</strong><small>${names[p.category]}${p.sku ? ' · ' + escape(p.sku) : ''}</small><span class="badge ${p.archived?'archive':p.visible?'':'draft'}">${p.archived?'Arşiv':p.visible?'Yayında':'Taslak'}</span></div><div class="product-actions">${p.archived?'':`<button class="publish" data-visibility="${p.id}">${p.visible?'Yayından al':'Yayımla'}</button>`}<button data-edit="${p.id}">Düzenle</button><button data-archive="${p.id}">${p.archived?'Geri al':'Arşivle'}</button>${p.archived?'':`<button class="move" data-move="${p.id}" data-direction="-1" aria-label="${escape(p.name)} ürününü yukarı taşı">↑</button><button class="move" data-move="${p.id}" data-direction="1" aria-label="${escape(p.name)} ürününü aşağı taşı">↓</button>`}</div></article>`;
    }).join('');
    if (!products.length && data.products.length) $('#product-list').innerHTML = '<p class="empty-copy">Bu aramada ürün bulunamadı.</p>';
  }
  function renderMedia() {
    $('#media-empty').hidden = data.media.length > 0;
    $('#media-list').innerHTML = data.media.slice().reverse().map(m => `<article class="media-tile"><img src="${escape(m.url)}" alt="${escape(m.name)}" loading="lazy" /><p>${escape(m.name || 'Fotoğraf')}</p><small>${m.width} × ${m.height}</small></article>`).join('');
  }
  function fillSettings() { const form = $('#settings-form'); for (const [key,value] of Object.entries(data.settings)) if (form.elements[key]) form.elements[key].value = value; const select = $('#store-image-select'); select.innerHTML = '<option value="">Fotoğraf gösterme</option>' + data.media.map(m => `<option value="${m.id}">${escape(m.name || 'Fotoğraf')}</option>`).join(''); select.value = data.settings.storeImage; }
  function openEditor(product) {
    const form = $('#product-form'); form.reset(); photos = [...(product?.images || [])];
    for (const key of ['id','name','category','sku','metal','description']) if (product) form.elements[key].value = product[key] || '';
    fillSubs(form.elements.category.value, product?.sub || '');
    form.elements.visible.checked = !!product?.visible;
    $('#editor-title').textContent = product ? 'Ürünü düzenle' : 'Yeni ürün'; $('#editor-error').textContent = ''; editing = false; renderPhotos(); $('#product-editor').showModal();
  }
  function closeEditor() { if (uploading) { notice('Fotoğraf yüklemesinin bitmesini bekleyin.'); return; } if (editing && !confirm('Kaydetmeden kapatılsın mı?')) return; $('#product-editor').close(); editing = false; }
  function renderPhotos() {
    $('#selected-photos').innerHTML = photos.map((id,index) => { const photo=data.media.find(m=>m.id===id); return `<div class="selected-photo"><img src="${escape(photo.url)}" alt="${escape(photo.name)}" /><small>${index===0?'Kapak':'Fotoğraf '+(index+1)}</small><div><button type="button" data-photo-move="${index}" data-direction="-1" aria-label="Fotoğrafı önceye taşı">←</button><button type="button" data-photo-move="${index}" data-direction="1" aria-label="Fotoğrafı sonraya taşı">→</button><button type="button" data-photo-remove="${index}" aria-label="Fotoğrafı üründen kaldır">×</button></div></div>`; }).join('');
    $('#photo-picker').innerHTML = data.media.slice().reverse().map(m=>`<button type="button" class="media-tile" data-photo-select="${m.id}" aria-pressed="${photos.includes(m.id)}" aria-label="${escape(m.name || 'Fotoğraf')} seç"><img src="${escape(m.url)}" alt="" loading="lazy" /><p>${escape(m.name || 'Fotoğraf')}</p></button>`).join('');
  }
  async function optimize(file) {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('JPEG, PNG veya WebP seçin. HEIC için JPEG olarak dışa aktarın.');
    if (file.size > 25000000) throw new Error('Orijinal fotoğraf 25 MB sınırını aşıyor.');
    let bitmap; try { bitmap = await createImageBitmap(file); } catch { throw new Error('Fotoğraf okunamadı. Dosya bozuk olabilir; başka bir fotoğraf deneyin.'); }
    const scale = Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas'); canvas.width=Math.round(bitmap.width*scale); canvas.height=Math.round(bitmap.height*scale); canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height); bitmap.close();
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.86));
    if (!blob || blob.size>2100000) throw new Error('Fotoğraf küçültülemedi. Daha küçük bir görsel deneyin.');
    const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
    return {data:base64,name:file.name,width:canvas.width,height:canvas.height};
  }
  async function upload(input, addToProduct) {
    if (uploading) return;
    uploading=true; const files=[...input.files].slice(0,addToProduct ? 8-photos.length : 20);
    if (!files.length) { uploading=false; input.value=''; return; }
    document.querySelectorAll('#product-form button[type=submit]').forEach(b=>{b.disabled=true;});
    try {
      for(let i=0;i<files.length;i++) {
        notice(`Fotoğraf yükleniyor · ${i+1}/${files.length}`);
        const result=await api('upload',await optimize(files[i])); data.media.push(result.photo); data.revision=result.revision;
        if(addToProduct){photos.push(result.photo.id);editing=true;renderPhotos();}
      }
      renderMedia(); renderProducts(); notice(files.length+' fotoğraf yüklendi.');
    } catch(error){notice(error.message,true);} finally {uploading=false;input.value='';document.querySelectorAll('#product-form button[type=submit]').forEach(b=>{b.disabled=false;});}
  }

  // ---- Toplu ürün ekleme: her fotoğraf ayrı bir taslak ürün olur ----
  // Eski bir admin.html önbellekten gelirse yalnızca bu bölüm devre dışı kalır, panel çalışmaya devam eder.
  if ($('#bulk-editor')) {
  let bulk = [], bulkBusy = false, bulkKey = 0;
  const bulkMax = 20;
  // "AY-1023.jpg" gibi kod benzeri dosya adı ürün kodu olarak alınır (rakam içerir, boşluk içermez).
  const codeLike = value => /^(?=.*\d)[A-Za-z0-9ÇĞİÖŞÜçğıöşü][A-Za-z0-9ÇĞİÖŞÜçğıöşü._-]{0,29}$/.test(String(value).trim());
  function guessName(file) {
    const raw = file.name.replace(/\.[^.]+$/, '').trim();
    if (codeLike(raw) && !/^(img|dsc|dscn|dscf|pxl|mvimg|photo|image|whatsapp|screenshot|snapshot|wa|resim|foto)[-_ ]?\d/i.test(raw) && !/\d{8,}/.test(raw)) return raw.toLocaleUpperCase('tr-TR');
    const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!base || /^(img|dsc|dscn|dscf|pxl|mvimg|photo|image|images|whatsapp|screenshot|snapshot|wa|resim|foto|fotoğraf)\b/i.test(base) || /\d{5,}/.test(base) || /^[\d\s.()]+$/.test(base)) return '';
    return (base.charAt(0).toLocaleUpperCase('tr-TR') + base.slice(1)).slice(0, 120);
  }
  const bulkPlaceholder = (row, index) => `${names[row.category]} ${index + 1}`;
  function bulkRowEl(row) { return document.querySelector(`[data-row="${row.key}"]`); }
  function updateBulkRow(row) { const el = bulkRowEl(row); if (!el) return; el.dataset.state = row.state; el.querySelector('.bulk-state').textContent = row.message || row.file.name; }
  function renderBulk() {
    $('#bulk-list').innerHTML = bulk.map((row, index) => `<div class="bulk-row" data-row="${row.key}" data-state="${row.state}"><img src="${escape(row.url)}" alt="" /><div><label class="sr-only" for="bn-${row.key}">Ürün kodu veya adı ${index + 1}</label><input id="bn-${row.key}" data-bulk-name="${row.key}" maxlength="120" value="${escape(row.name)}" placeholder="${escape(bulkPlaceholder(row, index))}"${bulkBusy ? ' disabled' : ''} /></div><div><label class="sr-only" for="bc-${row.key}">Kategori ${index + 1}</label><select id="bc-${row.key}" data-bulk-category="${row.key}"${bulkBusy ? ' disabled' : ''}>${Object.entries(names).map(([key, label]) => `<option value="${key}"${key === row.category ? ' selected' : ''}>${label}</option>`).join('')}</select></div><button type="button" class="bulk-remove" data-bulk-remove="${row.key}" aria-label="${escape(row.file.name)} dosyasını listeden çıkar"${bulkBusy ? ' disabled' : ''}>×</button><span class="bulk-state">${escape(row.message || row.file.name)}</span></div>`).join('');
    $('#bulk-empty').hidden = bulk.length > 0; $('#bulk-hint').hidden = !bulk.length;
    $('#bulk-submit').disabled = bulkBusy || !bulk.length;
    $('#bulk-submit').textContent = bulkBusy ? 'Kaydediliyor…' : bulk.length ? `${bulk.length} taslak ürün oluştur` : 'Taslak olarak oluştur';
  }
  function resetBulk() { for (const row of bulk) URL.revokeObjectURL(row.url); bulk = []; $('#bulk-error').textContent = ''; renderBulk(); }
  function addBulk(files) {
    const room = bulkMax - bulk.length, accepted = files.filter(file => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type));
    if (accepted.length < files.length) notice(`${files.length - accepted.length} dosya JPEG, PNG veya WebP olmadığı için atlandı. HEIC ise önce JPEG olarak dışa aktarın.`, true);
    else if (accepted.length > room) notice(room > 0 ? `En fazla ${bulkMax} fotoğraf eklenebilir; ilk ${room} tanesi alındı.` : `En fazla ${bulkMax} fotoğraf eklenebilir.`, true);
    for (const file of accepted.slice(0, Math.max(0, room))) bulk.push({ key: ++bulkKey, file, url: URL.createObjectURL(file), name: guessName(file), category: $('#bulk-category').value, state: '', message: '', mediaId: '' });
    renderBulk();
  }
  function closeBulk() {
    if (bulkBusy) { notice('Yükleme bitene kadar bekleyin.'); return; }
    if (bulk.length && !confirm('Listedeki fotoğraflardan vazgeçilsin mi? Henüz hiçbiri ürüne dönüşmedi.')) return;
    resetBulk(); $('#bulk-editor').close();
  }
  $('#bulk-category').innerHTML = Object.entries(names).map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
  $('#bulk-open').addEventListener('click', () => { if (uploading) { notice('Önce devam eden yüklemenin bitmesini bekleyin.'); return; } resetBulk(); $('#bulk-editor').showModal(); });
  $('#bulk-files').addEventListener('change', event => { const files = [...event.target.files]; event.target.value = ''; addBulk(files); });
  $('#bulk-category').addEventListener('change', event => { if (bulkBusy) return; for (const row of bulk) row.category = event.target.value; renderBulk(); });
  for (const id of ['bulk-close', 'bulk-cancel']) $('#' + id).addEventListener('click', closeBulk);
  $('#bulk-editor').addEventListener('cancel', event => { event.preventDefault(); closeBulk(); });
  $('#bulk-list').addEventListener('input', event => { const key = event.target.dataset.bulkName; const row = bulk.find(r => String(r.key) === key); if (row) row.name = event.target.value; });
  $('#bulk-list').addEventListener('change', event => {
    const key = event.target.dataset.bulkCategory; const row = bulk.find(r => String(r.key) === key); if (!row) return;
    row.category = event.target.value; const input = bulkRowEl(row).querySelector('[data-bulk-name]'); input.placeholder = bulkPlaceholder(row, bulk.indexOf(row));
  });
  $('#bulk-list').addEventListener('click', event => {
    const button = event.target.closest('[data-bulk-remove]'); if (!button || bulkBusy) return;
    const row = bulk.find(r => String(r.key) === button.dataset.bulkRemove); if (!row) return;
    URL.revokeObjectURL(row.url); bulk = bulk.filter(r => r !== row); renderBulk();
  });
  $('#bulk-form').addEventListener('submit', async event => {
    event.preventDefault(); if (bulkBusy || uploading || !bulk.length) return;
    bulkBusy = true; uploading = true; $('#bulk-error').textContent = ''; renderBulk();
    try {
      for (let i = 0; i < bulk.length; i++) {
        const row = bulk[i]; if (row.mediaId) continue;
        row.state = ''; row.message = 'Yükleniyor…'; updateBulkRow(row); notice(`Fotoğraf yükleniyor · ${i + 1}/${bulk.length}`);
        try { const result = await api('upload', await optimize(row.file)); data.media.push(result.photo); data.revision = result.revision; row.mediaId = result.photo.id; row.state = 'bitti'; row.message = 'Yüklendi'; }
        catch (error) { row.state = 'hata'; row.message = error.message; }
        updateBulkRow(row);
      }
      const ready = bulk.filter(row => row.mediaId);
      if (!ready.length) throw new Error('Hiçbir fotoğraf yüklenemedi. Satırlardaki açıklamaları kontrol edin.');
      const products = ready.map(row => { const label = row.name.trim(); return codeLike(label) ? { sku: label, name: '', category: row.category, image: row.mediaId } : { name: label || bulkPlaceholder(row, bulk.indexOf(row)), sku: '', category: row.category, image: row.mediaId }; });
      setData(await api('bulk', { revision: data.revision, products }));
      for (const row of ready) URL.revokeObjectURL(row.url);
      bulk = bulk.filter(row => !row.mediaId);
      if (!bulk.length) { bulkBusy = false; uploading = false; $('#bulk-editor').close(); notice(`${ready.length} taslak ürün oluşturuldu. Adlarını kontrol edip listeden yayımlayın.`); }
      else notice(`${ready.length} ürün oluşturuldu; ${bulk.length} fotoğraf yüklenemedi. Aşağıda kalanları kontrol edin.`, true);
    } catch (error) { $('#bulk-error').textContent = error.message; }
    finally { bulkBusy = false; uploading = false; renderBulk(); }
  });
  }
  $('#login-form').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget, button=form.querySelector('button');button.disabled=true;$('#login-error').textContent='';try{const active=await api('login',Object.fromEntries(new FormData(form)));form.elements.password.value='';await start(active);}catch(error){$('#login-error').textContent=error.message;}finally{button.disabled=false;}});
  document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>view(button.dataset.view)));
  $('#logout').addEventListener('click',async()=>{try{await api('logout',{});showLogin();}catch(error){notice(error.message,true);}});
  $('#refresh').addEventListener('click',async()=>{if(dirty||editing){notice('Önce değişikliklerinizi kaydedin veya kapatın.');return;}try{setData(await api('catalog'));fillSettings();notice('Veriler yenilendi.');}catch(error){notice(error.message,true);}});
  $('#new-product').addEventListener('click',()=>openEditor());document.querySelectorAll('[data-new-product]').forEach(b=>b.addEventListener('click',()=>openEditor()));
  $('#product-search').addEventListener('input',renderProducts);$('#product-status').addEventListener('change',renderProducts);
  $('#product-list').addEventListener('click',async event=>{const b=event.target.closest('button');if(!b)return;try{
    if(b.dataset.edit)return openEditor(data.products.find(p=>p.id===b.dataset.edit));
    if(b.dataset.visibility){const p=data.products.find(p=>p.id===b.dataset.visibility),visible=!p.visible;b.disabled=true;setData(await api('visibility',{revision:data.revision,id:p.id,visible}));notice(visible?'Ürün yayımlandı. Sitede yaklaşık 1 dakika içinde görünür.':'Ürün yayından alındı; taslak olarak duruyor.');}
    if(b.dataset.archive){const p=data.products.find(p=>p.id===b.dataset.archive);setData(await api(p.archived?'restore':'archive',{revision:data.revision,id:p.id}));notice(p.archived?'Ürün taslağa geri alındı.':'Ürün arşivlendi. İstediğiniz zaman geri alabilirsiniz.');}
    if(b.dataset.move){const ids=data.products.slice().sort((a,b)=>a.order-b.order).map(p=>p.id),i=ids.indexOf(b.dataset.move),j=i+Number(b.dataset.direction);if(j<0||j>=ids.length)return;[ids[i],ids[j]]=[ids[j],ids[i]];setData(await api('order',{revision:data.revision,ids}));notice('Ürün sırası kaydedildi.');}
  }catch(error){notice(error.message,true);}});
  $('#product-form').addEventListener('input',()=>{editing=true;});
  for(const id of ['editor-close','editor-cancel'])$('#'+id).addEventListener('click',closeEditor);
  $('#product-editor').addEventListener('cancel',event=>{event.preventDefault();closeEditor();});
  $('#product-form').addEventListener('submit',async event=>{event.preventDefault();if(uploading)return;const form=event.currentTarget,button=form.querySelector('button[type=submit]');button.disabled=true;$('#editor-error').textContent='';try{const product=Object.fromEntries(new FormData(form));product.images=photos;product.visible=form.elements.visible.checked;setData(await api('save',{revision:data.revision,product}));editing=false;$('#product-editor').close();notice(product.visible?'Ürün yayımlandı. Sitede yaklaşık 1 dakika içinde görünür.':'Ürün taslak olarak kaydedildi.');}catch(error){$('#editor-error').textContent=error.message;}finally{button.disabled=false;}});
  $('#product-editor').addEventListener('click',event=>{const b=event.target.closest('button');if(!b)return;
    if(b.dataset.photoSelect){const id=b.dataset.photoSelect;if(photos.includes(id))photos=photos.filter(p=>p!==id);else if(photos.length<8)photos.push(id);else return notice('En fazla 8 fotoğraf seçebilirsiniz.');editing=true;renderPhotos();}
    if(b.dataset.photoRemove!==undefined){photos.splice(+b.dataset.photoRemove,1);editing=true;renderPhotos();}
    if(b.dataset.photoMove!==undefined){const i=+b.dataset.photoMove,j=i+Number(b.dataset.direction);if(j<0||j>=photos.length)return;[photos[i],photos[j]]=[photos[j],photos[i]];editing=true;renderPhotos();}
  });
  $('#media-upload').addEventListener('change',event=>upload(event.target,false));$('#product-upload').addEventListener('change',event=>upload(event.target,true));
  $('#settings-form').addEventListener('input',()=>{dirty=true;});
  $('#settings-form').addEventListener('submit',async event=>{event.preventDefault();const button=event.currentTarget.querySelector('button[type=submit]');button.disabled=true;try{setData(await api('settings',{revision:data.revision,settings:Object.fromEntries(new FormData(event.currentTarget))}));dirty=false;notice('Mağaza bilgileri kaydedildi. Site 1 dakika içinde güncellenir.');}catch(error){notice(error.message,true);}finally{button.disabled=false;}});
  $('#password-form').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget,body=Object.fromEntries(new FormData(form));if(body.password!==body.confirmPassword)return notice('Yeni şifreler aynı değil.',true);const button=form.querySelector('button');button.disabled=true;try{await api('password',body);form.reset();showLogin();notice('Şifre değişti. Yeni şifrenizle giriş yapın.');}catch(error){notice(error.message,true);}finally{button.disabled=false;}});
  $('#backup-import').addEventListener('change',async event=>{const file=event.target.files[0];if(!file)return;try{if(file.size>2000000)throw new Error('Yedek dosyası çok büyük.');const backup=JSON.parse(await file.text());if(backup.schema!==1||!Array.isArray(backup.products)||!Array.isArray(backup.media))throw new Error('Geçerli bir Alvera yedeği seçin.');pendingBackup=backup;$('#import-summary').textContent=`${backup.products.length} ürün ve ${backup.media.length} fotoğraf bağlantısı mevcut kataloğun yerini alacak.`;$('#import-preview').hidden=false;}catch(error){notice(error.message,true);}finally{event.target.value='';}});
  $('#import-cancel').addEventListener('click',()=>{pendingBackup=null;$('#import-preview').hidden=true;});
  $('#import-apply').addEventListener('click',async()=>{if(!pendingBackup)return;try{setData(await api('import',{revision:data.revision,backup:pendingBackup}));pendingBackup=null;$('#import-preview').hidden=true;fillSettings();notice('Yedek geri yüklendi.');}catch(error){notice(error.message,true);}});
  // ---- Fiyat ayarları: milyemler ve işçilik farkları; önizleme sunucudaki formülün aynısıyla hesaplanır ----
  const MILLI = ['gram24Buy','gram24Sell','bilezik22Buy','bilezik22Sell'], EXTRA = ['ceyrekSellExtra','yarimSellExtra','teklikSellExtra','ataSellExtra','ceyrekBuyExtra','yarimBuyExtra','teklikBuyExtra','ataBuyExtra'];
  let priceInfo = null;
  const tl = kurus => (kurus / 100).toLocaleString('tr-TR', {minimumFractionDigits:2, maximumFractionDigits:2}) + ' ₺';
  const kurusText = kurus => (kurus % 100 ? (kurus / 100).toFixed(2).replace('.', ',') : String(kurus / 100));
  function readPriceForm() {
    const form = $('#prices-form'), rules = {};
    for (const key of MILLI) { const raw = form.elements[key].value.trim(); if (!/^\d{3,4}$/.test(raw)) return null; rules[key] = Number(raw); }
    for (const key of EXTRA) { const raw = form.elements[key].value.trim(); const m = /^(-?)(\d{1,5})(?:[.,](\d{1,2}))?$/.exec(raw.replace('−', '-')); if (!m || (m[1] && !key.endsWith('BuyExtra'))) return null; rules[key] = (m[1] ? -1 : 1) * (Number(m[2]) * 100 + Number((m[3] || '').padEnd(2, '0'))); }
    return rules;
  }
  function priceRows(rules) {
    const src = priceInfo?.source; if (!src) return [];
    const rows = [];
    if (src.has) {
      rows.push(['Has Altın', src.has.buy, src.has.sell]);
      rows.push(['Gram Altın (24 ayar)', Math.round(src.has.buy * rules.gram24Buy / 1000), Math.round(src.has.sell * rules.gram24Sell / 1000)]);
      rows.push(['22 Ayar Bilezik', Math.round(src.has.buy * rules.bilezik22Buy / 1000), Math.round(src.has.sell * rules.bilezik22Sell / 1000)]);
    }
    for (const [code, name, key, buyKey] of [['PC','Çeyrek Altın','ceyrekSellExtra','ceyrekBuyExtra'],['PY','Yarım Altın','yarimSellExtra','yarimBuyExtra'],['PT','Teklik Altın','teklikSellExtra','teklikBuyExtra'],['PA','Ata Cumhuriyet','ataSellExtra','ataBuyExtra']]) { const row = src.sarrafiye?.[code]; if (!row) continue; const sell = row.sell + (rules[key] || 0), buy = row.buy + (rules[buyKey] || 0); rows.push([name, buy > 0 && buy <= sell ? buy : row.buy, sell]); }
    return rows;
  }
  function renderPricePreview() {
    if (!priceInfo) return;
    const next = readPriceForm(), now = priceRows(priceInfo.rules), fresh = next ? priceRows(next) : [];
    $('#prices-error').textContent = next ? '' : 'Milyemler 3–4 haneli tam sayı, farklar TL olarak girilmeli (ör. 20 veya 20,50; alış farkı eksi de olabilir: -20).';
    $('#prices-preview').replaceChildren(...now.map((row, i) => {
      const tr = document.createElement('tr'); const th = document.createElement('th'); th.scope = 'row'; th.textContent = row[0]; tr.append(th);
      [row[1], row[2], fresh[i]?.[1], fresh[i]?.[2]].forEach((value, col) => {
        const td = document.createElement('td'); td.textContent = value === undefined ? '—' : tl(value);
        // Telefonda "şu an" sütunları gizlenir; değişen yeni değerin altında eskisi küçük yazılır.
        const old = col > 1 ? row[col - 1] : undefined;
        if (old !== undefined && value !== undefined && value !== old) { const was = document.createElement('small'); was.className = 'was'; was.textContent = 'şu an ' + tl(old); td.append(was); }
        tr.append(td);
      });
      if (fresh[i] && (fresh[i][1] !== row[1] || fresh[i][2] !== row[2])) tr.classList.add('changed');
      return tr;
    }));
    $('#prices-source-note').textContent = priceInfo.source?.has ? 'Kaynağın şu anki fiyatlarıyla hesaplandı. Değişen satırlar vurgulanır.' : 'Kaynak fiyatlarına şu an ulaşılamadı; önizleme gösterilemiyor. Ayarları yine de kaydedebilirsiniz.';
  }
  function fillPrices() {
    const form = $('#prices-form');
    for (const key of MILLI) form.elements[key].value = priceInfo.rules[key];
    for (const key of EXTRA) form.elements[key].value = kurusText(priceInfo.rules[key]);
    $('#prices-undo').disabled = !priceInfo.previous;
    $('#prices-meta').textContent = priceInfo.updatedAt ? 'Son değişiklik: ' + new Date(priceInfo.updatedAt).toLocaleString('tr-TR', {dateStyle:'short', timeStyle:'short'}) + (priceInfo.updatedBy ? ' · ' + priceInfo.updatedBy : '') : 'Henüz panelden değiştirilmedi; başlangıç ayarları kullanılıyor.';
    renderPricePreview();
  }
  async function loadPrices() {
    $('#prices-source-note').textContent = 'Kaynak fiyatları alınıyor…';
    try { priceInfo = await api('prices'); dirty = false; fillPrices(); } catch (error) { notice(error.message || 'Fiyat ayarları alınamadı.', true); }
  }
  $('#prices-form').addEventListener('input', () => { dirty = true; renderPricePreview(); });
  $('#prices-form').addEventListener('submit', async event => {
    event.preventDefault();
    const rules = readPriceForm(); if (!rules) { renderPricePreview(); return; }
    const button = event.currentTarget.querySelector('button[type=submit]'); button.disabled = true;
    try { const saved = await api('prices', {rules}); priceInfo = {...priceInfo, ...saved}; dirty = false; fillPrices(); notice('Fiyat ayarları kaydedildi. Sitede en geç 1 dakika içinde görünür.'); }
    catch (error) { $('#prices-error').textContent = error.message; } finally { button.disabled = false; }
  });
  $('#prices-undo').addEventListener('click', async () => {
    if (!priceInfo?.previous || !confirm('Bir önceki fiyat ayarlarına dönülsün mü?')) return;
    try { const saved = await api('prices-undo', {}); priceInfo = {...priceInfo, ...saved}; dirty = false; fillPrices(); notice('Önceki ayarlara dönüldü. Sitede en geç 1 dakika içinde görünür.'); }
    catch (error) { notice(error.message, true); }
  });
  // ---- Kategoriler: kapak fotoğrafı ve alt kategoriler ----
  let draft = null;
  const subsOf = key => (data.taxonomy?.[key]?.subs || []);
  function fillSubs(category, selected) {
    const select = $('#product-sub'), subs = subsOf(category);
    select.innerHTML = '<option value="">Seçilmedi</option>' + subs.map(s => `<option value="${escape(s.key)}">${escape(s.name)}</option>`).join('');
    select.value = subs.some(s => s.key === selected) ? selected : '';
    $('#product-sub-label').hidden = !subs.length;
  }
  $('#product-form').elements.category.addEventListener('change', event => fillSubs(event.target.value, ''));
  const mediaOptions = selected => '<option value="">Kapak yok</option>' + data.media.slice().reverse().map(m => `<option value="${m.id}"${m.id === selected ? ' selected' : ''}>${escape(m.name || 'Fotoğraf')}</option>`).join('');
  const thumb = id => { const m = data.media.find(x => x.id === id); return m ? `<img class="taxonomy-thumb" src="${escape(m.url)}" alt="" />` : '<span class="taxonomy-thumb is-empty" aria-hidden="true"></span>'; };
  function renderTaxonomy() {
    if (!draft) { draft = {}; for (const key of Object.keys(names)) { const t = data.taxonomy?.[key] || {}; draft[key] = { cover: t.cover || '', subs: (t.subs || []).map(s => ({ ...s })) }; } }
    $('#taxonomy-list').innerHTML = Object.keys(names).map(key => {
      const t = draft[key], count = data.products.filter(p => p.category === key && !p.archived).length;
      const rows = t.subs.map((sub, i) => `<div class="taxonomy-sub" data-cat="${key}" data-index="${i}">${thumb(sub.cover)}<label>Alt kategori adı<input data-field="name" value="${escape(sub.name)}" maxlength="40" required /></label><label>Kapak<select data-field="cover">${mediaOptions(sub.cover)}</select></label><span class="taxonomy-count">${data.products.filter(p => p.category === key && p.sub === sub.key && !p.archived).length} ürün</span><div class="taxonomy-actions"><button type="button" data-sub-move="-1" aria-label="${escape(sub.name)} alt kategorisini yukarı taşı">↑</button><button type="button" data-sub-move="1" aria-label="${escape(sub.name)} alt kategorisini aşağı taşı">↓</button><button type="button" data-sub-remove aria-label="${escape(sub.name)} alt kategorisini sil">×</button></div></div>`).join('');
      return `<article class="panel taxonomy-card" data-cat="${key}"><header><div>${thumb(t.cover)}<h2>${escape(names[key])}</h2><span class="taxonomy-count">${count} ürün</span></div><a href="/kategori/${key}" target="_blank" rel="noopener">Sayfayı aç ↗</a></header><label>Kategori kapağı<select data-cat-cover>${mediaOptions(t.cover)}</select></label><div class="taxonomy-subs">${rows || '<p class="empty-copy">Henüz alt kategori yok.</p>'}</div><button type="button" class="secondary" data-sub-add>+ Alt kategori ekle</button></article>`;
    }).join('');
  }
  $('#taxonomy-list').addEventListener('input', event => {
    const el = event.target, card = el.closest('[data-cat]'); if (!card || !draft) return;
    dirty = true;
    if (el.matches('[data-cat-cover]')) { draft[card.dataset.cat].cover = el.value; renderTaxonomy(); return; }
    const row = el.closest('.taxonomy-sub'); if (!row) return;
    const sub = draft[row.dataset.cat].subs[+row.dataset.index];
    sub[el.dataset.field] = el.value;
    if (el.dataset.field === 'cover') renderTaxonomy();
    // Taşı/sil düğmelerinin ekran okuyucu etiketleri yazılan adla güncellenir.
    if (el.dataset.field === 'name') { const n = el.value || 'Adsız'; row.querySelector('[data-sub-move="-1"]').setAttribute('aria-label', n + ' alt kategorisini yukarı taşı'); row.querySelector('[data-sub-move="1"]').setAttribute('aria-label', n + ' alt kategorisini aşağı taşı'); row.querySelector('[data-sub-remove]').setAttribute('aria-label', n + ' alt kategorisini sil'); }
  });
  $('#taxonomy-list').addEventListener('click', event => {
    const b = event.target.closest('button'); if (!b || !draft) return;
    const card = b.closest('.taxonomy-card'), list = draft[card.dataset.cat].subs, row = b.closest('.taxonomy-sub'), i = row ? +row.dataset.index : -1;
    if (b.matches('[data-sub-add]')) { if (list.length >= 24) return notice('Bir kategoride en fazla 24 alt kategori olabilir.', true); list.push({ name: '', cover: '' }); dirty = true; renderTaxonomy(); card.parentElement.querySelector(`.taxonomy-card[data-cat="${card.dataset.cat}"] .taxonomy-sub:last-child input`)?.focus(); return; }
    if (b.matches('[data-sub-move]')) { const j = i + +b.dataset.subMove; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; dirty = true; renderTaxonomy(); return; }
    if (b.matches('[data-sub-remove]')) { const name = list[i].name || 'Bu alt kategori'; const used = data.products.filter(p => p.category === card.dataset.cat && p.sub && p.sub === list[i].key).length; if (!confirm(name + ' silinsin mi?' + (used ? ' İçindeki ' + used + ' ürün kategoride kalır, alt kategorisi boşalır.' : ''))) return; list.splice(i, 1); dirty = true; renderTaxonomy(); }
  });
  $('#taxonomy-save').addEventListener('click', async () => {
    if (!draft) return;
    const button = $('#taxonomy-save'); button.disabled = true;
    try { setData(await api('taxonomy', { revision: data.revision, taxonomy: draft })); draft = null; dirty = false; renderTaxonomy(); notice('Kategoriler kaydedildi. Sitede en geç 1 dakika içinde görünür.'); }
    catch (error) { notice(error.message, true); } finally { button.disabled = false; }
  });
  window.addEventListener('beforeunload',event=>{if(dirty||editing||uploading){event.preventDefault();event.returnValue='';}});
  api('session').then(start).catch(error=>{if(!error.message.includes('giriş'))$('#login-error').textContent=error.message.includes('Oturumunuz')?'':error.message;});
})();
