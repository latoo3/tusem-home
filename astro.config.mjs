import { defineConfig, fontProviders } from 'astro/config';

export default defineConfig({
  site: 'https://www.tusemhome.com',
  // Adresler sonda / olmadan: /urunler (eski siteyle ve sitedeki linklerle aynı).
  // 'file' biçimi urunler.html üretir; Cloudflare bunu /urunler adresinde doğrudan sunar,
  // /urunler/ isteğini /urunler'e yönlendirir (wrangler.jsonc > html_handling).
  trailingSlash: 'never',
  build: { format: 'file' },
  // Yazı tipleri derlemede Fontsource'tan indirilip sitenin kendi sunucusundan verilir
  // (ziyaretçi Google Fonts'a bağlanmaz). Sadece latin + latin-ext (Türkçe harfler için).
  // Kullanım: Base.astro'da <Font cssVariable="..." />, global.css'te var(--font-dm-sans).
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: 'DM Sans',
      cssVariable: '--font-dm-sans',
      weights: ['400 700'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      display: 'swap',
      fallbacks: ['system-ui', 'sans-serif'],
    },
    {
      provider: fontProviders.fontsource(),
      name: 'Fraunces',
      cssVariable: '--font-fraunces',
      weights: [500, 600],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      display: 'swap',
      fallbacks: ['Georgia', 'serif'],
    },
  ],
});
