# Alvera yonetim rehberi

- Panel adresi: `alvera-ashy.vercel.app/admin` (domain baglaninca `alanadiniz/admin`). Sitede panele giden herkese acik bir baglanti yoktur; adresi yer imine ekleyin. Telefona uygulama gibi eklemek icin: iPhone'da Safari > Paylas > Ana Ekrana Ekle; Android'de Chrome > menu > Ana ekrana ekle / Uygulamayi yukle. Panel cevrimdisi calismaz; internet gerekir.
- Panel: `/admin`. Giris bilgileri GitHub'a veya tarayici koduna yazilmaz. Ilk rastgele sifrenin tek yonlu dogrulayicisi sunucuya dagitilir. Acik sifre yalnizca bilgisayarinizdaki ozel giris dosyasindadir.
- Ilk giriste Guvenlik ve yedek bolumunden kendiniz bir sifre belirleyebilirsiniz. Bu islem tum oturumlari kapatir. Sifreyi sifirlama gerekiyorsa mevcut ozel security.json kaydi korunarak yetkili bir sunucu islemi yapilmalidir; herkese acik ilk-kaydolan-yonetici mekanizmasi yoktur.
- Yeni urun: ad, kategori, gercek ayar/malzeme, aciklama ve fotograf. Sitede yayimla kapaliysa taslaktir. Fotograf olmadan yayimlanmaz. Fiyat veya stok uydurulmaz; sorular urune ozel WhatsApp mesajiyla gelir.
- Toplu urun ekleme: Secki sayfasinda "Toplu ekle". Tek seferde en fazla 20 fotograf secin; her fotograf ayri bir urun olur. Adi dosya adindan tahmin edilir (IMG_1234 gibi anlamsiz adlarda "Yuzuk 3" gibi gecici ad verilir); adi ve kategoriyi satirda degistirebilirsiniz. Urunler her zaman taslak acilir, kendiliginden yayimlanmaz. Bozuk veya desteklenmeyen dosyalar listede kalir, digerleri kaydedilir.
- Hizli yayimlama: Urun satirindaki "Yayimla" / "Yayindan al" dugmesi urunu editoru acmadan yayimlar veya taslaga alir. Fotografi olmayan urun yayimlanamaz.
- Fotograflar JPEG, PNG veya WebP olmali. Panel otomatik olarak 1600 piksele indirir, WebP yapar ve metadata/konum bilgisini yeniden kodlayarak temizler. Telefonunuz HEIC cekiyorsa JPEG disari aktarin.
- Ilk fotograf kapaktir. Oklarla fotograf ve urun siralarini degistirebilirsiniz.
- Arsivleme geri alinabilir. Fotoğraf dosyalari otomatik silinmez; urun geri yuklendiginizde baglantilari korunur.
- Magaza bilgileri bolumunde adres, telefon, WhatsApp, Instagram, saatler, kisa metinler ve magaza fotografi ayarlanir. Bilinmeyen saatleri ve Google puanini bos birakin.
- Google yorumlari otomatik olarak cekilmiyor. Dogrulanmis puan/sayi istege bagli olarak girilebilir; varsayilan durumda sadece Google Haritalar baglantisi gosterilir. Otomatik yorumlar icin Google Places API ve isletme kaydi baglantisi gerekir.
- JSON yedegi urunleri, ayarlari ve fotograf baglantilarini icerir; fotograf dosyalarinin kendisini veya sifreleri icermez. Blob depolarini silmeden once fotograf dosyalarini ayrica indirin.
- Domain baglaninca panelde Site adresi alanini degistirin. Canonical, urun paylasim adresleri, yapilandirilmis veri ve sitemap yeni adresi kullanir. Vercel Domains bolumundeki DNS kurulumu ayrica gerekir.
- Ziyaretler bolumu: sitenin kac kez acildigini ve WhatsApp, arama, yol tarifi, Instagram, gram hesaplayici dugmelerine kac kez basildigini gosterir. Cerez kullanilmaz; IP adresi, tarayici bilgisi veya ziyaret yolu saklanmaz, yalnizca gunluk toplamlar tutulur (90 gun). Sayilar "kisi" degil "sayfa acilisi"dir; ayni kisi yeniden acarsa tekrar sayilir. "Tiklama" baglantiya basildigini gosterir, mesajin gonderildigi anlamina gelmez. Robotlar, "izlenmek istemiyorum" tercihi acik olanlar ve yonetime giris yaptiginiz tarayici sayilmaz. Bu ozelligi ziyaretcilere duyurulan aydinlatma metninde belirtmek icin hukuk danismaninizla teyit edin.
- MASAK form yonetimi (personel): `/masak-form/admin`. Musterinin gordugu form sayfasinda bu baglanti artik yoktur; adresi yer imine ekleyin.
- Domain degisince `robots.txt` icindeki `Sitemap:` satirini yeni adresle elle guncelleyin; bu dosya panelden degismez.

