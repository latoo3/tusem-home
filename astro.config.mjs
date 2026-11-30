import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://www.tusemhome.com',
  // Adresler sonda / olmadan: /urunler (eski siteyle ve sitedeki linklerle aynı).
  // 'file' biçimi urunler.html üretir; Cloudflare bunu /urunler adresinde doğrudan sunar,
  // /urunler/ isteğini /urunler'e yönlendirir (wrangler.jsonc > html_handling).
  trailingSlash: 'never',
  build: { format: 'file' },
});
