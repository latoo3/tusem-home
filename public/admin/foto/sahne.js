// Gemini ile dekor ortamında ürün fotoğrafı üretmek için hazır promptlar.
// Yeni kategori veya sahne eklemek için aşağıdaki listeye satır eklemeniz yeterli.
// "sahne" metni promptun ortasına yerleşir; kurallar (ürünü değiştirme vb.) her prompta otomatik eklenir.

/** Her prompta eklenen ortak kurallar. {urun} yerine ürün adı gelir. */
export function promptYap(sahne, urunAdi) {
  const urun = urunAdi && urunAdi.trim() ? `ürünü (${urunAdi.trim()})` : 'ürünü';
  return [
    `Ekteki fotoğraftaki ${urun} hiç değiştirmeden kullan: şekli, rengi, deseni, dokusu, oranları ve üzerindeki yazılar aynen kalsın. Ürünü yeniden çizme, parça ekleme veya çıkarma.`,
    `Ürünü şu ortama yerleştir: ${sahne}`,
    'Ürün kadrajın ortasında, net ve gerçekçi boyutta olsun; zemine doğal şekilde otursun ve gölgesi ortamın ışığıyla uyumlu olsun. Arka plan hafif bulanık (sığ alan derinliği), ürün ön planda.',
    'Doğal ve yumuşak ışık, sıcak ve davetkâr renkler, profesyonel katalog/dergi fotoğrafı kalitesi.',
    'Kare (1:1) fotoğraf. Görsele yazı, logo, fiyat veya filigran ekleme.',
  ].join('\n\n');
}

/** Tüm kategorilerde işe yarayan sahneler. */
export const GENEL = [
  {
    baslik: 'Elde tutulurken (boyut anlaşılsın)',
    sahne: 'Sade açık renk bir arka plan önünde, bir yetişkinin elleri ürünü doğal şekilde tutuyor. Sadece eller ve bilekler görünsün, yüz görünmesin. Amaç ürünün gerçek boyutunun anlaşılması.',
  },
  {
    baslik: 'Mağaza rafında',
    sahne: 'Aydınlık, düzenli bir hediyelik eşya mağazasının ahşap rafında, yanında birkaç benzer ürün bulanık şekilde görünüyor.',
  },
  {
    baslik: 'Sade renkli stüdyo fonu',
    sahne: 'Açık bej ve krem tonlarında, duvarla zeminin yumuşak birleştiği sade bir stüdyo fonu. Ürünün yanında küçük bir kurutulmuş çiçek dalı ve keten kumaş parçası.',
  },
];

