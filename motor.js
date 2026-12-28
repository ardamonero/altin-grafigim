/* Hoca Mum motoru: hoca-mum/mum_motor.py ve kutu_motor.py ile aynı hesap.
   B = {t,o,h,l,c} dizileri. y=+1 yukarı dönüş, -1 aşağı dönüş. k=0 son kapanan mum. */
(function (kok) {
  const abs = Math.abs, max = Math.max, min = Math.min;
  const TEK = new Set(['pin bar', 'doji', 'istekli mum', 'ters iğneli mum']);
  const UC = 10, PAY = 0.5, YN = 5;

  function atr(B) {
    const n = B.t.length, r = new Float64Array(n); let a = 0;
    for (let i = 0; i < n; i++) {
      const tr = i ? max(B.h[i], B.c[i - 1]) - min(B.l[i], B.c[i - 1]) : B.h[0] - B.l[0];
      a = i ? (a * 13 + tr) / 14 : tr; r[i] = a;
    }
    return r;
  }

  /* y yönüne çevrilmiş mumlar: her kural yalnız yukarı dönüş için yazılır */
  class M {
    constructor(B, i, y, a) { this.B = B; this.i = i; this.y = y; this.a = a; }
    o(k) { return this.y * this.B.o[this.i - k]; }
    c(k) { return this.y * this.B.c[this.i - k]; }
    h(k) { return this.y > 0 ? this.B.h[this.i - k] : -this.B.l[this.i - k]; }
    l(k) { return this.y > 0 ? this.B.l[this.i - k] : -this.B.h[this.i - k]; }
    g(k) { return this.c(k) - this.o(k); }
    r(k) { return this.h(k) - this.l(k); }
    gu(k) { return max(this.o(k), this.c(k)); }
    ga(k) { return min(this.o(k), this.c(k)); }
    al(k) { return this.ga(k) - this.l(k); }
    us(k) { return this.h(k) - this.gu(k); }
  }
  const her = (s, n, f) => { for (let k = s; k < n; k++) if (!f(k)) return false; return true; };
  const biri = (s, n, f) => { for (let k = s; k < n; k++) if (f(k)) return true; return false; };

  function icinde(m, s, n) {
    if (m.r(n) < .5 * m.a || n <= s) return false;
    return her(s, n, k => m.h(k) <= m.h(n) && m.l(k) >= m.l(n) && m.r(k) <= .9 * m.r(n));
  }
  const pinmi = (m, k) => m.r(k) >= .6 * m.a && m.al(k) >= .6 * m.r(k) && m.us(k) <= .25 * m.r(k);
  function engulf(m, k) {
    const doji = abs(m.g(k + 1)) <= .1 * m.r(k + 1);
    if (!(m.g(k + 1) < 0 || doji)) return false;
    return m.g(k) >= .3 * m.r(k) && m.r(k) >= .6 * m.a && m.g(k) > abs(m.g(k + 1)) && m.c(k) > m.gu(k + 1) && m.o(k) <= m.ga(k + 1) + .1 * m.r(k + 1);
  }
  function tersengulf(m, k) {
    if (!(m.g(k + 1) > 0)) return false;
    return -m.g(k) >= .3 * m.r(k) && m.r(k) >= .6 * m.a && -m.g(k) > m.g(k + 1) && m.c(k) < m.ga(k + 1) && m.o(k) >= m.gu(k + 1) - .1 * m.r(k + 1);
  }
  function bobin(m, s) {
    let n = 0, ust = 0, alt = 0, ou = 0, oa = 0, eb = 0, ek = 0, d = 0, renk = false, say = 0;
    for (let k = s; k < s + 7; k++) {
      const u = m.gu(k), l = m.ga(k), g = u - l;
      if (n && g <= .25 * eb && u <= ust && l >= alt && d === 0) { d++; say++; continue; }
      if (g <= 0) break;
      if (n && (m.g(k) > 0) === renk) break;
      const b = n ? max(eb, g) : g, mm = n ? min(ek, g) : g, u2 = n ? min(ou, u) : u, l2 = n ? max(oa, l) : l;
      if (mm < .5 * b || u2 - l2 < .5 * mm) break;
      eb = b; ek = mm; ou = u2; oa = l2; ust = n ? max(ust, u) : u; alt = n ? min(alt, l) : l; renk = m.g(k) > 0; n++; say++;
    }
    return [n >= 4 && eb >= .3 * m.a, ust, alt, say];
  }

  /* [ad, formasyonun ilk mumu kaç mum önce] ya da null */
  function bul(B, i, y, a) {
    const m = new M(B, i, y, a), r0 = m.r(0);
    if (r0 <= 0) return null;
    const boy = r0 >= .6 * a, guclu = boy && m.g(0) >= .5 * r0, govde = boy && m.g(0) >= .3 * r0;
    let dol = null;
    if (guclu) for (let k = 1; k < 7; k++) {
      if (m.r(k) >= .6 * a && m.us(k) >= .5 * m.r(k) && m.c(0) >= m.h(k) && m.o(0) <= m.gu(k) + .1 * m.r(k) && her(1, k, j => m.c(j) <= m.h(k))) {
        const b1 = bobin(m, k + 1), b0 = bobin(m, k);
        dol = b1[0] ? ['testere', k + 1 + b1[3] - 1] : b0[0] ? ['testere', k + b0[3] - 1] : ['boşalt doldur', k]; break;
      }
    }
    if (dol && dol[0] === 'testere') return dol;
    if (boy && m.al(0) >= m.us(0) && (m.al(0) >= .5 * r0 || (m.g(0) > 0 && m.al(0) >= .3 * r0)))
      for (let n = 2; n < 8; n++) if (m.l(0) < m.l(n) && icinde(m, 1, n)) {
        let e = Infinity; for (let k = 1; k < n; k++) e = min(e, m.l(k));
        if (m.c(0) >= e) return ['pin barlı fake setup', n];
      }
    if (guclu) for (const s of [2, 3]) for (let n = s + 1; n < s + 6; n++)
      if (icinde(m, s, n) && biri(1, s, k => m.c(k) < m.l(n)) && m.c(0) >= (m.h(s) + m.l(s)) / 2 && m.g(1) <= 0 && (s === 2 || m.c(1) < m.l(n))) return ['pin barsız fake setup', n];
    if (govde) for (const s of [1, 2]) {
      const [ok, u, l, ad] = bobin(m, s);
      if (ok && m.c(0) > u && (s === 1 || (l <= m.c(1) && m.c(1) <= u))) return ['bobin çözülmesi', s + ad - 1];
    }
    if (guclu && m.g(1) < 0 && m.g(2) > 0 && m.g(3) < 0 && -m.g(3) >= .5 * m.r(3) && m.g(2) >= .1 * m.r(2) && -m.g(1) >= .1 * m.r(1) && max(-m.g(1), m.g(2)) <= .7 * min(-m.g(3), m.g(0)) && m.g(0) >= -.7 * m.g(3)) return ['at nalı', 3];
    if (guclu) for (const n of [2, 3]) {
      const g = m.g(n);
      if (g < 0 && -g >= .5 * m.r(n) && m.r(n) >= .6 * a && her(1, n, k => abs(m.g(k)) <= .3 * -g && m.gu(k) <= m.o(n) - .5 * -g) && m.c(0) - m.c(n) >= .7 * -g) return ['yıldız', n];
    }
    const e = engulf(m, 0);
    if (guclu && pinmi(m, 1) && m.c(0) > m.h(1)) return ['pin bar + engulf', 1];
    if (e && pinmi(m, 2) && m.l(0) >= m.l(2) - .1 * a) return ['pin bar + engulf', 2];
    if (e) {
      for (let s = 2; s < 7; s++) if (tersengulf(m, s) && m.c(0) >= m.gu(s + 1)) {
        let ek = Infinity; for (let k = 0; k < s; k++) ek = min(ek, m.c(k));
        if (s === 2 || (abs(m.ga(1) - m.c(s)) <= .5 * max(-m.g(s), a) && ek >= m.l(s) - .3 * a)) return [s === 2 ? 'çift engulf' : 'engulf simetri', s + 1];
      }
      if (her(0, 2, k => m.us(k) >= .2 * m.r(k) && m.us(k) >= 3 * m.al(k)) && m.r(1) >= .5 * a) return ['sihirli engulf', 1];
    }
    if (dol) return dol;
    if (e) return ['engulf', 1];
    if (m.g(0) > 0) for (const n of [3, 4]) {
      const g = -m.g(n);
      if (g >= a && g >= .5 * m.r(n) && her(0, n, k => 0 < m.g(k) && m.g(k) <= .6 * g) && m.c(0) > m.o(n) && m.o(n) >= m.c(1)) return ['momentum kaybı', n];
    }
    if (govde) for (let n = 2; n < 8; n++) if (icinde(m, 1, n) && m.c(0) > m.h(n)) return ['inside bar kırılımı', n];
    if (boy && m.h(0) > m.h(1) && m.l(0) < m.l(1) && m.g(0) > 0) {
      if (m.gu(1) <= m.o(0) + .1 * m.r(1) && m.al(0) >= .4 * r0) return ['mera mera', 1];
      if (guclu) return ['outside bar', 1];
    }
    const onceki = m.g(1) < 0 && -m.g(1) >= .5 * m.r(1) && m.r(1) >= .6 * a;
    if (guclu && onceki && m.c(0) - m.c(1) >= .7 * -m.g(1)) return ['railroad', 1];
    if (guclu && onceki && m.al(0) <= .05 * r0 && m.al(1) <= .05 * m.r(1)) return ['iğnesiz dönüş', 1];
    if (boy && m.r(1) >= .6 * a && m.g(0) >= .4 * r0 && m.g(1) >= .4 * m.r(1) && m.al(0) >= .25 * r0 && m.us(1) >= .25 * m.r(1) && m.c(0) > m.c(1)) return ['yin yang', 1];
    if (pinmi(m, 0)) {
      for (const k of [1, 2]) if (pinmi(m, k) && abs(m.l(0) - m.l(k)) <= .35 * a) return ['çift pin bar', k];
      return ['pin bar', 0];
    }
    if (r0 >= .8 * a && m.g(0) >= .45 * r0 && m.us(0) >= .25 * r0 && m.al(0) <= .1 * r0) return ['istekli mum', 1];
    if (boy && m.g(0) >= .4 * r0 && m.al(0) >= .35 * r0 && m.us(0) <= .15 * r0) return ['ters iğneli mum', 0];
    if (r0 >= .5 * a && abs(m.g(0)) <= .1 * r0 && m.al(0) >= .25 * r0 && m.us(0) >= .25 * r0) return ['doji', 0];
    return null;
  }

  const uc = (B, s, i, y) => { let e = y > 0 ? Infinity : -Infinity; for (let j = s; j <= i; j++) e = y > 0 ? min(e, B.l[j]) : max(e, B.h[j]); return e; };
  function ucta(B, i, ilk, y, a, n = UC, pay = .2) {
    const s = i - ilk; if (s - n < 0) return false;
    const f = uc(B, s, i, y), q = uc(B, s - n, s - 1, y);
    return y > 0 ? f <= q + pay * a : f >= q - pay * a;
  }

  /* Kutunun ömrü. st[j]: j mumundan önce fiyat hangi taraftaydı (0 = kutu daha doğmadı).
     bit: bittiği mum. son: 'kullanildi' | 'kirildi' | null (taze) */
  function durum(B, A, n, t, alt, ust, pay = PAY) {
    const st = new Int8Array(n); let b0 = 0, faz = 0, yon = 0, deg = false;
    { let a = 0, u = n; while (a < u) { const o = (a + u) >> 1; if (B.t[o] < t) a = o + 1; else u = o; } b0 = a; }
    for (let j = max(1, b0); j < n; j++) {
      const a = A[j - 1], p = pay * a, l = B.l[j], h = B.h[j], c = B.c[j];
      if (faz === 2) st[j] = yon;
      const ustuste = h >= alt && l <= ust, ns = h < alt - p ? -1 : l > ust + p ? 1 : 0;
      if (faz === 0) { if (ustuste) faz = 1; else if (ns && j - b0 >= 5) { faz = 2; yon = ns; } }
      else if (faz === 1) { if (ns) { faz = 2; yon = ns; } }
      else {
        if (ns === -yon) return { st, bit: j, son: 'kirildi', deg, yon };
        if (ustuste) deg = true;
        if (deg && (yon < 0 ? alt - c : c - ust) >= 2 * a) return { st, bit: j, son: 'kullanildi', deg, yon };
      }
    }
    return { st, bit: n, son: null, deg, yon };
  }
  /* QML ve magic line'ın ömrü: kutununki gibi, yalnız kalınlığı yok.
     Magic line: uç kapanışla kırılır, sonra öteki taraftan dönülür. QML: baş omuzu geçer, geri döner, aradaki uç (ara) kapanışla
     kırılınca QML tamamdır; dönüş hep omuzun olduğu taraftan beklenir. Tamam olmadan çizgi kapanmaz. */
  function cizgi(B, A, n, t, p0, qml) {
    const st = new Int8Array(n); let b0 = 0, faz = 0, ilk = 0, yon = 0, deg = false, uzak = false, gecti = false, tamam = false, ara = p0;
    { let a = 0, u = n; while (a < u) { const o = (a + u) >> 1; if (B.t[o] < t) a = o + 1; else u = o; } b0 = a; }
    for (let j = max(1, b0); j < n; j++) {
      const a = A[j - 1], l = B.l[j], h = B.h[j], c = B.c[j], us = h >= p0 && l <= p0, ns = h < p0 - PAY * a ? -1 : l > p0 + PAY * a ? 1 : 0;
      if (faz < 2) { if (faz === 0 && us) faz = 1; else if (ns && (faz || j - b0 >= 5)) { faz = 2; ilk = yon = ns; } ara = ilk > 0 ? max(ara, h) : ilk < 0 ? min(ara, l) : ara; continue; }
      if (!qml || yon === ilk) st[j] = yon;
      const kars = yon * (p0 - c), tam = yon > 0 ? p0 - h : l - p0;      // kapanış ve bütün mum ne kadar öte tarafta
      if (tamam ? tam > a : kars > .3 * a) {
        if (tamam) return { st, bit: j, son: 'kirildi', deg, yon };
        gecti = true; yon = -yon; deg = uzak = false; if (!qml) tamam = true; continue;
      }
      if (qml && !tamam) { if (!gecti) ara = ilk > 0 ? max(ara, h) : min(ara, l); else if (yon === ilk && ilk * (c - ara) > 0) { tamam = true; deg = false; } }
      if (us && uzak) deg = true;
      if (deg && tamam && -kars >= 2 * a) return { st, bit: j, son: 'kullanildi', deg, yon };
      if ((yon > 0 ? h - p0 : p0 - l) >= 1.5 * a) uzak = true;
    }
    return { st, bit: n, son: null, deg: deg && (!qml || yon === ilk), yon };
  }
  function kutuda(B, i, ilk, y, a, K, pay = PAY) {
    const s = i - ilk, p = pay * a, e = uc(B, s, i, y); let en = null;
    for (let n = 0; n < K.length; n++) {
      const { alt, ust, st, bit } = K[n];
      if (i > bit || st[s] !== y) continue;
      if (y > 0 ? (e > ust + p || B.c[i] < alt) : (e < alt - p || B.c[i] > ust)) continue;
      const u = max(0, y > 0 ? e - ust : alt - e) / a;
      if (u > 0 && !ucta(B, i, ilk, y, a, YN)) continue;
      if (en === null || u < en[1]) en = [n, u];
    }
    return en;
  }

  /* Her kapanan mum için iki yönün formasyonu: bir kez hesaplanır, geri sarmada kesilir */
  function onHesap(B, bas = 70) {
    const n = B.t.length, A = atr(B), F = [];
    for (let i = bas; i < n; i++) for (const y of [1, -1]) {
      const x = bul(B, i, y, A[i - 1]);
      if (x) F.push({ i, y, ad: x[0], ilk: x[1], uc: ucta(B, i, x[1], y, A[i - 1]) });
    }
    return { A, F };
  }
  /* n: kapanan mum sayısı. K: durum() eklenmiş kutular. */
  function yazilar(B, H, n, K, disi = true) {
    const R = [], son = {}, on = q => q === null ? 0 : q[1] > 0 ? 1 : 2;
    for (const f of H.F) {
      if (f.i >= n) break;
      const k = kutuda(B, f.i, f.ilk, f.y, H.A[f.i - 1], K);
      if (k === null && !(disi && f.uc)) continue;
      const e = son[f.y];
      if (e && on(k) <= on(e.k) && f.i - f.ilk <= e.i && (!TEK.has(e.ad) || TEK.has(f.ad))) continue;
      const r = { i: f.i, y: f.y, ad: f.ad, ilk: f.ilk, k }; R.push(r); son[f.y] = r;
    }
    return R;
  }

  /* FVG: üç mum arasındaki boşluk; gelen mum geçtiği kısmı doldurur. parça = [alt, üst] */
  class Bosluk {
    constructor() { this.G = []; }
    ekle(B, i, kapali, mum = i) {                    // g.p açık parçalar, g.d dolan parçalar [alt, üst, dolduran mum]
      const lo = B.l[i], hi = B.h[i];
      let dolan = false;
      for (const g of this.G) if (g.p.length) {
        if (hi <= g.p[0][0] || lo >= g.p[g.p.length - 1][1]) continue;                          // mum bu boşluğa değmiyor (parçalar alttan üste sıralı)
        const y = [];
        for (const [p, q] of g.p) {
          const a = max(p, lo), u = min(q, hi);
          if (u > a) { g.d.push([a, u, mum]); if (a > p) y.push([p, a]); if (q > u) y.push([u, q]); } else y.push([p, q]);
        }
        g.p = y; if (!y.length) dolan = true;
      }
      if (dolan) this.G = this.G.filter(g => g.p.length);
      if (kapali && i > 1) {
        if (lo > B.h[i - 2]) this.G.push({ i: i - 1, y: 1, p: [[B.h[i - 2], lo]], d: [] });
        if (hi < B.l[i - 2]) this.G.push({ i: i - 1, y: -1, p: [[hi, B.l[i - 2]]], d: [] });
      }
    }
  }
  const AD = (ad, y) => ad === 'yıldız' ? (y > 0 ? 'sabah yıldızı' : 'akşam yıldızı') : ad;
  const D = { atr, bul, ucta, durum, cizgi, kutuda, onHesap, yazilar, Bosluk, AD, PAY };
  if (typeof module !== 'undefined') module.exports = D; else kok.Motor = D;
})(typeof self !== 'undefined' ? self : this);
