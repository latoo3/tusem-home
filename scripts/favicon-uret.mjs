// Bir defalık betik: logodan favicon seti ve paylaşım (Open Graph) görseli üretir.
//
//   node scripts/favicon-uret.mjs
//
// Kaynak: public/images/tusem-logo2-YZ9Er4aOvxhKxjkz.png (443x148, beyaz zemin üzerine siyah).
// Sol taraftaki yuvarlak amblem (0,0 - 148x148) kesilip daire dışı saydam yapılır.
// Üretilenler (public/):
//   favicon.ico            32x32 (içinde PNG)
//   favicon-32.png         32x32
//   apple-touch-icon.png   180x180, beyaz arka plan
//   icon-192.png           192x192 (web manifest için)
//   icon-512.png           512x512
//   og-tusem.jpg           1200x630 paylaşım görseli
// Logo değişirse KAYNAK ve AMBLEM değerlerini güncelleyip betiği tekrar çalıştırın.

import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(KOK, 'public');
const KAYNAK = path.join(PUBLIC, 'images', 'tusem-logo2-YZ9Er4aOvxhKxjkz.png');
const AMBLEM = { left: 0, top: 0, width: 148, height: 148 };

const KREM = '#f6f4f0';
const MUREKKEP = '#1d2730';
const VURGU = '#b5835a';

/** Amblemi kesip daire dışını saydam yapar (kenarlar yumuşak). */
async function amblem(boyut) {
  const daire = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${boyut}" height="${boyut}"><circle cx="${boyut / 2}" cy="${boyut / 2}" r="${boyut / 2}" fill="#fff"/></svg>`,
  );
  return sharp(KAYNAK)
    .extract(AMBLEM)
    .resize(boyut, boyut, { kernel: 'lanczos3' })
    .ensureAlpha()
    .composite([{ input: daire, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

/** Amblemi kare tuvalin ortasına, kenarlarda boşluk bırakarak yerleştirir. */
async function ikon(boyut, { oran = 1, zemin = { r: 0, g: 0, b: 0, alpha: 0 } } = {}) {
  const ic = Math.round(boyut * oran);
  return sharp({ create: { width: boyut, height: boyut, channels: 4, background: zemin } })
    .composite([{ input: await amblem(ic), gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** Tek PNG içeren .ico dosyası (Windows Vista ve sonrası, tüm güncel tarayıcılar destekler). */
function icoYap(png, boyut) {
  const baslik = Buffer.alloc(6);
  baslik.writeUInt16LE(0, 0); // ayrılmış
  baslik.writeUInt16LE(1, 2); // tür: ikon
  baslik.writeUInt16LE(1, 4); // görsel sayısı
  const kayit = Buffer.alloc(16);
  kayit.writeUInt8(boyut % 256, 0);
  kayit.writeUInt8(boyut % 256, 1);
  kayit.writeUInt8(0, 2); // renk paleti yok
  kayit.writeUInt8(0, 3);
  kayit.writeUInt16LE(1, 4); // renk düzlemi
  kayit.writeUInt16LE(32, 6); // bit derinliği
  kayit.writeUInt32LE(png.length, 8);
  kayit.writeUInt32LE(6 + 16, 12); // verinin başladığı yer
  return Buffer.concat([baslik, kayit, png]);
}

/** Paylaşım görseli: krem zemin, ortada logo, altında iki satır yazı. */
async function ogGorseli() {
  const W = 1200;
  const H = 630;
  const LOGO_W = 760;
  const meta = await sharp(KAYNAK).metadata();
  const LOGO_H = Math.round((meta.height / meta.width) * LOGO_W);

  // Siyah-beyaz logoyu maskeye çevir (koyu = opak), kenarları netleştir, mürekkep rengine boya.
  const maske = await sharp(KAYNAK)
    .flatten({ background: '#ffffff' })
    .greyscale()
    .negate()
    .resize(LOGO_W, LOGO_H, { kernel: 'lanczos3' })
    .linear(1.25, -20)
    .toColourspace('b-w')
    .raw()
    .toBuffer();
  const logo = await sharp({ create: { width: LOGO_W, height: LOGO_H, channels: 3, background: MUREKKEP } })
    .joinChannel(maske, { raw: { width: LOGO_W, height: LOGO_H, channels: 1 } })
    .png()
    .toBuffer();

  const logoTop = 130;
  const yaziY = logoTop + LOGO_H + 90;
  const yazi = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <text x="${W / 2}" y="${yaziY}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="42" font-weight="600" fill="${MUREKKEP}">Toptan hediyelik eşya, hasır sepet ve yapay çiçek</text>
    <text x="${W / 2}" y="${yaziY + 62}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="700" letter-spacing="4" fill="${VURGU}">İstoç · İstanbul</text>
    <rect x="${W / 2 - 40}" y="${yaziY - 64}" width="80" height="3" rx="1.5" fill="${VURGU}"/>
  </svg>`);

  return sharp({ create: { width: W, height: H, channels: 3, background: KREM } })
    .composite([
      { input: logo, left: Math.round((W - LOGO_W) / 2), top: logoTop },
      { input: yazi, left: 0, top: 0 },
    ])
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
}

const ciktilar = {
  'favicon-32.png': await ikon(32),
  'apple-touch-icon.png': await ikon(180, { oran: 0.84, zemin: { r: 255, g: 255, b: 255, alpha: 1 } }),
  'icon-192.png': await ikon(192),
  'icon-512.png': await ikon(512),
  'og-tusem.jpg': await ogGorseli(),
};
ciktilar['favicon.ico'] = icoYap(ciktilar['favicon-32.png'], 32);

for (const [ad, veri] of Object.entries(ciktilar)) {
  await writeFile(path.join(PUBLIC, ad), veri);
  console.log(`public/${ad}  ${(veri.length / 1024).toFixed(1)} KB`);
}
