// Admin panelinin eski tarayıcılar (ör. Windows 7'deki Chrome 109) için uyumlu sürümünü üretir.
//
//   npm run admin:eski
//
// Çıktı: public/admin/eski/sveltia-cms.js (repoya commit edilir, site derlemesinde çalışmaz).
// public/admin/index.html, tarayıcı eskiyse bu dosyayı, yeniyse CDN'deki orijinali yükler.
// Sveltia CMS sürümü yükseltilirse: package.json'daki @sveltia/cms sürümünü ve index.html'deki
// CDN adresini birlikte değiştirip bu komutu yeniden çalıştırın.
//
// Yapılanlar:
//  1. Chrome 112'den önce olmayan "v" bayraklı RegExp'ler "u" bayraklı eşdeğerlerine çevrilir.
//     (Bunlar dosyanın en üstünde çalıştığı için eski Chrome'da panel tamamen beyaz kalıyordu.)
//  2. Bileşenlerin CSS'indeki iç içe kurallar (CSS nesting, Chrome 112+) düzleştirilir.
//  3. Eksik JavaScript özellikleri (Map.groupBy, Promise.withResolvers, Set metodları...) için
//     core-js, popover özelliği (Chrome 114+) için @oddbird/popover-polyfill eklenir.
//  4. Sonuç esbuild ile Chrome 109 hedefine çevrilip küçültülür.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { transform as cssTransform, browserslistToTargets } from 'lightningcss';

const kok = join(dirname(fileURLToPath(import.meta.url)), '..');
const HEDEF = 'chrome109';
const cssHedef = browserslistToTargets(['chrome 109']);

const paket = join(kok, 'node_modules', '@sveltia', 'cms');
const surum = JSON.parse(readFileSync(join(paket, 'package.json'), 'utf8')).version;
let kod = readFileSync(join(paket, 'dist', 'sveltia-cms.js'), 'utf8');

/** Metni tam olarak bir kez değiştirir; bulunamazsa (Sveltia güncellendiyse) hata verir. */
const degistir = (eski, yeni) => {
  const adet = kod.split(eski).length - 1;
  if (adet !== 1) throw new Error(`Beklenen metin ${adet} kez bulundu (1 olmalıydı):\n${eski}`);
  kod = kod.replace(eski, () => yeni);
};

// 1. "v" bayraklı RegExp'ler. Küme farkı ([A--[B]]) yerine negatif ileri bakış kullanılır.
// a) Slug için ayırıcı karakterler: boşluklar, kontrol karakterleri (ZWNJ/ZWJ hariç) ve noktalama.
degistir(
  "RegExp(`[\\\\p{Z}[\\\\p{C}--[\\\\u200C\\\\u200D]]!\"#$%\\\\x26'\\\\(\\\\)*+,\\\\/:;<=>?@\\\\[\\\\\\\\\\\\]^\\`\\\\{\\\\|\\\\}]`,`v`)",
  "RegExp(`(?:(?![\\\\u200C\\\\u200D])[\\\\p{Z}\\\\p{C}]|[!\"#$%\\\\x26'\\\\(\\\\)*+,\\\\/:;<=>?@\\\\[\\\\\\\\\\\\]^\\`\\\\{\\\\|\\\\}])`,`u`)",
);
degistir('unicode:new RegExp(dM,`gv`)', 'unicode:new RegExp(dM,`gu`)');
// b) Harf işaretleri (aksanlar): küme farkı içermiyor, "u" yeterli.
degistir("`\\\\p{Script=${e}}`).join(``)}])\\\\p{M}+|(\\\\p{Script=Cyrillic})(\\\\p{M}+)`,`gv`)",
  "`\\\\p{Script=${e}}`).join(``)}])\\\\p{M}+|(\\\\p{Script=Cyrillic})(\\\\p{M}+)`,`gu`)");
