# Tusem Home

Tusem Home'un toptan ürün katalog sitesi (https://www.tusemhome.com). [Astro](https://astro.build) ile yapılmış statik bir site: satış ve ödeme yok, ürünler ürün kodu ve WhatsApp üzerinden soruluyor.

## Kurulum

Gerekenler: [Node.js](https://nodejs.org) 20 veya üstü.

```bash
npm install
npm run dev      # http://localhost:4321 adresinde canlı önizleme
npm run build    # yayına hazır site dist/ klasörüne çıkar
```

### Görseller (ilk kurulumda bir kez)

Ürün görselleri eski Hostinger sitesinden indirilir:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\gorselleri-indir.ps1
```

Görseller `public/images/` klasörüne iner. Sonra bunları commit edip GitHub'a gönderin.

## Ürün ekleme ve düzenleme

En kolay yol **admin paneli**: https://www.tusemhome.com/admin

GitHub hesabıyla giriş yapılır (hesabın bu repoda "collaborator" olması gerekir). Panelde kategori ve ürün eklenir, silinir, fotoğraf yüklenir; "Kaydet" denince değişiklik GitHub'a commit olur ve site 1-2 dakikada güncellenir. Yüklenen fotoğraflar otomatik olarak küçültülüp WebP'ye çevrilir.

> Panelden değişiklik yapıldıktan sonra bilgisayarda kodla çalışmadan önce mutlaka `git pull` yapın.

İçerik dosyaları (elle düzenlemek isterseniz):

- **`src/data/kategoriler/*.json`**: her kategori ayrı dosya. `sira` (küçük önce gösterilir), `slug` (sayfa adresi), `ad`, `kapak`, `urunler`.
  ```json
  { "kod": "TUS-XXX-01", "ad": "ÜRÜN ADI", "gorsel": "/images/dosya-adi.webp" }
  ```
- **Renk/model seçenekleri:** ürüne `"varyantlar": [{ "renk": "SİYAH", "gorsel": "/images/..." }]`. Ürünün seçeneklerini gösteren sayfa kendiliğinden oluşur.
- **Yeni eklenenler sayfası:** `"yeni": true`. **Not:** `"not": "12'Lİ PAKET"`
- **`src/data/site.json`**: iletişim bilgileri, çalışma saatleri, SEO metinleri.

### Admin paneli nasıl çalışıyor

- `public/admin/` : panel ([Sveltia CMS](https://sveltiacms.app), CDN'den yüklenir) ve ayarları (`config.yml`).
- `worker/index.js` : GitHub girişini yapan küçük Cloudflare Worker kodu (`/oauth/auth`, `/oauth/callback`). Diğer tüm adresler statik siteden sunulur.
- `public/admin/eski/` : eski tarayıcılar (ör. Windows 7'deki Chrome 109) için panelin uyumlu kopyası. `index.html` tarayıcıyı kontrol edip gerekirse bunu yükler (denemek için `/admin/?eski=1`). Elle düzenlenmez; Sveltia CMS sürümü yükseltilince `package.json` ve `index.html`'deki sürümü değiştirip `npm run admin:eski` çalıştırın.
- Cloudflare'de Worker'a iki secret tanımlı olmalı: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` (GitHub > Settings > Developer settings > OAuth Apps, callback: `https://tusem-home.celalusta3418.workers.dev/oauth/callback`).

## Ziyaret ve tıklama istatistikleri

**Ziyaretler:** Cloudflare Web Analytics (çerezsiz). Token'ı panelde "Site ve iletişim bilgileri → Cloudflare Web Analytics token" alanına girin; boşsa betik eklenmez. Sadece `tusemhome.com` üzerinde yüklenir. Raporlar: Cloudflare paneli → **Web Analytics**.

**WhatsApp / telefon tıklamaları:** Sitede bir WhatsApp veya `tel:` linkine tıklanınca tarayıcı `/t?e=wa&u=<ürün kodu>` adresine küçük bir istek gönderir. `worker/index.js` bunu Workers Analytics Engine'deki `tusem_tiklamalar` veri kümesine yazar (çerez, IP veya kişisel bilgi yazılmaz). Sütunlar:

| Sütun | İçerik |
|---|---|
| `blob1` | `wa` veya `tel` |
| `blob2` | ürün kodu (header, footer, sabit buton gibi ürüne bağlı olmayan linklerde boş) |
| `blob3` | tıklanan sayfa, ör. `/cam-kureler` |
| `_sample_interval` | sayım için bunu toplayın (`COUNT()` değil) |

Veriler 3 ay saklanır. Cloudflare panelinde bu veri için hazır bir ekran yok; SQL API ile sorgulanır:

1. **API token:** Cloudflare paneli → sağ üst profil → **My Profile → API Tokens → Create Token → Custom token**. Yetki: **Account → Account Analytics → Read**.
2. **Account ID:** Cloudflare paneli → **Workers & Pages** sayfasının sağ tarafında yazar.
3. Sorgu (Git Bash; PowerShell'de `curl` yerine `curl.exe` yazın):

```bash
ACCOUNT_ID=buraya_account_id
API_TOKEN=buraya_token

# Son 30 günde hangi ürüne kaç tıklama geldi
curl -s "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/analytics_engine/sql" \
  -H "Authorization: Bearer $API_TOKEN" \
  --data "SELECT blob2 AS urun_kodu, blob1 AS tur, SUM(_sample_interval) AS tiklama
          FROM tusem_tiklamalar
          WHERE timestamp > NOW() - INTERVAL '30' DAY
          GROUP BY urun_kodu, tur
          ORDER BY tiklama DESC"

# Günlük toplam
curl -s "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/analytics_engine/sql" \
  -H "Authorization: Bearer $API_TOKEN" \
  --data "SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS gun, blob1 AS tur, SUM(_sample_interval) AS tiklama
          FROM tusem_tiklamalar
          WHERE timestamp > NOW() - INTERVAL '30' DAY
          GROUP BY gun, tur
          ORDER BY gun"
```

`urun_kodu` boş gelen satırlar, ürüne bağlı olmayan linklerden (header, footer, sabit WhatsApp butonu, iletişim sayfası) gelen tıklamalardır. Ücretsiz planda günde 100.000 kayıt ve 10.000 sorgu hakkı vardır.

## Yapı

```
src/data/kategoriler/       her kategori ve ürünleri (bir dosya = bir kategori)
src/data/site.json          iletişim bilgileri, SEO metinleri
public/admin/               admin paneli (Sveltia CMS)
worker/index.js             admin paneli GitHub girişi (/oauth/*) ve tıklama sayacı (/t)
src/pages/                 sayfalar (anasayfa, ürünler, kategori/ürün, yeni eklenenler, iletişim)
src/components/            ürün ve kategori kartları
src/layouts/Base.astro     header, footer, SEO etiketleri, WhatsApp butonu
src/styles/global.css      tasarım
public/images/             ürün görselleri
docs/eski-site-analizi.md  eski sitenin analizi ve bulunan hatalar
```

Eski sitedeki sayfa adresleri (ör. `/rattan-sepetler`, `/metal-ufo-vazo`) korunuyor, böylece Google'daki linkler kırılmaz.
