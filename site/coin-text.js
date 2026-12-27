// Words around our own coin. The section stays hidden until config.js has an address.
const K = ['title', 'risk', 'only', 'cap', 'price', 'vol', 'trades', 'liq', 'day', 'copyA', 'buy', 'wait'];
const C = {
  id: ['Ya, aku juga meluncurkan satu.', 'Koin ini bisa jadi nol, sama seperti yang lain.', 'Hanya alamat ini yang milikku.', 'Kapitalisasi pasar', 'Harga', 'Volume 24 jam', 'Beli dan jual 24 jam', 'Likuiditas', '24 jam terakhir', 'Salin alamat', 'Beli di pump.fun', 'Belum ada transaksi.'],
  de: ['Ja, ich habe auch einen gestartet.', 'Er kann auf null fallen wie alle anderen.', 'Nur diese Adresse ist meine.', 'Marktkapitalisierung', 'Preis', 'Volumen 24 Std.', 'Käufe und Verkäufe 24 Std.', 'Liquidität', 'Letzte 24 Stunden', 'Adresse kopieren', 'Auf pump.fun kaufen', 'Noch keine Trades.'],
  en: ['Yes, I launched one too.', 'It can go to zero like the rest of them.', 'This is the only address that’s mine.', 'Market cap', 'Price', '24h volume', '24h buys and sells', 'Liquidity', 'Last 24 hours', 'Copy address', 'Buy on pump.fun', 'No trades yet.'],
  es: ['Sí, yo también lancé una.', 'Puede irse a cero como todas las demás.', 'Esta es la única dirección que es mía.', 'Capitalización', 'Precio', 'Volumen 24 h', 'Compras y ventas 24 h', 'Liquidez', 'Últimas 24 horas', 'Copiar dirección', 'Comprar en pump.fun', 'Todavía no hay operaciones.'],
  fr: ['Oui, moi aussi j’en ai lancé un.', 'Il peut tomber à zéro comme tous les autres.', 'Cette adresse est la seule qui soit à moi.', 'Capitalisation', 'Prix', 'Volume 24 h', 'Achats et ventes 24 h', 'Liquidité', 'Dernières 24 heures', 'Copier l’adresse', 'Acheter sur pump.fun', 'Aucun échange pour l’instant.'],
  it: ['Sì, ne ho lanciata una anch’io.', 'Può andare a zero come tutte le altre.', 'Questo è l’unico indirizzo mio.', 'Capitalizzazione', 'Prezzo', 'Volume 24 ore', 'Acquisti e vendite 24 ore', 'Liquidità', 'Ultime 24 ore', 'Copia indirizzo', 'Compra su pump.fun', 'Ancora nessuno scambio.'],
  pt: ['Sim, eu também lancei uma.', 'Ela pode ir a zero como todas as outras.', 'Este é o único endereço que é meu.', 'Valor de mercado', 'Preço', 'Volume 24 h', 'Compras e vendas 24 h', 'Liquidez', 'Últimas 24 horas', 'Copiar endereço', 'Comprar no pump.fun', 'Ainda não há negociações.'],
  vi: ['Ừ, tôi cũng ra mắt một đồng.', 'Nó có thể về 0 như mọi đồng khác.', 'Chỉ địa chỉ này là của tôi.', 'Vốn hóa', 'Giá', 'Khối lượng 24 giờ', 'Lượt mua và bán 24 giờ', 'Thanh khoản', '24 giờ qua', 'Sao chép địa chỉ', 'Mua trên pump.fun', 'Chưa có giao dịch.'],
  tr: ['Evet, ben de bir tane açtım.', 'Diğerleri gibi bu da sıfıra inebilir.', 'Bana ait olan tek adres bu.', 'Piyasa değeri', 'Fiyat', '24 saatlik hacim', '24 saatte alım ve satım', 'Likidite', 'Son 24 saat', 'Adresi kopyala', 'Pump.fun’da al', 'Henüz işlem yok.'],
  ru: ['Да, я тоже запустил монету.', 'Она может упасть до нуля, как и все остальные.', 'Только этот адрес мой.', 'Капитализация', 'Цена', 'Объём за 24 ч', 'Покупки и продажи за 24 ч', 'Ликвидность', 'Последние 24 часа', 'Скопировать адрес', 'Купить на pump.fun', 'Сделок пока нет.'],
  ar: ['نعم، أنا أيضًا أطلقت واحدة.', 'قد تهبط إلى الصفر مثل غيرها.', 'هذا هو العنوان الوحيد الذي يخصّني.', 'القيمة السوقية', 'السعر', 'حجم التداول 24 ساعة', 'الشراء والبيع 24 ساعة', 'السيولة', 'آخر 24 ساعة', 'نسخ العنوان', 'اشترِ على pump.fun', 'لا توجد صفقات بعد.'],
  zh: ['是的，我也发了一个。', '它和其他币一样，可能归零。', '只有这个地址是我的。', '市值', '价格', '24 小时成交额', '24 小时买入和卖出', '流动性', '过去 24 小时', '复制地址', '在 pump.fun 购买', '还没有交易。'],
  ja: ['そう、俺も一つ作った。', '他のコインと同じで、ゼロになることもある。', '俺のアドレスはこれだけだ。', '時価総額', '価格', '24時間の出来高', '24時間の買いと売り', '流動性', '過去24時間', 'アドレスをコピー', 'pump.funで買う', 'まだ取引はない。'],
  ko: ['그래, 나도 하나 만들었다.', '다른 코인들처럼 0이 될 수도 있다.', '내 주소는 이것 하나뿐이다.', '시가총액', '가격', '24시간 거래량', '24시간 매수와 매도', '유동성', '최근 24시간', '주소 복사', 'pump.fun에서 매수', '아직 거래가 없다.'],
};
export const COIN_LANGS = Object.keys(C);
export const coinWords = (lang) => Object.fromEntries(K.map((k, i) => [k, C[lang][i]]));