// c) Kısa çizgi (breve, U+0306) hariç tüm harf işaretleri.
degistir('RegExp(`[\\\\p{M}--[\\\\u0306]]`,`gv`)', 'RegExp(`(?!\\\\u0306)\\\\p{M}`,`gu`)');
if (/,`[a-z]*v[a-z]*`\)/.test(kod.replace(/,`(keyvalue|value|move|remove|previous|svg)`\)/g, ''))) {
  throw new Error('Dosyada hâlâ "v" bayraklı bir RegExp var, script güncellenmeli.');
}

// 2. Bileşen CSS'leri: Svelte bunları {hash:`svelte-x`,code:`...`} (bazen code:"...") olarak taşır.
let cssSayisi = 0;
const cssDuzlestir = (metinKod) => {
  const sonuc = metinKod.replace(
    /\{hash:`(svelte-[a-z0-9]+)`,code:(`(?:[^`\\]|\\.)*`|"(?:[^"\\]|\\.)*")\}/g,
    (tum, hash, metin) => {
      if (metin.includes('${')) return tum;
      const css = new Function(`return ${metin};`)()
        // Popover polyfill'i açık popover'ları bu sınıfla işaretler.
        .replaceAll(':popover-open', '.\\:popover-open');
      const { code } = cssTransform({ filename: `${hash}.css`, code: Buffer.from(css), targets: cssHedef, minify: true });
      cssSayisi++;
      return `{hash:\`${hash}\`,code:${JSON.stringify(code.toString())}}`;
    },
  );
  if (/\{hash:`svelte-[a-z0-9]+`,code:[^`"]/.test(sonuc)) throw new Error('Tanınmayan CSS bloğu biçimi.');
  return sonuc;
};
kod = cssDuzlestir(kod);

// Panelin gerektiğinde yüklediği parçalar (chunks/*.js): ana dosyanın yanında aranır, aynı işlemden geçer.
const parcaKaynak = join(paket, 'dist', 'chunks');
const parcaHedef = join(kok, 'public', 'admin', 'eski', 'chunks');
rmSync(parcaHedef, { recursive: true, force: true });
for (const dosya of readdirSync(parcaKaynak, { recursive: true })) {
  if (!String(dosya).endsWith('.js')) continue;
  const kaynak = readFileSync(join(parcaKaynak, dosya), 'utf8');
  const { code } = await esbuild.transform(cssDuzlestir(kaynak), {
    format: 'esm', target: HEDEF, minify: true, legalComments: 'none', loader: 'js',
  });
  mkdirSync(dirname(join(parcaHedef, dosya)), { recursive: true });
  writeFileSync(join(parcaHedef, dosya), code);
}

// 3 + 4. Yamalar, polyfill'ler ve Chrome 109'a çeviri.
const giris = `
import 'core-js/actual';
import '@oddbird/popover-polyfill';
import './sveltia-cms.yamali.js';
`;
const geciciKlasor = join(kok, 'node_modules', '.admin-eski');
mkdirSync(geciciKlasor, { recursive: true });
writeFileSync(join(geciciKlasor, 'sveltia-cms.yamali.js'), kod);
writeFileSync(join(geciciKlasor, 'giris.js'), giris);

const cikti = join(kok, 'public', 'admin', 'eski', 'sveltia-cms.js');
await esbuild.build({
  entryPoints: [join(geciciKlasor, 'giris.js')],
  outfile: cikti,
  bundle: true,
  format: 'iife',
  target: HEDEF,
  minify: true,
  legalComments: 'none',
  nodePaths: [join(kok, 'node_modules')],
  banner: { js: `/* Sveltia CMS ${surum}, eski tarayıcı sürümü. scripts/admin-eski-tarayici.mjs ile üretildi, elle düzenlemeyin. */` },
  logLevel: 'warning',
});

console.log(`Tamam: ${cikti} (Sveltia CMS ${surum}, ${cssSayisi} CSS bloğu düzleştirildi)`);