## Teknik notlar

Vercel'de ozel `alvera-catalog` deposu `BLOB_STORE_ID`, herkese acik `alvera-photos` deposu `MEDIA_STORE_ID` ile baglidir. SDK kimlik dogrulamasi Vercel OIDC kullanir; kaynak kodda Blob tokeni bulunmaz. Production ve Preview ayni depolarda farkli ad alanlari kullanir. `/api/manage` kimlik dogrulamasi, HttpOnly/Secure/SameSite oturum cerezleri, sunucu tarafli oturum iptali, CSRF ve origin kontrolu, sifre deneme siniri ve iyimser kilitleme uygular.

Katalog degisiklikleri kayit revizyonuyla yapilir. Iki sekme ayni kaydi degistirirse biri 409 hatasi alir; eski kayit yeni bilgiyi sessizce ezmez. Public API yalnizca yayindaki urunleri ve bunlarda kullanilan fotoğraflari dondurur. Depolama yoksa yonetim kapali kalir; serverless gecici diski kalici depo olarak kullanilmaz.

Yerel gelistirme: `npm install`, `npm run dev`. Yerel veriler `.local-data/` altinda kalir ve Git'e gitmez. `npm run build` yalnizca herkese acik dosyalari `dist/` altina kopyalar. Sunucu kodlari, sifre dosyalari ve `.env` dosyalari bu ciktida yoktur.

## Kategoriler, alt kategoriler ve kapak fotoğrafları

1. Önce **Fotoğraflar** bölümünden kapak olarak kullanacağınız fotoğrafları yükleyin.
2. **Kategoriler** bölümünde her kategori için **Kategori kapağı** seçin. Kapak, ana sayfadaki kategori kutusunda ve kategori sayfasının üstünde görünür.
3. **+ Alt kategori ekle** ile alt kategori açın (ör. Yüzük → Tektaş, Alyans, Beştaş). Oklarla sıralayın, × ile silin. İsterseniz alt kategoriye de kapak verin.
4. **Kategorileri kaydet**'e basın. Her alt kategorinin sitede kendi sayfası olur: `/kategori/yuzuk/tektas` gibi.
5. Ürün eklerken veya düzenlerken kategoriyi seçince **Alt kategori** kutusu çıkar; ürünü oradan alt kategoriye bağlayın.

Notlar:
- Alt kategorinin adresi ilk kayıtta addan oluşur ve sabit kalır; adını sonradan değiştirseniz de bağlantılar bozulmaz.
- Bir alt kategoriyi silerseniz içindeki ürünler silinmez; kategoride kalır, yalnızca alt kategorileri boşalır.
- İçinde yayımlanmış ürün olmayan kategori/alt kategori sayfası "yakında" yazar ve arama motorlarına kapalı tutulur.

## Arama motorları için

- Her yayımlanan ürünün kendi sayfası olur: `/urun/<ürün-adı>-<kod>`. Ürün adını ve açıklamasını açık yazın (ör. "22 ayar burma bilezik 20 gr").
- Fiyat sayfaları: `/altin-fiyatlari`, `/gram-altin-fiyati`, `/ceyrek-altin-fiyati`, `/yarim-altin-fiyati`, `/tam-altin-fiyati`, `/ata-altin-fiyati`, `/has-altin-fiyati`, `/22-ayar-bilezik-fiyati`.
- Ürün yayımladığınızda, yayından aldığınızda veya arşivlediğinizde site, IndexNow ile Bing ve Yandex'e otomatik haber verir.
- Site haritası: `https://www.alverakuyumculuk.com/sitemap.xml`.

## Kodlu ürün ekleme (katalog)

- Ürün eklerken **Ürün kodu** (ör. AY-1023) yazmanız yeterli; ürün adı isteğe bağlıdır. Sitede kartın altında kod görünür.
- Ziyaretçi karta dokununca WhatsApp açılır ve "Merhaba, AY-1023 kodlu ürün hakkında bilgi almak istiyorum." mesajı ürünün bağlantısıyla hazır gelir.
- **Toplu ekle**: fotoğraf dosyalarını kodla adlandırırsanız (AY-1023.jpg) kod kendiliğinden dolar. 20'ye kadar fotoğraf tek seferde taslak ürün olur; kontrol edip **Yayımla**'ya basın.
- Kategoriler: Yüzük, Küpe, Kolye, Bileklik, Bilezik, Gerdanlık, Çocuk, Zincir, Kolye Ucu, Alyans, Pırlanta, Yatırım Altınları, Hediye, Koleksiyon.
