import type { APIRoute } from 'astro';
import { kategoriler, urunSayfasi } from '../lib/catalog';

export const GET: APIRoute = ({ site }) => {
  const yollar = [
    '', 'urunler', 'yenieklenenler', 'hakkimizda', 'tusemhomeiletisim', 'gizlilik-kvkk',
    ...kategoriler.map((k) => k.slug),
    ...kategoriler.flatMap((k) => k.urunler.map(urunSayfasi).filter(Boolean) as string[]),
  ];
  // Sitenin her yayını yeni bir derleme olduğundan derleme tarihi yeterli.
  const lastmod = new Date().toISOString().slice(0, 10);
  // Adresler canonical ile aynı biçimde, sonda / olmadan (/urunler).
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${yollar.map((y) => `  <url><loc>${new URL('/' + y, site).href}</loc><lastmod>${lastmod}</lastmod></url>`).join('\n')}
</urlset>`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
};
