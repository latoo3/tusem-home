// Tusem Home · Fotoğraf hazırlama sayfası
//
// Ne yapar?
//   1. Arka planı yapay zekâ ile siler. Model tarayıcıda çalışır, fotoğraflar hiçbir sunucuya
//      gönderilmez. Model ilk kullanımda indirilir (sitenin /model/ adresinden, bkz. worker/index.js).
//      Model: BiRefNet_lite'ın tarayıcıda çalışan 512x512 sürümü (studioludens/birefnet-lite-512).
//      MIT lisansı: Copyright (c) 2024 ZhengPeng, Copyright (c) 2026 Studio Ludens V.O.F.
//      (1024x1024 sürümü tarayıcıda bellek yetmediği için çalışmıyor.)
//   2. Eğik duran ürünü otomatik ya da elle düzeltir, boşlukları kırpar, ürünü kareye ortalar.
//   3. Hazır fonlar (şeffaf, beyaz, bej, stüdyo köşesi, degrade, yansıma, istenen renk) ve gölge ekler.
//   4. Seçilen ürünlerden kolaj / kategori kapağı yapar.
//   5. Gemini ile dekor sahnesi üretmek için kategoriye göre hazır prompt verir (sahne.js).
//
// Çıktı: 1600x1600 WebP (kolaj yatayda 1800x1200). Dosya adı ürün kodundan üretilir.
// Eski tarayıcılarda (ör. Windows 7 Chrome 109) da çalışacak şekilde yazıldı: WebGPU yoksa
// model işlemcide (WASM) çalışır, sadece daha yavaştır.

import { GENEL, KATEGORILER, promptYap } from './sahne.js';

const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.5/dist/transformers.min.js';
const MODEL_ID = 'studioludens/birefnet-lite-512';
// Sabit sürüm: model dosyaları sitenin kendi adresinden (/model/...) sunulur, bkz. worker/index.js
const MODEL_SURUM = '962e67969ec6acec9c19fab76acee4f5e22e990c';

const CIKTI = 1600; // indirilen fotoğrafın kenarı
const CALISMA = 2048; // yüklenen fotoğraf en fazla bu boyuta küçültülür
const ONIZLEME = 800;
const KUCUK = 112; // listedeki küçük resim

const FONLAR = [
  { id: 'seffaf', ad: 'Şeffaf', ornek: 'repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0 0 / 10px 10px' },
  { id: 'bej', ad: 'Bej (site)', ornek: '#f6f4f0' },
  { id: 'beyaz', ad: 'Beyaz stüdyo', ornek: '#ffffff' },
  { id: 'kose', ad: 'Stüdyo köşe', ornek: 'linear-gradient(#f3efe9 0 60%, #e0d9cf 60%, #efeae3)' },
  { id: 'gri', ad: 'Gri degrade', ornek: 'radial-gradient(circle, #fff, #d3d8de)' },
  { id: 'sicak', ad: 'Sıcak degrade', ornek: 'radial-gradient(circle at 50% 40%, #fffaf3, #e9d6bf)' },
  { id: 'yansima', ad: 'Yansımalı', ornek: 'linear-gradient(#fff 0 62%, #eeeeee 62%, #fafafa)' },
  { id: 'renk', ad: 'Renk seç', ornek: 'conic-gradient(#e57373, #ffd54f, #81c784, #4fc3f7, #9575cd, #e57373)' },
];

// ---------------------------------------------------------------------------------------------
// Yardımcılar

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

