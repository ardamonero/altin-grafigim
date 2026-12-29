/* Al / Sat çubuğu ve grafikteki işlem çizgileri (TradingView gibi: çizginin etiketinden tutup sürükle).
   cTrader emrini canli.js (yalnız demo), MT5 emrini kopru.js gönderir (demo ve gerçek, emir şifresiyle). İkisinde de stop şart. Lot cTrader'da 0.01, MT5'te köprünün izin verdiği yere kadar seçilir. */
globalThis.EmirEkrani = o => {
  const { $, f2, dolar, haber } = o, kat = $('hatlar'), cub = $('emirCubuk'), ILK = 5, AD = y => y > 0 ? 'Alış' : 'Satış';
  const yuv = p => Math.round(p * 100) / 100, hat = new Map(); let tas = null, sur = null, gid = false, emin = 0, tekEmin = null, toplu = null, topluAn = 0, aktif = null, bilinen = new Set();
  let secKat = 1; try { secKat = Math.max(1, Math.round(+localStorage.getItem('grafik.lot')) || 1); } catch { }
  const bag = () => o.bag(), lotUst = () => bag().lotUst ?? 1, katlar = () => Math.min(secKat, lotUst()), acik = () => !!bag()?.emirHesabi && ['canli', 'koptu', 'baglaniyor', 'uyuyor'].includes(bag().durum), canli = () => !!bag()?.emirVar;
  const poz = () => bag()?.poz ?? [], ons = n => (n?.hacim ?? bag().hacim) / 100, giriste = y => y > 0 ? bag().ask : bag().bid, cikista = y => (y > 0 ? bag().bid : bag().ask) ?? bag().bid;
  function taslak() { const g = tas.limit ? tas.giris : giriste(tas.yon) ?? 0; return { ...tas, tip: 'taslak', id: 'taslak', hacim: bag().hacim * katlar(), giris: g, stop: tas.stop ?? yuv(g - tas.yon * ILK), hedef: tas.hedef ?? null }; }
  function tasinmis(n) {                                                                  // sürüklenen ya da cevabı beklenen çizgi yeni yerinde görünsün; giriş taşınınca ötekiler de gelir
    const q = sur ?? gid; if (!q || q.id !== n.id || !q.ne) return n; if (q.ne !== 'giris') return { ...n, [q.ne]: q.p };
    const f = q.p - n.giris; return { ...n, giris: q.p, stop: n.stop && yuv(n.stop + f), hedef: n.hedef && yuv(n.hedef + f) };
  }
  const hepsi = () => !acik() || !bag().bid ? [] : [...poz(), ...(tas ? [taslak()] : [])].map(tasinmis);
  const anlik = n => n.tip === 'poz' ? n.yon * (cikista(n.yon) - n.giris) * ons(n) : 0;
  const hizala = (n, p) => {                                                              // stop ve hedef doğru tarafta kalsın
    const y = n.yon, f = n.tip === 'poz' ? cikista(y) : n.giris; if (sur.ne === 'stop') return yuv(y > 0 ? Math.min(p, f - .1) : Math.max(p, f + .1));
    if (sur.ne === 'hedef') return yuv(y > 0 ? Math.max(p, f + .1) : Math.min(p, f - .1)); return yuv(p);
  };

  function etiket(id, ne) {
    const k = id + ne; if (hat.has(k)) return hat.get(k); const e = document.createElement('div'), b = document.createElement('button'), s = document.createElement('span'); e.className = 'hat ' + ne; b.type = 'button'; b.append(s); e.append(b);
    const h = { e, b, s, id, ne }; hat.set(k, h); tut(b, h, ne); b.onclick = () => { if (h.cekti) h.cekti = false; else if (id !== 'taslak') { aktif = String(aktif) === String(id) ? null : id; ciz(); } };
    if (ne === 'giris') { h.sd = document.createElement('button'); h.sd.type = 'button'; h.sd.className = 'ek st'; h.sd.textContent = 'Stop'; h.sd.title = 'Stop koymak için sürükle'; e.append(h.sd); tut(h.sd, h, 'stop'); h.hd = document.createElement('button'); h.hd.type = 'button'; h.hd.className = 'ek'; h.hd.textContent = 'Hedef'; h.hd.title = 'Hedef koymak için sürükle'; e.append(h.hd); tut(h.hd, h, 'hedef');
      h.kx = document.createElement('button'); h.kx.type = 'button'; h.kx.className = 'ek kx'; h.kx.onclick = () => tekKapat(id); e.append(h.kx); }
    if (ne === 'hedef') { h.x = document.createElement('button'); h.x.type = 'button'; h.x.className = 'ek'; h.x.textContent = '×'; h.x.ariaLabel = 'Hedefi kaldır'; h.x.onclick = () => yolla(bul(id), 'hedef', null); e.append(h.x); }
    kat.append(e); return h;
  }
  const bul = id => String(id) === 'taslak' ? tas && taslak() : poz().find(n => String(n.id) === String(id));
  function tut(b, h, ne) {
    b.addEventListener('pointerdown', e => {
      const n = bul(h.id); if (e.button > 0 || !n || gid || !(n.tip === 'taslak' || canli()) || (ne === 'giris' && !(n.tip === 'emir' || n.limit))) return; e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId);
      const p = n[ne] ?? n.giris; sur = { id: n.id, ne, p, y0: e.clientY, py: o.PY(p), pid: e.pointerId, ilk: n[ne] ?? null, n }; 
    });
    b.addEventListener('pointermove', e => { if (!sur || e.pointerId !== sur.pid) return; const dy = e.clientY - sur.y0; if (!sur.oynadi && Math.abs(dy) < 5) return; sur.oynadi = true; sur.p = hizala(sur.n, o.YP(sur.py + dy)); ciz(); });
    const bitti = iptal => e => {
      if (!sur || e.pointerId !== sur.pid) return; const q = sur; h.cekti = !!q.oynadi && b === h.b; if (!q.oynadi && ne === 'stop' && q.ilk === null && !iptal) q.p = yuv((q.n.tip === 'poz' ? cikista(q.n.yon) : q.n.giris) - q.n.yon * ILK); else if (!q.oynadi && ne === 'hedef' && q.ilk === null && !iptal) q.p = yuv(q.n.giris + q.n.yon * 2 * Math.max(1, Math.abs(q.n.giris - (q.n.stop ?? q.n.giris - ILK))));      // dokununca stopun iki katı
      else if (!q.oynadi || iptal) { sur = null; return ciz(); } const p = q.p; sur = null; yolla(q.n, q.ne, p);
    };
    b.addEventListener('pointerup', bitti(false)); b.addEventListener('pointercancel', bitti(true));
  }
  async function yolla(n, ne, p) {                                                        // taslakta yalnız ekranda, açık işlemde brokerda değişir
    if (!n || gid) return; if (n.tip === 'taslak') { if (tas) { tas[ne] = p; if (ne === 'giris') { const f = p - n.giris; tas.stop = yuv(n.stop + f); if (n.hedef) tas.hedef = yuv(n.hedef + f); } } return ciz(); }
    const y = { giris: n.giris, stop: n.stop, hedef: n.hedef, [ne]: p }; if (ne === 'giris') { const f = p - n.giris; if (n.stop) y.stop = yuv(n.stop + f); if (n.hedef) y.hedef = yuv(n.hedef + f); }
    if (!y.stop && !bag().stopsuzKalir) y.stop = yuv((n.tip === 'poz' ? cikista(n.yon) : y.giris) - n.yon * ILK);
    gid = { id: n.id, ne, p }; ciz(); try { await bag().duzelt(n, y); await bag().islemOku(); haber(ne === 'hedef' ? p ? 'Hedef ' + f2(p) : 'Hedef kaldırıldı' : ne === 'stop' ? 'Stop ' + f2(p) : 'Emir ' + f2(p) + ' fiyatına taşındı'); } catch (e) { haber(e.message); } finally { gid = false; ciz(); }
  }

  function ciz() {
    const { W, Yuk } = o.boyut(), L = o.gorunur() ? hepsi() : [], gor = new Set(), sonuk = !canli(), cok = L.length > 1, Y = []; let yeni = null;
    for (const n of L) if (n.tip !== 'taslak' && !bilinen.has(n.id)) { bilinen.add(n.id); yeni = n.id; } if (yeni !== null && cok) aktif = yeni; if (tas) aktif = null;      // son açılanın ayrıntısı açık gelir
    for (const n of L) for (const ne of ['giris', 'stop', 'hedef']) {
      if (n[ne] === null || n[ne] === undefined) continue; const h = etiket(n.id, ne), y = o.PY(n[ne]), c = Math.max(16, Math.min(Yuk - 16, y)), f = n.yon * (n[ne] - n.giris) * ons(n), ust = ne !== 'giris' && n.yon * (ne === 'hedef' ? 1 : -1) > 0; gor.add(n.id + ne);
      h.e.style.top = Math.round(c) + 'px'; h.e.style.width = W + 'px'; h.e.classList.toggle('disarda', c !== y); h.e.classList.toggle('sat', n.yon < 0); h.e.classList.toggle('sonuk', sonuk); h.e.classList.toggle('taslak', n.tip !== 'poz'); const kisa = cok && n.tip !== 'taslak' && n.id !== aktif; h.e.classList.toggle('kisa', kisa);
      const yazi = ne === 'giris' ? AD(n.yon) + (n.tip === 'poz' ? (cok ? ' ' + f2(n.giris) : '') + ' ' + dolar(anlik(n)) : ' ' + f2(n.giris)) : (ne === 'stop' ? 'Stop ' : 'Hedef ') + f2(n[ne]) + ' ' + dolar(f), kisaYazi = ne !== 'giris' ? (ne === 'stop' ? 'Stop ' : 'Hedef ') + dolar(f) : n.tip === 'poz' ? dolar(anlik(n)) : 'Emir';
      if (h.hd) { h.hd.hidden = kisa || !!n.hedef; h.sd.hidden = !!n.stop; h.kx.hidden = kisa || n.tip === 'taslak'; const em = tekEmin?.id === n.id; h.kx.textContent = em ? n.tip === 'poz' ? 'Kapat?' : 'İptal?' : '×'; h.kx.ariaLabel = n.tip === 'poz' ? 'Bu işlemi kapat' : 'Bu emri iptal et'; }
      if (h.x) h.x.hidden = kisa; h.boy = kisa ? 25 : 32;
      if (h.s.textContent !== (kisa ? kisaYazi : yazi)) h.s.textContent = kisa ? kisaYazi : yazi; h.b.classList.toggle('tutulur', ne !== 'giris' || n.tip === 'emir' || !!n.limit); Y.push({ h, c: Math.round(c), y: Math.round(c) + (ne === 'giris' ? 0 : ust ? -18 : 18), sag: ne !== 'giris' });
    }
    for (const [k, h] of hat) if (!gor.has(k) && !(sur && String(sur.id) === String(h.id))) { h.e.remove(); hat.delete(k); }
    yerlestir(Y, W, Yuk); cubuk();
  }
  function yerlestir(Y, W, Yuk) {                                                         // etiketler üst üste binmesin: çizgi yerinde kalır, yazısı kayar
    const kon = []; for (const q of Y) { const g = [...q.h.e.children].reduce((t, b) => t + (b.hidden ? 0 : b.offsetWidth + 6), 8); q.a = q.sag ? W - g : 0; q.z = q.sag ? W : g; }
    const dene = (L, yon) => { for (const q of L) { let y = q.y; for (let i = 0; i < 40; i++) { const e = kon.find(k => k.a < q.z && q.a < k.z && Math.abs(k.yy - y) < (k.h.boy + q.h.boy) / 2); if (!e) break; y = e.yy + yon * (e.h.boy + q.h.boy) / 2; } q.yy = y; kon.push(q); } };
    Y.sort((a, b) => a.y - b.y); dene(Y, 1); if (Y.some(q => q.yy > Yuk - 16)) { kon.length = 0; for (const q of Y) q.y = Math.min(q.y, Yuk - 16); dene([...Y].reverse(), -1); }
    for (const q of Y) q.h.e.style.setProperty('--k', q.yy - q.c + 'px');
  }
  function hesapYaz(P) {                                                                  // bakiye, açık işlemlerin anlık kâr zararı, bugün kapananların toplamı
    const b = bag(), var2 = b.bakiye !== null && b.bakiye !== undefined, k = b.para === 'USD' ? ' $' : ' ' + b.para; $('eHesap').hidden = !var2; if (!var2) return;
    const yaz = (e, v, isaret) => { e.textContent = (isaret ? v < 0 ? '−' : '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + k; e.className = isaret && Math.abs(v) >= .005 ? v < 0 ? 'eksi' : 'arti' : ''; }, A = P.filter(n => n.tip === 'poz');
    yaz($('eBakiye'), b.bakiye); yaz($('eBugun'), b.bugun ?? 0, true); $('eAnlikKap').hidden = !A.length || b.para !== 'USD'; if (A.length) yaz($('eAnlik'), A.reduce((t, n) => t + anlik(n), 0), true);
  }
  function cubuk() {
    const P = poz(), var1 = acik() && (P.length || (o.gorunur() && bag().bid)); cub.hidden = !var1; if (!var1) { tas = null; return; }
    const eT = $('eTur'); eT.textContent = bag().emirKisa ?? (bag().gercekHesap ? 'gerçek' : 'demo'); eT.classList.toggle('gercek', !!bag().gercekHesap || !!bag().emirKisa);
    $('eBos').hidden = !!tas || !o.gorunur(); $('eTas').hidden = !tas; $('eAcik').hidden = !P.length || !!tas; const kapali = !canli() || !!gid || bag().poz === null;
    hesapYaz(P);
    if (P.length) {
      const n = P[0], A = P.filter(n => n.tip === 'poz'), b = P.length - A.length, tek = P.length === 1; $('eKapat').disabled = kapali; $('eKapat').textContent = Date.now() < emin ? 'Emin misin?' : !tek ? A.length ? 'Hepsini kapat' : 'Hepsini iptal et' : n.tip === 'poz' ? 'Kapat' : 'İptal et';
      const [bir, iki] = tek ? n.tip === 'poz' ? [dolar(anlik(n)), AD(n.yon) + ' açık · ' + lot(P) + ' lot'] : [f2(n.giris), AD(n.yon) + ' emri bekliyor'] : A.length ? [dolar(A.reduce((t, n) => t + anlik(n), 0)), A.length + ' işlem · ' + lot(A) + ' lot' + (b ? ' · ' + b + ' emir' : '')] : [b + ' emir', 'bekliyor'];
      $('eHal').firstElementChild.textContent = bir; $('eHal').lastElementChild.textContent = iki;
    }
    if (tas) {
      const n = taslak(); $('ePiyasa').setAttribute('aria-pressed', !tas.limit); $('eLimit').setAttribute('aria-pressed', !!tas.limit); const z = Math.abs(n.giris - n.stop) * ons(n), sec = lotUst() > 1, by = bag().para === 'USD' && bag().bakiye > 0 ? z / bag().bakiye * 100 : null;
      $('eLot').hidden = !sec; $('eLotYazi').textContent = lot([n]) + ' lot'; $('eLotAz').disabled = kapali || katlar() <= 1; $('eLotCok').disabled = kapali || katlar() >= lotUst();
      $('eBilgi').textContent = (bag().gercekHesap ? 'Gerçek' : 'Demo') + (sec ? '' : ' · 0.01 lot') + ' · stop ' + dolar(-z) + (by === null ? '' : ' · bakiyede −%' + (by < 10 ? by.toFixed(1) : Math.round(by)));
      const g = $('eGonder'); g.className = n.yon > 0 ? 'al' : 'sat'; g.disabled = kapali; g.textContent = gid ? 'Gönderiliyor' : tas.limit ? f2(n.giris) + ' olunca ' + (n.yon > 0 ? 'al' : 'sat') : (n.yon > 0 ? 'Al ' : 'Sat ') + f2(n.giris);
    } else { $('eSat').lastElementChild.textContent = f2(bag().bid ?? 0); $('eAl').lastElementChild.textContent = f2(bag().ask ?? bag().bid ?? 0); $('eSat').disabled = $('eAl').disabled = kapali; }
  }
  const lot = L => (L.reduce((t, n) => t + n.hacim, 0) / bag().hacim / 100).toFixed(2);
  async function tekKapat(id) {                                                           // çizgideki ×: ilk dokunuş sorar, ikincisi kapatır
    if (gid || !canli()) return; const n = bul(id); if (!n) return; if (tekEmin?.id !== n.id) { const t = tekEmin = { id: n.id }; ciz(); return void setTimeout(() => { if (tekEmin === t) { tekEmin = null; ciz(); } }, 4000); }
    tekEmin = null; gid = { id: 'kapat' }; ciz(); try { await bag().kapa(n); } catch (e) { haber(e.message); } finally { gid = false; await bag()?.islemOku(); ciz(); }
  }
  async function hepsiniKapat() {
    if (gid || !canli()) return; const L = poz(), t = toplu = { n: 0, kar: 0, bek: L.filter(n => n.tip === 'poz').length }; gid = { id: 'kapat' }; ciz();
    const r = await bag().kapaHepsi(), kalan = r.filter(q => q.hata); t.bek -= kalan.filter(q => q.n.tip === 'poz').length; t.kalan = kalan; gid = false; ciz(); topluBak(t); setTimeout(() => topluBak(t, true), 6000);
  }
  function topluBak(t, son) {                                                             // kapanış haberleri gelince tek toplam yaz
    if (toplu !== t || !t.kalan || (t.n < t.bek && !son)) return; toplu = null; topluAn = Date.now(); const k = t.kalan.length;
    haber((t.n ? t.n + ' işlem kapandı: ' + dolar(t.kar) : t.bek || k ? '' : 'Emirler iptal edildi') + (k ? (t.n ? '. ' : '') + k + ' tanesi kapanmadı: ' + t.kalan[0].hata.message : t.n < t.bek ? (t.n ? '. ' : '') + (t.bek - t.n) + ' kapanış henüz onaylanmadı, çizgisine bak' : ''));
  }
  const lotSec = f => () => { secKat = Math.max(1, Math.min(lotUst(), katlar() + f)); try { localStorage.setItem('grafik.lot', secKat); } catch { } ciz(); };
  $('eLotAz').onclick = lotSec(-1); $('eLotCok').onclick = lotSec(1);
  const basla = yon => () => { if (!canli()) return; tas = { yon, limit: false }; ciz(); };
  $('eAl').onclick = basla(1); $('eSat').onclick = basla(-1); $('eVaz').onclick = () => { tas = null; ciz(); };
  $('ePiyasa').onclick = () => { if (tas) { tas = { yon: tas.yon, limit: false }; ciz(); } }; $('eLimit').onclick = () => { if (tas && !tas.limit) { const n = taslak(); tas = { yon: n.yon, limit: true, giris: yuv(n.giris), stop: n.stop, hedef: n.hedef }; haber('Giriş çizgisini istediğin fiyata sürükle'); ciz(); } };
  $('eGonder').onclick = async () => {
    if (!tas || gid || !canli()) return; const n = taslak(); gid = { id: 'taslak' }; ciz();
    try { await bag().emir(n); tas = null; if (n.limit) haber('Emir bekliyor: ' + f2(n.giris)); } catch (e) { if (e.kod === 'BELIRSIZ') tas = null; haber(e.message); } finally { gid = false; ciz(); }
  };
  $('eKapat').onclick = () => { if (Date.now() > emin) { emin = Date.now() + 4000; ciz(); return void setTimeout(ciz, 4050); } emin = 0; hepsiniKapat(); };
  return {
    ciz, vazgec() { if (!tas) return false; tas = null; ciz(); return true; },
    olay(e) {
      if (toplu) { if (e.kar !== null) { toplu.n++; toplu.kar += e.kar; topluBak(toplu); } if (e.kar !== null || e.tur === 5) return; }
      if (e.tur === 5 && Date.now() - topluAn < 3000) return;                                // toplu kapatmanın iptal haberi toplamı örtmesin
      if (e.kar !== null) haber('İşlem kapandı: ' + dolar(e.kar)); else if (e.tur === 3) haber(AD(e.yon) + ' açıldı: ' + f2(e.fiyat)); else if (e.tur === 7) haber('Emir kabul edilmedi'); else if (e.tur === 5 && e.bekleyen) haber('Emir iptal edildi');
    }
  };
};
