// Admin panelinde yazılan markdown metinleri için küçük, bağımlılıksız dönüştürücü.
// Desteklenenler: paragraf, ## / ### başlık, "- " madde ve "1. " numaralı liste,
// **kalın**, *italik*, [link metni](https://...). HTML etiketleri metin olarak gösterilir.

const kacis = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const guvenliLink = (url: string) => /^(https?:\/\/|mailto:|tel:|\/)/i.test(url);

function satirIci(metin: string): string {
  return kacis(metin)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (tum, yazi: string, url: string) => {
      if (!guvenliLink(url)) return tum;
      const dis = /^https?:\/\//i.test(url) ? ' target="_blank" rel="noopener"' : '';
      return `<a href="${url}"${dis}>${yazi}</a>`;
    })
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>');
}

export function markdownToHtml(md: string | null | undefined): string {
  if (!md) return '';
  const satirlar = md.replace(/\r\n?/g, '\n').split('\n');
  const cikti: string[] = [];
  let paragraf: string[] = [];
  let liste: { tur: 'ul' | 'ol'; maddeler: string[] } | null = null;

  const paragrafiBitir = () => {
    if (paragraf.length) cikti.push(`<p>${paragraf.map(satirIci).join('<br />')}</p>`);
    paragraf = [];
  };
  const listeyiBitir = () => {
    if (liste) cikti.push(`<${liste.tur}>${liste.maddeler.map((m) => `<li>${satirIci(m)}</li>`).join('')}</${liste.tur}>`);
    liste = null;
  };

  for (const ham of satirlar) {
    const satir = ham.trim();
    let m: RegExpMatchArray | null;
    if (!satir) {
      paragrafiBitir();
      listeyiBitir();
    } else if ((m = satir.match(/^(#{2,4})\s+(.*)$/))) {
      paragrafiBitir();
      listeyiBitir();
      cikti.push(`<h${m[1].length}>${satirIci(m[2])}</h${m[1].length}>`);
    } else if ((m = satir.match(/^[-*+]\s+(.*)$/)) || (m = satir.match(/^\d+[.)]\s+(.*)$/))) {
      paragrafiBitir();
      const tur = /^\d/.test(satir) ? 'ol' : 'ul';
      if (liste?.tur !== tur) {
        listeyiBitir();
        liste = { tur, maddeler: [] };
      }
      liste!.maddeler.push(m[1]);
    } else {
      listeyiBitir();
      paragraf.push(satir);
    }
  }
  paragrafiBitir();
  listeyiBitir();
  return cikti.join('\n');
}
