import siteData from '../data/site.json';

// İçerik admin panelinden (/admin) düzenlenir:
//   src/data/site.json              iletişim bilgileri, SEO metinleri
//   src/data/kategoriler/*.json     her kategori ayrı dosya, içinde ürünleri

/** arsiv: true olan ürün/seçenek/kategori sitede gösterilmez (panelde "Arşivde" anahtarı). */
export type Varyant = { renk: string; gorsel: string | null; arsiv?: boolean };
export type Urun = {
  kod: string;
  ad: string;
  gorsel: string | null;
  not?: string;
  sayfa?: string;
  yeni?: boolean;
  arsiv?: boolean;
  varyantlar?: Varyant[];
};
export type Kategori = {
  slug: string;
  ad: string;
  /** İsteğe bağlı kısa ad: kartta ve kategori sayfasının başlığında uzun adın yerine kullanılır. */
  kisa_ad?: string;
  /** İsteğe bağlı 2-3 cümlelik açıklama: h1 altında gösterilir ve meta description olur. */
  aciklama?: string;
  /** İsteğe bağlı arama motoru başlığı (title). Boşsa "<ad> | Tusem Home". */
  seo_baslik?: string;
  kapak: string | null;
  sira?: number;
  arsiv?: boolean;
  urunler: Urun[];
};

export const site = siteData;

/** "TUS-ÇİÇEK 01" -> "tus-cicek-01" */
export const adresYap = (s: string) =>
  s
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşü]/g, (h) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[h]!)
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const temizNo = (n: string) => n.replace(/[^0-9]/g, '');
export const whatsappNo = temizNo(site.telefon_whatsapp[0]);
export const whatsappLink = (mesaj: string) =>
  `https://wa.me/${whatsappNo}?text=${encodeURIComponent(mesaj)}`;

/** Google Haritalar'da firmayı arayan link ("Yol tarifi al"); yeni sekmede açılır. */
export const yolTarifiLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${site.ad}, ${site.adres}`)}`;

/** "LED IŞIK MODELLERİ" -> "Led Işık Modelleri" (Türkçe harflere uygun). */
export const baslikYap = (s: string) =>
  s
    .toLocaleLowerCase('tr-TR')
    .split(/(\s+|\(|,)/)
    .map((w) => (w.length ? w[0].toLocaleUpperCase('tr-TR') + w.slice(1) : w))
    .join('');

const kategoriDosyalari = import.meta.glob<Kategori>('../data/kategoriler/*.json', {
  eager: true,
  import: 'default',
});
/** Arşivdeki seçenekleri çıkarır; ürün de arşivdeyse null döner. */
const gorunurUrun = (u: Urun): Urun | null => {
  if (u.arsiv) return null;
  if (!u.varyantlar?.length) return u;
  return { ...u, varyantlar: u.varyantlar.filter((v) => !v.arsiv) };
};

/**
 * Sitede gösterilen kategoriler: arşivdeki kategoriler, ürünler ve seçenekler çıkarılmış olarak.
 * Kategoriler "sira" numarasına göre (küçük önce) sıralanır.
 */
export const kategoriler: Kategori[] = Object.values(kategoriDosyalari)
  .filter((k) => !k.arsiv)
  .map((k) => ({
    ...k,
    slug: k.slug?.trim() || adresYap(k.ad),
    urunler: (k.urunler ?? []).map(gorunurUrun).filter((u): u is Urun => u !== null),
  }))
  .sort((a, b) => (a.sira ?? 9999) - (b.sira ?? 9999) || a.ad.localeCompare(b.ad, 'tr'));

/** Kartta ve sayfa başlığında gösterilecek kategori adı: varsa kisa_ad, yoksa ad. */
export const kategoriAdi = (k: Kategori) => baslikYap(k.kisa_ad?.trim() || k.ad);

/** Panelde "Yeni eklenenlerde göster" işaretli ürünler (kategori sırasıyla). */
export const yeniUrunler: Urun[] = kategoriler.flatMap((k) => k.urunler).filter((u) => u.yeni);

/** Görsel yolunu ("images/x.webp" veya "/images/x.webp") sitedeki adrese çevirir. */
export const img = (p: string | null | undefined) =>
  p ? '/' + p.replace(/^\/+/, '') : '/placeholder.svg';

/**
 * Derlemede scripts/gorsel-optimize.mjs'in ürettiği küçültülmüş sürümün adresi:
 * "/images/x.png" -> "/images/<klasor>/x.webp". SVG/GIF ve /images dışındaki görseller
 * olduğu gibi kalır. "npm run dev" sırasında küçük görseller üretilmediği için orijinali döner.
 */
const kucukSurum = (klasor: string) => (p: string | null | undefined) => {
  const yol = img(p);
  if (import.meta.env.DEV || !/^\/images\/.+\.(png|jpe?g|webp)$/i.test(yol)) return yol;
  return yol.replace(/^\/images\//, `/images/${klasor}/`).replace(/\.[^./]+$/, '.webp');
};

/** Kart görseli (uzun kenar 600 px, webp): "/images/x.png" -> "/images/k/x.webp" */
export const kucukImg = kucukSurum('k');

/** Anasayfa hero görseli (uzun kenar 1200 px, webp): "/images/x.png" -> "/images/h/x.webp" */
export const heroImg = kucukSurum('h');

/** Varyantı olan ürünlerin kendi sayfası (eski sitedeki adresler korunur). */
export const urunSayfasi = (u: Urun) =>
  u.varyantlar?.length ? u.sayfa?.trim() || adresYap(u.kod) : undefined;