function tuvalYap(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function ctxAl(c) {
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

const TR = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', İ: 'i', I: 'i', Ö: 'o', Ş: 's', Ü: 'u' };
function adresYap(s) {
  return String(s || '')
    .replace(/[çğıöşüÇĞİIÖŞÜ]/g, (h) => TR[h] || h)
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,4}$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

let bildirimZamani = 0;
function bildir(metin, sure = 3500) {
  const el = $('#bildirim');
  el.textContent = metin;
  el.hidden = false;
  clearTimeout(bildirimZamani);
  bildirimZamani = setTimeout(() => (el.hidden = true), sure);
}

function durumGoster(metin, oran) {
  const el = $('#durum');
  if (!metin) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.textContent = metin;
  if (typeof oran === 'number') {
    const p = document.createElement('progress');
    p.max = 1;
    p.value = Math.max(0, Math.min(1, oran));
    el.appendChild(p);
  }
}

const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const kare = () => new Promise((r) => requestAnimationFrame(() => r()));

// ---------------------------------------------------------------------------------------------
// Yapay zekâ modeli (arka plan silme)

let T = null; // transformers.js
const DENEMELER = [];
let denemeNo = 0;
let modelSozu = null;

function denemeleriHazirla() {
  DENEMELER.length = 0;
  if (navigator.gpu && typeof Float16Array !== 'undefined') DENEMELER.push({ device: 'webgpu', dtype: 'fp16' });
  if (navigator.gpu) DENEMELER.push({ device: 'webgpu', dtype: 'fp32' });
  DENEMELER.push({ device: 'wasm', dtype: 'fp32' });
}

function modelAl() {
  if (modelSozu) return modelSozu;
  modelSozu = (async () => {
    if (!T) {
      durumGoster('Yapay zekâ kütüphanesi yükleniyor…');
      T = await import(TRANSFORMERS_URL);
      T.env.allowLocalModels = false;
      T.env.remoteHost = `${location.origin}/model/`;
      T.env.remotePathTemplate = '{model}/resolve/{revision}/';
    }
    const ayar = DENEMELER[denemeNo];
    const dosyalar = new Map();
    const ilerleme = (p) => {
      if (p.status === 'progress' && p.total) {
        dosyalar.set(p.file, { y: p.loaded, t: p.total });
        let y = 0;
        let t = 0;
        dosyalar.forEach((d) => { y += d.y; t += d.t; });
        const mb = (t / 1048576).toFixed(0);
        durumGoster(`Yapay zekâ modeli indiriliyor (bir kereye mahsus, ${mb} MB)…`, y / t);
      }
    };
    durumGoster('Yapay zekâ modeli hazırlanıyor…');
    const model = await T.AutoModel.from_pretrained(MODEL_ID, { device: ayar.device, dtype: ayar.dtype, revision: MODEL_SURUM, progress_callback: ilerleme });
    const islemci = await T.AutoProcessor.from_pretrained(MODEL_ID, { revision: MODEL_SURUM });
    const hiz = ayar.device === 'webgpu' ? 'ekran kartı ile (hızlı)' : 'işlemci ile (yavaş olabilir)';
    $('#model-bilgi').textContent = `Arka plan silme hazır: ${hiz}. Fotoğraflarınız hiçbir yere gönderilmez.`;
    durumGoster('Arka plan siliniyor…');
    return { model, islemci, ayar, girdi: 'float32' };
  })();
  modelSozu.catch(() => {});
  return modelSozu;
}

async function sonrakiDeneme() {
  try {
    const m = await modelSozu;
    if (m && m.model && m.model.dispose) await m.model.dispose();
  } catch (e) { /* önemli değil */ }
  modelSozu = null;
  denemeNo += 1;
  return denemeNo < DENEMELER.length;
}

// Bazı ekran kartlarında WebGPU hata fırlatmak yerine takılıp kalıyor. İlk çalıştırma bu süreyi
// geçerse bir sonraki yönteme (en sonunda işlemciye) geçilir. İşlemcide süre sınırı yok.
const ZAMAN_ASIMI = new Error('zaman aşımı');
function sureli(m, soz) {
  if (m.ayar.device !== 'webgpu' || m.calisti) return soz;
  return Promise.race([soz, new Promise((_, red) => setTimeout(() => red(ZAMAN_ASIMI), 60000))]);
}

/** Fotoğraftan 0-255 arası bir maske çıkarır: { w, h, data: Uint8ClampedArray } */
async function maskeCikar(kaynak) {
  // Model 512x512 ile çalışır; büyük fotoğrafı önce küçültmek işlemi hızlandırır.
  const o = Math.min(1, 1024 / Math.max(kaynak.width, kaynak.height));
  const kucuk = tuvalYap(kaynak.width * o, kaynak.height * o);
  ctxAl(kucuk).drawImage(kaynak, 0, 0, kucuk.width, kucuk.height);

  for (;;) {
    let m;
    try {
      m = await modelAl();
      let resim = T.RawImage.fromCanvas(kucuk);
      if (resim.rgb) resim = resim.rgb();
      const { pixel_values } = await m.islemci(resim);
      let cikti;
      try {
        cikti = await sureli(m, m.model({ input_image: m.girdi === 'float16' ? pixel_values.to('float16') : pixel_values }));
      } catch (e) {
        if (m.ayar.dtype !== 'fp16' || m.girdi === 'float16' || e === ZAMAN_ASIMI) throw e;
        m.girdi = 'float16';
        cikti = await sureli(m, m.model({ input_image: pixel_values.to('float16') }));
      }
      m.calisti = true;
      const t = cikti.output_image || Object.values(cikti)[0];
      const h = t.dims[t.dims.length - 2];
      const w = t.dims[t.dims.length - 1];
      const ham = t.data;
      const data = new Uint8ClampedArray(w * h);
      for (let i = 0; i < data.length; i++) data[i] = 255 / (1 + Math.exp(-Number(ham[i])));
      return { w, h, data };
    } catch (e) {
      console.warn('Model denemesi başarısız:', DENEMELER[denemeNo], e);
      if (!(await sonrakiDeneme())) throw e;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Fotoğraf listesi

let sayac = 0;
const ogeler = [];
let secili = null;
let sekme = 'hazirla';

const varsayilan = { fon: 'bej', renk: '#e8eef2', golge: 'zemin', doluluk: 84 };

async function dosyaOku(dosya) {
  const url = URL.createObjectURL(dosya);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const o = Math.min(1, CALISMA / Math.max(img.naturalWidth, img.naturalHeight));
    const c = tuvalYap(img.naturalWidth * o, img.naturalHeight * o);
    ctxAl(c).drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Fotoğrafın kenarlarında şeffaflık var mı? (Zaten arka planı silinmiş fotoğraflar için) */
function seffafMi(c) {
  const ctx = c.getContext('2d');
  const w = c.width;
  const h = c.height;
  const noktalar = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [w >> 1, 0], [w >> 1, h - 1], [0, h >> 1], [w - 1, h >> 1]];
  let seffaf = 0;
  for (const [x, y] of noktalar) if (ctx.getImageData(x, y, 1, 1).data[3] < 20) seffaf++;
  return seffaf >= 3;
}

async function dosyalariEkle(dosyalar) {
  const resimler = Array.from(dosyalar).filter((d) => d.type.startsWith('image/'));
  if (!resimler.length) return;
  for (const dosya of resimler) {
    let src;
    try {
      src = await dosyaOku(dosya);
    } catch (e) {
      bildir(`${dosya.name} açılamadı.`);
      continue;
    }
    const seffaf = seffafMi(src);
    const ilk = !ogeler.length && $('#kod').value.trim() ? $('#kod').value.trim() : '';
    const oge = {
      id: ++sayac,
      ad: dosya.name || 'yapistirilan.png',
      kod: ilk,
      sira: 0,
      src,
      maskeHam: null,
      mod: seffaf ? 'seffaf' : 'yz',
      esik: 50,
      aci: 0,
      ayna: false,
      doluluk: varsayilan.doluluk,
      fon: varsayilan.fon,
      renk: varsayilan.renk,
      golge: varsayilan.golge,
      durum: seffaf ? 'hazir' : 'bekliyor',
      hata: '',
      kolaj: false,
      onbellek: {},
    };
    ogeler.push(oge);
    listeyiCiz();
    if (!secili) sec(oge);
    if (seffaf) otoDuzelt(oge, true);
  }
  if (!secili && ogeler.length) sec(ogeler[0]);
  kuyruguIsle();
}

let isleniyor = false;
async function kuyruguIsle() {
  if (isleniyor) return;
  isleniyor = true;
  try {
    for (;;) {
      const oge = ogeler.find((o) => o.mod === 'yz' && !o.maskeHam && o.durum !== 'hata');
      if (!oge) break;
      oge.durum = 'isleniyor';
      listeyiCiz();
      if (oge === secili) durumGoster('Arka plan siliniyor…');
      await kare();
      try {
        const bas = performance.now();
        oge.maskeHam = await maskeCikar(oge.src);
        oge.durum = 'hazir';
        oge.onbellek = {};
        otoDuzelt(oge, true);
        console.info(`${oge.ad}: ${((performance.now() - bas) / 1000).toFixed(1)} sn`);
      } catch (e) {
        console.error(e);
        oge.durum = 'hata';
        oge.hata = 'Arka plan silinemedi. İnternet bağlantısını kontrol edip sayfayı yenileyin.';
        bildir(oge.hata, 6000);
      }
      durumGoster('');
      listeyiCiz();
      if (oge === secili || sekme === 'kolaj') ciz();
    }
  } finally {
    isleniyor = false;
    durumGoster('');
  }
}

// ---------------------------------------------------------------------------------------------
// Görüntü işleme

/** Arka planı silinmiş ürün (kaynakla aynı boyutta). */
function kesik(oge) {
  if (oge.mod !== 'yz') return oge.src;
  if (!oge.maskeHam) return oge.src;
  const anahtar = `k${oge.esik}`;
  if (oge.onbellek.kesik && oge.onbellek.kesikA === anahtar) return oge.onbellek.kesik;

  const { w, h, data } = oge.maskeHam;
  // Kenar keskinliği: 50 = modelin kendi kenarı. Sağa doğru daha keskin, sola doğru daha yumuşak.
  const k = oge.esik >= 50 ? 1 + ((oge.esik - 50) / 50) * 7 : 0.5 + oge.esik / 100;
  const m = tuvalYap(w, h);
  const mctx = m.getContext('2d');
  const id = mctx.createImageData(w, h);
  for (let i = 0; i < data.length; i++) {
    let a = (data[i] / 255 - 0.5) * k + 0.5;
    a = a < 0.04 ? 0 : a > 1 ? 1 : a;
    id.data[i * 4 + 3] = a * 255;
  }
  mctx.putImageData(id, 0, 0);

  const c = tuvalYap(oge.src.width, oge.src.height);
  const ctx = ctxAl(c);
  ctx.drawImage(oge.src, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(m, 0, 0, c.width, c.height);
  oge.onbellek.kesik = c;
  oge.onbellek.kesikA = anahtar;
  return c;
}

/** Saydam olmayan piksellerin sınırları. */
function sinirBul(c, esik = 10) {
  const w = c.width;
  const h = c.height;
  const d = c.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    const satir = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (d[satir + x * 4 + 3] > esik) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
  }
  if (x1 < 0) return { x: 0, y: 0, w, h };
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Döndürülmüş, aynalanmış ve boşlukları kırpılmış ürün. */
function hazirUrun(oge) {
  const kaynak = kesik(oge);
  const anahtar = `${oge.onbellek.kesikA || oge.mod}|${oge.aci}|${oge.ayna}`;
  if (oge.onbellek.hazir && oge.onbellek.hazirA === anahtar) return oge.onbellek.hazir;

  const r = (oge.aci * Math.PI) / 180;
  const cos = Math.abs(Math.cos(r));
  const sin = Math.abs(Math.sin(r));
  const w = kaynak.width;
  const h = kaynak.height;
  const c = tuvalYap(w * cos + h * sin, w * sin + h * cos);
  const ctx = ctxAl(c);
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(r);
  if (oge.ayna) ctx.scale(-1, 1);
  ctx.drawImage(kaynak, -w / 2, -h / 2);

  let sonuc = c;
  if (oge.mod !== 'yok' || oge.aci) {
    const s = sinirBul(c);
    sonuc = tuvalYap(s.w, s.h);
    ctxAl(sonuc).drawImage(c, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
  }
  oge.onbellek.hazir = sonuc;
  oge.onbellek.hazirA = anahtar;
  return sonuc;
}

/** Eğikliği bulur: ürünü en sıkı saran dikdörtgenin açısı (derece). Emin değilse 0 döner. */
function egimBul(c, kesinlik) {
  const o = Math.min(1, 360 / Math.max(c.width, c.height));
  const k = tuvalYap(c.width * o, c.height * o);
  ctxAl(k).drawImage(c, 0, 0, k.width, k.height);
  const w = k.width;
  const h = k.height;
  const d = k.getContext('2d').getImageData(0, 0, w, h).data;
  const noktalar = [];
  for (let y = 0; y < h; y++) {
    let sol = -1;
    let sag = -1;
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 128) {
        if (sol < 0) sol = x;
        sag = x;
      }
    }
    if (sol >= 0) {
      noktalar.push([sol, y]);
      if (sag !== sol) noktalar.push([sag, y]);
    }
  }
  if (noktalar.length < 10) return 0;

  // Dışbükey zarf (monotone chain)
  noktalar.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const capraz = (o2, a, b) => (a[0] - o2[0]) * (b[1] - o2[1]) - (a[1] - o2[1]) * (b[0] - o2[0]);
  const alt = [];
  for (const p of noktalar) {
    while (alt.length >= 2 && capraz(alt[alt.length - 2], alt[alt.length - 1], p) <= 0) alt.pop();
    alt.push(p);
  }
  const ust = [];
  for (let i = noktalar.length - 1; i >= 0; i--) {
    const p = noktalar[i];
    while (ust.length >= 2 && capraz(ust[ust.length - 2], ust[ust.length - 1], p) <= 0) ust.pop();
    ust.push(p);
  }
  const zarf = alt.slice(0, -1).concat(ust.slice(0, -1));
  if (zarf.length < 3) return 0;

  const alan = (aci) => {
    const cs = Math.cos(aci);
    const sn = Math.sin(aci);
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const [x, y] of zarf) {
      const rx = x * cs + y * sn;
      const ry = -x * sn + y * cs;
      if (rx < x0) x0 = rx;
      if (rx > x1) x1 = rx;
      if (ry < y0) y0 = ry;
      if (ry > y1) y1 = ry;
    }
    return (x1 - x0) * (y1 - y0);
  };
  const a0 = alan(0);
  let enIyi = 0;
  let enKucuk = a0;
  for (let i = 0; i < zarf.length; i++) {
    const p = zarf[i];
    const q = zarf[(i + 1) % zarf.length];
    let aci = Math.atan2(q[1] - p[1], q[0] - p[0]);
    // -45..45 dereceye indir
    while (aci > Math.PI / 4) aci -= Math.PI / 2;
    while (aci <= -Math.PI / 4) aci += Math.PI / 2;
    const a = alan(aci);
    if (a < enKucuk) {
      enKucuk = a;
      enIyi = aci;
    }
  }
  const kazanc = (a0 - enKucuk) / a0;
  const derece = (enIyi * 180) / Math.PI;
  if (kazanc < kesinlik || Math.abs(derece) < 0.7) return 0;
  return derece;
}

/** Otomatik düzeltme. sessiz=true iken sadece belirgin eğiklikte uygulanır (yuvarlak ürünlerde yanılmasın diye). */
function otoDuzelt(oge, sessiz) {
  if (oge.mod === 'yok') {
    if (!sessiz) bildir('Arka planı silinmemiş fotoğrafta otomatik düzeltme yapılamaz. Döndür çubuğunu kullanın.');
    return;
  }
  const derece = egimBul(kesik(oge), sessiz ? 0.08 : 0.01);
  const limit = sessiz ? 15 : 30;
  if (!derece || Math.abs(derece) > limit) {
    if (!sessiz) bildir('Belirgin bir eğiklik bulunamadı. Gerekirse döndür çubuğunu kullanın.');
    return;
  }
  oge.aci = Math.round(-derece * 2) / 2;
  if (!sessiz) bildir(`Ürün ${Math.abs(oge.aci)}° döndürüldü.`);
}

// ---------------------------------------------------------------------------------------------
// Sahne çizimi (fon, gölge, yansıma, ürün)

function fonCiz(ctx, W, H, fon, renk, zeminY) {
  if (fon === 'seffaf') return;
  if (fon === 'beyaz') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); return; }
  if (fon === 'bej') { ctx.fillStyle = '#f6f4f0'; ctx.fillRect(0, 0, W, H); return; }
  if (fon === 'renk') { ctx.fillStyle = renk; ctx.fillRect(0, 0, W, H); return; }
  if (fon === 'gri' || fon === 'sicak') {
    const g = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.78);
    g.addColorStop(0, fon === 'gri' ? '#ffffff' : '#fffaf3');
    g.addColorStop(1, fon === 'gri' ? '#d3d8de' : '#e9d6bf');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    return;
  }
  // Duvar + zemin (stüdyo köşe ve yansıma)
  const ufuk = Math.min(0.9, Math.max(0.3, (zeminY - H * 0.05) / H));
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (fon === 'kose') {
    g.addColorStop(0, '#f6f3ee');
    g.addColorStop(ufuk, '#ebe5dd');
    g.addColorStop(Math.min(1, ufuk + 0.05), '#e0d9cf');
    g.addColorStop(1, '#f1ece5');
  } else {
    g.addColorStop(0, '#ffffff');
    g.addColorStop(ufuk, '#ffffff');
    g.addColorStop(Math.min(1, ufuk + 0.04), '#ededed');
    g.addColorStop(1, '#fafafa');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function zeminGolgesi(ctx, x, alt, w, H) {
  const cx = x + w / 2;
  const rx = w * 0.48;
  const ry = Math.max(H * 0.012, Math.min(H * 0.035, w * 0.07));
  for (const [olcek, guc] of [[1, 0.22], [0.62, 0.22]]) {
    ctx.save();
    ctx.translate(cx, alt - ry * 0.15);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * olcek);
    g.addColorStop(0, `rgba(40,30,20,${guc})`);
    g.addColorStop(1, 'rgba(40,30,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx * olcek, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function yumusakGolge(ctx, urun, x, y, w, h, H) {
  const s = tuvalYap(w, h);
  const sctx = ctxAl(s);
  sctx.drawImage(urun, 0, 0, w, h);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = '#2a2018';
  sctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.filter = `blur(${Math.round(H * 0.016)}px)`;
  ctx.drawImage(s, x + H * 0.012, y + H * 0.02, w, h);
  ctx.restore();
}

function yansimaCiz(ctx, urun, x, alt, w, h) {
  const yh = Math.round(h * 0.45);
  if (yh < 2) return;
  const t = tuvalYap(w, yh);
  const tctx = ctxAl(t);
  tctx.save();
  tctx.translate(0, h);
  tctx.scale(1, -1);
  tctx.drawImage(urun, 0, 0, w, h);
  tctx.restore();
  tctx.globalCompositeOperation = 'destination-in';
  const g = tctx.createLinearGradient(0, 0, 0, yh);
  g.addColorStop(0, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  tctx.fillStyle = g;
  tctx.fillRect(0, 0, w, yh);
  ctx.drawImage(t, x, alt + 1);
}

/** parcalar: [{ urun: canvas, x, y, w, h }] (y + h = ürünün alt kenarı) */
function sahneCiz(ctx, W, H, parcalar, fon, renk, golge) {
  const zeminY = parcalar.reduce((m, p) => Math.max(m, p.y + p.h), 0);
  fonCiz(ctx, W, H, fon, renk, zeminY);
  for (const p of parcalar) {
    if (golge === 'zemin' || golge === 'ikisi') zeminGolgesi(ctx, p.x, p.y + p.h, p.w, H);
    if (golge === 'yumusak' || golge === 'ikisi') yumusakGolge(ctx, p.urun, p.x, p.y, p.w, p.h, H);
  }
  if (fon === 'yansima') for (const p of parcalar) yansimaCiz(ctx, p.urun, p.x, p.y + p.h, p.w, p.h);
  for (const p of parcalar) ctx.drawImage(p.urun, p.x, p.y, p.w, p.h);
}

/** Tek ürün fotoğrafını boyut x boyut tuvale çizer. */
function urunCiz(oge, boyut) {
  const c = tuvalYap(boyut, boyut);
  const ctx = ctxAl(c);
  const urun = hazirUrun(oge);
  const yansima = oge.fon === 'yansima';
  let kutu = (oge.doluluk / 100) * boyut;
  if (yansima) kutu *= 0.82;
  const o = kutu / Math.max(urun.width, urun.height);
  const w = urun.width * o;
  const h = urun.height * o;
  const x = (boyut - w) / 2;
  let y = (boyut - h) / 2;
  if (yansima) y = Math.max(boyut * 0.04, (boyut - h * 1.3) / 2);
  sahneCiz(ctx, boyut, boyut, [{ urun, x, y, w, h }], oge.fon, oge.renk, oge.golge);
  return c;
}

/** Kolaj: seçili ürünleri satırlara dizer. */
function kolajCiz(secilenler, W, H, ayar) {
  const c = tuvalYap(W, H);
  const ctx = ctxAl(c);
  const n = secilenler.length;
  const satirlar = n <= 3 ? [secilenler] : n === 4 ? [secilenler.slice(0, 2), secilenler.slice(2)] : [secilenler.slice(0, 3), secilenler.slice(3)];
  const dol = ayar.doluluk / 100;
  const bosluk = (ayar.bosluk / 100) * W * 0.2;
  const yansima = ayar.fon === 'yansima';
  const alanW = W * dol;
  const alanH = H * dol * (yansima ? 0.8 : 1);
  const satirH = alanH / satirlar.length;
  const satirArasi = H * 0.03;

  // 1) Her satırdaki ürünlerin boyutları
  const olculu = satirlar.map((satir) => {
    const urunler = satir.map(hazirUrun);
    const one = ayar.kademe && satir.length === 3 ? 1 : -1;
    const carpan = urunler.map((u, i) => (i === one ? 1 : one >= 0 ? 0.82 : 1));
    const genislik = urunler.reduce((t, u, i) => t + (u.width / u.height) * satirH * carpan[i], 0);
    const toplam = genislik + bosluk * (urunler.length - 1);
    const o = Math.min(1, alanW / toplam);
    const ogeler2 = urunler.map((u, i) => {
      let h = satirH * carpan[i] * o;
      let w = (u.width / u.height) * h;
      // Çok geniş ürün satırı taşırmasın
      if (w > alanW) { h *= alanW / w; w = alanW; }
      return { urun: u, w, h, one: i === one };
    });
    const genis = ogeler2.reduce((t, p) => t + p.w, 0) + bosluk * o * (ogeler2.length - 1);
    return { ogeler: ogeler2, genis, yukseklik: Math.max(...ogeler2.map((p) => p.h)), aralik: bosluk * o };
  });

  // 2) İçeriği dikeyde ortala
  const icerikH = olculu.reduce((t, r) => t + r.yukseklik, 0) + satirArasi * (olculu.length - 1);
  let alt = (H - icerikH * (yansima ? 1.3 : 1)) / 2;
  const parcalar = [];
  for (const r of olculu) {
    alt += r.yukseklik;
    let x = (W - r.genis) / 2;
    const sira = r.ogeler.map((p) => {
      const parca = { urun: p.urun, x, y: alt - p.h, w: p.w, h: p.h, one: p.one };
      x += p.w + r.aralik;
      return parca;
    });
    // Öndeki ürün en son çizilsin
    sira.sort((a, b) => a.one - b.one);
    parcalar.push(...sira);
    alt += satirArasi;
  }
  sahneCiz(ctx, W, H, parcalar, ayar.fon, ayar.renk, ayar.golge);
  return c;
}

// ---------------------------------------------------------------------------------------------
// Ekran

const tuval = $('#tuval');

function kolajAyari() {
  return {
    fon: $('#kolaj-fonlar [aria-pressed="true"]')?.dataset.fon || 'bej',
    renk: $('#kolaj-renk').value,
    golge: $('#kolaj-golge').value,
    doluluk: +$('#kolaj-doluluk').value,
    bosluk: +$('#kolaj-bosluk').value,
    kademe: $('#kolaj-kademe').checked,
    bicim: $('#kolaj-bicim').value,
  };
}

function kolajSecilenleri() {
  return ogeler.filter((o) => o.kolaj && o.durum === 'hazir').slice(0, 6);
}

let cizimBekliyor = false;
function ciz() {
  if (cizimBekliyor) return;
  cizimBekliyor = true;
  requestAnimationFrame(() => {
    cizimBekliyor = false;
    cizHemen();
  });
}

function cizHemen() {
  const ctx = tuval.getContext('2d');
  const kutu = $('#onizleme');
  if (sekme === 'kolaj') {
    const ayar = kolajAyari();
    const yatay = ayar.bicim === 'yatay';
    kutu.classList.toggle('yatay', yatay);
    tuval.width = ONIZLEME;
    tuval.height = yatay ? ONIZLEME * (2 / 3) : ONIZLEME;
    ctx.clearRect(0, 0, tuval.width, tuval.height);
    const s = kolajSecilenleri();
    if (!s.length) {
      yaziCiz(ctx, 'Soldaki listeden kolaja girecek fotoğrafları işaretleyin.');
      return;
    }
    ctx.drawImage(kolajCiz(s, tuval.width, tuval.height, ayar), 0, 0);
    return;
  }
  kutu.classList.remove('yatay');
  tuval.width = ONIZLEME;
  tuval.height = ONIZLEME;
  ctx.clearRect(0, 0, ONIZLEME, ONIZLEME);
  if (!secili) {
    yaziCiz(ctx, 'Başlamak için soldan fotoğraf ekleyin.');
    return;
  }
  if (secili.mod === 'yz' && !secili.maskeHam) {
    // Arka plan silinene kadar fotoğrafı olduğu gibi göster
    const o = Math.min(ONIZLEME / secili.src.width, ONIZLEME / secili.src.height);
    const w = secili.src.width * o;
    const h = secili.src.height * o;
    ctx.globalAlpha = 0.55;
    ctx.drawImage(secili.src, (ONIZLEME - w) / 2, (ONIZLEME - h) / 2, w, h);
    ctx.globalAlpha = 1;
    if (secili.durum === 'hata') yaziCiz(ctx, secili.hata);
    return;
  }
  ctx.drawImage(urunCiz(secili, ONIZLEME), 0, 0);
}

function yaziCiz(ctx, metin) {
  ctx.fillStyle = '#5b6672';
  ctx.font = '20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(metin, tuval.width / 2, tuval.height / 2, tuval.width - 40);
}

const DURUM_YAZI = { bekliyor: 'Sırada', isleniyor: 'Arka plan siliniyor…', hazir: 'Hazır', hata: 'Hata' };

function listeyiCiz() {
  const liste = $('#liste');
  liste.textContent = '';
  $('#liste-bos').hidden = ogeler.length > 0;
  for (const oge of ogeler) {
    const li = document.createElement('li');
    li.className = 'oge';
    li.setAttribute('aria-current', oge === secili ? 'true' : 'false');
    li.addEventListener('click', (e) => {
      if (e.target.closest('input')) return;
      sec(oge);
    });

    const kutu = document.createElement('input');
    kutu.type = 'checkbox';
    kutu.title = 'Kolaja ekle';
    kutu.checked = oge.kolaj;
    kutu.disabled = oge.durum !== 'hazir';
    kutu.addEventListener('change', () => {
      oge.kolaj = kutu.checked;
      if (kolajSecilenleri().length > 6 || ogeler.filter((o) => o.kolaj).length > 6) {
        oge.kolaj = false;
        kutu.checked = false;
        bildir('Kolaja en fazla 6 fotoğraf eklenebilir.');
      }
      if (sekme === 'kolaj') ciz();
    });

    const k = tuvalYap(KUCUK, KUCUK);
    const kctx = ctxAl(k);
    try {
      if (oge.durum === 'hazir') kctx.drawImage(urunCiz(oge, KUCUK), 0, 0);
      else {
        const o = Math.min(KUCUK / oge.src.width, KUCUK / oge.src.height);
        kctx.drawImage(oge.src, (KUCUK - oge.src.width * o) / 2, (KUCUK - oge.src.height * o) / 2, oge.src.width * o, oge.src.height * o);
      }
    } catch (e) { /* küçük resim çizilemedi */ }

    const yazi = document.createElement('div');
    const ad = document.createElement('span');
    ad.className = 'oge-ad';
    ad.textContent = oge.kod ? `${oge.kod}${oge.sira ? ` (${oge.sira})` : ''}` : oge.ad;
    ad.title = oge.ad;
    const durum = document.createElement('span');
    durum.className = `oge-durum ${oge.durum === 'hazir' ? 'ok' : oge.durum === 'hata' ? 'hata' : ''}`;
    durum.textContent = DURUM_YAZI[oge.durum];
    yazi.append(ad, durum);

    li.append(kutu, k, yazi);
    liste.appendChild(li);
  }
}

function sec(oge) {
  secili = oge;
  formuDoldur();
  listeyiCiz();
  if (sekme === 'kolaj') sekmeAc('hazirla');
  ciz();
}

function fonDugmeleri(kap, secim, degisti) {
  kap.textContent = '';
  for (const f of FONLAR) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fon';
    b.dataset.fon = f.id;
    b.setAttribute('aria-pressed', f.id === secim ? 'true' : 'false');
    const i = document.createElement('i');
    i.style.background = f.ornek;
    b.append(i, document.createTextNode(f.ad));
    b.addEventListener('click', () => {
      kap.querySelectorAll('.fon').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      degisti(f.id);
    });
    kap.appendChild(b);
  }
}

function formuDoldur() {
  const o = secili;
  const bos = !o;
  $$('[data-panel="hazirla"] input, [data-panel="hazirla"] select, [data-panel="hazirla"] button').forEach((el) => {
    if (el.id !== 'hepsine') el.disabled = bos;
  });
  if (bos) return;
  $('#kod').value = o.kod;
  $('#sira').value = String(o.sira);
  $$('input[name="mod"]').forEach((r) => (r.checked = r.value === o.mod));
  $('#esik').value = o.esik;
  $('#esik').disabled = o.mod !== 'yz';
  $('#aci').value = o.aci;
  $('#aci-yazi').textContent = `${o.aci}°`;
  $('#doluluk').value = o.doluluk;
  $('#doluluk-yazi').textContent = `${o.doluluk}%`;
  $('#yatay-cevir').checked = o.ayna;
  fonDugmeleri($('#fonlar'), o.fon, (fon) => gorunumDegistir({ fon }));
  $('#renk-alan').hidden = o.fon !== 'renk';
  $('#renk').value = o.renk;
  $('#golge').value = o.golge;
}

/** Fon/gölge değişikliği: "tüm fotoğraflara uygula" işaretliyse hepsine. */
function gorunumDegistir(degisim) {
  if (!secili) return;
  const hedef = $('#hepsine').checked ? ogeler : [secili];
  for (const o of hedef) Object.assign(o, degisim);
  Object.assign(varsayilan, degisim);
  $('#renk-alan').hidden = secili.fon !== 'renk';
  ciz();
  listeyiCiz();
}

function ayarDegistir(degisim, onbellekSil) {
  if (!secili) return;
  Object.assign(secili, degisim);
  if (onbellekSil) secili.onbellek = {};
  ciz();
  clearTimeout(ayarDegistir.z);
  ayarDegistir.z = setTimeout(listeyiCiz, 250);
}

// ---------------------------------------------------------------------------------------------
// İndirme

function dosyaAdi(oge) {
  const temel = adresYap(oge.kod) || adresYap(oge.ad) || 'urun';
  return `${temel}${oge.sira ? `-${oge.sira}` : ''}`;
}

function tuvalBlob(c) {
  return new Promise((r) => c.toBlob(r, 'image/webp', 0.9)).then((b) =>
    b && b.type === 'image/webp' ? b : new Promise((r) => c.toBlob(r, 'image/png')),
  );
}

async function indir(c, ad) {
  const blob = await tuvalBlob(c);
  const uzanti = blob.type === 'image/webp' ? 'webp' : 'png';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${ad}.${uzanti}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return `${ad}.${uzanti}`;
}

async function ogeIndir(oge) {
  if (oge.durum !== 'hazir') {
    bildir('Bu fotoğrafın arka planı henüz silinmedi, biraz bekleyin.');
    return false;
  }
  const ad = await indir(urunCiz(oge, CIKTI), dosyaAdi(oge));
  bildir(`${ad} indirildi.`);
  return true;
}

// ---------------------------------------------------------------------------------------------
// Sekmeler

function sekmeAc(ad) {
  sekme = ad;
  $$('.sekme').forEach((s) => s.setAttribute('aria-selected', s.dataset.sekme === ad ? 'true' : 'false'));
  $$('.panel').forEach((p) => (p.hidden = p.dataset.panel !== ad));
  document.body.dataset.sekme = ad;
  ciz();
}

function promptlariCiz() {
  const sec = $('#sahne-kat');
  const kat = KATEGORILER.find((k) => k.slug === sec.value);
  const urun = $('#sahne-urun').value;
  const kap = $('#promptlar');
  kap.textContent = '';
  const liste = [...(kat ? kat.sahneler : []), ...GENEL];
  for (const s of liste) {
    const metin = promptYap(s.sahne, urun);
    const kutu = document.createElement('div');
    kutu.className = 'prompt';
    const ust = document.createElement('div');
    ust.className = 'prompt-ust';
    const b = document.createElement('b');
    b.textContent = s.baslik;
    const dugme = document.createElement('button');
    dugme.type = 'button';
    dugme.className = 'btn';
    dugme.textContent = 'Kopyala';
    dugme.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(metin);
      } catch (e) {
        const t = document.createElement('textarea');
        t.value = metin;
        document.body.appendChild(t);
        t.select();
        document.execCommand('copy');
        t.remove();
      }
      bildir('Prompt kopyalandı. Gemini\'de fotoğrafla birlikte yapıştırın.');
    });
    ust.append(b, dugme);
    const p = document.createElement('p');
    p.textContent = s.sahne;
    kutu.append(ust, p);
    kap.appendChild(kutu);
  }
}

// ---------------------------------------------------------------------------------------------
// Olaylar

function baslat() {
  denemeleriHazirla();

  // Dosya ekleme: seç, sürükle-bırak, yapıştır
  const birak = $('#birak');
  $('#dosya').addEventListener('change', (e) => {
    dosyalariEkle(e.target.files);
    e.target.value = '';
  });
  ['dragenter', 'dragover'].forEach((t) =>
    document.addEventListener(t, (e) => {
      e.preventDefault();
      birak.classList.add('uzerinde');
    }),
  );
  ['dragleave', 'drop'].forEach((t) =>
    document.addEventListener(t, (e) => {
      e.preventDefault();
      if (t === 'drop' || e.target === birak) birak.classList.remove('uzerinde');
    }),
  );
  document.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files.length) dosyalariEkle(e.dataTransfer.files);
  });
  document.addEventListener('paste', (e) => {
    if (e.target.closest && e.target.closest('input[type="text"]')) return;
    const dosyalar = Array.from((e.clipboardData && e.clipboardData.files) || []);
    if (dosyalar.length) dosyalariEkle(dosyalar);
  });

  // Sekmeler
  $$('.sekme').forEach((s) => s.addEventListener('click', () => sekmeAc(s.dataset.sekme)));

  // Ürün ayarları
  $('#kod').addEventListener('input', (e) => {
    if (!secili) return;
    secili.kod = e.target.value.trim();
    clearTimeout(baslat.z);
    baslat.z = setTimeout(listeyiCiz, 300);
  });
  $('#sira').addEventListener('change', (e) => ayarDegistir({ sira: +e.target.value }));
  $$('input[name="mod"]').forEach((r) =>
    r.addEventListener('change', () => {
      if (!secili || !r.checked) return;
      secili.mod = r.value;
      secili.onbellek = {};
      secili.aci = 0;
      if (r.value === 'yz' && !secili.maskeHam) {
        secili.durum = 'bekliyor';
        kuyruguIsle();
      } else {
        secili.durum = 'hazir';
        if (r.value !== 'yok') otoDuzelt(secili, true);
      }
      formuDoldur();
      listeyiCiz();
      ciz();
    }),
  );
  $('#esik').addEventListener('input', (e) => ayarDegistir({ esik: +e.target.value }, true));
  $('#aci').addEventListener('input', (e) => {
    $('#aci-yazi').textContent = `${e.target.value}°`;
    ayarDegistir({ aci: +e.target.value });
  });
  $('#oto-duz').addEventListener('click', () => {
    if (!secili || secili.durum !== 'hazir') return;
    otoDuzelt(secili, false);
    formuDoldur();
    ciz();
    listeyiCiz();
  });
  $('#sifirla-aci').addEventListener('click', () => {
    ayarDegistir({ aci: 0 });
    formuDoldur();
  });
  $('#doluluk').addEventListener('input', (e) => {
    $('#doluluk-yazi').textContent = `${e.target.value}%`;
    ayarDegistir({ doluluk: +e.target.value });
  });
  $('#yatay-cevir').addEventListener('change', (e) => ayarDegistir({ ayna: e.target.checked }));
  $('#renk').addEventListener('input', (e) => gorunumDegistir({ renk: e.target.value }));
  $('#golge').addEventListener('change', (e) => gorunumDegistir({ golge: e.target.value }));

  // İndirme
  $('#indir').addEventListener('click', () => secili && ogeIndir(secili));
  $('#hepsini-indir').addEventListener('click', async () => {
    const hazir = ogeler.filter((o) => o.durum === 'hazir');
    if (!hazir.length) return bildir('İndirilecek hazır fotoğraf yok.');
    for (const o of hazir) {
      await ogeIndir(o);
      await bekle(400);
    }
    bildir(`${hazir.length} fotoğraf indirildi.`);
  });
  $('#kaldir').addEventListener('click', () => {
    if (!secili) return;
    const i = ogeler.indexOf(secili);
    ogeler.splice(i, 1);
    secili = ogeler[Math.min(i, ogeler.length - 1)] || null;
    formuDoldur();
    listeyiCiz();
    ciz();
  });

  // Kolaj
  fonDugmeleri($('#kolaj-fonlar'), 'bej', (fon) => {
    $('#kolaj-renk-alan').hidden = fon !== 'renk';
    ciz();
  });
  ['#kolaj-renk', '#kolaj-bosluk', '#kolaj-doluluk'].forEach((s) => $(s).addEventListener('input', ciz));
  ['#kolaj-golge', '#kolaj-bicim', '#kolaj-kademe'].forEach((s) => $(s).addEventListener('change', ciz));
  $('#kolaj-indir').addEventListener('click', async () => {
    const s = kolajSecilenleri();
    if (!s.length) return bildir('Önce soldaki listeden fotoğraf işaretleyin.');
    const ayar = kolajAyari();
    const yatay = ayar.bicim === 'yatay';
    const c = kolajCiz(s, yatay ? 1800 : CIKTI, yatay ? 1200 : CIKTI, ayar);
    const ad = await indir(c, adresYap($('#kolaj-ad').value) || 'kolaj');
    bildir(`${ad} indirildi.`);
  });

  // Gemini promptları
  const katSec = $('#sahne-kat');
  for (const k of KATEGORILER) {
    const o = document.createElement('option');
    o.value = k.slug;
    o.textContent = k.ad;
    katSec.appendChild(o);
  }
  katSec.addEventListener('change', promptlariCiz);
  $('#sahne-urun').addEventListener('input', promptlariCiz);
  promptlariCiz();

  // Panelden ?kod=TUS-HK-191 ile açılırsa ürün kodu hazır gelsin
  const kod = new URLSearchParams(location.search).get('kod');
  if (kod) $('#kod').value = kod;

  formuDoldur();
  listeyiCiz();
  ciz();
}

baslat();