/** Kategoriye özel sahneler. slug, sitedeki kategori adresiyle aynı. */
export const KATEGORILER = [
  {
    slug: 'hasir-seagres-sepetler', ad: 'Hasır (seagrass) sepetler', sahneler: [
      { baslik: 'Salonda, battaniyeli', sahne: 'Aydınlık, İskandinav tarzı bir salonda koltuğun yanında ahşap zeminde. Sepetin içinde katlanmış örgü battaniye, arkada pencereden gün ışığı ve büyük yeşil bir bitki.' },
      { baslik: 'Saksı kabı olarak', sahne: 'Pencere önünde, sepetin içinde yeşil bir salon bitkisi (monstera veya kauçuk). Beyaz duvar, sabah güneşi.' },
      { baslik: 'Çocuk odasında', sahne: 'Pastel renkli bir çocuk odasında, sepetin içinde peluş oyuncaklar ve kitaplar. Yumuşak halı zemin.' },
    ],
  },
  {
    slug: 'hasir-su-sumbulu-sepetler', ad: 'Hasır (su sümbülü) sepet ve tepsiler', sahneler: [
      { baslik: 'Kahvaltı sofrası', sahne: 'Keten örtülü ahşap bir kahvaltı masasında. Tepsi/sepetin üzerinde iki fincan kahve, küçük kaselerde zeytin ve reçel, yanında taze ekmek.' },
      { baslik: 'Sehpa dekoru', sahne: 'Salonda ahşap bir orta sehpanın üzerinde, içinde birkaç mum, küçük bir vazo ve iki kitap. Arkada bulanık bej koltuk.' },
      { baslik: 'Banyo tezgâhında', sahne: 'Açık renk mermer bir banyo tezgâhında, içinde rulo yapılmış beyaz havlular ve cam sabun şişeleri.' },
    ],
  },
  {
    slug: 'rattan-sepetler', ad: 'Rattan / ekmek sepetleri', sahneler: [
      { baslik: 'Ekmekle dolu, kahvaltıda', sahne: 'Kahvaltı masasında, sepetin içinde dilimlenmiş köy ekmeği ve simit. Yanında çay bardakları, beyaz peynir ve domates.' },
      { baslik: 'Restoran masası', sahne: 'Şık bir restoran masasında, beyaz örtü üzerinde, içinde sıcak ekmekler. Arka planda bulanık, sıcak ışıklı restoran ortamı.' },
    ],
  },
  {
    slug: 'bambu-modelleri', ad: 'Bambu kutu ve organizerler', sahneler: [
      { baslik: 'Mutfak tezgâhı', sahne: 'Aydınlık, beyaz bir mutfak tezgâhında. İçinde çay poşetleri, baharat paketleri veya çatal bıçak düzenli şekilde duruyor; yanında küçük bir bitki ve cam kavanozlar.' },
      { baslik: 'Çalışma masası', sahne: 'Düzenli bir çalışma masasında, içinde kalemler, not kâğıtları ve ataçlar. Yanında bir dizüstü bilgisayarın köşesi ve bir fincan kahve.' },
      { baslik: 'Makyaj masası', sahne: 'Açık renk bir makyaj masasında, içinde rujlar, fırçalar ve küçük kozmetik şişeleri. Arkada yuvarlak ayna.' },
    ],
  },
  {
    slug: 'cam-kureler', ad: 'Cam (kar) küreler', sahneler: [
      { baslik: 'Yılbaşı şömine rafı', sahne: 'Ahşap bir şömine rafında, yanında yılbaşı süsleri, çam dalları ve küçük sarı ışıklar. Sıcak akşam ışığı.' },
      { baslik: 'Hediye paketleri arasında', sahne: 'Beyaz bir masa üzerinde kurdeleli hediye kutularının arasında, yanında kırmızı kurdele ve kurutulmuş portakal dilimleri.' },
      { baslik: 'Kitaplık rafında', sahne: 'Kitaplık rafında kitapların yanında, küçük bir saksı bitkisi ile birlikte. Yumuşak gün ışığı.' },
    ],
  },
  {
    slug: 'cam-sekerlik', ad: 'Cam şekerlikler', sahneler: [
      { baslik: 'Bayram sehpası', sahne: 'Salonda misafir sehpasında, şekerliğin içinde renkli şekerler ve lokum. Yanında ince belli çay bardakları ve dantel örtü.' },
      { baslik: 'Mutfak tezgâhı', sahne: 'Aydınlık bir mutfak tezgâhında, içinde kurabiyeler. Arkada bulanık beyaz dolaplar.' },
    ],
  },
  {
    slug: 'kutu-modelleri', ad: 'Karton kutular', sahneler: [
      { baslik: 'Giyinme odası rafı', sahne: 'Düzenli bir giyinme odasında açık renk raf üzerinde, kutular üst üste duruyor. Yanında katlanmış kazaklar ve bir şapka.' },
      { baslik: 'Hediye hazırlığı', sahne: 'Ahşap bir masada hediye hazırlığı: kutunun yanında kurdeleler, kraft kâğıt, makas ve kurutulmuş çiçekler. Kutulardan birinin kapağı hafif açık.' },
    ],
  },
  {
    slug: 'metal-vazo-modelleri', ad: 'Metal vazolar ve kaseler', sahneler: [
      { baslik: 'Salon konsolu', sahne: 'Salonda modern bir konsolun üzerinde, içinde kurutulmuş pampas otları veya beyaz güller. Arkada büyük bir ayna ve bej duvar.' },
      { baslik: 'Yemek masası ortası', sahne: 'Uzun bir yemek masasının ortasında, içinde meyveler (portakal, nar, üzüm). Yanında mumlar, akşam yemeği öncesi şık bir sofra.' },
      { baslik: 'Otel lobisi', sahne: 'Lüks bir otel lobisinde mermer bir masa üzerinde, içinde taze çiçek aranjmanı.' },
    ],
  },
  {
    slug: 'mummodelleri', ad: 'Mumlar', sahneler: [
      { baslik: 'Banyo, spa havası', sahne: 'Banyo küvetinin kenarında, mumlar yanıyor. Yanında rulo beyaz havlu, okaliptüs dalı ve deniz tuzu. Loş, sıcak ışık.' },
      { baslik: 'Akşam yemeği masası', sahne: 'Akşam yemeği masasında, mumlar yanıyor. Arkada bulanık şarap kadehleri ve tabaklar, sıcak ve loş ışık.' },
      { baslik: 'Raf dekoru', sahne: 'Açık renk bir duvar rafında, kitaplar ve küçük bir saksı bitkisiyle birlikte. Mumlar yanmıyor, gündüz ışığı.' },
    ],
  },
  {
    slug: 'led-isik-modelleri', ad: 'LED ışıklar', sahneler: [
      { baslik: 'Yatak odası duvarı', sahne: 'Akşam, yatak odasında yatağın başındaki duvara asılı, ışıklar yanıyor. Beyaz nevresim, sıcak ve romantik ışık.' },
      { baslik: 'Cam kavanozda', sahne: 'Ahşap bir masada büyük bir cam kavanozun içinde, ışıklar yanıyor. Loş ortam, arkada bulanık ışık noktaları (bokeh).' },
      { baslik: 'Balkon / teras', sahne: 'Akşam bir balkon korkuluğuna sarılı, ışıklar yanıyor. Yanında bitkiler ve iki sandalye.' },
    ],
  },
  {
    slug: 'lamba-modelleri', ad: 'Lambalar', sahneler: [
      { baslik: 'Kafe masası', sahne: 'Akşam, şık bir kafenin ahşap masasında, lamba yanıyor. Yanında iki fincan kahve, arkada bulanık sıcak ışıklar.' },
      { baslik: 'Komodin üstü', sahne: 'Yatak odasında komodinin üzerinde, lamba yanıyor. Yanında bir kitap ve gözlük, loş akşam ışığı.' },
    ],
  },
  {
    slug: 'fener-modelleri', ad: 'Fenerler', sahneler: [
      { baslik: 'Bahçe terası', sahne: 'Akşam bir bahçe terasında ahşap zeminde, fenerin içinde mum yanıyor. Yanında yeşil bitkiler ve örgü minder.' },
      { baslik: 'Kış dekoru', sahne: 'Salonda, fenerin yanında örgü battaniye, kozalaklar ve çam dalları. İçinde mum yanıyor, sıcak ışık.' },
    ],
  },
  {
    slug: 'yapay-ciceksebze-meyve-modelleri', ad: 'Yapay çiçekler', sahneler: [
      { baslik: 'Vazoda, pencere önü', sahne: 'Salonda pencere önünde, beyaz seramik bir vazonun içinde. Gün ışığı, arkada bulanık tül perde.' },
      { baslik: 'Organizasyon masası', sahne: 'Düğün/nişan organizasyonunda beyaz örtülü uzun bir masa üzerinde, çiçekler masa süslemesi olarak. Yanında mumlar ve kadehler.' },
      { baslik: 'Kafe masası', sahne: 'Şık bir kafede küçük mermer masanın üzerinde, yanında bir fincan kahve. Sıcak gün ışığı.' },
    ],
  },
  {
    slug: 'diger-urunler', ad: 'Diğer ürünler', sahneler: [
      { baslik: 'Salon sehpası', sahne: 'Açık renk bir salonda ahşap sehpanın üzerinde, yanında birkaç kitap ve küçük bir bitki.' },
      { baslik: 'Hediye olarak', sahne: 'Açılmış bir hediye kutusunun içinde, kraft kâğıt ve kurdeleler arasında. Ahşap masa, yumuşak ışık.' },
    ],
  },
];
