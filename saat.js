/* Borsa açılışları. Saat borsanın kendi şehrinin saatinden bulunur: yaz saati orada değişince Türkiye'deki karşılığı kendiliğinden kayar. Saatler UTC saniye. */
globalThis.Borsa = (() => {
  const YER = [['Tokyo', 'Asia/Tokyo', 9, 0], ['Londra', 'Europe/London', 8, 0], ['New York', 'America/New_York', 9, 30]].map(([ad, dilim, s, d]) => ({ ad, dk: s * 60 + d,
    bicim: new Intl.DateTimeFormat('en-US', { timeZone: dilim, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }) }));
  const kayma = (y, u) => { const p = Object.fromEntries(y.bicim.formatToParts(new Date(u * 1000)).map(q => [q.type, +q.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / 1000 - u; };
  const gunler = new Map();                                                             // gün (1970'ten beri) -> o günün açılışları
  function gun(g) {
    let L = gunler.get(g); if (L) return L; const h = new Date(g * 864e5).getUTCDay(); L = [];
    if (h > 0 && h < 6) for (const y of YER) { const yerel = g * 86400 + y.dk * 60; let u = yerel - kayma(y, yerel); u = yerel - kayma(y, u); L.push({ t: u, ad: y.ad }); }
    if (gunler.size > 800) gunler.clear(); gunler.set(g, L); return L;
  }
  /* a ile b arasındaki açılışlar, sırayla; aralık çok genişse boş döner */
  function arasi(a, b) { const L = [], g1 = Math.floor(a / 86400) - 1, g2 = Math.floor(b / 86400) + 1; if (!(g2 - g1 < 60)) return L; for (let g = g1; g <= g2; g++) for (const q of gun(g)) if (q.t >= a && q.t <= b) L.push(q); return L.sort((x, y) => x.t - y.t); }
  return { arasi };
})();
