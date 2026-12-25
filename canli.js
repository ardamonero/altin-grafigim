/* cTrader Open API bağlantısı: yalnız fiyat okur. Saatler UTC saniye. Mesaj numaraları spotware/openapi-proto-messages'tan. */
globalThis.Canli = (() => {
  const OKUMA = new Set([51, 2100, 2102, 2114, 2127, 2135, 2137, 2149, 2173]);          // bunların dışında mesaj gitmez: emir yok
  const PER = { 1: 1, 5: 5, 15: 7 }, GUN = 86400, PENCERE = 3.4 * GUN;                  // tek istekte en çok 3,4 günlük mum
  const bekle = ms => new Promise(f => setTimeout(f, ms)), P = v => Number(v) / 100000;
  const YENI_KOD = ['CH_ACCESS_TOKEN_INVALID', 'OA_AUTH_TOKEN_EXPIRED'], SOYLE = {
    CH_CLIENT_AUTH_FAILURE: 'Client ID ya da Secret kabul edilmedi. Başvuru henüz onaylanmamış da olabilir.', CH_OA_CLIENT_NOT_FOUND: 'Bu Client ID bulunamadı. Baştan kopyala.',
    CH_ACCESS_TOKEN_INVALID: 'İzin kodu geçersiz. Playground’dan yenisini al.', OA_AUTH_TOKEN_EXPIRED: 'İzin kodunun süresi doldu. Playground’dan yenisini al.',
    SERVER_IS_UNDER_MAINTENANCE: 'cTrader bakımda, birazdan yeniden denenecek.', CONNECTIONS_LIMIT_EXCEEDED: 'cTrader bağlantı sınırı doldu, birazdan yeniden denenecek.'
  }, KALICI = ['CH_CLIENT_AUTH_FAILURE', 'CH_OA_CLIENT_NOT_FOUND', ...YENI_KOD, 'DEMO_YOK', 'ALTIN_YOK', 'CH_CTID_TRADER_ACCOUNT_NOT_FOUND', 'RET_ACCOUNT_DISABLED', 'RET_NO_SUCH_LOGIN'];
  class Hata extends Error { constructor(kod, metin) { super(SOYLE[kod] ?? metin ?? kod); this.kod = kod; } }
  const mum = b => { const l = Number(b.low); return { t: Number(b.utcTimestampInMinutes) * 60, o: P(l + Number(b.deltaOpen ?? 0)), h: P(l + Number(b.deltaHigh ?? 0)), l: P(l), c: P(l + Number(b.deltaClose ?? 0)) }; };
  function altin(L) {                                                                    // XAUUSD, XAU/USD, XAUUSD.x, GOLD
    const ad = s => String(s.symbolName ?? '').toUpperCase().replace(/[^A-Z]/g, ''), acik = L.filter(s => s.enabled !== false);
    return acik.find(s => ad(s) === 'XAUUSD') ?? acik.find(s => ad(s).startsWith('XAUUSD')) ?? acik.find(s => ad(s) === 'GOLD');
  }

  /* on: hal(kod, metin), gecmis(x, mumlar), tik({ t, bid, mum }), kimlik(yeni) */
  return class {
    constructor(kimlik, on, adres = 'wss://demo.ctraderapi.com:5036') { Object.assign(this, { k: { ...kimlik }, on, adres, no: 0, bek: new Map(), deneme: 0, son: 0, saat: 0, istek: Promise.resolve(), kapat: false }); }
    simdi() { return Math.max(Date.now() / 1000, this.saat); }                             // cihaz saati geri kalmışsa sunucununki
    gonder(tip, payload) {
      if (!OKUMA.has(tip)) throw Error('izinsiz mesaj ' + tip); if (this.ws?.readyState !== 1) throw new Hata('KOPTU', 'Bağlantı koptu');
      const id = 'g' + ++this.no; this.ws.send(JSON.stringify({ clientMsgId: id, payloadType: tip, payload })); return id;
    }
    sor(tip, payload, sure = 15000) {
      return new Promise((ok, no) => { const id = this.gonder(tip, payload), z = setTimeout(() => { this.bek.delete(id); no(new Hata('CEVAP_YOK', 'cTrader cevap vermedi')); }, sure); this.bek.set(id, { ok, no, z }); });
    }
    async baslat() {
      if (this.kapat) return; clearTimeout(this.yz); this.hal('baglaniyor', 'Bağlanıyor'); const nesil = this.nesil = (this.nesil ?? 0) + 1;
      try {
        await new Promise((ok, no) => {
          const w = this.ws = new WebSocket(this.adres), z = setTimeout(() => { no(new Hata('ACILMADI', 'cTrader’a ulaşılamadı')); w.close(); }, 12000);
          w.onopen = () => { clearTimeout(z); ok(); }; w.onmessage = e => this.gelen(e.data); w.onerror = () => { clearTimeout(z); no(new Hata('ACILMADI', 'cTrader’a ulaşılamadı')); };
          w.onclose = () => { clearTimeout(z); no(new Hata('KOPTU', 'Bağlantı koptu')); if (w === this.ws) this.koptu(); };
        });
        this.son = Date.now(); clearInterval(this.nabiz); this.nabiz = setInterval(() => { if (Date.now() - this.son > 45000) this.ws.close(); else try { this.gonder(51, {}); } catch { /* onclose toparlar */ } }, 10000);
        await this.sor(2100, { clientId: this.k.id, clientSecret: this.k.gizli });
        await this.hesap(); if (nesil !== this.nesil) return;
        const s = altin((await this.sor(2114, { ctidTraderAccountId: this.hid })).symbol ?? []); if (!s) throw new Hata('ALTIN_YOK', 'Bu hesapta XAUUSD bulunamadı.');
        this.sid = Number(s.symbolId); this.bid = null;
        for (const x of [5, 1]) this.on.gecmis(x, await this.mumlar(x, this.simdi() - PENCERE + 60));
        const kim = { ctidTraderAccountId: this.hid };
        await this.sor(2127, { ...kim, symbolId: [this.sid], subscribeToSpotTimestamp: true }); await this.sor(2135, { ...kim, period: PER[1], symbolId: this.sid });
        this.deneme = 0; this.hal('canli', 'Canlı');
      } catch (e) {
        if (nesil !== this.nesil || this.kapat) return; const kalici = KALICI.includes(e.kod); this.hal(kalici ? 'hata' : 'koptu', e.message);
        if (kalici) this.kapat = true; this.ws?.close(); if (!kalici) this.sonra(e.kod === 'SERVER_IS_UNDER_MAINTENANCE' ? 60000 : 0);
      }
    }
    async hesap() {
      let r; try { r = await this.sor(2149, { accessToken: this.k.izin }); } catch (e) { if (!YENI_KOD.includes(e.kod) || !this.k.yenile) throw e; try { await this.yenile(); } catch (y) { throw ['KOPTU', 'CEVAP_YOK'].includes(y.kod) ? y : e; } r = await this.sor(2149, { accessToken: this.k.izin }); }
      const L = (r.ctidTraderAccount ?? []).filter(h => !h.isLive); if (!L.length) throw new Hata('DEMO_YOK', 'Bu izinde demo hesap yok. cTrader’da demo aç, Playground’da onu seç.');
      const h = L.find(h => Number(h.ctidTraderAccountId) === this.k.hesap) ?? L[0]; this.hid = Number(h.ctidTraderAccountId); this.broker = h.brokerTitleShort ?? '';
      this.izin = r.permissionScope === 1 || r.permissionScope === 'SCOPE_TRADE' ? 'islem' : 'izleme';
      await this.sor(2102, { ctidTraderAccountId: this.hid, accessToken: this.k.izin });
    }
    async yenile() { const y = await this.sor(2173, { refreshToken: this.k.yenile }); this.k = { ...this.k, izin: y.accessToken, yenile: y.refreshToken }; this.on.kimlik(this.k); }
    /* geçmiş mumlar: sırayla, saniyede en çok 4 istek; liste yarım gelirse eskisini de ister */
    mumlar(x, bas, son) {                                                                  // son verilmezse sıra gelince şimdi
      const is = async () => {
        let B = [], u = Math.floor(son ?? this.simdi() + 60);
        for (let tur = 0; tur < 40; tur++) {
          let r; for (let d = 0; ; d++) { try { r = await this.sor(2137, { ctidTraderAccountId: this.hid, symbolId: this.sid, period: PER[x], fromTimestamp: Math.floor(Math.max(0, bas) * 1000), toTimestamp: u * 1000 }); break; } catch (e) { if (d > 2 || !['BLOCKED_PAYLOAD_TYPE', 'REQUEST_FREQUENCY_EXCEEDED'].includes(e.kod)) throw e; await bekle(1000 * (e.sure || 1) + 200); } }
          const y = (r.trendbar ?? []).map(mum).sort((a, b) => a.t - b.t); await bekle(250); if (!y.length) break;
          const ilk = B[0]?.t ?? Infinity, yeni = y.filter(m => m.t < ilk); B = [...yeni, ...B]; if (!r.hasMore || !yeni.length) break; u = yeni[0].t - 1;
        }
        return B;
      };
      return this.istek = this.istek.catch(() => { }).then(is);
    }
    async eski(x, once, gun) {                                                             // once'den geriye doğru gun kadar
      let B = [], u = once; while (u > once - gun * GUN) { const a = Math.max(once - gun * GUN, u - PENCERE); B = [...(await this.mumlar(x, a, u - 1)).filter(m => m.t < u && m.t >= a), ...B]; u = a; } return B;
    }
    gelen(ham) {
      this.son = Date.now(); let m; try { m = JSON.parse(ham); } catch { return; } const p = m.payload ?? {}, tip = Number(m.payloadType);
      if (tip === 2131) return this.fiyat(p);
      if (tip === 2147 || tip === 2148 || tip === 2164) return this.ws.close();                          // izin ya da hesap düştü: baştan bağlan
      const b = this.bek.get(m.clientMsgId); if (!b) return; this.bek.delete(m.clientMsgId); clearTimeout(b.z);
      if (tip === 2142 || tip === 50) { const e = new Hata(p.errorCode ?? 'BILINMIYOR', p.description); e.sure = Number(p.retryAfter ?? 0); b.no(e); } else b.ok(p);
    }
    fiyat(p) {
      if (Number(p.symbolId) !== this.sid) return; let t = Number(p.timestamp ?? 0); t = t > 1e11 ? t / 1000 : t; if (!t) t = Date.now() / 1000; this.saat = Math.max(this.saat, t);
      if (p.bid !== undefined) this.bid = P(p.bid); if (this.bid === null) return;
      const b = (p.trendbar ?? []).filter(b => [undefined, 1, 'M1'].includes(b.period)).map(b => ({ b, m: mum(b) })).sort((a, b) => b.m.t - a.m.t)[0];
      let m = null; if (b) { m = b.m; if (b.b.deltaClose === undefined) m.c = Math.min(m.h, Math.max(m.l, this.bid)); }      // canlı mumda kapanış gelmezse son fiyat
      this.on.tik({ t: this.saat, bid: this.bid, mum: m });
    }
    hal(kod, metin) { this.durum = kod; this.on.hal(kod, metin); }
    koptu() { clearInterval(this.nabiz); for (const [, b] of this.bek) { clearTimeout(b.z); b.no(new Hata('KOPTU', 'Bağlantı koptu')); } this.bek.clear(); if (!this.kapat && this.durum === 'canli') { this.hal('koptu', 'Bağlantı koptu'); this.sonra(0); } }
    sonra(en) { clearTimeout(this.yz); this.yz = setTimeout(() => this.baslat(), Math.max(en, Math.min(30000, 1000 * 2 ** this.deneme++))); }
    uyan() { if (!this.kapat && (this.durum === 'koptu' || (this.durum === 'canli' && (this.ws?.readyState !== 1 || Date.now() - this.son > 25000)))) { this.deneme = 0; const w = this.ws; this.ws = null; w?.close(); clearInterval(this.nabiz); this.koptuSessiz(); this.baslat(); } }
    koptuSessiz() { for (const [, b] of this.bek) { clearTimeout(b.z); b.no(new Hata('KOPTU', 'Bağlantı koptu')); } this.bek.clear(); }
    kes() { this.kapat = true; clearTimeout(this.yz); clearInterval(this.nabiz); this.koptuSessiz(); this.ws?.close(); this.hal('kapali', 'Kapalı'); }
  };
})();
