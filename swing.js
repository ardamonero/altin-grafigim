/* 15 dk swingler. Hoca önce büyük alanı belirliyor, sonra içindeki son harekete odaklanıyor (18 Mart 2026).
   Büyük alan: kendi ucu düzeltmeden sonra kırılınca yenilenir, başı kırılınca yön döner; içerideki hareketler onu değiştirmez.
   kucuk: true = içindeki son hareket: her belirgin tepe/dip kırılımında yenilenir.
   İkisi de yalnız kapanan mumla; iğne kırılım sayılmaz. Belirgin uç: solda 2, sağda 3 mum, iki yanda 1,5 ATR. */
const Swing = (() => {
  const AY = { sol: 2, sag: 3, atr: 1.5, kucuk: false };
  function gecmis(B, n = B.t.length, ayar = {}) {
    const { sol, sag, atr, kucuk } = { ...AY, ...ayar }, V = (i, y) => y > 0 ? B.h[i] : B.l[i], tr = [], A = [], H = [];
    const uc = { 1: null, '-1': null }; let q = 0, s = null;            // uc: son belirgin tepe / dip (k: kırıldı)
    for (let i = 0; i < n; i++) {
      tr.push(i ? Math.max(B.h[i], B.c[i - 1]) - Math.min(B.l[i], B.c[i - 1]) : B.h[0] - B.l[0]);
      q += tr[i] - (i >= 14 ? tr[i - 14] : 0); A.push(q / Math.min(14, i + 1));
      for (const y of [1, -1]) for (let p = i - sag; p >= Math.max(sol, i - 40); p--) {
        if (uc[y] && p <= uc[y].i) break;
        const v = V(p, y); let ok = true, sg = 0, sl = 0;
        for (let j = p - sol; ok && j < p; j++) ok = (v - V(j, y)) * y >= 0;
        for (let j = p + 1; ok && j <= i; j++) { ok = (v - V(j, y)) * y > 0; sg = Math.max(sg, (v - V(j, -y)) * y); }
        if (!ok) continue;
        for (let j = p - 1; j >= Math.max(0, p - 60) && (V(j, y) - v) * y <= 0; j--) sl = Math.max(sl, (v - V(j, -y)) * y);
        if (Math.min(sg, sl) < atr * Math.min(A[p], A[i])) continue;
        uc[y] = { i: p, p: v, k: false }; break;
      }
      for (const y of [1, -1]) {
        const u = uc[y] && !uc[y].k && (!s || uc[y].i > s.b) ? uc[y] : null, ters = s && y !== s.y, gec = p => (B.c[i] - p) * y > 0;
        const kenar = s && (ters || u) && gec(V(ters ? s.b : s.e, y)), iceri = u && (kucuk || !s) && gec(u.p);   // kenar: swing'in kendi başı ya da ucu
        if (!kenar && !iceri) continue;
        const d = ters ? s.e : u.i; let b = d, e;                        // yön dönerse eski swing'in ucundan, dönmezse son düzeltmenin bittiği yerden başlar
        for (let j = d; j <= i; j++) if ((V(j, -y) - V(b, -y)) * y <= 0) b = j;
        e = b; for (let j = b; j <= i; j++) if ((V(j, y) - V(e, y)) * y >= 0) e = j;
        const kp = kenar ? V(ters ? s.b : s.e, y) : u.p;
        if (u) u.k = true; s = { y, b, e, kp, kz: i }; H.push(s); break;
      }
      if (s && (V(i, s.y) - V(s.e, s.y)) * s.y >= 0) s.e = i;
    }
    return H.map(x => ({ ...x, bp: V(x.b, -x.y), ep: V(x.e, x.y) }));
  }
  return { gecmis, AY };
})();
if (typeof module !== 'undefined') module.exports = Swing;
