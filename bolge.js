/* 15, 5 ve 1 dk fresh arz talep bölgeleri: imbalance bırakan bütün tabanlar (RBR, DBD, RBD, DBR; FTR, FO, ITZ de bunların içinde).
   Kırılım aranmaz, imbalance'a alt sınır yok (kullanıcı kendisi eler, siler).
   Taban: boşluğu başlatan mum, iğneleriyle; art arda gelen boşluklarda ilki.
   FTR: boşluk - bekleme mumu - boşluk. Süren hareketin ortasındaki bekleme mumu da ayrı kutudur.
   Başvuru: hoca-cizim/deneme/site_bolge2.py. Yalnız kapanan mumla hesaplanır; geri sarmada ileriyi görmez. */
(function (kok) {
  const KAL = 6;
  /* B = {t,o,h,l,c}, n: kapanan mum sayısı, A: Motor.atr(B). Dönen: bölgeler
     { y: +1 talep / -1 arz, i: kutunun mumu, a, u, dg: belli olduğu mum, deg: ilk değdiği mum ya da -1, bit: bittiği mum ya da n, son, ftr } */
  function coz(B, n, A) {
    const { o, h, l, c } = B, Z = [], boy = q => h[q] - l[q];
    const gap = (q, y) => q < 2 ? -1 : y > 0 ? l[q] - h[q - 2] : l[q - 2] - h[q];
    const bekleme = (i, y) => (c[i] - o[i]) * y < 0 || Math.abs(c[i] - o[i]) <= .3 * boy(i) || (boy(i) <= .5 * boy(i - 1) && boy(i) <= .5 * boy(i + 1));      // ters renk, küçük gövde ya da iki yanının yarısından kısa
    for (let d = 2; d < n; d++) for (const y of [1, -1]) {
      if (gap(d, y) <= 0) continue; const i = d - 2, ftr = gap(d - 1, y) > 0;
      if (ftr && !(gap(i, y) > 0 && bekleme(i, y))) continue;
      Z.push({ y, i, dg: d, a: l[i], u: h[i], deg: -1, bit: n, son: null, ftr });
    }
    for (const z of Z) {
      const { y } = z;
      for (let k = z.dg + 1; k < n; k++) if (l[k] <= z.u && h[k] >= z.a) { z.deg = k; break; }
      /* ömür: değmedikçe taze. Değince KAL mum daha durur (alt dilimde dönüş aranacak süre); uzak kenarın dışında kapanırsa ya da 2 ATR uzaklaşırsa hemen biter */
      if (z.deg >= 0) for (let k = z.deg; k < n; k++) {
        if (y > 0 ? c[k] < z.a : c[k] > z.u) { z.bit = k; z.son = 'kirildi'; break; }
        if (k - z.deg >= KAL || (y > 0 ? c[k] - z.u : z.a - c[k]) >= 2 * A[k - 1]) { z.bit = k; z.son = 'kullanildi'; break; }
      }
    }
    return Z;
  }
  /* ekrandakiler: fiyatın değdiği kutular + her yönde en yakın kac taze kutu. Silinenler R'den önceden çıkarılır, yerine sıradaki gelir */
  function sec(R, n, kac = 3) {
    const L = R.filter(z => z.bit >= n), T = y => L.filter(z => z.deg < 0 && z.y === y).sort((p, q) => y > 0 ? q.u - p.u : p.a - q.a).slice(0, kac);
    return [...L.filter(z => z.deg >= 0), ...T(1), ...T(-1)];
  }
  const D = { coz, sec };
  if (typeof module !== 'undefined') module.exports = D; else kok.Bolge = D;
})(typeof self !== 'undefined' ? self : this);
