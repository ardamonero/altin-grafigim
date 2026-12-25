/* 15 dk swingler, ikisi de yalnız kapanan mumla; iğne kırılım sayılmaz.
   gecmis: büyük alan (mavi). Kendi ucu düzeltmeden sonra kırılınca yenilenir, başı kırılınca yön döner; içerideki hareketler onu değiştirmez.
   son: içindeki son küçük swing, yani son kırılımı yapan bacak.
     1) Düzeltme sayılması için uçtan sonra en az 3 mum ve bacağın en az 0,236'sı kadar geri dönüş gerekir (hocanın ölçüsü).
     2) Uç kapanışla kırılınca yeni bacak, son düzeltmenin bittiği yerden başlar. Başı kapanışla kırılırsa yön döner.
     3) Düzeltmenin içinden yeni bacak ancak belirgin bir uç (iki yanda 2 ATR) kapanışla kırılırsa çıkar; daha küçük dönüşler sayılmaz.
   kirilan: büyük alanın kırdığı yer. */
const Swing = (() => {
  const AY = { sol: 2, sag: 3, atr: 1.5 }, AK = { sol: 2, sag: 3, fib: .236, atr: 2 };
  function atrler(B, n) {
    const A = [], tr = []; let q = 0;
    for (let i = 0; i < n; i++) { tr.push(i ? Math.max(B.h[i], B.c[i - 1]) - Math.min(B.l[i], B.c[i - 1]) : B.h[0] - B.l[0]); q += tr[i] - (i >= 14 ? tr[i - 14] : 0); A.push(q / Math.min(14, i + 1)); }
    return A;
  }
  const uzak = (V, a, b, y) => { let k = a; for (let j = a; j <= b; j++) if ((V(j, y) - V(k, y)) * y >= 0) k = j; return k; };   // a..b arasında y yönündeki en uç mum
  function belirgin(V, A, p, i, y, sol, atr) {                            // p, i mumuna kadar belirgin uç mu
    const v = V(p, y); let sg = 0, sl = 0;
    for (let j = p - sol; j < p; j++) if ((v - V(j, y)) * y < 0) return false;
    for (let j = p + 1; j <= i; j++) { if ((v - V(j, y)) * y <= 0) return false; sg = Math.max(sg, (v - V(j, -y)) * y); }
    for (let j = p - 1; j >= Math.max(0, p - 60) && (V(j, y) - v) * y <= 0; j--) sl = Math.max(sl, (v - V(j, -y)) * y);
    return Math.min(sg, sl) >= atr * Math.min(A[p], A[i]);
  }
  function ucGuncelle(uc, V, A, i, { sol, sag, atr }) {
    for (const y of [1, -1]) for (let p = i - sag; p >= Math.max(sol, i - 40); p--) {
      if (uc[y] && p <= uc[y].i) break;
      if (belirgin(V, A, p, i, y, sol, atr)) { uc[y] = { i: p, p: V(p, y), k: false }; break; }
    }
  }
  const bitir = (H, V) => H.map(x => ({ ...x, bp: V(x.b, -x.y), ep: V(x.e, x.y) }));

  function gecmis(B, n = B.t.length, ayar = {}) {
    const a = { ...AY, ...ayar }, V = (i, y) => y > 0 ? B.h[i] : B.l[i], A = atrler(B, n), H = [], uc = { 1: null, '-1': null }; let s = null;
    for (let i = 0; i < n; i++) {
      ucGuncelle(uc, V, A, i, a);
      for (const y of [1, -1]) {
        const u = uc[y] && !uc[y].k && (!s || uc[y].i > s.b) ? uc[y] : null, ters = s && y !== s.y, gec = p => (B.c[i] - p) * y > 0;
        const kenar = s && (ters || u) && gec(V(ters ? s.b : s.e, y)), ilk = !s && u && gec(u.p);
        if (!kenar && !ilk) continue;
        const b = uzak(V, ters ? s.e : u.i, i, -y), ki = kenar ? (ters ? s.b : s.e) : u.i;   // yön dönerse eski swing'in ucundan, dönmezse son düzeltmenin bittiği yerden başlar
        if (u) u.k = true; s = { y, b, e: uzak(V, b, i, y), kp: V(ki, y), ki, kz: i }; H.push(s); break;
      }
      if (s && (V(i, s.y) - V(s.e, s.y)) * s.y >= 0) s.e = i;
    }
    return bitir(H, V);
  }

  function son(B, n = B.t.length, ayar = {}) {
    if (!n) return [];
    const a = { ...AK, ...ayar }, V = (i, y) => y > 0 ? B.h[i] : B.l[i], A = atrler(B, n), uc = { 1: null, '-1': null };
    let s = { y: 1, b: 0, e: 0, d: null, kz: 0, kp: B.h[0], ki: 0 }; const H = [s];
    const kur = (bas, i, y) => { const x = { b: uzak(V, bas, i, -y), d: null }; x.e = x.b; for (let j = x.b; j <= i; j++) ilerle(x, j, y); return x; };
    function ilerle(x, i, y) {                                            // d: son geçerli düzeltmenin başladığı uç
      if (x.d !== null && (B.c[i] - V(x.e, y)) * y > 0) { const ki = x.e, m = kur(x.d + 1, i, y); x.b = m.b; x.e = m.e; x.d = m.d; x.ki = ki; x.kp = V(ki, y); return true; }
      if ((V(i, y) - V(x.e, y)) * y >= 0) x.e = i;
      else if (i - x.e >= a.sag && (V(x.e, y) - V(uzak(V, x.e + 1, i, -y), -y)) * y >= a.fib * (V(x.e, y) - V(x.b, -y)) * y) x.d = x.e;
      return false;
    }
    for (let i = 0; i < n; i++) {
      ucGuncelle(uc, V, A, i, a);
      const eski = { b: s.b, e: s.e };
      if (ilerle(s, i, s.y)) { const y = s.y, m = { ...s, kz: i }; s.b = eski.b; s.e = eski.e; s = m; H.push(s); if (uc[y] && (B.c[i] - uc[y].p) * y > 0) uc[y].k = true; continue; }
      for (const y of [1, -1]) {
        const u = uc[y] && !uc[y].k && uc[y].i > s.b ? uc[y] : null, ters = y !== s.y, gec = p => (B.c[i] - p) * y > 0, bas = ters && gec(V(s.b, y)), ic = u && gec(u.p);
        if (!bas && !ic) continue;
        const ki = bas ? s.b : u.i, x = kur(ters ? s.e : u.i + 1, i, y); if (u) u.k = true;
        s = { ...x, y, kz: i, ki, kp: V(ki, y) }; H.push(s); break;
      }
    }
    return bitir(H, V);
  }

  /* Büyük alanın kırdığı yer: kuralın geçtiği uç; başından önceki son belirgin uç daha ileride ve kapanışla geçildiyse o.
     Kuralın ucu bacağın kendi içindeyse (iğneyle ilerlemiş uç) yine başından öncekine bakılır. */
  function kirilan(B, x, n = B.t.length) {
    const V = (i, y) => y > 0 ? B.h[i] : B.l[i], y = x.y, A = atrler(B, n), r = { p: x.kp, i: x.ki, k: x.kz };
    for (let p = x.b - 1; p >= Math.max(AY.sol, x.b - 400); p--) {
      if (!belirgin(V, A, p, x.b, y, AY.sol, AY.atr)) continue;
      if ((V(p, y) - r.p) * y > 0 || r.i >= x.b) for (let k = x.b + 1; k < n; k++) if ((B.c[k] - V(p, y)) * y > 0) return { p: V(p, y), i: p, k };
      break;
    }
    return r;
  }
  return { gecmis, son, kirilan, AY, AK };
})();
if (typeof module !== 'undefined') module.exports = Swing;
