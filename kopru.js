/* MT5 bağlantısı: bilgisayardaki Altın Köprü'nün şifreli gönderdiği fiyatı okur. Fiyat, mum, çizimler; emir şifresi girildiyse Al ve Sat (stoplu, yalnız düğmeye basınca). Saatler UTC saniye.
   Yol: MT5 -> aktarıcı (HiveMQ ve EMQX, hangisi ulaşırsa) -> bu sayfa. Aktarıcı yalnız karışık bayt görür; anahtar linkte # işaretinden sonra durur, siteye ve aktarıcıya gitmez. */
globalThis.Kopru = (() => {
  const SUNUCU = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'], GUN = 86400, SUS = 13000;
  const kod = new TextEncoder(), coz = new TextDecoder(), sub = () => crypto.subtle, bekle = ms => new Promise(f => setTimeout(f, ms));
  const birlestir = (...L) => { const c = new Uint8Array(L.reduce((t, a) => t + a.length, 0)); let i = 0; for (const a of L) { c.set(a, i); i += a.length; } return c; };
  const dort = v => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0); return b; }, bak = a => new DataView(a.buffer, a.byteOffset, a.byteLength);
  const anahtarMi = k => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k);

  /* ---- aktarıcı: MQTT 3.1.1, kayıpsızlık istemeyen en sade hâli ---- */
  const mYazi = t => { const b = kod.encode(t); return birlestir(new Uint8Array([b.length >> 8, b.length & 255]), b); };
  const paket = (tip, g) => { const L = [tip]; let n = g.length; do { let c = n % 128; n = Math.floor(n / 128); if (n) c |= 128; L.push(c); } while (n); return birlestir(new Uint8Array(L), g); };
  class Hat {
    constructor(adres, konu, on) { Object.assign(this, { adres, konu, on, acik: false, bitti: false, deneme: 0, sagir: 0 }); this.ac(); }
    ac() {
      if (this.bitti) return; const w = this.w = new WebSocket(this.adres, 'mqtt'); w.binaryType = 'arraybuffer'; let B = new Uint8Array(0); this.son = Date.now();
      const z = setTimeout(() => w.close(), 12000), no = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
      w.onopen = () => w.send(paket(0x10, birlestir(mYazi('MQTT'), new Uint8Array([4, 2, 0, 60]), mYazi('ag' + no))));
      w.onmessage = e => {
        this.son = Date.now(); B = birlestir(B, new Uint8Array(e.data));
        for (;;) {
          let i = 1, n = 0, k = 0, c; do { if (i >= B.length) return; c = B[i++]; n |= (c & 127) << k; k += 7; } while (c & 128 && k < 28); if (B.length < i + n) return; const tip = B[0] >> 4, g = B.slice(i, i + n); B = B.slice(i + n);
          if (tip === 2) { if (g[1] !== 0) return w.close(); w.send(paket(0x82, birlestir(new Uint8Array([0, 1]), mYazi('ag/' + this.konu + '/p'), new Uint8Array([0])))); }
          else if (tip === 9) { clearTimeout(z); this.acik = true; this.deneme = 0; this.duydu = Date.now(); this.on.acildi(this); }
          else if (tip === 3) this.on.geldi(this, g.slice(2 + (g[0] << 8 | g[1])));
        }
      };
      w.onclose = () => { clearTimeout(z); if (w !== this.w) return; this.acik = false; if (this.bitti) return; this.on.kapandi(this); clearTimeout(this.yz); this.yz = setTimeout(() => this.ac(), Math.min(20000, 800 * 2 ** this.deneme++)); };
      w.onerror = () => { };
    }
    yolla(c) { if (this.w?.readyState === 1 && this.acik) this.w.send(paket(0x30, birlestir(mYazi('ag/' + this.konu + '/i'), c))); }
    nabiz() { if (!this.acik) return; if (Date.now() - this.son > 50000) return this.w.close(); if (this.w.readyState === 1) this.w.send(new Uint8Array([0xC0, 0])); }
    tazele() { if (this.bitti) return; clearTimeout(this.yz); this.deneme = 0; this.acik = false; const w = this.w; this.w = null; w?.close(); this.ac(); }
    kes() { this.bitti = true; clearTimeout(this.yz); this.w?.close(); }
  }

  function acMumlar(a) {                                                                 // dakika farkı, açılış - önceki kapanış, üst iğne, alt iğne, gövde
    const n = bak(a).getUint32(0), L = []; let i = 4, t = 0, k = 0; const u = () => { let v = 0, c, s = 1; do { c = a[i++]; if (c === undefined) throw Error('mum eksik'); v += (c & 127) * s; s *= 128; } while (c & 128); return v; }, z = () => { const v = u(); return v % 2 ? -(v + 1) / 2 : v / 2; };
    for (let j = 0; j < n; j++) { t += u(); const o = k + z(), y = u(), d = u(), c = o + z(); L.push([t * 60, o, Math.max(o, c) + y, Math.min(o, c) - d, c]); k = c; } return L;
  }
  async function sis(b) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }

  /* çizim kaydı { id, z: son değişme (ms), v: çizim, silinmişse null } */
  const emirAnahtari = k => sub().importKey('raw', Uint8Array.from(k.match(/../g), h => parseInt(h, 16)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const kayYaz = r => { const i = kod.encode(r.id), v = r.v ? kod.encode(JSON.stringify(r.v)) : new Uint8Array(0), z = new Uint8Array(8); bak(z).setBigInt64(0, BigInt(Math.round(r.z))); return birlestir(new Uint8Array([i.length]), i, z, dort(v.length), v); };
  function kayOku(a) {
    const L = [], d = bak(a); let i = 0; while (i < a.length) { const n = a[i++], id = coz.decode(a.slice(i, i + n)); i += n; const z = Number(d.getBigInt64(i)); i += 8; const m = d.getUint32(i); i += 4; let v = null; if (m) try { v = JSON.parse(coz.decode(a.slice(i, i + m))); } catch { v = undefined; } i += m; if (v !== undefined) L.push({ id, z, v }); } return L;
  }

  /* ---- emir ---- MT5 her emri numarasıyla bir kez uygular: aynı numara iki yoldan ya da yeniden gelirse yalnız sonucunu söyler */
  class Hata extends Error { constructor(kod, m) { super(m); this.kod = kod; } }
  const HAL = { 1: 'MT5 sunucusuna bağlı değil', 2: 'MT5’te Algoritmik Ticaret (Algo Trading) düğmesi kapalı', 3: 'MT5’te AltinKopru hizmetinin işlem izni kapalı', 4: 'bu hesapta işlem kapalı', 5: 'broker bu hesapta programla işlemi kapatmış', 6: 'bu hesap türü desteklenmiyor', 7: 'altında işlem şu an kapalı', 8: 'bu hesapta 0.01 lot açılamıyor' };
  const KISA = { 1: 'MT5 bağlı değil', 2: 'Algo kapalı', 3: 'İzin yok' };
  const RED = {
    KAPALI: 'MT5’te emir şifresi yazılı değil.', KILIT: 'Şifre çok kez yanlış girildi. 5 dakika sonra dene.', SIFRE: 'Emir şifresi MT5’tekiyle aynı değil.', OTURUM: 'MT5 yeniden başladı ya da hesap değişti, emir gitmedi. Hesaba bak, yeniden bas.', GEC: 'Emir MT5’e geç ulaştı, uygulanmadı. Yeniden basabilirsin.',
    COK: 'Aynı anda en çok 20 işlem açılabilir.', KAYDI: 'Fiyat 1 dolardan fazla kaydı, işlem açılmadı.', STOPSUZ: 'Stopsuz emir gitmez.', LOT: 'Bu büyüklükte lot açılamıyor.', STOP_YON: 'Stop yanlış tarafta kaldı, işlem açılmadı.', HEDEF_YON: 'Hedef yanlış tarafta kaldı, işlem açılmadı.', FIYAT_YOK: 'Şu an fiyat yok.', YOK: 'Bu işlem ya da emir artık yok.',
    STOP_KONMADI: 'DİKKAT: İşlem açıldı ama stop konamadı. Hemen stop koy ya da kapat.', BELIRSIZ: 'Broker cevap vermedi. Emir gitmiş olabilir, çizgisi çıkıyor mu bak, hemen yeniden basma.',
    R10004: 'Fiyat değişti, yeniden dene.', R10006: 'Broker emri reddetti.', R10014: 'İşlem büyüklüğü kabul edilmedi.', R10015: 'Bu fiyat kabul edilmedi.', R10016: 'Stop ya da hedef kabul edilmedi. Fiyattan biraz uzağa koy.', R10017: 'Bu hesapta işlem kapalı.', R10018: 'Piyasa kapalı.', R10019: 'Bakiye bu işleme yetmiyor.', R10020: 'Fiyat değişti, yeniden dene.', R10021: 'Şu an fiyat yok.', R10024: 'Çok sık istek gitti, birazdan dene.', R10026: 'Broker bu hesapta programla işlemi kapatmış.', R10027: 'MT5’te Algo Trading düğmesi kapalı.', R10029: 'Fiyat çizgiye çok yakın, şu an değiştirilemiyor.', R10036: 'Bu işlem zaten kapanmış.', R4752: 'MT5’te Algo Trading düğmesi kapalı.'
  };

  /* on: hal(kod, metin), gecmis(x, mumlar), tik({ t, bid, mum }), kaynak({ id, broker, sembol }), cizim(kayıtlar), islemler(liste), olay({ tur, yon, fiyat, kar }) */
  return class Kopru {
    static anahtarMi = anahtarMi;
    constructor(k, on) { Object.assign(this, { k, on, hatlar: [], bek: new Map(), is: Promise.resolve(), sonGelen: 0, sonZaman: 0, fark: 0, sonMsc: 0, sonM: 0, bid: null, ask: null, kapat: false, piyasa: true, secili: null, istek: Promise.resolve(), poz: null, hacim: 0, emirHal: null, emirSorun: null, gercekHesap: false, emirZaman: 0, olaySon: null, kom: new Map(), stopsuzKalir: true }); }
    simdi() { return (Date.now() + this.fark) / 1000; }                                    // MT5 bilgisayarının saati
    async baslat() {
      this.hal('baglaniyor', 'Bağlanıyor'); if (!anahtarMi(this.k.anahtar)) return this.hal('hata', 'MT5 linki eksik. Linki baştan aç.');
      const a = Uint8Array.from(this.k.anahtar.match(/../g), h => parseInt(h, 16)), oz = async t => new Uint8Array(await sub().digest('SHA-256', birlestir(kod.encode(t), a)));
      this.aes = await sub().importKey('raw', await oz('sifre'), 'AES-CTR', false, ['encrypt', 'decrypt']); this.hmac = await sub().importKey('raw', await oz('imza'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
      if (/^[0-9a-f]{64}$/.test(this.k.emir ?? '')) this.eh = await emirAnahtari(this.k.emir);
      const konu = [...(await oz('konu')).slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join(''); if (this.kapat) return;
      const on = { acildi: h => this.selam(h), kapandi: () => { if (!this.hatlar.some(h => h.acik) && this.durum === 'canli') this.sustu(); }, geldi: (h, c) => { this.is = this.is.then(() => this.gelen(h, c)).catch(() => { }); } };
      this.bas = Date.now(); this.hatlar = (this.k.sunucu ?? SUNUCU).map(u => new Hat(u, konu, on)); let tur = 0;
      this.saat = setInterval(() => {
        const s = Date.now() - this.sonGelen; tur++; if (tur % 8 === 0) for (const h of this.hatlar) h.nabiz();
        if (this.durum !== 'canli') for (const h of this.hatlar) if (h.acik && Date.now() - h.duydu > Math.min(60000, 10000 * 2 ** h.sagir)) { h.sagir++; h.tazele(); }      // cevap gelmiyor: abonelik bozuk olabilir, yolu yenile
        const iyi = this.durum === 'canli' && s < 6000 && this.hat?.acik; if (!iyi || tur % 7 === 0) for (const h of iyi ? [this.hat] : this.hatlar) this.selam(h);      // canlıyken tek yol yeter, susarsa ikisine de seslen
        if (this.eh && this.oturum && tur % 6 === 0) this.komut('L').catch(() => { });         // liste taze kalsın, MT5 değişiklikleri haber versin
        if (this.durum === 'canli' && s > SUS) this.sustu(); else if (this.durum === 'baglaniyor' && !this.kuruyor && Date.now() - this.bas > 20000) this.sustu();
      }, 3000);
    }
    sustu(m) { if (this.hatlar.some(h => h.acik)) this.hal('uyuyor', m ?? 'Bilgisayardaki MT5 cevap vermiyor'); else this.hal('koptu', 'İnternet bağlantısı yok'); }
    async yolla(duz, h) {
      const no = crypto.getRandomValues(new Uint8Array(12)); no[0] = 86; const c = new Uint8Array(await sub().encrypt({ name: 'AES-CTR', counter: birlestir(no, dort(0)), length: 32 }, this.aes, duz)), g = birlestir(no, c), m = birlestir(g, new Uint8Array(await sub().sign('HMAC', this.hmac, g)).slice(0, 16));
      for (const x of h ? [h] : this.hatlar) x.yolla(m);
    }
    selam(h) { this.selamNo = this.selamNo ?? crypto.getRandomValues(new Uint32Array(1))[0]; return this.yolla(birlestir(new Uint8Array([83]), dort(this.selamNo)), h).catch(() => { }); }
    async gelen(h, c) {
      if (this.kapat || c.length < 37 || c[0] !== 80) return; const g = c.slice(0, -16), im = new Uint8Array(await sub().sign('HMAC', this.hmac, g)).slice(0, 16); let f = 0; for (let i = 0; i < 16; i++) f |= im[i] ^ c[c.length - 16 + i]; if (f) return; h.duydu = Date.now(); h.sagir = 0;     // imzası tutmayan mesaj yok sayılır
      const a = new Uint8Array(await sub().decrypt({ name: 'AES-CTR', counter: birlestir(g.slice(0, 12), dort(0)), length: 32 }, this.aes, g.slice(12))), d = bak(a), zaman = Number(d.getBigInt64(1));
      if (a[0] === 83) {                                                                    // selama cevap: MT5 açık
        if (d.getUint32(9) !== this.selamNo) return; this.selamNo = null; this.fark = zaman - Date.now(); this.sonZaman = Math.max(this.sonZaman, zaman - 60000); if (this.emirZaman > zaman + 5000) this.emirZaman = 0; this.sonGelen = Date.now(); this.hat = h;
        this.surum = a[14]; const [sembol, broker, otu, bil] = coz.decode(a.slice(15)).split('\n'); this.bildirim = bil === '1'; if (otu !== this.oturum) { this.oturum = otu; this.emirSifirla(); if (this.eh && otu) this.islemOku(); } const id = broker + '/' + sembol; if (this.secili?.id !== id) { this.secili = { id, sembol, broker }; this.on.kaynak?.(this.secili); if (this.durum === 'canli') this.durum = 'baglaniyor'; }
        if (this.durum !== 'canli' && !this.kuruyor) this.kur(); return;
      }
      if (!this.sonZaman) return;                                                           // selamlaşmadan gelen kayıt eski olabilir
      if (a[0] === 84) return this.emirGeldi(JSON.parse(coz.decode(a.slice(9))), zaman);
      if (a[0] === 72) { this.haberSor(1200000); this.on.haber?.(JSON.parse(coz.decode(a.slice(9)))); return; }      // önemli haberler: [UTC saniye, ad]
      if (a[0] === 67) {                                                                    // çizimler: kim 0 ise bir cihaz değiştirmiş, değilse istenen liste
        const kim = d.getUint32(9), once = d.getUint32(15), say = d.getUint32(19); this.sonGelen = Date.now(); if (!kim) { if (once === this.cizimNo) this.cizimNo = say; if (a.length > 23) this.on.cizim?.(kayOku(await sis(a.slice(23)))); return; }
        const b = this.bek.get(kim); if (!b) return; b.say = say; b.L[a[13]] = a.slice(23); if (Object.keys(b.L).length === a[14]) b.ok(birlestir(...Array.from({ length: a[14] }, (_, i) => b.L[i]))); else b.uzat(); return;
      }
      if (a[0] === 77) { const b = this.bek.get(d.getUint32(9)); if (!b) return; this.sonGelen = Date.now(); b.hane = a[14]; b.L[a[15]] = a.slice(17); if (Object.keys(b.L).length === a[16]) b.ok(birlestir(...Array.from({ length: a[16] }, (_, i) => b.L[i]))); else b.uzat(); return; }
      if (a[0] !== 70 || zaman <= this.sonZaman) return; this.sonZaman = zaman; this.sonGelen = Date.now(); this.hat = h; this.fiyat(a, d, zaman);
    }
    fiyat(a, d, zaman) {
      const msc = Number(d.getBigInt64(9)), P = v => v / 10 ** a[17], M = []; this.bagli = !!a[18]; for (let i = 0; i < a[27]; i++) { const j = 28 + i * 20; M.push({ t: d.getUint32(j) * 60, o: P(d.getUint32(j + 4)), h: P(d.getUint32(j + 8)), l: P(d.getUint32(j + 12)), c: P(d.getUint32(j + 16)) }); }
      const taze = zaman - msc < 180000, yeni = msc > this.sonMsc; this.sonMsc = Math.max(msc, this.sonMsc); this.bid = P(d.getUint32(19)); this.ask = P(d.getUint32(23)); this.gecikme = Date.now() + this.fark - msc;
      const s = 28 + a[27] * 20; if (a.length >= s + 4) { if (d.getUint32(s) === this.cizimNo) this.kacti = 0; else if (this.cizimNo !== undefined && Date.now() - (this.kacti ||= Date.now()) > 1200) { this.kacti = 0; this.on.esle?.(); } }      // bir çizim haberi yolda kaybolmuş
      if (this.durum !== 'canli') return; if (this.piyasa !== taze) { this.piyasa = taze; this.hal('canli', 'Canlı'); }
      if (!yeni || !taze || !M.length) return; const m = M.at(-1), o = M.length > 1 ? M[0] : null, bosluk = this.sonM && o && o.t > this.sonM;
      if (o && m.t !== this.sonM) this.on.tik({ t: msc / 1000, bid: this.bid, mum: o }); this.on.tik({ t: msc / 1000, bid: this.bid, mum: m }); this.sonM = m.t;
      if (bosluk && !this.kuruyor) this.kur();                                               // arada dakika kaçmış: listeyi tazele
    }
    haberSor(ms = 0) { clearTimeout(this.haberZ); if (this.kapat || !(this.surum >= 5)) return; this.haberZ = setTimeout(() => { if (this.kapat) return; if (this.durum === 'canli') this.yolla(new Uint8Array([72]), this.hat?.acik ? this.hat : undefined).catch(() => { }); this.haberSor(ms ? 15000 : 8000); }, ms); }
    async kur() {
      this.kuruyor = true;
      try {
        const [b5, b1] = await Promise.all([this.iste(5, 0, 1500), this.iste(1, 0, 3000)]); if (this.kapat) return; if (!b1.length || !b5.length) throw Error('mum yok');
        this.sonM = b1.at(-1).t; this.on.gecmis(5, b5); this.on.gecmis(1, b1); this.sonGelen = Date.now(); if (this.durum !== 'canli') { this.piyasa = this.simdi() - this.sonMsc / 1000 < 180; this.hal('canli', 'Canlı'); this.islemOku(); this.haberSor(); }
      } catch { if (!this.kapat && this.durum !== 'canli') this.sustu(this.bagli === false ? 'MT5 açık ama sunucusuna bağlı değil' : null); } finally { this.kuruyor = false; }
    }
    /* Parça parça gelen cevap. Aktarıcı ara sıra mesaj kaybeder: 2,5 sn ses çıkmazsa aynı numarayla yeniden istenir, eksik parça tamamlanır */
    sor(yap) {
      return new Promise((ok, no) => {
        const id = 1 + crypto.getRandomValues(new Uint32Array(1))[0] % 4294967294, m = yap(id), b = { L: {}, no, kez: 0 }, at = () => this.yolla(m, this.hat?.acik ? this.hat : undefined).catch(no);
        b.uzat = () => { clearTimeout(b.z); b.z = setTimeout(() => { if (b.kez++ < 3) { at(); b.uzat(); } else { this.bek.delete(id); no(Error('cevap yok')); } }, 2500); };
        b.ok = g => { clearTimeout(b.z); this.bek.delete(id); ok([g, b]); }; this.bek.set(id, b); b.uzat(); at();
      });
    }
    iste(x, son, adet) {                                                                   // son: bu andan önceki mumlar (0: en yeni)
      const bir = async () => { const [g, b] = await this.sor(id => birlestir(new Uint8Array([71]), dort(id), new Uint8Array([x]), dort(son), dort(adet))), c = 10 ** b.hane; return acMumlar(await sis(g)).map(([t, o, h, l, k]) => ({ t, o: o / c, h: h / c, l: l / c, c: k / c })); };
      const sirayla = this.istek.then(() => { if (this.kapat) throw Error('kesildi'); return bir(); }); this.istek = sirayla.catch(() => { }); return sirayla;
    }
    async cizimListe() { const [g, b] = await this.sor(id => birlestir(new Uint8Array([76]), dort(id))); this.cizimNo = b.say; return g.length ? kayOku(await sis(g)) : []; }      // MT5'te saklanan bütün çizimler
    async cizimYolla(L) {                                                                  // cevabı cizim() ile döner: saklandığı oradan anlaşılır
      let P = [], n = 0; const at = () => P.length && this.yolla(birlestir(new Uint8Array([68]), ...P.splice(0)), this.hat); for (const r of L) { const k = kayYaz(r); if (k.length > 50000) continue; if (n + k.length > 25000) { await at(); n = 0; } P.push(k); n += k.length; } await at();
    }
    async mumlar(x, bas, son) { const u = son ?? this.simdi() + 60; return (await this.iste(x, son ? Math.floor(son) + 1 : 0, Math.min(20000, Math.ceil((u - bas) / (60 * x)) + 3))).filter(m => m.t >= bas && m.t <= u); }
    async eski(x, once, gun) { return (await this.iste(x, once, Math.min(20000, Math.ceil(gun * 1440 / x)))).filter(m => m.t < once && m.t >= once - gun * GUN); }
    /* ---- emir ---- */
    static async emirSifresi(anahtar, sifre) {                                             // şifre saklanmaz, ondan çıkan imza anahtarı saklanır
      const tuz = await sub().digest('SHA-256', birlestir(kod.encode('emir'), Uint8Array.from(anahtar.match(/../g), h => parseInt(h, 16)))), p = await sub().importKey('raw', kod.encode(sifre), 'PBKDF2', false, ['deriveBits']);
      return [...new Uint8Array(await sub().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: tuz, iterations: 20000 }, p, 256))].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    async emirAc(k) { this.k.emir = k; this.eh = k ? await emirAnahtari(k) : null; this.emirSifirla(); if (k && this.oturum) await this.islemOku(); }
    emirSifirla() { this.poz = null; this.hacim = 0; this.lotUst = 1; this.bakiye = this.bugun = null; this.emirHal = null; this.emirSorun = null; this.olaySon = null; this.on.islemler?.(null); }
    get emirHesabi() { return !!this.eh && !!this.oturum && !this.emirSorun && this.poz !== null && this.hacim > 0; }
    get emirVar() { return this.emirHesabi && this.durum === 'canli' && this.emirHal === 0; }
    get emirKisa() { return this.emirHal ? KISA[this.emirHal] ?? 'kapalı' : null; }
    get emirYazi() {                                                                       // Ayarlar'daki açıklama
      if (this.oturum === undefined) return 'Al ve Sat için bilgisayardaki köprünün yeni sürümü gerekir.'; if (!this.oturum) return 'Al ve Sat için MT5’te köprünün ayarına emir şifresi yaz.'; if (!this.eh) return 'Al ve Sat bu cihazda kapalı.'; if (this.emirSorun) return this.emirSorun;
      return this.poz === null ? 'Al ve Sat açılıyor.' : this.emirHal ? 'Al ve Sat kapalı: ' + (HAL[this.emirHal] ?? 'MT5 izin vermiyor') + '.' : 'Al ve Sat açık: ' + (this.gercekHesap ? 'GERÇEK hesap' : 'demo hesap') + (this.lotUst > 1 ? ', tek emirde en çok ' + (this.lotUst / 100).toFixed(2) + ' lot.' : ', 0.01 lot.');
    }
    emirGeldi(j, zaman) {
      const b = j.n ? this.kom.get(j.n) : null; if (['KAPALI', 'KILIT', 'SIFRE'].includes(j.k)) { if (b) { this.emirSorun = RED[j.k]; this.poz = null; this.on.islemler?.(null); b.bit(new Hata(j.k, RED[j.k])); } return; }
      if (!this.eh) return;
      if (zaman >= this.emirZaman && j.l) {                                                // eski kalmış liste yenisini ezmesin
        this.emirZaman = zaman; if (j.o !== this.oturum) { this.oturum = j.o; this.olaySon = null; } this.emirHal = j.h; this.gercekHesap = !!j.g; this.hacim = j.v; this.lotUst = j.m ?? 1; this.bakiye = j.b ?? null; this.bugun = j.u ?? null; this.para = j.c || 'USD'; this.emirSorun = null;      // eski köprü bunları yollamaz: 0.01 lot, bakiye yok
        this.poz = j.l.map(([tip, id, yon, hacim, giris, stop, hedef, limitli]) => ({ tip: tip === 1 ? 'poz' : 'emir', id, yon, hacim, giris, stop: stop || null, hedef: hedef || null, limitli: !!limitli })); this.on.islemler?.(this.poz);
      }
      if (j.e) { const s = this.olaySon; this.olaySon = Math.max(s ?? 0, j.son ?? 0); if (s !== null) for (const [n, tur, yon, fiyat, kar] of j.e) if (n > s) this.on.olay?.({ tur: tur === 4 ? 3 : tur, yon, fiyat, kar: tur === 4 ? kar : null, bekleyen: tur === 5 }); }
      if (b) b.bit(j.k === 'TAMAM' ? null : new Hata(j.k, j.k === 'HAL' ? 'İşlem yapılamadı: ' + (HAL[j.h] ?? 'MT5 izin vermiyor') + '.' : RED[j.k] ?? 'MT5 kabul etmedi (' + j.k + ').'));
    }
    async komut(k, ...p) {
      const no = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join(''), t = kod.encode([this.oturum, no, Math.round(this.simdi() * 1000), k, ...p].join('|')), m = birlestir(new Uint8Array([69]), new Uint8Array(await sub().sign('HMAC', this.eh, t)).slice(0, 16), t);
      return new Promise((ok, red) => {
        const Z = [], b = { bit: h => { Z.forEach(clearTimeout); this.kom.delete(no); if (h) red(h); else ok(); } }; this.kom.set(no, b); const at = () => this.yolla(m).catch(() => { });
        for (const ms of [900, 2000, 3500, 5500, 8000, 11000, 15000]) Z.push(setTimeout(at, ms)); Z.push(setTimeout(() => b.bit(new Hata('BELIRSIZ', 'MT5’ten cevap gelmedi. Emir gitmiş olabilir, çizgisi çıkıyor mu bak, hemen yeniden basma.')), 19000)); at();
      });
    }
    async islemOku() { if (!this.eh || !this.oturum) return; try { await this.komut('L'); } catch { /* sebebi emirSorun'da */ } }
    async emir({ yon, limit, giris, stop, hedef, hacim }) {
      if (!this.emirVar) throw new Hata('EMIR_KAPALI', this.emirYazi); if (this.gidiyor) throw new Hata('MESGUL', 'Önceki emir cevap bekliyor.'); const al = yon > 0, on = limit ? giris : al ? this.ask : this.bid, cik = limit ? on : al ? this.bid : this.ask;
      if (!(on > 0 && cik > 0)) throw new Hata('FIYAT_YOK', RED.FIYAT_YOK); const kat = Math.round((hacim ?? this.hacim) / this.hacim); if (!(kat >= 1 && kat <= this.lotUst)) throw new Hata('LOT', RED.LOT); if (!(stop > 0)) throw new Hata('STOPSUZ', RED.STOPSUZ); if (!(yon * (cik - stop) > 0)) throw new Hata('STOP_YON', al ? 'Alışta stop fiyatın altında olmalı.' : 'Satışta stop fiyatın üstünde olmalı.'); if (hedef && !(yon * (hedef - on) > 0)) throw new Hata('HEDEF_YON', al ? 'Alışta hedef fiyatın üstünde olmalı.' : 'Satışta hedef fiyatın altında olmalı.');
      this.gidiyor = true; try { await this.komut('A', yon, limit ? 'B' : 'P', limit ? giris.toFixed(3) : 0, stop.toFixed(3), hedef ? hedef.toFixed(3) : 0, on.toFixed(3), ...(kat > 1 ? [(kat / 100).toFixed(2)] : [])); } finally { this.gidiyor = false; }
    }
    duzelt(n, y) { return this.komut('D', n.id, y.giris.toFixed(3), (y.stop ?? 0).toFixed(3), (y.hedef ?? 0).toFixed(3)); }
    kapa(n) { return this.komut('K', n.id); }
    async kapaHepsi() { const L = [...(this.poz ?? [])]; let h = null; try { await this.komut('H'); } catch (e) { h = e; } return L.map(n => ({ n, hata: h && (h.kod === 'BELIRSIZ' || this.poz?.some(q => q.id === n.id)) ? h : null })); }
    hal(kod, metin) { this.durum = kod; this.on.hal(kod, metin); }
    uyan() { if (this.kapat || !this.hatlar.length) return; if (Date.now() - this.sonGelen > 7000) for (const h of this.hatlar) h.tazele(); }
    kes() { this.kapat = true; clearInterval(this.saat); for (const h of this.hatlar) h.kes(); for (const [, b] of this.bek) { clearTimeout(b.z); b.no(Error('kesildi')); } this.bek.clear(); for (const [, b] of [...this.kom]) b.bit(new Hata('BELIRSIZ', 'Bağlantı kesildi.')); this.poz = null; this.hal('kapali', 'Kapalı'); }
  };
})();
