/* Altın grafiği: Lightweight Charts (TradingView, Apache-2.0) + kendi çizim araçlarımız + Hoca Mum.
   Mum saatleri veride MT5 sunucu saati; ekranda Türkiye saati (+1 saat) yazılır. */
{
  const $ = i => document.getElementById(i), M = Motor;
  const TR = 3600, DK = { 1: 60, 5: 300, 15: 900 }, TFS = [1, 5, 15];
  const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  let YIL = 0;                                                  // son mumun yılı: daha eski yıllar tarihte yazılır
  const iki = n => String(n).padStart(2, '0'), f2 = p => p.toFixed(2);
  const saat = t => { const d = new Date(t * 1000); return iki(d.getUTCHours()) + ':' + iki(d.getUTCMinutes()); };
  const gun = t => { const d = new Date(t * 1000); return d.getUTCDate() + ' ' + AY[d.getUTCMonth()] + (d.getUTCFullYear() < YIL ? ' ’' + iki(d.getUTCFullYear() % 100) : ''); };
  const tam = t => gun(t + TR) + ' ' + saat(t + TR);

  /* ---------- saklama: önce cihazda, sayfa claude.ai'deyse çizimler ortak yerde ---------- */
  const oku = (k, y) => { try { return JSON.parse(localStorage.getItem('grafik.' + k)) ?? y; } catch { return y; } };
  const yaz = (k, v) => { try { localStorage.setItem('grafik.' + k, JSON.stringify(v)); } catch { /* yer yoksa bu oturumda kalır */ } };
  let D = oku('cizim', []), ayar = { mum: true, disi: true, fvg: true, swing: false, sfib: false, son: false, borsa: true, haber: true, renk: 'bw', ...oku('ayar', {}) }; ayar.bol = { 15: true, 5: true, 1: true, ...ayar.bol };
  let db = null, esit = new Set(oku('esit', [])); const bekleyen = new Map();

  /* ---------- durum ---------- */
  const S = {}, H = {};
  let tf = oku('tf', 5), T = null, n = 0, kis = null;        // T: geri sarma anı (sunucu saati), n: kapanan mum, kis: oluşan mum
  const IKI = { trend: 1, olcu: 1, dkutu: 1 }, CIZGI = { qml: 1, fl: 1 }, POZ = { long: 1, short: -1 };   // iki noktalılar; long/short
  let I = new Map();                                                  // parasız işlemlerin o andaki hâli
  let oto = [], otoB = {};                                          // sitenin kendi çizdiği 15/5/1 dk bölgeleri; çizim listesine (D) girmez. Silinenleri D'de 'sil' kaydında durur, onlar eşitlenir
  let K = [], Y = [], bos = null, bosN = [], sw = null, hrk = null, arac = null, aday = null, secili = null, gecmis = [], ileri = [], shf = false, sonN = null, pano = null, oynuyor = null, hiz = 1;
  let chart, seri, ts, ps, yenile = () => {}, gorunen = 0, CAN = null;               // CAN: canlı fiyat açıksa { t, C: oluşan mumlar }

  const alt = (dizi, t) => { let a = 0, u = dizi.length; while (a < u) { const o = (a + u) >> 1; if (dizi[o] <= t) a = o + 1; else u = o; } return a; }; // t'den büyük ilk
  const grupla = (B, s) => {
    const G = { t: [], o: [], h: [], l: [], c: [] };
    B.t.forEach((t, i) => {
      const z = Math.floor(t / s) * s, j = G.t.length - 1;
      if (j >= 0 && G.t[j] === z) { G.h[j] = Math.max(G.h[j], B.h[i]); G.l[j] = Math.min(G.l[j], B.l[i]); G.c[j] = B.c[i]; }
      else { G.t.push(z); G.o.push(B.o[i]); G.h.push(B.h[i]); G.l.push(B.l[i]); G.c.push(B.c[i]); }
    });
    return G;
  };
  async function veri(ad) {
    const r = await fetch('veri/' + ad + '.csv'); if (!r.ok) throw Error(ad + ' ' + r.status);
    const B = { t: [], o: [], h: [], l: [], c: [] }, L = (await r.text()).trim().split(/\r?\n/), dk = +L[0].split(',')[1]; let t = 0, k = 0;
    if (!L[0].startsWith('f2,') || !(dk > 0)) throw Error(ad + ' biçimi');
    for (let i = 1; i < L.length; i++) {                       // satır: dakika farkı (boşsa bir mum), açılış - önceki kapanış, üst iğne, alt iğne, gövde
      const [z, a, y, d, g] = L[i].split(','), o = k + +a, c = o + +g; t += z ? +z : dk; k = c;
      B.t.push(t * 60); B.o.push(o / 100); B.h.push((Math.max(o, c) + +y) / 100); B.l.push((Math.min(o, c) - +d) / 100); B.c.push(c / 100);
    }
    return B;
  }

  /* ---------- görünüm: hangi mumlar belli ---------- */
  const kapali = x => T === null ? S[x].t.length : (() => { const k = alt(S[x].t, T - DK[x]); return k; })();
  function kismi(x, k) {                                       // geri sarmada yarım kalan büyük mum, küçüklerden kurulur
    if (T === null) return CAN?.C[x] ?? null;                  // canlıda oluşan mum
    if (k >= S[x].t.length || S[x].t[k] >= T) return null;
    const bas = S[x].t[k];
    for (const k2 of TFS) {
      if (DK[k2] >= DK[x] || S[k2].t[0] > bas) continue;
      const B = S[k2]; let j = alt(B.t, bas - 1), m = null;
      for (; j < B.t.length && B.t[j] + DK[k2] <= T; j++) m = m ? { ...m, h: Math.max(m.h, B.h[j]), l: Math.min(m.l, B.l[j]), c: B.c[j] } : { t: bas, o: B.o[j], h: B.h[j], l: B.l[j], c: B.c[j] };
      if (m) return m;
    }
    return null;
  }
  const mumu = i => i < n ? { t: S[tf].t[i], o: S[tf].o[i], h: S[tf].h[i], l: S[tf].l[i], c: S[tf].c[i] } : kis;
  const adet = () => n + (kis ? 1 : 0);
  const lc = m => ({ time: m.t + TR, open: m.o, high: m.h, low: m.l, close: m.c });
  const simdi = () => T ?? CAN?.t ?? S[5].t.at(-1) + 300;
  const goster = d => !d.gizli && DK[d.tf] >= DK[tf] && d.t < simdi();
  const say = (...a) => a.every(Number.isFinite);
  const gecerli = d => DK[d.tf] && say(d.t, d.a) && (d.k === 'sil' ? Array.isArray(d.s) : d.k === 'zil' ? say(d.u) && typeof d.h === 'string' : d.k === 'kutu' || d.k === 'fib' ? say(d.u) : IKI[d.k] ? say(d.t2, d.p2) : POZ[d.k] ? say(d.s, d.h) : d.k === 'firca' ? Array.isArray(d.p) && say(...d.p) : ['qml', 'fl', 'isin'].includes(d.k));

  function mumlar(tek) {
    const eski = n, son = Math.max(0, gorunen - 1); n = kapali(tf); kis = kismi(tf, n);
    if (tek && gorunen && n >= eski && n - eski <= 1 && adet() >= gorunen) { for (let i = son; i < adet(); i++) seri.update(lc(mumu(i))); }
    else { const a = []; for (let i = 0; i < adet(); i++) a.push(lc(mumu(i))); seri.setData(a); }
    gorunen = adet();
    const m = mumu(adet() - 1);
    fiyatYaz(m.c);
  }
  /* canlı alış fiyatı (ask): mumlar satış fiyatıyla (bid) çizilir, Satış işlemi ise alış fiyatından kapanır. Geri sararken ve borsa kapalıyken yok */
  const alis = () => T === null && bag?.durum === 'canli' && bag.piyasa !== false && bag.bid > 0 && bag.ask >= bag.bid ? bag.ask : null;
  function fiyatYaz(c) {                                                                 // üstte fiyat, saat ve canlıyken spread (alış - satış)
    const [f, z, s] = $('fiyat').children, as = alis(), fark = as === null ? null : as - bag.bid;
    f.textContent = f2(c); z.textContent = ' · ' + tam(T ?? simdi()); s.textContent = fark === null ? '' : ' · spread ' + fark.toFixed(2); $('fiyat').classList.toggle('var', !!s.textContent);
  }
  /* ---------- parasız işlem: 0.01 lot = 1 ons, fiyat 1 dolar oynarsa 1 dolar ---------- */
  function islem(d) {
    if (d.b === undefined || simdi() < d.b) return null;
    const y = POZ[d.k], x = S[1].t[0] <= d.b ? 1 : 5, B = S[x], son = Math.min(simdi(), d.c ? d.c[0] : Infinity), r = { hal: 'bekliyor' };
    for (let i = alt(B.t, d.b - 1); i < B.t.length && B.t[i] + DK[x] <= son; i++) {
      const o = B.o[i], h = B.h[i], l = B.l[i], z = B.t[i] + DK[x], stop = y > 0 ? l <= d.s : h >= d.s;
      if (r.hal === 'bekliyor') {
        const on = i ? B.c[i - 1] : o, atladi = (on - d.a) * (o - d.a) < 0;
        if (!atladi && !(l <= d.a && h >= d.a)) continue;
        r.hal = 'acik'; r.gz = B.t[i]; r.gf = atladi ? o : d.a;
        if (stop) return { ...r, hal: 'stop', cz: z, cf: d.s };           // aynı mumda stopa da değdiyse stop say
      } else if (stop) return { ...r, hal: 'stop', cz: z, cf: y > 0 ? Math.min(d.s, o) : Math.max(d.s, o) };
      else if (y > 0 ? h >= d.h : l <= d.h) return { ...r, hal: 'hedef', cz: z, cf: d.h };
    }
    if (d.c && simdi() >= d.c[0]) return r.hal === 'acik' ? { ...r, hal: 'kapandi', cz: d.c[0], cf: d.c[1] } : { hal: 'iptal', cz: d.c[0] };
    return r;
  }
  const kar = (d, r) => r.gf === undefined ? 0 : POZ[d.k] * ((r.cf ?? mumu(adet() - 1).c) - r.gf);
  const dolar = v => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2) + ' $';
  function hesap() {
    if (!chart) return new Map();
    const B = S[tf], h = H[tf] ??= M.onHesap(B), onceki = new Map(K.map(k => [k.id, k]));
    K = D.filter(d => (d.k === 'kutu' || CIZGI[d.k]) && goster(d)).map(d => ({ id: d.id, tur: d.k, alt: d.a, ust: d.u ?? d.a, ...(CIZGI[d.k] ? M.cizgi(B, h.A, n, d.t, d.a, d.k === 'qml') : M.durum(B, h.A, n, d.t, d.a, d.u)) }));
    bolgeler(); for (const z of oto) K.push({ id: z.id, tur: 'oto', oto: z.tf, alt: z.a, ust: z.u, ...M.durum(B, h.A, n, z.t, z.a, z.u) });
    I = new Map(D.filter(d => POZ[d.k]).map(d => [d.id, islem(d)]));
    Y = ayar.mum ? M.yazilar(B, h, n, K, ayar.disi) : [];
    if (ayar.fvg) {
      if (!bos || bos.tf !== tf || n < bos.n || n - bos.n > 50) { bos = { tf, n: 2, G: new M.Bosluk() }; }
      for (; bos.n < n; bos.n++) bos.G.ekle(B, bos.n, true);
      bosN = bos.G.G.map(g => ({ ...g, d: [...g.d] }));
      if (kis) { const g = new M.Bosluk(); g.G = bosN; g.ekle({ h: [kis.h], l: [kis.l] }, 0, false, n); bosN = g.G; }
    } else bosN = [];
    sonSwing(); if (secili && !varMi(secili)) sec(null); yenile(); return onceki;
  }
  /* ---------- 15, 5 ve 1 dk bölgeleri: kendi dilimlerinin kapanan mumundan; 15'lik her dilimde, 5'lik 5 ve 1 dk'da, 1'lik yalnız 1 dk'da görünür ---------- */
  const KAC = { 15: 5, 5: 5, 1: 3 };                             // her yönde en yakın kaç taze bölge
  const silinen = () => new Set(D.flatMap(d => d.k === 'sil' ? d.s : []));
  function bolgeler() {
    oto = []; const sil = silinen(), zl = new Set(D.flatMap(d => d.k === 'zil' ? d.h : []));
    for (const x of [15, 5, 1]) if (ayar.bol[x] && DK[x] >= DK[tf]) {
      const B = S[x], k = kapali(x), bas = Math.max(0, Math.floor((k - 6000) / 2000) * 2000); let im = k * 7 + bas; for (let i = bas; i < k; i++) im += (B.h[i] + 2 * B.l[i] + 3 * B.c[i] + 5 * B.o[i]) * (1 + i % 7);
      if (otoB[x]?.im !== im) {
        const P = {}, m = k - bas; for (const a of ['t', 'o', 'h', 'l', 'c']) P[a] = B[a].slice(bas, k);
        otoB[x] = { im, m, R: Bolge.coz(P, m, M.atr(P)).filter(z => z.bit >= m).map(z => ({ ...z, id: 'oto' + x + '_' + P.t[z.i] + (z.y > 0 ? 't' : 'a'), tf: x, t: P.t[z.i], td: P.t[z.deg] })) };
      }
      const el = D.filter(d => d.k === 'kutu' && d.tf === x && goster(d));      // aynı kutuyu sen çizdiysen seninki kalır
      const R = otoB[x].R.filter(z => !sil.has(z.id)), Y = Bolge.sec(R, otoB[x].m, KAC[x]); Y.push(...R.filter(z => zl.has(z.id) && !Y.includes(z)));      // zil konan bölge uzakta kalsa da görünür
      oto.push(...Y.filter(z => !el.some(d => Math.abs(d.t - z.t) <= 2 * DK[x] && Math.min(d.u, z.u) - Math.max(d.a, z.a) >= .5 * Math.min(d.u - d.a, z.u - z.a))).map(z => { const kes = temas(z, x, k); return { ...z, kes, geldi: kes !== null }; }));
    }
  }
  /* bölge fiyat değene kadar sağa uzar, değdiği mumda biter. Değen mumu ekrandaki dilimde arar, oluşan mum da sayılır: 15'lik mumun kapanması beklenmez */
  function temas(z, x, k) {
    const t0 = z.deg >= 0 ? z.td : S[x].t[k - 1] + DK[x], a = adet();
    for (let i = alt(S[tf].t, t0 - 1); i < a; i++) { const m = mumu(i); if (m.l <= z.u && m.h >= z.a) return m.t; }
    return z.deg >= 0 ? z.td : null;
  }
  const PAY = { 5: 16, 1: 32 }, sagUc = (tf, x) => Math.max(W + 4 - (PAY[tf] ?? 0), x + ara * 2);      // taze kutunun sağ ucu: 15'lik kenara kadar, 5'lik ve 1'lik biraz önce biter ki arkadaki büyük kutu hep görünsün
  const otoSag = z => z.kes === null ? sagUc(z.tf, X(yer(z.t)) - ara / 2) : X(kis && z.kes >= kis.t ? n : yer(z.kes)) + ara / 2;     // kutunun sağ kenarı
  const varMi = id => D.some(d => d.id === id && !d.gizli) || oto.some(z => z.id === id);
  const cihaz = () => { let c = oku('cihaz', null); if (!c) yaz('cihaz', c = 'sil_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)); return c; };
  function bolgeSil(id) {                                        // her cihaz yalnız kendi kaydına yazar, ekranda hepsinin toplamı sayılır: iki cihaz birbirini ezmez
    const c = cihaz(), e = D.find(d => d.id === c); sec(null);
    kaydet([...D.filter(d => d !== e && !(d.k === 'zil' && d.h === id)), { id: c, k: 'sil', tf: 15, t: 0, a: 0, gizli: 1, s: [...(e?.s ?? []), id].slice(-800) }]); haber('Bölge silindi. Üstteki okla geri alabilirsin');
  }
  /* ---------- 15 dk son swing ve içindeki son hareket: ikisi de 15 dk mumlarından, 1/5/15 dk'da aynı; yalnız kapanan mumla değişir ---------- */
  function swingBul(dk, kucuk, es) {
    const B = S[dk], k = kapali(dk), bas = Math.max(0, k - 1500), im = [dk, k, B.t[bas], B.t[k - 1], B.c[k - 1]].join();
    if (es?.im !== im) {
      const P = {}; for (const a of ['t', 'o', 'h', 'l', 'c']) P[a] = B[a].slice(bas, k);
      const buyuk = Swing.gecmis(P, k - bas).at(-1); let x = buyuk;
      if (kucuk) { x = Swing.son(P, k - bas).at(-1); if (buyuk && x && x.b < buyuk.b) x = buyuk; }   // küçük swing büyüğün içinde olmalı; ondan eskiyse ikisi tek bacaktır
      const q = x && !kucuk ? Swing.kirilan(P, x, k - bas) : null;
      es = { im, x: x && { y: x.y, t: P.t[x.b], te: P.t[x.e], bp: x.bp, ep: x.ep, kr: q && { p: q.p, t: P.t[q.i], t2: P.t[q.k] } } };
    }
    const m = kismi(dk, k), x = es.x;                          // oluşan mum yeni uç yaptıysa kenar onunla gider
    if (x) { x.uc = m ? (x.y > 0 ? Math.max(x.ep, m.h) : Math.min(x.ep, m.l)) : x.ep; x.canli = x.uc !== x.ep; }
    return es;
  }
  function sonSwing() {
    sw = ayar.swing ? swingBul(15, false, sw) : null; hrk = ayar.son ? swingBul(15, true, hrk) : null;
    if (hrk) hrk.ayni = !!sw?.x && !!hrk.x && sw.x.y === hrk.x.y && sw.x.bp === hrk.x.bp;   // ikisi aynı bacaksa tek çizim yeter
  }

  /* ---------- çizim katmanı ---------- */
  let x0 = 0, ara = 8, W = 0, Yuk = 0;
  const olc = () => { x0 = ts.logicalToCoordinate(0) ?? 0; ara = (ts.logicalToCoordinate(1) ?? x0 + 8) - x0; const p = chart.paneSize(); W = p.width; Yuk = p.height; };
  const X = i => x0 + i * ara, PY = p => seri.priceToCoordinate(p) ?? 0;
  const yer = t => { const k = alt(S[tf].t, t) - 1; return Math.max(0, Math.min(k, adet() - 1)); };
  const zaman = i => { const t = S[tf].t, n = t.length; return i < n ? t[Math.max(0, i)] : t[n - 1] + (i - n + 1) * DK[tf]; };
  const XT = t => { const a = S[tf].t, k = Math.max(0, alt(a, t) - 1); return X(k + (k < a.length - 1 ? Math.min(.99, Math.max(0, (t - a[k]) / DK[tf])) : (t - a[k]) / DK[tf])); };
  const TX = x => { const i = (x - x0) / ara, k = Math.floor(i); return Math.round(zaman(k) + (i - k) * DK[tf]); };
  const KI = t => { const a = S[tf].t, k = alt(a, t) - 1; return k < a.length - 1 ? Math.max(0, k) : a.length - 1 + Math.floor((t - a[a.length - 1]) / DK[tf]); };
  const KT = (t, b) => { const k = KI(t); return Math.round(zaman(k + b) + Math.min(DK[tf] - 1, Math.max(0, t - zaman(k)))); };      // b mum kaydır
  const RENK = { fib: '#6b4bb8', isin: '#14161a', trend: '#14161a', firca: '#e8710a', olcu: '#0b57d0' };
  const DILIM = { 15: '#00b3bf', 5: '#9124d6', 1: '#f5b800' }, DR = { kutu: 1, dkutu: 1, qml: 1, fl: 1 }, KOYU = { '#00b3bf': '#007680', '#f5b800': '#8a6400' };   // kutu, QML ve magic line rengi çizildiği dilimden: 15 turkuaz, 5 mor, 1 sarı
  const rk = d => d.rn ?? (DR[d.k] ? DILIM[d.tf] : RENK[d.k]), yr = d => KOYU[rk(d)] ?? rk(d);      // yr: yazı rengi, açık renkler beyazda okunsun diye koyusu
  const YES = '#0a7d32', KIR = '#c62828';
  function pozYer(d) {
    const r = I.get(d.id), x1 = X(yer(d.t)) - ara / 2, bit = r && r.cz && r.hal !== 'iptal' ? XT(r.cz - 1) + ara : null;
    return { x1, x2: Math.max(x1 + Math.max(130, ara * 12), bit ?? (r && r.hal !== 'iptal' ? X(adet() - 1) + ara * 4 : 0)), g: PY(d.a), s: PY(d.s), h: PY(d.h), r };
  }

  function altKatman(c) {
    olc();
    if (sw?.x) { const x = sw.x, x1 = Math.max(0, X(yer(x.t)) - ara / 2), y1 = PY(Math.max(x.bp, x.uc)), y2 = PY(Math.min(x.bp, x.uc)); if (x1 < W) { c.fillStyle = 'rgba(40,80,170,.055)'; c.fillRect(x1, y1, W - x1, y2 - y1); } }
    const son = Math.min(W, X(adet() - 1) + ara / 2 + 10), BO = [];      // FVG son mumda biter, sağdaki boş alanda yalnız kutular kalır
    for (const g of bosN) {
      const x = Math.max(0, X(g.i) - ara / 2); if (x > W) continue;
      for (const [p, q] of g.p) { const y = PY(q), b = Math.max(1, PY(p) - y); if (y > Yuk || y + b < 0 || son < x) continue; BO.push([x, y, son - x, b]); c.fillStyle = 'rgba(220,38,38,.13)'; c.fillRect(x, y, son - x, b); }
      c.fillStyle = 'rgba(48,52,60,.15)';                         // dolan kısım gri, dolduran mumda biter
      for (const [p, q, k] of g.d) { const s2 = X(k); if (s2 < 0) continue; const y = PY(q), b = Math.max(1, PY(p) - y); if (y > Yuk || y + b < 0) continue; c.fillRect(x, y, s2 - x, b); }
    }
    kutular(c, BO);
    for (const d of liste()) if (POZ[d.k]) {
      const s = pozYer(d); if (s.x2 < 0 || s.x1 > W) continue;
      c.globalAlpha = s.r?.hal === 'iptal' ? .35 : 1;
      c.fillStyle = 'rgba(10,125,50,.15)'; c.fillRect(s.x1, Math.min(s.g, s.h), s.x2 - s.x1, Math.abs(s.h - s.g));
      c.fillStyle = 'rgba(198,40,40,.15)'; c.fillRect(s.x1, Math.min(s.g, s.s), s.x2 - s.x1, Math.abs(s.s - s.g)); c.globalAlpha = 1;
    } else if (d.k === 'olcu') {
      const a = XT(d.t), b = XT(d.t2), y1 = PY(d.a), y2 = PY(d.p2), g = Math.max(34, Math.abs(b - a));
      c.fillStyle = rk(d) + '1a'; c.fillRect(Math.min(a, b === a ? a - 17 : b), Math.min(y1, y2), g, Math.abs(y2 - y1));
    }
  }
  /* bütün kutular çerçevesiz ve opak: üst üste gelince renkler karışmaz. Uzun kutu altta, kısa kutu onun önünde; aynı boydaysa büyük dilim önde. Aralarında 1 piksel beyaz boşluk kalır */
  const GUC = { '#f5b800': .48, '#9124d6': .32 }, ton = (r, a) => '#' + [1, 3, 5].map(i => Math.round(255 + (parseInt(r.slice(i, i + 2), 16) - 255) * a).toString(16).padStart(2, '0')).join('');
  function kutular(c, BO) {
    const R = [], ekle = (x1, x2, y1, y2, r, solgun, tf, koyu = 1) => { if (x2 >= 0 && x1 <= W && y2 >= 0 && y1 <= Yuk) R.push({ x1: Math.max(-2, x1), x2, y1, b: Math.max(2, y2 - y1), r, guc: Math.min(.8, (GUC[r] ?? .42) * (solgun ? .45 : koyu)), tf }); };
    for (const z of oto) ekle(X(yer(z.t)) - ara / 2, otoSag(z), PY(z.u), PY(z.a), DILIM[z.tf], z.geldi, z.tf);
    for (const d of liste()) if (d.k === 'kutu') { const s = kutuYer(d); ekle(s.x1, s.x2, s.y1, s.y2, rk(d), s.bitti, d.tf); } else if (d.k === 'dkutu') { const [x1, x2, y1, y2] = dyer(d); ekle(x1, x2, y1, y2, rk(d), false, 0, 1.45); }
    R.sort((p, q) => q.b - p.b || p.tf - q.tf);
    for (const k of R) { const g = k.x2 - k.x1; c.fillStyle = '#fff'; c.fillRect(k.x1 - 1, k.y1 - 1, g + 2, k.b + 2); c.fillStyle = ton(k.r, k.guc); c.fillRect(k.x1, k.y1, g, k.b); }
    if (!R.length || !BO.length) return;                          // kutunun içinde kalan dolmamış boşluk: rengi bozmasın diye ince kırmızı tarama
    c.save(); c.beginPath(); for (const k of R) c.rect(k.x1, k.y1, k.x2 - k.x1, k.b); c.clip(); c.strokeStyle = 'rgba(200,30,30,.3)'; c.lineWidth = 1;
    for (const [x, y, g, b] of BO) if (R.some(k => k.y1 < y + b && k.y1 + k.b > y && k.x2 > x && k.x1 < x + g)) {
      c.save(); c.beginPath(); c.rect(x, y, g, b); c.clip(); c.beginPath(); for (let i = Math.floor((x - y - b) / 12) * 12; i < x + g - y; i += 12) { c.moveTo(i + y + b, y); c.lineTo(i + y, y + b); } c.stroke(); c.restore();
    }
    c.restore();
  }
  const liste = () => { const a = D.filter(goster); return aday && aday.k !== 'geri' ? [...a, aday] : a; };
  const dyer = d => { const a = XT(d.t), b = XT(d.t2), y = PY(d.a), z = PY(d.p2); return [Math.min(a, b), Math.max(a, b), Math.min(y, z), Math.max(y, z)]; };     // elle kutu: sol, sağ, üst, alt
  function kutuYer(d) {
    const k = K.find(k => k.id === d.id), bit = k && k.bit < n ? k.bit : null;
    return { x1: X(yer(d.t)) - ara / 2, x2: bit !== null ? X(bit) + ara / 2 : sagUc(d.tf, X(yer(d.t)) - ara / 2), y1: PY(d.u), y2: PY(d.a), bitti: bit !== null, k };
  }
  function yazi(c, s, x, y, renk, font) { c.font = font; c.lineWidth = 3.5; c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,255,255,.92)'; c.strokeText(s, x, y); c.fillStyle = renk; c.fillText(s, x, y); }
  let emirler = null;                                          // Al/Sat çubuğu ve işlem çizgileri (emir.js)
  const FT = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';

  function ustKatman(c) {
    olc(); c.textBaseline = 'middle';
    const as = alis(), ya = as === null ? -1 : PY(as); if (ya > 0 && ya < Yuk) { c.strokeStyle = 'rgba(11,87,208,.75)'; c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(0, Math.round(ya) + .5); c.lineTo(W, Math.round(ya) + .5); c.stroke(); c.setLineDash([]); }
    if (sw?.x) {
      const x = sw.x, x1 = Math.max(0, X(yer(x.t)) - ara / 2), yb = PY(x.bp), yu = PY(x.uc);
      if (x1 < W) {
        c.strokeStyle = 'rgba(40,80,170,.6)'; c.lineWidth = 1; c.setLineDash([]); c.beginPath();
        for (const y of [yb, yu]) { const z = Math.round(y) + .5; c.moveTo(x1, z); c.lineTo(W, z); } c.stroke();
        sw.fz = [];
        if (ayar.sfib) {                                         // hocanın seviyeleri: uç 0, baş 1; sığmayan yazı atlanır, çizgi kalır
          for (const o of [.5, .382, .618, .236, .786, .705]) {
            const y = yu + (yb - yu) * o; if (y < 0 || y > Yuk) continue;
            c.strokeStyle = o === .5 ? 'rgba(107,75,184,.75)' : 'rgba(107,75,184,.42)'; c.lineWidth = 1; c.setLineDash(o === .5 ? [] : [4, 4]); c.beginPath(); c.moveTo(x1, Math.round(y) + .5); c.lineTo(W, Math.round(y) + .5); c.stroke();
            if (sw.fz.every(q => Math.abs(q[1] - y) >= 13)) sw.fz.push([o, y]);
          }
          c.setLineDash([]);
        }
        if (x.kr) {                                              // kırdığı yer: tepeden/dipten onu kapanışla geçen muma kadar
          const k1 = X(yer(x.kr.t)), k2 = X(Math.min(adet() - 1, yer(x.kr.t2 + 900 - DK[tf]))) + ara / 2, y = PY(x.kr.p);
          if (k2 > 0 && k1 < W && y > 0 && y < Yuk) { c.strokeStyle = '#1f6fd0'; c.lineWidth = 2; c.beginPath(); c.moveTo(k1, y); c.lineTo(k2, y); c.stroke(); }
        }
        const ic = yb >= 0 && yb <= Yuk, gor = Math.max(yb, yu) > 0 && Math.min(yb, yu) < Yuk;   // başı ekran dışındaysa yazı kenarda, fiyatıyla
        sw.yz = null; if (gor) { c.textAlign = 'right'; const ad = (x.y > 0 ? '▲' : '▼') + ' 15 dk son swing' + (ic ? '' : ', başı ' + f2(x.bp)), y = Math.min(Yuk - 12, Math.max(12, yb + (x.y > 0 ? 12 : -12))); yazi(c, ad, W - 8, y, '#2850aa', '600 11.5px ' + FT); sw.yz = [W - 8 - c.measureText(ad).width, W - 8, y]; }
        c.textAlign = 'right'; sw.fz = sw.fz.filter(q => !sw.yz || Math.abs(q[1] - sw.yz[2]) >= 14); for (const [o, y] of sw.fz) yazi(c, String(o), W - 8, y, RENK.fib, '600 11px ' + FT);
      }
    }
    if (hrk?.x && !hrk.ayni) {                                 // son küçük swing: hocanın dairesi gibi, yalnız o bacağı sarar
      const x = hrk.x, son = x.canli ? adet() - 1 : Math.min(adet() - 1, yer(x.te + 900 - DK[tf])), x1 = X(yer(x.t)) - ara * .9, x2 = Math.min(W - 2, X(son) + ara * .9), y1 = PY(Math.max(x.bp, x.uc)) - 5, y2 = PY(Math.min(x.bp, x.uc)) + 5;
      hrk.yz = hrk.kt = null;
      if (x1 < W && x2 > 0 && y2 > 0 && y1 < Yuk) {
        c.strokeStyle = 'rgba(196,84,0,.9)'; c.lineWidth = 1.4; c.setLineDash([5, 4]); c.beginPath(); c.roundRect(x1, y1, x2 - x1, y2 - y1, Math.min(10, (x2 - x1) / 2, (y2 - y1) / 2)); c.stroke(); c.setLineDash([]);
        hrk.kt = [x1, x2, y1, y2];
      }
    }
    otoCiz(c);
    for (const d of liste()) {
      const sec = d.id === secili || d === aday;
      if (d.k === 'kutu') {
        const s = kutuYer(d); if (s.x2 < 0 || s.x1 > W) continue;
        c.globalAlpha = s.bitti && !sec ? .55 : 1; if (sec) { c.strokeStyle = '#0b57d0'; c.lineWidth = 1.8; c.strokeRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1); }      // çerçeve yalnız seçiliyken
        const hal = !s.k ? '' : s.k.son === 'kullanildi' ? ' · kullanıldı' : s.k.son === 'kirildi' ? ' · kırıldı' : s.k.deg ? ' · fiyat geldi' : s.k.yon ? ' · taze' : '';
        c.textAlign = 'left'; yazi(c, d.tf + ' dk' + hal, Math.max(s.x1, 0) + 6, s.y1 - 9 < 12 ? s.y2 + 10 : s.y1 - 9, sec ? '#0b57d0' : yr(d), '600 13px ' + FT); c.globalAlpha = 1;
      } else if (d.k === 'dkutu') {
        const [x1, x2, y1, y2] = dyer(d); if (x2 < 0 || x1 > W) continue;
        if (sec) { c.strokeStyle = '#0b57d0'; c.lineWidth = 1.8; c.strokeRect(x1, y1, x2 - x1, y2 - y1); }
      } else if (d.k === 'fib') {
        const x = X(yer(d.t)) - ara / 2, b = Math.max(150, ara * 14); if (x > W || x + b < 0) continue;
        c.textAlign = 'left';
        for (const [o, s] of [[0, '0'], [.5, '0.5'], [1, '1']]) { const y = PY(d.u + (d.a - d.u) * o); c.strokeStyle = rk(d); c.lineWidth = o === .5 ? 2 : 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + b, y); c.stroke(); yazi(c, s, x + b + 5, y, rk(d), '600 13px ' + FT); }
      } else if (d.k === 'firca') {
        c.strokeStyle = rk(d); c.lineWidth = (d.kal ?? 2.6) + (sec ? 1.4 : 0); c.lineJoin = c.lineCap = 'round'; c.beginPath();
        for (let j = 0; j < d.p.length; j += 2) c[j ? 'lineTo' : 'moveTo'](XT(d.p[j]), PY(d.p[j + 1])); c.stroke(); c.lineCap = 'butt';
      } else if (d.k === 'trend') {
        c.strokeStyle = rk(d); c.lineWidth = (d.kal ?? 1.8) + (sec ? .8 : 0); c.setLineDash(d.kes ? [8, 5] : []); c.beginPath(); c.moveTo(XT(d.t), PY(d.a)); c.lineTo(XT(d.t2), PY(d.p2)); c.stroke(); c.setLineDash([]);
      } else if (d.k === 'olcu') {
        const a = XT(d.t), b = XT(d.t2), y1 = PY(d.a), y2 = PY(d.p2), so = Math.min(a, b === a ? a - 17 : b), sa = so + Math.max(34, Math.abs(b - a)), o = (so + sa) / 2, yn = Math.sign(y2 - y1) || 1; if (sa < 0 || so > W) continue;
        c.strokeStyle = rk(d); c.lineWidth = sec ? 2.2 : 1.5; c.beginPath(); c.moveTo(so, y1); c.lineTo(sa, y1); c.moveTo(so, y2); c.lineTo(sa, y2); c.moveTo(o, y1); c.lineTo(o, y2);
        if (Math.abs(y2 - y1) > 12) { c.moveTo(o - 5, y2 - yn * 7); c.lineTo(o, y2); c.lineTo(o + 5, y2 - yn * 7); } c.stroke();
        c.textAlign = 'center'; yazi(c, olcuYazi(d), Math.max(64, Math.min(W - 64, o)), y2 + yn * 13, rk(d), '600 13px ' + FT);
      } else if (POZ[d.k]) {
        const s = pozYer(d), r = s.r; if (s.x2 < 0 || s.x1 > W) continue; const F = '600 13px ' + FT, dis = y => Math.sign(y - s.g) * 10, yz = (t, y, renk) => { c.font = F; yazi(c, t, Math.max(4, Math.min(Math.max(4, s.x1) + 5, W - c.measureText(t).width - 6)), y, renk, F); };
        c.globalAlpha = r?.hal === 'iptal' ? .5 : 1;
        for (const [y, renk, kal] of [[s.h, YES, 1.5], [s.s, KIR, 1.5], [s.g, '#14161a', sec ? 2.4 : 1.8]]) { c.strokeStyle = renk; c.lineWidth = kal; c.beginPath(); c.moveTo(s.x1, y); c.lineTo(s.x2, y); c.stroke(); }
        c.textAlign = 'left'; yz('Hedef ' + dolar(Math.abs(d.h - d.a)), s.h + dis(s.h), YES); yz('Stop ' + dolar(-Math.abs(d.a - d.s)), s.s + dis(s.s), KIR);
        const hal = !r ? '' : r.hal === 'acik' ? ' · ' + dolar(kar(d, r)) : r.hal === 'bekliyor' ? ' · bekliyor' : r.hal === 'iptal' ? ' · iptal' : ' · bitti ' + dolar(kar(d, r));
        yz((d.k === 'long' ? 'Long' : 'Short') + ' 1:' + (Math.abs(d.h - d.a) / Math.abs(d.a - d.s)).toFixed(1) + hal, s.g + (Math.abs(s.h - s.g) > 24 ? dis(s.h) : dis(s.s)), '#14161a'); c.globalAlpha = 1;
      } else {
        const x = X(yer(d.t)), y = PY(d.a); if (x > W) continue;
        c.strokeStyle = rk(d); c.lineWidth = (d.kal ?? (d.k === 'isin' ? 1.5 : 2)) + (sec ? .8 : 0); c.setLineDash(d.kes ?? d.k === 'fl' ? [8, 5] : []); c.beginPath(); c.moveTo(x, y); c.lineTo(W, y); c.stroke(); c.setLineDash([]);
        c.textAlign = 'right'; if (d.k !== 'isin') yazi(c, d.tf + ' dk ' + (d.k === 'fl' ? 'magic line' : 'QML'), W - 8, y - 10, yr(d), '600 13px ' + FT);
      }
      if (d.id === secili) for (const t of tutamaklar(d)) { c.beginPath(); c.arc(t.x, t.y, 7, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2.4; c.strokeStyle = '#0b57d0'; c.stroke(); }
    }
    zilCiz(c); const dolu = mumYazilari(c); kucukYazi(c, dolu); emirler?.ciz();
    if (aday && !IKI[aday.k] && aday.k !== 'firca') { const x = X(yer(aday.t)); c.strokeStyle = 'rgba(11,87,208,.55)'; c.lineWidth = 1.2; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, Yuk); c.stroke(); c.setLineDash([]); if (aday.k === 'geri') { c.fillStyle = 'rgba(255,255,255,.72)'; c.fillRect(x + ara / 2, 0, W, Yuk); } }
  }
  /* kendi çizdiği bölgenin çerçevesi yok; dokununca mavi çerçeve ve üstte adı çıkar */
  function otoCiz(c) {
    c.setLineDash([]); const z = oto.find(z => z.id === secili); if (!z) return;
    const x = X(yer(z.t)) - ara / 2, y1 = PY(z.u), y2 = PY(z.a), sg = otoSag(z); if (x > W || sg < 0 || y2 < 0 || y1 > Yuk) return;
    c.strokeStyle = '#0b57d0'; c.lineWidth = 2; c.strokeRect(x, y1, sg - x, Math.max(1, y2 - y1));
  }
  const zilYolu = new Path2D('M6 16v-5a6 6 0 0 1 12 0v5l1.6 2H4.4zM10 21h4');
  function zilCiz(c) {                                           // zil konan yerin sağ ucunda küçük zil
    for (const q of D) if (q.k === 'zil') {
      const z = oto.find(z => z.id === q.h), d = z ? null : D.find(d => d.id === q.h); if (!z && !(d && goster(d))) continue;
      const kt = z ? [Math.min(otoSag(z), W), PY(z.u), PY(z.a)] : d.k === 'kutu' ? (s => [Math.min(s.x2, W), s.y1, s.y2])(kutuYer(d)) : d.k === 'dkutu' ? (s => [Math.min(s[1], W), s[2], s[3]])(dyer(d)) : [W, PY(d.a), PY(d.a)];
      const x = kt[0] - 22, y = kt[2] - kt[1] >= 22 ? kt[1] + 3 : kt[1] === kt[2] ? kt[1] + 4 : kt[1] - 19; if (x < 0 || y < -20 || y > Yuk) continue;
      c.save(); c.translate(x, y); c.scale(.7, .7); c.lineJoin = c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 6; c.stroke(zilYolu); c.fillStyle = c.strokeStyle = '#14161a'; c.lineWidth = 2; c.fill(zilYolu); c.stroke(zilYolu); c.restore();
    }
  }
  const olcuYazi = d => { const f = d.p2 - d.a; return dolar(f) + ' · ' + Math.round(Math.abs(f) * 100) + ' puan'; };
  function mumYazilari(c) {
    const dolu = [], B = S[tf]; c.textAlign = 'center';
    const goz = Y.filter(r => { const x = X(r.i); return x > -60 && x < W + 60; }).sort((a, b) => (b.k ? 1 : 0) - (a.k ? 1 : 0));
    for (const r of goz) {
      const x = X(r.i), renk = r.ad === 'doji' ? '#5c6370' : r.y > 0 ? '#0a7d32' : '#c62828';
      let uc = r.y > 0 ? Infinity : -Infinity; for (let j = r.i - r.ilk; j <= r.i; j++) uc = r.y > 0 ? Math.min(uc, B.l[j]) : Math.max(uc, B.h[j]);
      const kendi = PY(r.y > 0 ? B.l[r.i] : B.h[r.i]) + r.y * 5;
      c.fillStyle = renk; c.beginPath(); c.moveTo(x, kendi); c.lineTo(x - 4, kendi + r.y * 6); c.lineTo(x + 4, kendi + r.y * 6); c.fill();
      if (ara < (r.k ? 2.5 : 5)) continue;                                   // uzaktan bakınca yalnız küçük ok kalır
      const ad = M.AD(r.ad, r.y), sat = ikiSatir(ad), font = (r.k ? '700 13px ' : '500 12px ') + FT; c.font = font;
      const g = Math.max(...sat.map(s => c.measureText(s).width)) + 6, b = sat.length * 14; let y = Math[r.y > 0 ? 'max' : 'min'](kendi, PY(uc)) + r.y * 10, ok = false;
      for (let d = 0; d < 6 && !ok; d++) { const u = r.y > 0 ? y : y - b; ok = !dolu.some(q => x - g / 2 < q[1] && x + g / 2 > q[0] && u < q[3] && u + b > q[2]); if (ok) dolu.push([x - g / 2, x + g / 2, u, u + b]); else y += r.y * 14; }
      if (!ok) continue;
      sat.forEach((s, j) => yazi(c, s, x, (r.y > 0 ? y : y - b) + 7 + j * 14, renk, font));
    }
    return dolu;
  }
  function kucukYazi(c, dolu) {
    if (!hrk?.kt || !hrk.x || hrk.ayni) return;
    const [x1, x2, y1, y2] = hrk.kt, yu = hrk.x.y > 0, ad = (yu ? '▲' : '▼') + ' son küçük swing'; c.font = '600 11.5px ' + FT; c.textAlign = 'left';
    const g = c.measureText(ad).width, sol = Math.max(4, Math.min(W - g - 6, x1)), sag = Math.max(4, Math.min(W - g - 6, x2 - g)), ust = y1 - 9, alt = y2 + 10, D = [...dolu];
    if (sw?.yz) D.push([sw.yz[0], sw.yz[1], sw.yz[2] - 7, sw.yz[2] + 7]); for (const q of sw?.fz ?? []) D.push([W - 42, W, q[1] - 6, q[1] + 6]);
    const Q = (yu ? [ust, alt] : [alt, ust]).flatMap(y => [0, 14, 28, 42].flatMap(k => { const v = y + (y === ust ? -k : k); return [[sol, v], [sag, v]]; })).filter(q => q[1] >= 10 && q[1] <= Yuk - 10);
    const [yx, yy] = Q.find(([a, b]) => !D.some(q => a < q[1] && a + g > q[0] && b - 7 < q[3] && b + 7 > q[2])) ?? Q[0] ?? [sol, Math.min(Yuk - 12, Math.max(12, ust))];
    yazi(c, ad, yx, yy, '#b34d00', '600 11.5px ' + FT); hrk.yz = [yx, yx + g, yy];
  }
  function ikiSatir(s) { if (s.length < 13) return [s]; let e = -1; for (let i = s.indexOf(' '); i >= 0; i = s.indexOf(' ', i + 1)) if (e < 0 || Math.abs(i - s.length / 2) < Math.abs(e - s.length / 2)) e = i; return e < 0 ? [s] : [s.slice(0, e), s.slice(e + 1)]; }

  /* ---------- zaman çizgisinde borsa açılışları ve önemli haberler: Türkiye saatiyle, yalnız ekranda görünenler ---------- */
  let HABER = [];                                                                        // { t: UTC saniye, ad }, MT5'in takviminden
  const etGen = new Map(), etOlc = m => { let g = etGen.get(m); if (!g) { const c = etOlc.c ??= document.createElement('canvas').getContext('2d'); c.font = '12px ' + FT; g = c.measureText(m).width + 12; etGen.set(m, g); } return g; };
  const haberAl = L => { HABER = L.filter(q => Number.isFinite(q[0]) && typeof q[1] === 'string').map(([t, ad]) => ({ t, ad: ad.replace('FOMC Dakikaları', 'Fed toplantı tutanağı').replace(/^ÇED /, 'EIA ') })); if (chart) yenile(); };      // MT5'in çevirisi bu ikisinde yanlış
  const HS = 3600; function siradaki() {                                               // ekranın sağına daha sığmayan en yakın açılış ve haber; dar ekranda yalnız en yakını
    if (T !== null || bag?.durum !== 'canli' || bag.piyasa === false) return []; const r = ts.getVisibleLogicalRange(); if (r && r.to < adet() - 1.5) return [];
    const s = bag.simdi(), h = ayar.haber ? HABER.filter(q => q.t > s && q.t < s + 20 * HS).sort((x, y) => x.t - y.t) : [], o = ayar.borsa && window.Borsa ? Borsa.arasi(s + 1, s + 16 * HS)[0] : null;
    const L = [...(h[0] ? [{ t: h[0].t, ad: h.filter(q => q.t === h[0].t).map(q => q.ad).join(', '), haber: true }] : []), ...(o ? [{ ...o, haber: false }] : [])].map(q => ({ ...q, m: '› ' + (q.haber ? 'Haber ' : q.ad + ' ') + saat(q.t + U2 + TR) })).filter(q => XT(q.t + U2) + etOlc(q.m) / 2 > W).sort((x, y) => y.t - x.t);
    return W > 600 ? L : L.slice(-1);
  }
  function zamanlar() {
    if (!chart || !gorunen || !W) return []; const A = S[tf].t, a = TX(0) - U2, b = TX(W) - U2, L = [];
    const koy = (q, haber) => { const t = q.t + U2, k = alt(A, t) - 1; if (k < 0 || (k < A.length - 1 && t - A[k] >= DK[tf])) return; L.push({ x: XT(t), m: (haber ? 'Haber ' : q.ad + ' ') + saat(t + TR), ad: haber ? q.ad : '', haber }); };
    if (ayar.haber) { const G = new Map(); for (const q of HABER) if (q.t >= a && q.t <= b) G.set(q.t, G.has(q.t) ? G.get(q.t) + ', ' + q.ad : q.ad); for (const [t, ad] of G) koy({ t, ad }, true); }
    if (ayar.borsa && window.Borsa) for (const q of Borsa.arasi(a, b).reverse()) koy(q, false);
    const D = [], N = []; let sag = W - 2; for (const q of siradaki()) { const g = etOlc(q.m); N.push({ x: sag - g / 2, m: q.m, ad: q.haber ? q.ad : '', haber: q.haber, sira: true }); D.push([sag - g / 2, g / 2]); sag -= g + 6; }
    return [...N, ...L.filter(q => { const g = etOlc(q.m) / 2; if (q.x < g || q.x > W - g || D.some(d => Math.abs(d[0] - q.x) < d[1] + g + 4)) return false; D.push([q.x, g]); return true; })];      // sığmayan yazılmaz, haber önce
  }
  function haberAdi(c) {                                                                 // haberin adı, saatinin hemen üstünde
    const D = []; for (const q of zamanlar()) if (q.haber) { const m = q.ad.length > 44 ? q.ad.slice(0, 42) + '…' : q.ad; c.font = '600 11px ' + FT; const g = c.measureText(m).width, x = Math.max(4, Math.min(W - g - 4, q.x - g / 2)); if (D.some(d => x < d[1] + 6 && x + g > d[0] - 6)) continue; D.push([x, x + g]); yazi(c, m, x, Yuk - 10, '#b3261e', '600 11px ' + FT); }
  }
  const katman = {
    timeAxisViews: () => zamanlar().map(q => ({ coordinate: () => q.x, text: () => q.m, textColor: () => '#fff', backColor: () => q.haber ? '#c62828' : '#3a3f48', visible: () => true, tickVisible: () => !q.sira })),
    attached(p) { yenile = p.requestUpdate; }, detached() {}, updateAllViews() {},
    paneViews: () => [
      { zOrder: () => 'bottom', renderer: () => ({ draw: t => t.useMediaCoordinateSpace(s => altKatman(s.context)) }) },
      { zOrder: () => 'top', renderer: () => ({ draw: t => t.useMediaCoordinateSpace(s => { ustKatman(s.context); haberAdi(s.context); }) }) }],
    priceAxisViews: () => { const d = aday && aday.k !== 'geri' ? aday : D.find(d => d.id === secili) ?? oto.find(z => z.id === secili); const L = !d ? [] : [d.a, d.u, d.p2, d.s, d.h].filter(p => p !== undefined).map(p => ({ coordinate: () => PY(p), text: () => f2(p), textColor: () => '#fff', backColor: () => '#0b57d0', visible: () => true, tickVisible: () => true }));
      const y = kalanS === null || !gorunen ? null : sayacYeri(); if (y !== null) L.push({ coordinate: () => y, text: () => sayacYaz(kalanS), textColor: () => '#fff', backColor: () => '#5c6370', visible: () => true, tickVisible: () => false });
      const as = alis(); if (as !== null && gorunen) { const ya = PY(as), yb = PY(mumu(adet() - 1).c), ust = yb < 0 || yb > Yuk ? ya : Math.min(ya, (y !== null && y < yb ? y : yb) - 18); if (ya > 0 && ya < Yuk && ust > 8) L.push({ coordinate: () => ust, text: () => f2(as), textColor: () => '#0b57d0', backColor: () => '#dbe7ff', visible: () => true, tickVisible: () => false }); } return L;
    }
  };

  /* ---------- çizim listesi ---------- */
  /* zil: fiyat gelince telefona bildirim. Kaydı D'de gizli durur, fiyatı bilgisayardaki köprü bekler, çalınca kaydı siler. y: 1 fiyat yukarıda, -1 aşağıda */
  const ZIL = { kutu: 'kutuna', dkutu: 'elle kutuna', qml: 'QML’ine', fl: 'flag limitine', isin: 'yatay çizgine' }, zili = id => D.find(d => d.k === 'zil' && d.h === id);
  const zilYer = d => { const p = d.u ?? (d.k === 'dkutu' ? d.p2 : d.a); return { a: Math.min(d.a, p), u: Math.max(d.a, p) }; }, simdiki = () => (mt5mi() && bag.bid) || (T === null && adet() ? mumu(adet() - 1).c : null);
  function zilDuz(L) {
    if (!L.some(d => d.k === 'zil')) return L; const M = new Map(L.map(d => [d.id, d])), f = simdiki();
    return L.flatMap(q => { if (q.k !== 'zil' || q.h.startsWith('oto')) return [q]; const d = M.get(q.h); if (!d || d.gizli) return []; const y = zilYer(d); return y.a === q.a && y.u === q.u ? [q] : [{ ...q, ...y, y: f > y.u ? 1 : f && f < y.a ? -1 : q.y }]; });
  }
  function zilBas() {
    const id = secili, e = zili(id), z = oto.find(z => z.id === id), d = z ?? D.find(d => d.id === id); if (!d) return; if (e) { kaydet(D.filter(q => q !== e)); return haber('Zil kaldırıldı'); }
    const y = zilYer(d), f = simdiki(); if (!(bag.surum >= 4)) return haber('Zil için bilgisayardaki köprünün yeni sürümü gerekir'); if (!f) return haber('Şu an fiyat yok');
    if (z ? z.geldi : f >= y.a && f <= y.u) return haber('Fiyat buraya zaten geldi'); if (D.filter(q => q.k === 'zil').length >= 20) return haber('En çok 20 zil kurulabilir. Birini kaldır');
    kaydet([...D, { id: 'zil_' + id, k: 'zil', tf: d.tf, t: 0, ...y, y: f > y.u ? 1 : -1, ad: d.tf + ' dk ' + (z ? (z.y > 0 ? 'talep' : 'arz') + ' bölgene' : ZIL[d.k]), h: id, gizli: 1 }]);
    haber(bag.bildirim ? 'Zil kuruldu. Fiyat gelince telefonuna bildirim gelir' : 'Zil kuruldu ama MT5’te bildirimler kapalı');
  }
  function kaydet(yeni, iz = true) {
    yeni = zilDuz(yeni);
    if (iz) { gecmis.push(JSON.stringify(D)); if (gecmis.length > 60) gecmis.shift(); ileri = []; }
    const e = new Map(D.map(d => [d.id, JSON.stringify(d)])), y = new Set(yeni.map(d => d.id));
    for (const d of yeni) if (e.get(d.id) !== JSON.stringify(d)) gonder(d.id, d);
    for (const id of e.keys()) if (!y.has(id)) gonder(id, null);
    D = yeni; yaz('cizim', D); $('geriAl').disabled = !gecmis.length;
    if (secili && !varMi(secili)) sec(null);
    hesap(); cubuk();
  }
  const kayit = t => { $('kayit').textContent = t; };
  const kayitli = () => kayit(bekleyen.size ? bekleyen.size + ' çizim kaydediliyor.' : 'Çizimler ortak kayıtta: telefonda ve bilgisayarda aynı (' + D.filter(d => !d.gizli).length + ' çizim).');
  async function gonder(id, d) {
    if (yaziyorum) { esKoy(id); return; }
    bekleyen.set(id, d); if (!db) return;
    try { const r = db.doc('cizim/' + id); if (d) { const { id: _, ...v } = d; await r.set(v); esit.add(id); } else { await r.delete(); esit.delete(id); } yaz('esit', [...esit]); if (bekleyen.get(id) === d) bekleyen.delete(id); kayitli(); } catch (e) { kayit('Ortak kayda yazılamadı, çizim yalnız bu cihazda (' + (e?.code || 'bilinmiyor') + ').'); if (e?.code === 'unavailable' && bekleyen.get(id) === d) setTimeout(() => bekleyen.get(id) === d && gonder(id, d), 6000); }
  }
  /* ---------- telefon ve bilgisayar aynı: çizimleri bilgisayardaki köprü saklar. Z: çizimin son değişme anı, silinen de durur ---------- */
  const yaziyorum = !window.claude?.use; let Z = oku('cizimZ', {}), esB = new Set(oku('cizimBekle', [])), esHazir = false, esZ = 0, esIs = null, esEski = false;
  const esVar = () => mt5mi() && bag.durum === 'canli', esYaz = () => { yaz('cizimZ', Z); yaz('cizimBekle', [...esB]); esYazi(); };
  const esYazi = () => { if (!oku('mt5', null)?.anahtar) return; const s = D.filter(d => !d.gizli).length; kayit(esEski ? 'Çizimler şimdilik yalnız bu cihazda. Bilgisayardaki köprünün yeni sürümü başlatılınca eşitlenir.' : esB.size ? esB.size + ' değişiklik bekliyor, MT5 bağlanınca öteki cihazlara gider.' : esHazir ? 'Çizimler telefonda ve bilgisayarda aynı (' + s + ' çizim).' : 'Çizimler bu cihazda kayıtlı, MT5 bağlanınca eşitlenir.'); };
  function esKoy(id) { Z[id] = Math.max(Math.round(Date.now() + (mt5mi() ? bag.fark : oku('cizimFark', 0))), (Z[id] ?? 0) + 1); esB.add(id); esYaz(); clearTimeout(esZ); esZ = setTimeout(esGonder, 250); }
  function esGonder() {
    clearTimeout(esZ); if (!esHazir || !esB.size || !esVar()) return;
    const M = new Map(D.map(d => [d.id, d])); bag.cizimYolla([...esB].map(id => ({ id, z: Z[id], v: M.get(id) ?? null }))).catch(() => { }); esZ = setTimeout(esGonder, 3000);     // cevap gelmezse yeniden
  }
  function esAl(L) {                                                                     // yeni olan kazanır
    if (P || aday) { setTimeout(() => esAl(L), 300); return; }                           // parmak çizimin üstündeyken karışma
    const G = new Map(); for (const r of L) { const z = Z[r.id] ?? 0; if (r.z < z) { esB.add(r.id); continue; } esB.delete(r.id); if (r.z === z) continue; const v = r.v && { ...r.v, id: r.id }; if (v && !gecerli(v)) continue; Z[r.id] = r.z; G.set(r.id, v); }
    if (G.size) {
      const cal = D.find(q => q.k === 'zil' && G.get(q.id) === null && bag?.bid && (q.y > 0 ? bag.bid <= q.u + .5 : bag.bid >= q.a - .5));
      const isle = E => { const M = new Map(E.map(d => [d.id, d])); for (const [id, v] of G) if (v) M.set(id, v); else M.delete(id); return [...M.values()]; }, gec = q => JSON.stringify(isle(JSON.parse(q)));
      D = isle(D); gecmis = gecmis.map(gec); ileri = ileri.map(gec); yaz('cizim', D); if (secili && !varMi(secili)) sec(null); hesap(); cubuk(); yenile(); if (cal) haber('Zil: fiyat ' + cal.ad + ' geldi');
    }
    esYaz(); if (esB.size) { clearTimeout(esZ); esZ = setTimeout(esGonder, 250); }
  }
  function esitle() {                                                                    // her bağlanışta: listeyi al, birleştir, eksik olanı gönder
    if (!yaziyorum || !esVar() || esIs) return; yaz('cizimFark', bag.fark); esEski = !(bag.surum >= 2); if (esEski) return esYazi();
    const b = bag; esIs = b.cizimListe().then(L => { if (b !== bag) return; const v = new Set(L.map(r => r.id)); for (const d of D) if (!v.has(d.id) && !esB.has(d.id)) { Z[d.id] ??= Math.round(Date.now() + b.fark); esB.add(d.id); } esHazir = true; esAl(L); }).catch(() => { setTimeout(esitle, 5000); }).finally(() => { esIs = null; });
  }
  async function ortak() {
    if (!window.claude?.use) return;
    db = await window.claude.use('db').catch(() => null); if (!db) return;
    let ilk = true;
    db.collection('cizim').onSnapshot(s => {
      if (s.metadata?.fromCache) return;                 // yalnız sunucunun doğruladığı liste
      const gelen = new Map(s.docs.map(x => [x.id, { ...x.data(), id: x.id }]));
      if (ilk) { ilk = false; for (const d of D) if (!gelen.has(d.id) && !esit.has(d.id)) bekleyen.set(d.id, d); for (const [id, d] of [...bekleyen]) gonder(id, d); }
      for (const [id, d] of bekleyen) if (d) gelen.set(id, d); else gelen.delete(id);
      D = [...gelen.values()].filter(gecerli); esit = new Set(s.docs.map(x => x.id)); yaz('esit', [...esit]); yaz('cizim', D);
      if (secili && !D.some(d => d.id === secili)) sec(null); hesap(); kayitli();
    }, e => { kayit('Ortak kayıt kapandı, çizimler yalnız bu cihazda (' + (e?.code || 'bilinmiyor') + '). Sayfayı yenile.'); });
  }

  /* ---------- seçim ve tutamaklar ---------- */
  const ADI = { kutu: 'kutu', dkutu: 'elle kutu', qml: 'QML', fl: 'magic line', fib: 'fibo', trend: 'trend çizgisi', isin: 'yatay çizgi', olcu: 'ölçü', firca: 'fırça', long: 'long', short: 'short' };
  function sec(id) { if (id !== secili) $('stil').hidden = true; secili = id; cubuk(); yenile(); }
  function cubuk() {
    { const q = oto.find(z => z.id === secili) ?? D.find(d => d.id === secili); $('zil').hidden = !(q && (q.y !== undefined || ZIL[q.k]) && T === null && esVar()); $('zil').setAttribute('aria-pressed', !!zili(secili)); }
    const z = oto.find(z => z.id === secili); if (z) { $('secim').hidden = false; $('stil').hidden = $('basla').hidden = $('renkAc').hidden = true; $('secim').firstElementChild.textContent = z.tf + ' dk ' + (z.y > 0 ? 'talep' : 'arz'); return; }
    const d = D.find(d => d.id === secili), r = d && I.get(d.id); $('secim').hidden = !d; if (!d) { $('stil').hidden = true; return; } bicim(d);
    $('secim').firstElementChild.textContent = d.tf + ' dk ' + ADI[d.k];
    const b = $('basla'), ne = !POZ[d.k] || T === null || d.r ? '' : d.b === undefined ? 'Başlat' : r?.hal === 'acik' ? 'Kapat' : r?.hal === 'bekliyor' ? 'İptal' : '';
    b.hidden = !ne; b.textContent = ne;
  }
  /* ---------- biçim: renk, kalınlık, kesik çizgi. Son seçilen, o aracın sonraki çizimlerinde de kalır ---------- */
  const PAL = [['#14161a', 'Siyah'], ['#7a808c', 'Gri'], ['#1d4ed8', 'Mavi'], ['#00b3bf', 'Turkuaz'], ['#0a7d32', 'Yeşil'], ['#e8710a', 'Turuncu'], ['#d21414', 'Kırmızı'], ['#9124d6', 'Mor'], ['#f5b800', 'Sarı']];
  const HAT = { trend: 1.8, isin: 1.5, qml: 2, fl: 2, firca: 2.6 }, TASI = { trend: 1, olcu: 1, dkutu: 1, firca: 1, isin: 2, qml: 2, fl: 2 };      // TASI 2: yalnız yukarı aşağı
  function bicim(d) {
    $('renkAc').hidden = !!POZ[d.k]; if (POZ[d.k]) return void ($('stil').hidden = true); $('renkAc').firstElementChild.style.background = rk(d);
    for (const b of $('palet').children) b.setAttribute('aria-pressed', b.dataset.rn === rk(d));
    const kal = d.kal ?? HAT[d.k], KB = [...document.querySelectorAll('[data-kal]')], en = KB.reduce((a, b) => Math.abs(b.dataset.kal - kal) < Math.abs(a.dataset.kal - kal) ? b : a);
    for (const b of KB) { b.hidden = !HAT[d.k]; b.setAttribute('aria-pressed', b === en); }
    $('kesik').hidden = !HAT[d.k] || d.k === 'firca'; $('kesik').setAttribute('aria-pressed', !!(d.kes ?? d.k === 'fl')); $('duzle').hidden = d.k !== 'trend'; $('kopya').hidden = !TASI[d.k];
  }
  function tarz(y) {
    const d = D.find(d => d.id === secili); if (!d) return;
    if (!y.rn || !DR[d.k]) { ayar.tarz = { ...ayar.tarz, [d.k]: { ...ayar.tarz?.[d.k], ...y } }; yaz('ayar', ayar); } kaydet(D.map(q => q === d ? { ...d, ...y } : q));
  }
  const kimlik = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function kopyala(d) {
    if (!d || !TASI[d.k]) return; olc(); const f = p => yuv(seri.coordinateToPrice(PY(p) + 26)), y = { ...d, id: kimlik(), tf: DK[d.tf] < DK[tf] ? tf : d.tf, a: f(d.a) };
    if (d.p2 !== undefined) y.p2 = f(d.p2); if (d.p) y.p = d.p.map((v, i) => i % 2 ? f(v) : v); kaydet([...D, y]); sec(y.id); haber('Kopyası seçili, tutup taşı');
  }
  function tutamaklar(d) {
    if (d.k === 'firca') return [];
    if (d.k === 'dkutu') return ['t', 't2'].flatMap(a => ['a', 'p2'].map(b => ({ ne: 'k_' + a + '_' + b, x: XT(d[a]), y: PY(d[b]) })));
    if (IKI[d.k]) return [{ ne: 'p1', x: XT(d.t), y: PY(d.a) }, { ne: 'p2', x: XT(d.t2), y: PY(d.p2) }];
    if (POZ[d.k]) { if (d.b !== undefined) return []; const s = pozYer(d), x = Math.min(s.x2, W) - 14; return [{ ne: 's', x, y: s.s }, { ne: 'h', x, y: s.h }, { ne: 'a', x, y: s.g }, ...(x - s.x1 > 60 ? [{ ne: 'sol', x: s.x1, y: s.g }] : [])]; }
    const i = X(yer(d.t)), s = d.k === 'kutu' ? kutuYer(d) : { x1: d.k === 'fib' ? i - ara / 2 : i, x2: d.k === 'fib' ? i + Math.max(150, ara * 14) : W, y1: PY(d.u ?? d.a), y2: PY(d.a) };
    const a = Math.max(s.x1, 0), b = Math.max(a + 60, Math.min(s.x2, W)), r = [];
    if (d.u !== undefined) r.push({ ne: 'ust', x: a + (b - a) * .35, y: s.y1 }, { ne: 'alt', x: a + (b - a) * .7, y: s.y2 }); else r.push({ ne: 'alt', x: a + (b - a) * .5, y: s.y2 });
    if (s.x1 > -8) r.push({ ne: 'sol', x: s.x1, y: (s.y1 + s.y2) / 2 });
    return r;
  }
  const uzak = (x, y, a, b, c, e) => { const l = (c - a) ** 2 + (e - b) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (e - b)) / l)) : 0; return Math.hypot(x - a - t * (c - a), y - b - t * (e - b)); };
  function degdi(d, x, y) {
    if (d.k === 'kutu') { const s = kutuYer(d); return x > s.x1 - 6 && x < s.x2 + 6 && y > s.y1 - 10 && y < s.y2 + 10; }
    if (d.k === 'dkutu') { const [x1, x2, y1, y2] = dyer(d); return x > x1 - 8 && x < x2 + 8 && y > y1 - 8 && y < y2 + 8; }
    if (d.k === 'fib') { const i = X(yer(d.t)); return x > i - 8 && x < i + Math.max(150, ara * 14) + 20 && y > PY(d.u) - 10 && y < PY(d.a) + 10; }
    if (POZ[d.k]) { const s = pozYer(d); return x > s.x1 - 6 && x < s.x2 + 6 && y > Math.min(s.s, s.h) - 14 && y < Math.max(s.s, s.h) + 14; }
    if (d.k === 'olcu') { const a = XT(d.t), b = XT(d.t2); return x > Math.min(a, b) - 20 && x < Math.max(a, b) + 20 && y > Math.min(PY(d.a), PY(d.p2)) - 12 && y < Math.max(PY(d.a), PY(d.p2)) + 12; }
    if (d.k === 'trend') return uzak(x, y, XT(d.t), PY(d.a), XT(d.t2), PY(d.p2)) < 13;
    if (d.k === 'firca') { for (let j = 2; j < d.p.length; j += 2) if (uzak(x, y, XT(d.p[j - 2]), PY(d.p[j - 1]), XT(d.p[j]), PY(d.p[j + 1])) < 13) return true; return false; }
    return x > X(yer(d.t)) - 8 && Math.abs(y - PY(d.a)) < 14;
  }
  function vur(x, y) {
    const sira = d => d.k === 'kutu' ? 2 : POZ[d.k] ? 1 : 0, L = liste().reverse().sort((a, b) => sira(a) - sira(b));
    const el = L.find(d => degdi(d, x, y)); if (el) return el.id;
    const A = oto.filter(z => x > X(yer(z.t)) - ara / 2 - 6 && x < otoSag(z) + 6 && y > PY(z.u) - 6 && y < PY(z.a) + 6).sort((p, q) => p.u - p.a - q.u + q.a), i = A.findIndex(z => z.id === secili);
    return A[(i + 1) % A.length]?.id ?? null;                    // üst üsteyse önce küçüğü, bir daha dokununca alttaki
  }

  /* ---------- dokunma ve fare ---------- */
  const IPUCU = { kutu: 'Kutunun mumunu seç', qml: 'Omuz mumunun ucunu seç', fl: 'Magic line’ın geçeceği ucu seç', fib: 'Mumu seç: 0, 0.5 ve 1 çizilir', geri: 'Muma dokun ya da gün seç', isin: 'Çizginin başlayacağı yeri seç', trend: matchMedia('(hover:hover)').matches ? 'Başlangıçtan bitişe çek. Shift düz tutar' : 'Başlangıçtan bitişe çek', dkutu: 'Köşeden köşeye çek', olcu: 'Başlangıçtan hedefe çek', firca: 'Parmağınla çiz', long: 'Giriş fiyatını seç', short: 'Giriş fiyatını seç' };
  function aracSec(a) {
    arac = arac === a ? null : a; aday = null; if (arac) { sec(null); dur(); }
    for (const b of document.querySelectorAll('[data-arac]')) b.setAttribute('aria-pressed', b.dataset.arac === arac);
    $('alan').classList.toggle('cizim', !!arac); $('ipucu').hidden = !arac; $('ipucu').lastElementChild.textContent = arac === 'firca' ? 'Bitti' : 'Vazgeç'; $('arac').classList.remove('acik'); $('cizimAc').setAttribute('aria-pressed', !!document.querySelector('#diger [aria-pressed=true]')); if (arac) $('ipucu').firstElementChild.textContent = IPUCU[arac]; $('mum').hidden = !!arac; tarihHazir(); yenile();
  }
  const yuv = p => Math.round(p * 100) / 100;
  function yakala(i, y, esik) {                                  // yakındaki mum ucuna yapış, yoksa parmağın yeri
    let p = seri.coordinateToPrice(y), en = esik; const p0 = p;
    if (i < adet()) { const m = mumu(i); for (const v of [m.o, m.h, m.l, m.c]) { const f = Math.abs(PY(v) - PY(p0)); if (f < en) { en = f; p = v; } } }
    return yuv(p);
  }
  function duzle(x1, y1, x, y) {                                 // Shift: yatay, dikey, 45 derece. Parmakla yataya yakınsa kendiliğinden düz
    const dx = x - x1, dy = y - y1;
    if (!shf) return P?.dokun && Math.abs(dy) < 8 && Math.abs(dx) > 24 ? [x, y1, 'yatay'] : [x, y, null];
    const k = Math.abs(Math.round(Math.atan2(dy, dx) / (Math.PI / 4))); if (k % 4 === 0) return [x, y1, 'yatay']; if (k === 2) return [x1, y, 'dikey'];
    const xr = X(Math.round((x1 + Math.sign(dx) * (Math.abs(dx) + Math.abs(dy)) / 2 - x0) / ara)); return [xr, y1 + Math.sign(dy) * Math.abs(xr - x1), 'capraz'];
  }
  function onizle(x, y, basla) {
    ciz2(x, y, basla); if (aday && arac !== 'geri' && ayar.tarz?.[arac]) { Object.assign(aday, ayar.tarz[arac]); if (DR[arac]) delete aday.rn; yenile(); }
  }
  function ciz2(x, y, basla) {
    olc(); const ham = Math.round((x - x0) / ara), i = Math.max(0, Math.min(adet() - 1, ham)), m = mumu(i), yz = t => { $('ipucu').firstElementChild.textContent = t; };
    if (arac === 'firca') {
      if (basla) aday = { k: arac, tf, t: m.t, a: yuv(seri.coordinateToPrice(y)), p: [], px: [] }; if (!aday) return;
      const q = aday.px.at(-1); if (q && Math.hypot(q[0] - x, q[1] - y) < 2) return;
      aday.px.push([x, y]); aday.p.push(TX(x), yuv(seri.coordinateToPrice(y))); aday.t = Math.min(aday.t, m.t);
    } else if (arac === 'dkutu') {                              // elle kutu muma yapışmaz
      const z = TX(x), p = yuv(seri.coordinateToPrice(y)); if (basla && !aday?.bekle) aday = { k: arac, tf, t: z, a: p, t2: z, p2: p };
      if (!aday) return; aday.t2 = z; aday.p2 = p; yz(f2(Math.min(aday.a, p)) + ' - ' + f2(Math.max(aday.a, p)));
    } else if (IKI[arac]) {
      if (basla && !aday?.bekle) { const p = yakala(i, y, 12); aday = { k: arac, tf, t: m.t, a: p, t2: m.t, p2: p }; }
      if (!aday) return; const [xd, yd, duz] = arac === 'trend' ? duzle(XT(aday.t), PY(aday.a), x, y) : [x, y, null];
      const i2 = Math.max(0, Math.min(Math.round((xd - x0) / ara), adet() + 300)); aday.t2 = zaman(i2); aday.p2 = duz === 'yatay' ? aday.a : duz ? yuv(seri.coordinateToPrice(yd)) : yakala(i2, y, 12);
      if (arac === 'olcu') yz(olcuYazi(aday)); else yz(duz === 'yatay' ? 'Düz · ' + f2(aday.a) : f2(aday.a) + ' → ' + f2(aday.p2));
    } else if (POZ[arac]) {
      const a = yakala(i, y, 10), en = Math.max(.5, yuv((seri.coordinateToPrice(0) - seri.coordinateToPrice(Yuk)) * .08)), yn = POZ[arac];
      aday = { k: arac, tf, t: m.t, a, s: yuv(a - yn * en), h: yuv(a + yn * 2 * en) }; yz('Giriş ' + f2(a));
    } else {
      const p = seri.coordinateToPrice(y), yakin = arac === 'isin' ? yakala(i, y, 12) : [m.o, m.h, m.l, m.c].reduce((a, b) => Math.abs(b - p) < Math.abs(a - p) ? b : a), iki = arac === 'kutu' || arac === 'fib';
      aday = { k: arac, tf, t: m.t, ...(arac === 'geri' ? {} : iki ? { a: m.l, u: m.h } : { a: yakin }) };
      yz(saat(m.t + TR) + ' mumu' + (arac === 'geri' ? ', ' + gun(m.t + TR) : iki ? ' · ' + f2(m.l) + ' - ' + f2(m.h) : ' · ' + f2(yakin)));
    }
    yenile();
  }
  function sade(q, a, b, al) {                                     // fırça izini az noktaya indir
    let en = 1.2, k = -1; for (let i = a + 1; i < b; i++) { const u = uzak(q[i][0], q[i][1], q[a][0], q[a][1], q[b][0], q[b][1]); if (u > en) { en = u; k = i; } }
    if (k > 0) { sade(q, a, k, al); al.push(k); sade(q, k, b, al); }
  }
  const duzen = d => d.k === 'dkutu' ? { ...d, t: Math.min(d.t, d.t2, mumu(adet() - 1).t), t2: Math.max(d.t, d.t2), a: Math.min(d.a, d.p2), p2: Math.max(d.a, d.p2) } : d.u !== undefined && d.u < d.a ? { ...d, a: d.u, u: d.a } : d;
  function bitir() {
    const d = aday; aday = null; if (!d) return;
    if (d.k === 'geri') { aracSec(null); return sar(d.t + DK[tf]); }
    d.id = kimlik(); delete d.bekle; if (d.k === 'dkutu') { const [x1, x2, y1, y2] = dyer(d); if (x2 - x1 < 4 || y2 - y1 < 3) return yenile(); Object.assign(d, duzen(d)); }
    if (d.k === 'firca') {
      if (d.px.length < 2) return yenile(); const al = [0]; sade(d.px, 0, d.px.length - 1, al); al.push(d.px.length - 1);
      d.p = al.flatMap(j => [d.p[2 * j], d.p[2 * j + 1]]); delete d.px; return kaydet([...D, d]);      // fırça elde kalır
    }
    aracSec(null); kaydet([...D, d]); sec(d.id);
    if (POZ[d.k]) { const tas = X(yer(d.t)) + 140 - W, r = ts.getVisibleLogicalRange(); if (tas > 0) ts.setVisibleLogicalRange({ from: r.from + tas / ara, to: r.to + tas / ara }); }   // sağda yer aç
  }
  const kap = $('grafik'); let P = null, mesgul = false;
  for (const ad of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mousemove', 'mouseup', 'click', 'dblclick'])
    kap.addEventListener(ad, e => { if (!mesgul) return; e.stopPropagation(); if (e.cancelable && ad[0] === 't') e.preventDefault(); }, { capture: true, passive: false });
  const nokta = e => { const r = kap.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const birak = () => { P = null; setTimeout(() => { if (!P) mesgul = false; }, 60); };
  kap.addEventListener('pointerdown', e => {
    if (!chart || e.button > 0) return; const [x, y] = nokta(e); olc(); shf = e.shiftKey; sonN = [x, y];
    if (P) { if (P.tip === 'ciz') { aday = null; yenile(); } if (P.tip === 'bos') P.iki = true; return; }
    const dokun = e.pointerType !== 'mouse';
    if (x > W || y > Yuk) return;
    if (arac) { P = { id: e.pointerId, tip: 'ciz', x, y, dokun }; mesgul = true; kap.setPointerCapture(e.pointerId); return onizle(x, y, true); }
    const d = D.find(d => d.id === secili);
    if (d) {
      const t = tutamaklar(d).map(t => ({ ...t, u: Math.hypot(t.x - x, t.y - y) })).sort((a, b) => a.u - b.u)[0];
      let es = dokun ? 28 : 14; if (d.k === 'dkutu' && degdi(d, x, y)) { const [x1, x2, y1, y2] = dyer(d); es = Math.min(es, Math.max(10, Math.min(x2 - x1, y2 - y1) * .35)); }      // küçük kutunun ortası taşımak için
      const tut = t && t.u < es; if (tut || TASI[d.k] && degdi(d, x, y)) { P = { id: e.pointerId, tip: tut ? 'tut' : 'tas', ne: t?.ne, x, y, ox: tut ? t.x - x : 0, oy: tut ? t.y - y : 0, dokun, d: { ...d }, once: JSON.stringify(D) }; mesgul = true; kap.setPointerCapture(e.pointerId); return; }
    }
    P = { id: e.pointerId, tip: 'bos', x, y, z: performance.now(), oto: ps.options().autoScale };
  }, true);
  kap.addEventListener('pointermove', e => {
    shf = e.shiftKey; sonN = nokta(e);
    if (!P && arac && chart && e.pointerType === 'mouse') { const [x, y] = nokta(e); olc(); if (x < W && y < Yuk && arac !== 'firca' && (!IKI[arac] || aday)) onizle(x, y); return; }   // farede üstünde gezerken önizleme
    if (!P || e.pointerId !== P.id) return; const [x, y] = nokta(e);
    if (P.tip === 'ciz') { if (aday || x < W) onizle(Math.min(x, W), Math.max(0, Math.min(y, Yuk))); }
    else if (P.tip === 'tut') tasi(x, y); else if (P.tip === 'tas') surukle(x, y);
    else if (!P.iki) {
      const dx = x - P.x, dy = y - P.y; if (!P.oynadi && Math.hypot(dx, dy) > 9) { P.oynadi = true; if (P.oto && Math.abs(dy) > 1.3 * Math.abs(dx)) { P.ar = ps.getVisibleRange(); P.y = y; P.bir = seri.coordinateToPrice(0) - seri.coordinateToPrice(1); } }
      if (P.ar) { const k = (y - P.y) * P.bir; ps.setVisibleRange({ from: P.ar.from + k, to: P.ar.to + k }); dugmeler(); }
    }
  }, true);
  function son(e, iptal) {
    if (!P || e.pointerId !== P.id) return; const q = P; birak();
    if (q.tip === 'ciz') {
      const [x, y] = nokta(e);
      if (iptal) { aday = null; yenile(); }
      else if (aday && IKI[aday.k] && !aday.bekle && Math.hypot(x - q.x, y - q.y) < 9) { aday.bekle = true; $('ipucu').firstElementChild.textContent = 'Şimdi ikinci noktayı seç'; yenile(); }
      else bitir();
    }
    else if (q.tip === 'tas' && !q.oynadi) { const [x, y] = nokta(e); olc(); if (!iptal) sec(vur(x, y)); }
    else if (q.tip === 'tut' || q.tip === 'tas') { if (iptal) { D = JSON.parse(q.once); hesap(); } else { const y = D; D = JSON.parse(q.once); kaydet(y.map(d => d.id === q.d.id ? duzen(d) : d)); sec(q.d.id); } }
    else if (!q.oynadi && !q.iki && !iptal && performance.now() - q.z < 400) { const [x, y] = nokta(e); olc(); sec(vur(x, y)); }
    setTimeout(dugmeler, 80);
  }
  kap.addEventListener('pointerleave', () => { if (!P && aday && !aday.bekle) { aday = null; yenile(); } });
  kap.addEventListener('pointerup', e => son(e, false), true); kap.addEventListener('pointercancel', e => son(e, true), true);
  function surukle(x, y) {                                       // seçili çizimi olduğu gibi taşı
    const dx = x - P.x, dy = y - P.y; if (!P.oynadi && Math.hypot(dx, dy) < (P.dokun ? 8 : 4)) return; P.oynadi = true; olc();
    const q = P.d, d = { ...q }, f = p => yuv(seri.coordinateToPrice(PY(p) + dy)); d.a = f(q.a);
    if (TASI[q.k] === 1) {
      const Z = q.p ? q.p.filter((_, i) => i % 2 === 0) : [q.t, q.t2], b = Math.max(-Math.min(...Z.map(KI)), Math.min(Math.round(dx / ara), adet() - 1 - KI(q.t)));
      d.t = KT(q.t, b); if (q.p) d.p = q.p.map((v, i) => i % 2 ? f(v) : KT(v, b)); else { d.t2 = KT(q.t2, b); d.p2 = f(q.p2); }
    }
    D = D.map(k => k.id === d.id ? d : k); hesap();
  }
  function tasi(x, y) {
    olc(); const d = { ...P.d }, i0 = yer(d.t);
    if (P.ne[0] === 'k') { const [, z, p] = P.ne.split('_'); d[z] = TX(x + P.ox); d[p] = yuv(seri.coordinateToPrice(y + P.oy)); }
    else if (P.ne === 'p1' || P.ne === 'p2') {
      const ilk = P.ne === 'p1', obur = ilk ? d.p2 : d.a, [xd, yd, duz] = d.k === 'trend' ? duzle(XT(ilk ? d.t2 : d.t), PY(obur), x + P.ox, y + P.oy) : [x + P.ox, y + P.oy, null];
      const i = Math.max(0, Math.min(Math.round((xd - x0) / ara), adet() - 1 + (ilk ? 0 : 300))), p = duz === 'yatay' ? obur : duz ? yuv(seri.coordinateToPrice(yd)) : yakala(i, yd, 9);
      if (ilk) { d.t = zaman(i); d.a = p; } else { d.t2 = zaman(i); d.p2 = p; }
    } else if (POZ[d.k] && P.ne !== 'sol') {
      let p = seri.coordinateToPrice(PY(P.d[P.ne]) + y - P.y), en = 7; const y1 = PY(P.d[P.ne]) + y - P.y, yn = POZ[d.k];
      for (let i = Math.max(0, i0 - 12); i <= Math.min(adet() - 1, i0 + 12); i++) for (const v of [mumu(i).h, mumu(i).l]) { const f = Math.abs(PY(v) - y1); if (f < en) { en = f; p = v; } }
      const [az, cok] = P.ne === 'a' ? [d.s, d.h].sort((a, b) => a - b) : (P.ne === 'h') === (yn > 0) ? [d.a, Infinity] : [-Infinity, d.a];
      d[P.ne] = yuv(Math.max(az + .1, Math.min(cok - .1, p)));
    } else if (P.ne === 'sol') { const i = Math.max(0, Math.min(adet() - 1, i0 + Math.round((x - P.x) / ara))); d.t = mumu(i).t; }
    else {
      const a = P.ne === 'ust' ? 'u' : 'a'; let p = seri.coordinateToPrice(PY(P.d[a]) + y - P.y), en = 7;
      for (let i = Math.max(0, i0 - 3); i <= Math.min(adet() - 1, i0 + 3); i++) { const m = mumu(i); for (const v of [m.o, m.h, m.l, m.c]) { const f = Math.abs(PY(v) - PY(P.d[a]) - y + P.y); if (f < en) { en = f; p = v; } } }
      d[a] = Math.round(p * 100) / 100;
    }
    D = D.map(q => q.id === d.id ? d : q); hesap();
  }

  /* ---------- zaman dilimi, geri sarma ---------- */
  function dilim(y) {
    if (y === tf) return;
    if (T !== null && S[y].t[0] + DK[y] > T) return haber('Bu tarihte ' + y + ' dakikalık mum yok. ' + gun(S[y].t[0] + TR) + ' sonrası var.');
    const r = ts.getVisibleLogicalRange(), en = r.to - r.from, fark = r.to - (adet() - 1), t = fark < 0 ? mumu(Math.max(0, Math.floor(r.to))).t : null;
    tf = y; yaz('tf', tf); K = []; mumlar(); hesap(); const u = t === null ? adet() - 1 + fark : yer(t) + 1;
    ts.setVisibleLogicalRange({ from: u - en, to: u }); ps.setAutoScale(true); sec(D.some(d => d.id === secili && goster(d)) ? secili : null); dugmeler();
  }
  function sona() { const g = Math.min(110, Math.max(28, W / (W < 700 ? 8.5 : 9.5))); const m = adet() - 1 + Math.max(4, g * .16); ts.setVisibleLogicalRange({ from: m - g, to: m }); ps.setAutoScale(true); setTimeout(dugmeler, 30); }
  function sonucla() { if (D.some(d => !d.r && I.get(d.id)?.cz)) kaydet(D.map(d => { const r = I.get(d.id); return r?.cz && !d.r ? { ...d, r } : d; }), false); }   // biten parasız işlemi deftere yaz
  function sar(t) { T = t; $('sarma').hidden = false; emirler?.ciz(); K = []; mumlar(); hesap(); sonucla(); cubuk(); requestAnimationFrame(() => { olc(); sona(); }); }
  /* geri sarmada tarih: o günün 10:00'u (Türkiye). Piyasa kapalıysa ilk açık an */
  const gunYaz = t => new Date((t + TR) * 1000).toISOString().slice(0, 10);
  function tarihHazir() {
    const q = $('tarih'), ac = arac === 'geri' && S[5].t.length > 600; $('tarihKutu').hidden = !ac; if (!ac) return;
    q.min = gunYaz(S[5].t[0] + 3 * 86400); q.max = gunYaz(S[5].t.at(-1)); q.value = gunYaz(simdi());
  }
  function tarihGit() {
    const q = $('tarih'); if (!q.value) return; const g = q.value < q.min ? q.min : q.value > q.max ? q.max : q.value;
    let t = Date.parse(g + 'T10:00:00Z') / 1000 - TR; const i = alt(S[5].t, t - 1); t = i < S[5].t.length ? Math.max(t, S[5].t[i]) : S[5].t.at(-1) + 300;
    if (tf === 1 && alt(S[1].t, t - 60) < 60) { tf = 5; yaz('tf', tf); haber('1 dakikalık mum ' + gun(S[1].t[0] + TR) + ' sonrası var, 5 dakikada açtım'); }
    aracSec(null); sar(t); if (gunYaz(t) !== g) haber('O gün piyasa kapalı, ' + gun(t + TR) + ' açıldı');
  }
  function sarBit() { dur(); T = null; $('sarma').hidden = true; mumlar(); hesap(); sonucla(); cubuk(); requestAnimationFrame(() => { olc(); sona(); }); emirler?.ciz(); }
  const YERDE = { kutu: ['Kutunda', 'Kutunun yakınında', 'kutuna'], qml: ['QML’de', 'QML’in yakınında', 'QML’ine'], fl: ['Magic line’da', 'Magic line’ın yakınında', 'magic line’ına'], oto: ['Bölgede', 'Bölgenin yakınında', 'bölgeye'] };
  function olaylar(o, once, eskiI) {                            // yeni mumla ne oldu: işaret, kutuya geliş, parasız işlem. Oynatmayı yalnız kullanıcının kendi çizimi durdurur, otomatik bölge yalnız haber verir
    const yz = Y.filter(r => r.k && r.i >= o && !K[r.k[0]].oto), gel = K.find(k => k.oto !== 1 && k.deg && k.bit >= n && once.get(k.id) && !once.get(k.id).deg);
    const olay = D.filter(d => !d.r && I.get(d.id) && I.get(d.id).hal !== eskiI.get(d.id)?.hal).map(d => [d, I.get(d.id)]);
    sonucla();
    if (olay.length) { dur(); const [d, r] = olay.at(-1), ad = d.k === 'long' ? 'Long' : 'Short'; haber(r.hal === 'acik' ? ad + ' açıldı: ' + f2(r.gf) : (r.hal === 'stop' ? 'Stop: ' : r.hal === 'hedef' ? 'Hedef: ' : ad + ' bitti: ') + dolar(kar(d, r))); }
    else if (yz.length) { dur(); const r = yz.at(-1); haber(YERDE[K[r.k[0]].tur][r.k[1] > 0 ? 1 : 0] + ': ' + M.AD(r.ad, r.y)); } else if (gel) { if (!gel.oto) dur(); haber((gel.oto ?? D.find(d => d.id === gel.id).tf) + ' dakikalık ' + YERDE[gel.tur][2] + ' geldi'); }
  }
  function adim(y) {
    if (T === null) return false; const B = S[tf];
    if (y > 0) { const k = kapali(tf); if (k >= B.t.length) { dur(); haber('Son muma geldin'); return false; } T = B.t[k] + DK[tf]; }
    else { const k = kapali(tf); if (k < 30) return false; T = kis ? B.t[k - 1] + DK[tf] : B.t[k - 2] + DK[tf]; }
    const o = n, eskiI = I; mumlar(y > 0); const once = hesap(); if (y > 0) olaylar(o, once, eskiI);
    cubuk(); dugmeler(); return true;
  }
  function dur() { clearInterval(oynuyor); oynuyor = null; $('oynat').textContent = 'Oynat'; }
  function oynat() { if (oynuyor) return dur(); $('oynat').textContent = 'Durdur'; oynuyor = setInterval(() => adim(1), 900 / hiz); }

  /* ---------- küçük işler ---------- */
  let hz; function haber(s) { const h = $('haber'); h.textContent = s; h.hidden = false; clearTimeout(hz); hz = setTimeout(() => h.hidden = true, 3200); }
  function dugmeler() {
    for (const b of document.querySelectorAll('[data-tf]')) b.setAttribute('aria-pressed', +b.dataset.tf === tf);
    $('sigdir').hidden = ps.options().autoScale; const r = ts.getVisibleLogicalRange(); $('sona').hidden = !r || r.to > adet() - 2;
  }
  function renkler() {
    if (!chart) return;
    const my = ayar.renk === 'my'; seri.applyOptions({ upColor: my ? '#2434e0' : '#ffffff', downColor: my ? '#ffe600' : '#14161a', borderUpColor: '#14161a', borderDownColor: '#14161a', wickUpColor: '#14161a', wickDownColor: '#14161a' });
    for (const b of document.querySelectorAll('[data-renk]')) b.setAttribute('aria-pressed', b.dataset.renk === ayar.renk);
  }

  /* ---------- canlı fiyat (MT5 köprüsü ya da cTrader): saatler çizimlerle aynı dursun diye sunucu saatine (UTC+2) çevrilir ---------- */
  const U2 = 7200, bosB = () => ({ t: [], o: [], h: [], l: [], c: [] }), it = (B, m) => { B.t.push(m.t); B.o.push(m.o); B.h.push(m.h); B.l.push(m.l); B.c.push(m.c); };
  const diziye = L => { const B = bosB(); for (const m of L) it(B, m); return B; }, cek = B => ({ t: B.t.pop(), o: B.o.pop(), h: B.h.pop(), l: B.l.pop(), c: B.c.pop() });
  let bag = null, H1 = null, H5 = null, cizZ = 0, duzZ = 0, eskiLazim = false;
  function birles(E, Y2) { if (!E?.length) return Y2; if (!Y2.length) return E; const a = Y2[0].t, z = Y2.at(-1).t; return [...E.filter(m => m.t < a), ...Y2, ...E.filter(m => m.t > z)]; }
  function canliKur() {                                                                 // geçmişten baştan kur
    if (!H1?.length || !H5?.length) return; const son = Math.max(CAN?.t ?? 0, bag.simdi() + U2), acik = (m, x) => m && m.t + DK[x] > son ? m : null;
    const r = chart && T === null ? ts.getVisibleLogicalRange() : null, eskiT = r && [S[tf].t[Math.max(0, Math.min(S[tf].t.length - 1, Math.floor(r.from)))], r.to - r.from, r.to > adet() - 2];
    const L15 = grupla(diziye(H5), 900), C = {}; S[1] = diziye(H1); S[5] = diziye(H5); S[15] = L15;
    for (const x of TFS) { const B = S[x], i = B.t.length - 1, m = { t: B.t[i], o: B.o[i], h: B.h[i], l: B.l[i], c: B.c[i] }; C[x] = acik(m, x); if (C[x]) cek(B); }
    CAN = { t: Math.max(CAN?.t ?? 0, H1.at(-1).t + 1), C, tamam: CAN?.tamam ?? 0 }; for (const x of TFS) delete H[x]; bos = null; if (!chart) return grafikKur(); if (T !== null) return;
    mumlar(); hesap(); if (!r) return; if (eskiT[2]) return sona();
    const i = alt(S[tf].t, eskiT[0]) - 1; if (i >= 0) ts.setVisibleLogicalRange({ from: i, to: i + eskiT[1] });
  }
  function canliMum(m) {                                                                // oluşan 1 dk mumu üç dilime de işle
    const { C } = CAN; let kap5 = false;
    for (const x of TFS) {
      const z = Math.floor(m.t / DK[x]) * DK[x], B = S[x]; let c = C[x];
      if (!c && B.t.at(-1) === z) { c = C[x] = cek(B); delete H[x]; bos = null; }          // erken kapanmış sayılan mumu geri aç
      if (c && z < c.t) return; if (c && z > c.t) { it(B, c); delete H[x]; c = C[x] = null; if (x === 5) kap5 = true; }
      if (!c) { if (B.t.at(-1) >= z) return; C[x] = { ...m, t: z }; } else if (x === 1) C[x] = { ...m }; else { c.h = Math.max(c.h, m.h); c.l = Math.min(c.l, m.l); c.c = m.c; }
    }
    if (kap5) { clearTimeout(duzZ); duzZ = setTimeout(duzelt, 3000); }
  }
  async function duzelt() {                                                              // son mumları sunucunun listesiyle karşılaştır, kaçan fiyat varsa düzelt
    if (bag?.durum !== 'canli') return;
    try {
      const u = bag.simdi(), bas = Math.min(u - 1800, CAN.tamam - U2 - 600), kay = L => L.map(m => ({ ...m, t: m.t + U2 })), a = kay(await bag.mumlar(1, bas)), b = kay(await bag.mumlar(5, bas - 1800)); let fark = 0; if (!a.length || !b.length) return;
      for (const [x, L] of [[1, a], [5, b]]) for (const m of L) { const B = S[x], i = alt(B.t, m.t) - 1; if (B.t[i] === m.t && ['o', 'h', 'l', 'c'].some(q => Math.abs(B[q][i] - m[q]) > .004)) { for (const q of ['o', 'h', 'l', 'c']) B[q][i] = m[q]; fark++; } else if (B.t[i] !== m.t && m.t < (CAN.C[x]?.t ?? Infinity) && m.t + DK[x] <= CAN.t) fark = 999; }
      CAN.tamam = a.at(-1).t; if (!fark) return; if (fark >= 999) { H1 = birles(tumu(1), a); H5 = birles(tumu(5), b); return canliKur(); }
      const G = grupla({ t: S[5].t.slice(-12), o: S[5].o.slice(-12), h: S[5].h.slice(-12), l: S[5].l.slice(-12), c: S[5].c.slice(-12) }, 900);
      G.t.forEach((t, j) => { if (!j) return; const i = alt(S[15].t, t) - 1; if (S[15].t[i] === t) for (const q of ['o', 'h', 'l', 'c']) S[15][q][i] = G[q][j]; });
      for (const x of TFS) delete H[x]; bos = null; if (T === null) { mumlar(); hesap(); }
    } catch { /* bir sonraki kapanışta yeniden */ }
  }
  const tumu = x => { const B = S[x], L = B.t.map((t, i) => ({ t, o: B.o[i], h: B.h[i], l: B.l[i], c: B.c[i] })); if (CAN.C[x]) L.push(CAN.C[x]); return L; };
  /* ---------- mumun kapanmasına kalan süre: fiyat etiketinin altında, yalnız canlıyken ---------- */
  const mSaat = { dk: 0, a: -Infinity, b: -Infinity }; let kalanS = null;                // cihaz saati yanlış olabilir: borsanın saati son iki dakikanın en taze fiyatından
  function saatAl(t) { const s = Date.now() / 1000, z = Math.floor(s / 60); if (z !== mSaat.dk) { mSaat.b = z - mSaat.dk === 1 ? mSaat.a : -Infinity; mSaat.a = -Infinity; mSaat.dk = z; } mSaat.a = Math.max(mSaat.a, t - s); }
  function kalan() {
    if (T !== null || !CAN || !chart || bag?.durum !== 'canli' || bag.piyasa === false || !adet()) return null;
    const f = Math.max(mSaat.a, mSaat.b), s = Math.max(CAN.t, Number.isFinite(f) ? Date.now() / 1000 + f : bag.simdi() + U2), k = mumu(adet() - 1).t + DK[tf] - s;
    return k < -120 ? null : Math.min(DK[tf], Math.max(0, Math.ceil(k)));                 // yeni mumun ilk fiyatı gelene kadar 00:00
  }
  const sayacYaz = k => String(Math.floor(k / 60)).padStart(2, '0') + ':' + String(k % 60).padStart(2, '0');
  function sayacYeri() {                                                                 // son mum ekrandaysa fiyat etiketinin altı, değilse fiyat çizgisinin üstü
    const y = PY(mumu(adet() - 1).c), r = ts.getVisibleLogicalRange(), son = !r || r.to >= adet() - 1.5; if (y < 0 || y > Yuk) return null;
    return !son ? y : y + 27 > Yuk ? y - 18 : y + 18;
  }
  setInterval(() => { const k = kalan(); if (k !== kalanS) { kalanS = k; if (chart) yenile(); } }, 200);
  function canliTik(q) {
    if (!CAN) return; saatAl(q.t + U2); CAN.t = Math.max(CAN.t, q.t + U2); const b = Math.floor((q.t + U2) / 60) * 60, c = CAN.C[1];
    canliMum(q.mum ? { ...q.mum, t: q.mum.t + U2 } : c?.t === b ? { ...c, h: Math.max(c.h, q.bid), l: Math.min(c.l, q.bid), c: q.bid } : { t: b, o: q.bid, h: q.bid, l: q.bid, c: q.bid });
    if (!cizZ) cizZ = setTimeout(() => { cizZ = 0; if (!CAN || T !== null) return; const o = n, eskiI = I; mumlar(true); const once = hesap(); if (n > o) { olaylar(o, once, eskiI); sonucla(); cubuk(); } }, 60); if (T !== null) emirler?.ciz();
  }
  async function canliGecmis(x, L) {
    L = L.map(m => ({ ...m, t: m.t + U2 })); const eski = CAN ? tumu(x) : null, bitisik = eski?.length && L.length && eski.at(-1).t >= L[0].t;
    if (x === 5) { H5 = bitisik ? birles(eski, L) : L; return; } H1 = bitisik ? birles(eski, L) : L; if (!H1.length) return; canliKur(); CAN.tamam = (L.at(-1) ?? H1.at(-1)).t; if (!bitisik) eskiLazim = true;
  }
  async function canliTamamla() {                                                       // bağlanınca: önce aradaki mumlar, sonra eski günler
    const b = bag; if (!CAN) return; await duzelt(); if (b !== bag || !eskiLazim) return;
    try {
      const kay = L => L.map(m => ({ ...m, t: m.t + U2 })), a5 = kay(await b.eski(5, S[5].t[0] - U2, 45)), a1 = kay(await b.eski(1, S[1].t[0] - U2, 7)); if (b !== bag || b.durum !== 'canli') return;
      eskiLazim = false; H5 = birles(a5, tumu(5)); H1 = birles(a1, tumu(1)); canliKur();
    } catch { /* kopmuş; yeniden bağlanınca sürer */ }
  }
  const mt5mi = () => !!window.Kopru && bag instanceof Kopru, kapaliYaz = (k, v) => { const y = oku(k, null); if (y) yaz(k, { ...y, kapali: v }); };
  function mt5Baslat() {                                                                 // bilgisayardaki MT5: fiyat, çizimler ve emir şifresi girildiyse Al/Sat
    kapaliYaz('ctrader', 1); kapaliYaz('mt5', 0); bag?.kes(); $('hesaplar').hidden = true; bag = new Kopru({ ...oku('mt5', {}), emir: oku('emir', null) }, { islemler: () => { if (bag?.durum) canliYaz(); emirler?.ciz(); }, olay: e => emirler?.olay(e), hal: canliHal, gecmis: canliGecmis, tik: canliTik, kaynak: k => kaynakDegis(k.id), cizim: L => { if (esHazir) esAl(L); }, esle: () => esitle(), haber: haberAl }); bag.baslat();
  }
  function kaynakDegis(id) { if (sonHesap !== null && sonHesap !== id) { if (T !== null) sarBit(); H1 = H5 = CAN = null; eskiLazim = false; clearTimeout(duzZ); } sonHesap = id; }      // iki brokerın mumu karışmasın
  function canliBaslat(k) {
    kapaliYaz('mt5', 1); bag?.kes(); bag = new Canli(k, { hal: canliHal, gecmis: canliGecmis, tik: canliTik, kimlik: y => yaz('ctrader', y), hesaplar: canliHesaplar, islemler: () => emirler?.ciz(), olay: e => emirler?.olay(e) }, k.adres); bag.baslat();
  }
  let sonHesap = null; const hesapAdi = h => (h.broker || 'cTrader') + (h.gercek ? ' · gerçek' : ' · demo');
  function canliHesaplar(L, h) {                                                         // izin verilen hesaplar; seçilenin mumları gelir
    const y = oku('ctrader', {}); yaz('ctrader', { ...y, hesap: h.id, gercek: h.gercek });
    kaynakDegis(h.id); const k = $('hesaplar'); k.hidden = L.length < 2;
    k.replaceChildren(...L.map(q => { const b = document.createElement('button'), a = document.createElement('b'), i = document.createElement('small'); b.type = 'button'; a.textContent = hesapAdi(q); i.textContent = q.no; b.append(a, i); b.setAttribute('aria-pressed', q.id === h.id); b.onclick = () => { if (q.id === bag?.secili?.id && bag.durum !== 'hata') return; const y = { ...oku('ctrader', {}), hesap: q.id, gercek: q.gercek }; yaz('ctrader', y); canliBaslat(y); }; return b; }));
  }
  function bosEkran(yz, dugme = true) {                                                   // grafik daha yokken
    const b = document.createElement('button'), p = document.createElement('p'); p.textContent = yz; b.className = 'ana'; b.type = 'button'; const m = !!oku('mt5', null)?.anahtar; b.textContent = m ? 'MT5’e bağlan' : 'cTrader’a bağlan'; b.onclick = () => $(m ? 'mt5Ac' : 'canliAc').click();
    $('bekle').replaceChildren(p, ...(dugme ? [b] : [])); $('bekle').hidden = false;
  }
  let sonMetin = '';
  function canliYaz() {                                                                  // Ayarlar'daki açıklama ve düğmeler
    const kod = bag.durum, metin = sonMetin, m = mt5mi(), kapali = kod === 'kapali' || kod === 'hata', durgun = m && kod === 'canli' && !bag.piyasa;
    $('canliYazi').textContent = kod === 'canli' ? m ? 'MT5’ten geliyor: ' + [bag.secili.broker, bag.secili.sembol].filter(Boolean).join(' · ') + (durgun ? '. Piyasa şu an kapalı.' : '.') + ' ' + bag.emirYazi : 'Bağlı: ' + hesapAdi(bag.secili) + (bag.secili.no ? ' · ' + bag.secili.no : '') + (bag.secili.gercek ? '. Gerçek hesapta yalnız fiyat gelir, emir kapalı.' : bag.emirHesabi ? '. Al ve Sat açık, 0.01 lot.' : bag.izin === 'islem' ? '. Bu hesapta 0.01 lot açılamıyor, Al ve Sat kapalı.' : '. İzin yalnız izleme. Al ve Sat için Playground’dan işlem izni al.') : kod === 'kapali' ? 'Kapalı.' + (CAN ? ' Grafik son gelen fiyatta durdu.' : '') : metin;
    const eA = $('emirAc'); eA.hidden = !(m && kod === 'canli' && bag.oturum); eA.textContent = m && bag.eh ? 'Al ve Sat’ı bu cihazda kapat' : 'Al ve Sat’ı aç';
    $('mt5Ac').textContent = m && !kapali ? 'Bağlantıyı kes' : 'MT5’ten al'; $('canliAc').textContent = m || kapali ? 'cTrader’a bağlan' : 'Bağlantıyı kes';
  }
  function canliHal(kod, metin) {
    const m = mt5mi(), kapali = kod === 'kapali' || kod === 'hata', durgun = m && kod === 'canli' && !bag.piyasa;
    if (!chart) bosEkran(kod === 'kapali' ? BOS() : kod === 'hata' ? metin : kod === 'uyuyor' ? metin + '. Bilgisayar ve MT5 açılınca kendiliğinden gelir.' : kod === 'koptu' ? metin + '. Yeniden denenecek.' : 'Mumlar geliyor', kapali);
    if (kod === 'canli') { setTimeout(canliTamamla, 800); if (m) setTimeout(esitle, 50); }
    const e = $('canli'); e.hidden = kod === 'kapali'; e.dataset.hal = durgun ? 'durgun' : kod; e.textContent = durgun ? 'piyasa kapalı' : { canli: 'canlı', baglaniyor: 'bağlanıyor', koptu: 'koptu', uyuyor: 'MT5 kapalı', hata: 'bağlanamadı' }[kod] ?? '';
    sonMetin = metin; canliYaz(); if (chart) cubuk(); if (kod === 'hata') haber(metin); emirler?.ciz(); if (chart && adet()) fiyatYaz(mumu(adet() - 1).c);
  }
  const BOS = () => oku('mt5', null)?.anahtar ? 'Canlı altın fiyatı kapalı.' : 'Canlı altın fiyatı için MT5 linkini aç ya da cTrader’a bağlan.';
  function mt5Hazirla() {                                                                // linkteki anahtar bu cihaza alınır, adres çubuğundan silinir
    const a = location.hash.match(/^#mt5=([0-9a-f]{64})$/)?.[1]; if (a) { yaz('mt5', { anahtar: a }); history.replaceState(null, '', location.pathname + location.search); }
    const k = oku('mt5', null); $('mt5Bolum').hidden = !Kopru.anahtarMi(k?.anahtar); return a ? 'yeni' : !$('mt5Bolum').hidden && !k.kapali ? 'acik' : '';
  }
  function canliHazirla(yalniz) {
    if (window.claude?.use || !window.Canli) return;                                     // claude.ai içindeki sayfa dışarı bağlanamaz
    if (window.EmirEkrani) emirler = EmirEkrani({ $, f2, dolar, haber, PY, YP: y => seri.coordinateToPrice(y), boyut: () => ({ W, Yuk }), bag: () => bag, gorunur: () => !!chart && T === null });
    $('canliBolum').hidden = false; const k = oku('ctrader', null), A = ['id', 'gizli', 'izin', 'yenile'];
    $('canliAc').onclick = () => { if (bag && !mt5mi() && !['kapali', 'hata'].includes(bag.durum)) { bag.kes(); const y = oku('ctrader', null); if (y) yaz('ctrader', { ...y, kapali: 1 }); return; } const y = oku('ctrader', {}) ?? {}; for (const a of A) $('c_' + a).value = y[a] ?? ''; $('ayar').close(); $('baglan').showModal(); };
    $('baglanForm').onsubmit = e => { if (e.submitter?.value !== 'bagla') return; e.preventDefault(); const y = Object.fromEntries(A.map(a => [a, $('c_' + a).value.trim()])); if (!y.id || !y.gizli || !y.izin) { $('baglanHata').textContent = 'İlk üç kutu dolu olmalı.'; return; } $('baglanHata').textContent = ''; const es = oku('ctrader', {}); yaz('ctrader', { ...(es?.adres ? { adres: es.adres } : {}), ...(es?.hesap ? { hesap: es.hesap, gercek: es.gercek } : {}), ...y }); $('baglan').close(); canliBaslat(oku('ctrader', y)); };
    $('unut').onclick = () => { try { localStorage.removeItem('grafik.ctrader'); } catch { } for (const a of A) $('c_' + a).value = ''; bag?.kes(); $('hesaplar').hidden = true; $('baglan').close(); haber('cTrader bilgileri bu cihazdan silindi'); };
    addEventListener('visibilitychange', () => { if (!document.hidden) bag?.uyan(); }); addEventListener('online', () => bag?.uyan());
    if (window.Kopru) {
      const h = mt5Hazirla(); addEventListener('hashchange', () => { if (mt5Hazirla() === 'yeni') { $('ayar').close(); mt5Baslat(); } });
      $('mt5Ac').onclick = () => { if (mt5mi() && !['kapali', 'hata'].includes(bag.durum)) { bag.kes(); kapaliYaz('mt5', 1); } else mt5Baslat(); };
      $('mt5Link').onclick = async () => { const l = location.origin + location.pathname + '#mt5=' + oku('mt5', {}).anahtar; try { await navigator.clipboard.writeText(l); haber('Link kopyalandı. Öteki cihazda bir kez aç'); } catch { prompt('Linki kopyala', l); } };
      $('emirAc').onclick = async () => { if (bag.eh) { try { localStorage.removeItem('grafik.emir'); } catch { } await bag.emirAc(null); canliYaz(); emirler?.ciz(); return haber('Al ve Sat bu cihazda kapandı'); } $('e_sifre').value = ''; $('emirHata').textContent = ''; $('ayar').close(); $('emirSifre').showModal(); };
      $('emirForm').onsubmit = async e => {
        if (e.submitter?.value !== 'ac') return; e.preventDefault(); const s = $('e_sifre').value, H = $('emirHata'), b = e.submitter; if (s.length < 8) { H.textContent = 'Şifre en az 8 karakter.'; return; } if (!mt5mi() || b.disabled) return;
        b.disabled = true; H.textContent = 'MT5’e soruluyor'; try { const k = await Kopru.emirSifresi(oku('mt5', {}).anahtar, s); await bag.emirAc(k); if (bag.poz === null) { H.textContent = bag.emirSorun ?? 'MT5’ten cevap gelmedi, yeniden dene.'; await bag.emirAc(null); } else { yaz('emir', k); $('e_sifre').value = ''; $('emirSifre').close(); haber(bag.emirYazi); } } finally { b.disabled = false; canliYaz(); emirler?.ciz(); }
      };
      if (h) return mt5Baslat();
    }
    if (k?.id && !k.kapali) canliBaslat(k); else if (yalniz) bosEkran(BOS());
  }

  async function basla() {
    if (!window.LightweightCharts) throw Error('grafik parçası yüklenmedi');
    if (!DK[tf]) tf = 5;
    if (document.documentElement.dataset.yalnizCanli !== undefined) return canliHazirla(true);      // site kopyasında kayıtlı mum yok: ilk canlı mumlarla açılır
    [S[1], S[5]] = await Promise.all([veri('m1u'), veri('m5u')]); S[15] = grupla(S[5], 900); YIL = new Date((S[5].t.at(-1) + TR) * 1000).getUTCFullYear(); grafikKur(); ortak(); canliHazirla();
  }
  function grafikKur() {
    const LC = LightweightCharts; chart = LC.createChart(kap, {
      autoSize: true, localization: { locale: 'tr-TR', timeFormatter: t => gun(t) + ' ' + saat(t) },
      layout: { background: { color: '#ffffff' }, textColor: '#3a3f48', fontSize: 12, fontFamily: FT },
      grid: { vertLines: { visible: false }, horzLines: { visible: false } }, crosshair: { mode: 0 },
      rightPriceScale: { borderColor: '#dfe2e7', scaleMargins: { top: .12, bottom: .1 }, minimumWidth: 62 },
      timeScale: { borderColor: '#dfe2e7', timeVisible: true, secondsVisible: false, minBarSpacing: 1.2, tickMarkFormatter: (t, tip) => tip <= 2 ? gun(t) : saat(t) },
      kineticScroll: { touch: true, mouse: false }
    });
    seri = chart.addSeries(LC.CandlestickSeries, { priceLineColor: '#5c6370', priceLineStyle: 1 }); ts = chart.timeScale(); ps = chart.priceScale('right');
    seri.attachPrimitive(katman); renkler(); mumlar(); hesap();
    chart.subscribeCrosshairMove(p => { const m = p.seriesData?.get(seri); $('mum').textContent = m ? gun(p.time) + ' ' + saat(p.time) + '  A ' + f2(m.open) + '  Y ' + f2(m.high) + '  D ' + f2(m.low) + '  K ' + f2(m.close) : ''; });
    ts.subscribeVisibleLogicalRangeChange(() => dugmeler());
    requestAnimationFrame(() => { olc(); sona(); $('bekle').hidden = true; });
  }

  document.querySelector('header .dilim').addEventListener('click', e => { const b = e.target.closest('[data-tf]'); if (b && chart) dilim(+b.dataset.tf); });
  $('arac').addEventListener('click', e => { const b = e.target.closest('[data-arac]'); if (b && chart) aracSec(b.dataset.arac); });
  $('ipucu').lastElementChild.onclick = () => aracSec(null); $('tarihGit').onclick = tarihGit;
  $('basla').onclick = () => {
    const d = D.find(d => d.id === secili); if (!d || T === null) return; dur(); const ne = $('basla').textContent;
    if (ne === 'Başlat') {
      const kt = K.map(k => k.oto ? { tf: k.oto, a: k.alt, u: k.ust } : D.find(d => d.id === k.id)).filter(q => q.a - .5 <= d.a && q.u + .5 >= d.a).sort((a, b) => b.tf - a.tf)[0];
      kaydet(D.map(q => q === d ? { ...d, b: T, ...(kt ? { kt: kt.tf } : {}) } : q), false); gecmis = []; ileri = []; $('geriAl').disabled = true; haber('Emir bekliyor. Mumları ilerlet');
    } else { const c = [T, mumu(adet() - 1).c]; kaydet(D.map(q => q === d ? { ...d, c } : q), false); kaydet(D.map(q => q.id === d.id ? { ...q, r: I.get(d.id) } : q), false); const r = I.get(d.id); haber(r.hal === 'iptal' ? 'Emir iptal edildi' : 'Kapandı: ' + dolar(kar(d, r))); }
    cubuk();
  };
  const cikar = f => D.flatMap(d => !f(d) || d.k === 'sil' ? [d] : d.b !== undefined ? [{ ...d, gizli: 1 }] : []);     // parasız işlem grafikten kalkar, defterde kalır
  function defter() {
    const L = $('liste'), I2 = D.filter(d => d.b !== undefined && d.r?.hal !== 'iptal').sort((a, b) => b.b - a.b), bit = I2.filter(d => d.r), top = bit.reduce((t, d) => t + kar(d, d.r), 0), k = h => bit.filter(d => d.r.hal === h).length;
    $('ozet').textContent = !I2.length ? 'Henüz işlem yok. Geri sar, Long ya da Short çiz, Başlat’a bas.' : bit.length + ' biten işlem · ' + k('hedef') + ' hedef · ' + k('stop') + ' stop · ' + k('kapandi') + ' elle · toplam ' + dolar(top);
    L.replaceChildren(...I2.map(d => {
      const e = document.createElement('div'), a = document.createElement('button'), b = document.createElement('b'), i = document.createElement('small'), v = document.createElement('span'), x = document.createElement('button'), r = d.r;
      b.textContent = (d.k === 'long' ? 'Long' : 'Short') + ' · ' + tam(d.b); i.textContent = f2(r?.gf ?? d.a) + (r ? ' → ' + f2(r.cf) : '') + ' · ' + (d.kt ? d.kt + ' dk kutundan' : 'kutu yok');
      v.textContent = r ? dolar(kar(d, r)) : 'sürüyor'; v.className = !r ? '' : kar(d, r) >= 0 ? 'yes' : 'kir'; const s = document.createElement('span'); s.append(b, i); a.append(s, v); a.type = x.type = 'button'; x.textContent = 'Sil'; x.className = 'kir'; e.append(a, x);
      a.onclick = () => { $('defter').close(); kaydet(D.map(q => { if (q.id !== d.id) return q; const { gizli, ...k } = q; return k; }), false); dur(); T = null; dilim(d.tf); sar(r ? r.cz : d.b); sec(d.id); };
      x.onclick = () => { if (x.dataset.emin) { kaydet(D.filter(q => q.id !== d.id), false); defter(); } else { x.dataset.emin = 1; x.textContent = 'Emin misin?'; } };
      return e;
    }));
  }
  $('defterAc').onclick = () => { $('arac').classList.remove('acik'); defter(); $('defter').showModal(); }; $('defter').addEventListener('click', e => { if (e.target === $('defter')) $('defter').close(); });
  $('cizimAc').onclick = () => $('arac').classList.toggle('acik'); addEventListener('pointerdown', e => { if (!e.target.closest('#arac')) $('arac').classList.remove('acik'); });
  $('sil').onclick = () => { const id = secili; if (oto.some(z => z.id === id)) return bolgeSil(id); kaydet(cikar(d => d.id === id)); haber('Silindi. Üstteki okla geri alabilirsin'); }; $('bitti').onclick = () => sec(null); $('zil').onclick = zilBas;
  $('palet').replaceChildren(...PAL.map(([r, ad]) => { const b = document.createElement('button'), i = document.createElement('i'); b.dataset.rn = r; b.setAttribute('aria-label', ad); i.style.background = r; b.append(i); b.onclick = () => tarz({ rn: r }); return b; }));
  $('renkAc').onclick = () => { $('stil').hidden = !$('stil').hidden; };
  for (const b of document.querySelectorAll('[data-kal]')) b.onclick = () => tarz({ kal: +b.dataset.kal });
  $('kesik').onclick = () => tarz({ kes: $('kesik').getAttribute('aria-pressed') !== 'true' });
  $('duzle').onclick = () => kaydet(D.map(d => d.id === secili ? { ...d, p2: d.a } : d)); $('kopya').onclick = () => kopyala(D.find(d => d.id === secili));
  $('geriAl').onclick = () => { if (!gecmis.length) return; const y = JSON.parse(gecmis.pop()); ileri.push(JSON.stringify(D)); sec(null); kaydet(y, false); };
  function ileriAl() { if (!ileri.length) return; const y = JSON.parse(ileri.pop()); gecmis.push(JSON.stringify(D)); sec(null); kaydet(y, false); }
  $('sigdir').onclick = () => { ps.setAutoScale(true); dugmeler(); }; $('sona').onclick = sona;
  $('cik').onclick = sarBit; $('onceki').onclick = () => { dur(); adim(-1); }; $('sonraki').onclick = () => { dur(); adim(1); }; $('oynat').onclick = oynat;
  $('hiz').onclick = () => { hiz = hiz === 1 ? 3 : hiz === 3 ? 8 : 1; $('hiz').textContent = hiz + 'x'; if (oynuyor) { dur(); oynat(); } };
  const bolYaz = () => { for (const b of document.querySelectorAll('[data-bol]')) b.setAttribute('aria-pressed', !!ayar.bol[b.dataset.bol]); const s = silinen().size; $('bolGeri').hidden = !s; $('bolGeri').textContent = 'Sildiğim ' + s + ' bölgeyi geri getir'; };
  for (const b of document.querySelectorAll('[data-bol]')) b.onclick = () => { ayar.bol = { ...ayar.bol, [b.dataset.bol]: !ayar.bol[b.dataset.bol] }; yaz('ayar', ayar); bolYaz(); hesap(); };
  $('bolGeri').onclick = () => { kaydet(D.filter(d => d.k !== 'sil')); bolYaz(); };
  $('ayarAc').onclick = () => { bolYaz(); $('ayar').showModal(); }; $('ayar').addEventListener('click', e => { if (e.target === $('ayar')) $('ayar').close(); });
  for (const [id, a] of [['a_mum', 'mum'], ['a_disi', 'disi'], ['a_fvg', 'fvg'], ['a_swing', 'swing'], ['a_sfib', 'sfib'], ['a_son', 'son'], ['a_borsa', 'borsa'], ['a_haber', 'haber']]) { $(id).checked = ayar[a]; $(id).onchange = e => { ayar[a] = e.target.checked; yaz('ayar', ayar); bos = null; hesap(); }; }
  for (const b of document.querySelectorAll('[data-renk]')) b.onclick = () => { ayar.renk = b.dataset.renk; yaz('ayar', ayar); renkler(); };
  let emin = 0; $('hepsi').onclick = e => { if (Date.now() - emin > 4000) { emin = Date.now(); e.target.textContent = oku('mt5', null)?.anahtar && yaziyorum && !esEski ? 'Telefonda da bilgisayarda da silinir, bir daha dokun' : 'Emin misin? Bir daha dokun'; setTimeout(() => e.target.textContent = 'Bütün çizimleri sil', 4000); } else { emin = 0; kaydet(cikar(() => true)); e.target.textContent = 'Bütün çizimleri sil'; $('ayar').close(); haber('Çizimler silindi. Üstteki okla geri alabilirsin'); } };
  function shift(v) { if (shf === v || !sonN) return; shf = v; if (P?.tip === 'tut') tasi(...sonN); else if (aday && arac === 'trend') onizle(...sonN); }
  addEventListener('keyup', e => { if (e.key === 'Shift') shift(false); });
  addEventListener('keydown', e => {
    if (!chart || $('ayar').open || $('defter').open || $('baglan').open || e.altKey || e.metaKey) return; const k = e.key.toLowerCase();
    if (e.ctrlKey) { const d = D.find(d => d.id === secili); if (k === 'z') e.shiftKey ? ileriAl() : $('geriAl').click(); else if (k === 'y') { ileriAl(); e.preventDefault(); } else if (k === 'c' && d && TASI[d.k]) pano = { ...d }; else if (k === 'v') kopyala(pano); return; }
    if (k === 'shift') return shift(true);
    const a = { k: 'kutu', q: 'qml', f: 'fl', b: 'fib', r: 'geri', t: 'trend', y: 'isin', o: 'olcu', d: 'firca', e: 'dkutu', l: 'long', s: 'short' }[k];
    if (a) aracSec(a); else if (k === 'escape') { if (arac) aracSec(null); else if (!emirler?.vazgec()) sec(null); } else if ((k === 'delete' || k === 'backspace') && secili) $('sil').click();
    else if (T !== null && k === 'arrowright') { dur(); adim(1); e.preventDefault(); } else if (T !== null && k === 'arrowleft') { dur(); adim(-1); e.preventDefault(); } else if (T !== null && k === ' ') { oynat(); e.preventDefault(); }
  });
  basla().catch(e => { $('bekle').textContent = 'Grafik açılamadı: ' + e.message + '. Sayfayı yenile.'; });
  window.Grafik = { zamanlar, haberAl, kalan, islem, hesapDene: () => hesap(), get durum() { return { tf, T, n, kis, D, K, Y, bosN, oto, ara, x0, W, Yuk, secili, arac, aday, I, S, CAN, bag, sw, hrk }; }, X, PY, XT, sar, adim, dilim };  // sınama için
}
