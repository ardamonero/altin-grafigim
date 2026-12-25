/* cTrader Open API bağlantısı: fiyat okur; emir yalnız demo hesapta, 0.01 lot ve stopla gider (bkz. gonder). Saatler UTC saniye. Mesaj numaraları spotware/openapi-proto-messages'tan. */
globalThis.Canli = (() => {
  const OKUMA = new Set([51, 2100, 2102, 2114, 2116, 2124, 2127, 2135, 2137, 2149, 2173]), EMIR = new Set([2106, 2108, 2109, 2110, 2111]);   // ikisinde de olmayan mesaj gitmez
  const SUNUCU = { demo: 'wss://demo.ctraderapi.com:5036', gercek: 'wss://live.ctraderapi.com:5036' }, STOPLU = new Set([2106, 2109, 2110]);
  const PER = { 1: 1, 5: 5, 15: 7 }, GUN = 86400, PENCERE = 3.4 * GUN;                  // tek istekte en çok 3,4 günlük mum
  const bekle = ms => new Promise(f => setTimeout(f, ms)), P = v => Number(v) / 100000;
  const YENI_KOD = ['CH_ACCESS_TOKEN_INVALID', 'OA_AUTH_TOKEN_EXPIRED'], SOYLE = {
    CH_CLIENT_AUTH_FAILURE: 'Client ID ya da Secret kabul edilmedi. Başvuru henüz onaylanmamış da olabilir.', CH_OA_CLIENT_NOT_FOUND: 'Bu Client ID bulunamadı. Baştan kopyala.',
    CH_ACCESS_TOKEN_INVALID: 'İzin kodu geçersiz. Playground’dan yenisini al.', OA_AUTH_TOKEN_EXPIRED: 'İzin kodunun süresi doldu. Playground’dan yenisini al.',
    SERVER_IS_UNDER_MAINTENANCE: 'cTrader bakımda, birazdan yeniden denenecek.', CONNECTIONS_LIMIT_EXCEEDED: 'cTrader bağlantı sınırı doldu, birazdan yeniden denenecek.',
    NOT_ENOUGH_MONEY: 'Demo bakiyesi bu işleme yetmiyor.', MARKET_CLOSED: 'Piyasa kapalı.', SYMBOL_HAS_HOLIDAY: 'Altın bugün kapalı.', NO_QUOTES: 'Şu an fiyat yok.', TRADING_DISABLED: 'Altında işlem şu an kapalı.', TRADING_NOT_ALLOWED: 'Bu hesapta işlem kapalı.',
    TRADING_BAD_STOPS: 'Stop ya da hedef kabul edilmedi. Fiyattan biraz uzağa koy.', PROTECTION_IS_TOO_CLOSE_TO_MARKET: 'Stop ya da hedef fiyata çok yakın.', TRADING_BAD_PRICES: 'Bu fiyat kabul edilmedi.', TRADING_BAD_VOLUME: 'İşlem büyüklüğü kabul edilmedi.', POSITION_NOT_FOUND: 'Bu işlem zaten kapanmış.', ORDER_NOT_FOUND: 'Bu emir artık yok.', POSITION_NOT_OPEN: 'Bu işlem zaten kapanmış.'
  }, KALICI = ['CH_CLIENT_AUTH_FAILURE', 'CH_OA_CLIENT_NOT_FOUND', ...YENI_KOD, 'HESAP_YOK', 'ALTIN_YOK', 'CH_CTID_TRADER_ACCOUNT_NOT_FOUND', 'RET_ACCOUNT_DISABLED', 'RET_NO_SUCH_LOGIN'];
  class Hata extends Error { constructor(kod, metin) { super(SOYLE[kod] ?? metin ?? kod); this.kod = kod; } }
  const mum = b => { const l = Number(b.low); return { t: Number(b.utcTimestampInMinutes) * 60, o: P(l + Number(b.deltaOpen ?? 0)), h: P(l + Number(b.deltaHigh ?? 0)), l: P(l), c: P(l + Number(b.deltaClose ?? 0)) }; };
  function altin(L) {                                                                    // XAUUSD, XAU/USD, XAUUSD.x, GOLD
    const ad = s => String(s.symbolName ?? '').toUpperCase().replace(/[^A-Z]/g, ''), acik = L.filter(s => s.enabled !== false);
    return acik.find(s => ad(s) === 'XAUUSD') ?? acik.find(s => ad(s).startsWith('XAUUSD')) ?? acik.find(s => ad(s) === 'GOLD');
  }

  /* on: hal(kod, metin), gecmis(x, mumlar), tik({ t, bid, mum }), kimlik(yeni), hesaplar(liste, seçili), islemler(liste), olay({ tur, yon, fiyat, kar }) */
  return class {
    constructor(kimlik, on, adres) { Object.assign(this, { k: { ...kimlik }, on, sunucu: { ...SUNUCU, ...(typeof adres === 'string' ? { demo: adres } : adres) }, gercek: !!kimlik.gercek, gecis: 0, hacim: 0, poz: null, ask: null, bid: null, no: 0, bek: new Map(), deneme: 0, son: 0, saat: 0, istek: Promise.resolve(), kapat: false }); }
    simdi() { return Math.max(Date.now() / 1000, this.saat); }                             // cihaz saati geri kalmışsa sunucununki
    gonder(tip, payload) {
      if (EMIR.has(tip)) {                                                                 // son kapı: gerçek hesap, büyük lot ya da stopsuz emir buradan geçmez
        if (!this.emirVar) throw new Hata('EMIR_KAPALI', 'Emir yalnız demo hesapta ve işlem izniyle gider.');
        if (tip === 2106 && payload.volume !== this.hacim) throw new Hata('LOT', 'Bu sayfadan yalnız 0.01 lot açılır.'); if (STOPLU.has(tip) && !(payload.stopLoss > 0 || payload.relativeStopLoss > 0)) throw new Hata('STOPSUZ', 'Stopsuz emir gitmez.');
      } else if (!OKUMA.has(tip)) throw Error('izinsiz mesaj ' + tip); if (this.ws?.readyState !== 1) throw new Hata('KOPTU', 'Bağlantı koptu');
      const id = 'g' + ++this.no; this.ws.send(JSON.stringify({ clientMsgId: id, payloadType: tip, payload })); return id;
    }
    sor(tip, payload, sure = 15000) {
      return new Promise((ok, no) => { const id = this.gonder(tip, payload), z = setTimeout(() => { this.bek.delete(id); no(new Hata('CEVAP_YOK', 'cTrader cevap vermedi')); }, sure); this.bek.set(id, { ok, no, z, tip }); });
    }
    async baslat() {
      if (this.kapat) return; clearTimeout(this.yz); this.hal('baglaniyor', 'Bağlanıyor'); const nesil = this.nesil = (this.nesil ?? 0) + 1;
      try {
        await new Promise((ok, no) => {
          const w = this.ws = new WebSocket(this.sunucu[this.gercek ? 'gercek' : 'demo']), z = setTimeout(() => { no(new Hata('ACILMADI', 'cTrader’a ulaşılamadı')); w.close(); }, 12000);
          w.onopen = () => { clearTimeout(z); ok(); }; w.onmessage = e => this.gelen(e.data); w.onerror = () => { clearTimeout(z); no(new Hata('ACILMADI', 'cTrader’a ulaşılamadı')); };
          w.onclose = () => { clearTimeout(z); no(new Hata('KOPTU', 'Bağlantı koptu')); if (w === this.ws) this.koptu(); };
        });
        this.son = Date.now(); clearInterval(this.nabiz); this.nabiz = setInterval(() => { if (Date.now() - this.son > 45000) this.ws.close(); else try { this.gonder(51, {}); } catch { /* onclose toparlar */ } }, 10000);
        await this.sor(2100, { clientId: this.k.id, clientSecret: this.k.gizli });
        const tamam = await this.hesap(); if (nesil !== this.nesil) return;
        if (!tamam) { const w = this.ws; this.ws = null; clearInterval(this.nabiz); w.close(); return this.baslat(); }      // seçilen hesap öteki sunucuda
        const s = altin((await this.sor(2114, { ctidTraderAccountId: this.hid })).symbol ?? []); if (!s) throw new Hata('ALTIN_YOK', 'Bu hesapta XAUUSD bulunamadı.');
        this.sid = Number(s.symbolId); this.taze = { b: false, a: false }; if (!this.gercek && this.izin === 'islem') await this.lot();
        for (const x of [5, 1]) this.on.gecmis(x, await this.mumlar(x, this.simdi() - PENCERE + 60));
        const kim = { ctidTraderAccountId: this.hid };
        await this.sor(2127, { ...kim, symbolId: [this.sid], subscribeToSpotTimestamp: true }); await this.sor(2135, { ...kim, period: PER[1], symbolId: this.sid });
        this.deneme = this.gecis = 0; this.hal('canli', 'Canlı'); if (this.emirVar) this.islemOku();
      } catch (e) {
        if (nesil !== this.nesil || this.kapat) return; const kalici = KALICI.includes(e.kod); this.hal(kalici ? 'hata' : 'koptu', e.message);
        if (kalici) this.kapat = true; this.ws?.close(); if (!kalici) this.sonra(e.kod === 'SERVER_IS_UNDER_MAINTENANCE' ? 60000 : 0);
      }
    }
    async hesap() {
      let r; try { r = await this.sor(2149, { accessToken: this.k.izin }); } catch (e) { if (!YENI_KOD.includes(e.kod) || !this.k.yenile) throw e; try { await this.yenile(); } catch (y) { throw ['KOPTU', 'CEVAP_YOK'].includes(y.kod) ? y : e; } r = await this.sor(2149, { accessToken: this.k.izin }); }
      const L = (r.ctidTraderAccount ?? []).map(h => ({ id: Number(h.ctidTraderAccountId), gercek: !!h.isLive, broker: h.brokerTitleShort ?? '', no: h.traderLogin === undefined ? '' : String(h.traderLogin) })).sort((a, b) => a.gercek - b.gercek);
      if (!L.length) throw new Hata('HESAP_YOK', 'Bu izinde hesap yok. Playground’da hesabını işaretleyip yeni kod al.');
      const h = L.find(h => h.id === this.k.hesap) ?? L[0]; this.hid = h.id; this.secili = h; this.on.hesaplar?.(L, h);
      this.izin = r.permissionScope === 1 || r.permissionScope === 'SCOPE_TRADE' ? 'islem' : 'izleme';
      if (h.gercek !== this.gercek) { if (++this.gecis > 2) throw new Hata('HESAP_YOK', 'Hesap açılamadı. Başka hesap seç.'); this.gercek = h.gercek; return false; }
      await this.sor(2102, { ctidTraderAccountId: this.hid, accessToken: this.k.izin }); return true;
    }
    /* ---- emir: yalnız demo ---- */
    get emirHesabi() { return !!this.secili && !this.secili.gercek && !this.gercek && this.izin === 'islem' && this.hacim > 0; }
    get emirVar() { return this.emirHesabi && this.durum === 'canli'; }
    async lot() {                                                                          // 0.01 lotun bu brokerdaki karşılığı
      this.hacim = 0; let s; try { s = (await this.sor(2116, { ctidTraderAccountId: this.hid, symbolId: [this.sid] })).symbol?.[0]; } catch (e) { if (['KOPTU', 'CEVAP_YOK'].includes(e.kod)) throw e; return; }
      const v = Number(s?.lotSize ?? 0) / 100; this.hane = Number(s?.digits ?? 2); if (v > 0 && Number.isInteger(v) && v >= Number(s.minVolume ?? 0) && v % Number(s.stepVolume || 1) === 0) this.hacim = v;
    }
    yuvar(p) { return Number(Number(p).toFixed(Math.min(5, this.hane ?? 2))); }
    async islemOku() {                                                                     // açık işlemler ve bekleyen emirler: her olaydan sonra sunucudan
      if (this.okuyor) { this.yine = true; return; } this.okuyor = true; const h = this.hid;
      try {
        do {
          this.yine = false; const r = await this.sor(2124, { ctidTraderAccountId: h }), yon = d => [1, 'BUY'].includes(d.tradeSide) ? 1 : -1, sf = v => v ? Number(v) : null, benim = q => Number(q.tradeData.symbolId) === this.sid;
          this.poz = [...(r.position ?? []).filter(q => benim(q) && [1, 'POSITION_STATUS_OPEN'].includes(q.positionStatus)).map(q => ({ tip: 'poz', id: Number(q.positionId), yon: yon(q.tradeData), hacim: Number(q.tradeData.volume), giris: Number(q.price), stop: sf(q.stopLoss), hedef: sf(q.takeProfit) })),
            ...(r.order ?? []).filter(q => benim(q) && !q.closingOrder && [2, 3, 6, 'LIMIT', 'STOP', 'STOP_LIMIT'].includes(q.orderType)).map(q => ({ tip: 'emir', id: Number(q.orderId), yon: yon(q.tradeData), hacim: Number(q.tradeData.volume), limitli: [2, 'LIMIT'].includes(q.orderType), giris: Number(q.limitPrice || q.stopPrice), stop: sf(q.stopLoss), hedef: sf(q.takeProfit) }))];
          this.on.islemler?.(this.poz);
        } while (this.yine);
      } catch { /* koptuysa bağlanınca yeniden okunur */ } finally { this.okuyor = false; }
    }
    async emirSor(tip, p) {                                                                // hiçbir emir kendiliğinden ikinci kez gönderilmez
      try {
        const c = await this.sor(tip, { ctidTraderAccountId: this.hid, ...p }, 20000); if ([7, 8, 'ORDER_REJECTED', 'ORDER_CANCEL_REJECTED'].includes(c.executionType)) throw new Hata(c.errorCode ?? 'RED', 'cTrader kabul etmedi.'); return c;
      } catch (e) { if (this.ws?.readyState === 1) this.islemOku(); throw ['KOPTU', 'CEVAP_YOK'].includes(e.kod) ? new Hata('BELIRSIZ', 'Cevap gelmedi. Emir gitmiş olabilir, çizgisi çıkıyor mu bak, hemen yeniden basma.') : e; }
    }
    async emir({ yon, limit, giris, stop, hedef }) {
      if (!this.emirVar) throw new Hata('EMIR_KAPALI', 'Emir yalnız demo hesapta ve işlem izniyle gider.'); if (this.gidiyor) throw new Hata('MESGUL', 'Önceki emir cevap bekliyor.');
      if (!this.poz) throw new Hata('LISTE_YOK', 'Açık işlemler okunuyor, birazdan dene.');
      const al = yon > 0, on = limit ? this.yuvar(giris) : al ? this.ask : this.bid, cik = limit ? on : al ? this.bid : this.ask, s = this.yuvar(stop), h = hedef ? this.yuvar(hedef) : null; if (!(on > 0 && cik > 0 && this.taze.b && this.taze.a)) throw new Hata('FIYAT_YOK', 'Henüz fiyat gelmedi.');
      if (!(s > 0 && yon * (cik - s) > 0)) throw new Hata('STOP_YON', al ? 'Alışta stop fiyatın altında olmalı.' : 'Satışta stop fiyatın üstünde olmalı.'); if (h !== null && !(yon * (h - on) > 0)) throw new Hata('HEDEF_YON', al ? 'Alışta hedef fiyatın üstünde olmalı.' : 'Satışta hedef fiyatın altında olmalı.');
      const no = 'ag' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), hn = Math.min(5, this.hane), uz = v => Math.round(Math.abs(v) * 10 ** hn) * 10 ** (5 - hn), ortak = { symbolId: this.sid, tradeSide: al ? 1 : 2, volume: this.hacim, label: 'altin-grafigim', clientOrderId: no };
      this.gidiyor = no; clearTimeout(this.gz); if (!limit) this.hassas = { no, stop: s, hedef: h };
      try {
        const c = await this.emirSor(2106, limit ? { ...ortak, ...((al ? on < this.ask : on > this.bid) ? { orderType: 2, limitPrice: on } : { orderType: 3, stopPrice: on }), stopLoss: s, ...(h === null ? {} : { takeProfit: h }) }
          : { ...ortak, orderType: 1, relativeStopLoss: uz(on - s), ...(h === null ? {} : { relativeTakeProfit: uz(h - on) }) });
        if (this.hassas?.no === no) this.hassas.oid = Number(c.order?.orderId); if (limit) this.gidiyor = null; else this.gz = setTimeout(() => { if (this.gidiyor === no) this.gidiyor = null; }, 8000);
      } catch (e) { if (this.gidiyor === no) this.gidiyor = null; throw e; }
    }
    duzelt(n, y) {                                                                         // çizgi taşındı: stop her zaman birlikte gider
      const s = this.yuvar(y.stop ?? 0), h = y.hedef ? { takeProfit: this.yuvar(y.hedef) } : {};
      return n.tip === 'poz' ? this.emirSor(2110, { positionId: n.id, stopLoss: s, ...h }) : this.emirSor(2109, { orderId: n.id, volume: n.hacim, [n.limitli ? 'limitPrice' : 'stopPrice']: this.yuvar(y.giris), stopLoss: s, ...h });
    }
    kapa(n) { return n.tip === 'poz' ? this.emirSor(2111, { positionId: n.id, volume: n.hacim }) : this.emirSor(2108, { orderId: n.id }); }
    async kapaHepsi() {                                                                    // hepsi aynı anda gider; biri reddedilirse ötekiler yine kapanır
      const L = [...(this.poz ?? [])], r = await Promise.allSettled(L.map(n => this.kapa(n))); await this.islemOku(); return r.map((q, i) => ({ n: L[i], hata: q.status === 'rejected' ? q.reason : null }));
    }
    olay(p) {
      const tur = { ORDER_ACCEPTED: 2, ORDER_FILLED: 3, ORDER_REPLACED: 4, ORDER_CANCELLED: 5, ORDER_EXPIRED: 6, ORDER_REJECTED: 7, ORDER_CANCEL_REJECTED: 8, ORDER_PARTIAL_FILL: 11 }[p.executionType] ?? Number(p.executionType); if (![2, 3, 4, 5, 6, 7, 8, 11].includes(tur)) return;
      const o = p.order, d = p.deal, k = d?.closePositionDetail, h = this.hassas, benim = h && o && (o.clientOrderId === h.no || Number(o.orderId) === h.oid), satis = q => [2, 'SELL'].includes(q);
      if ([3, 5, 6, 7].includes(tur) && o && (benim || o.clientOrderId === this.gidiyor)) this.gidiyor = null;
      if (tur === 3 && benim && p.position && !k) { this.hassas = null; this.emirSor(2110, { positionId: Number(p.position.positionId), stopLoss: h.stop, ...(h.hedef === null ? {} : { takeProfit: h.hedef }) }).catch(() => { }); }   // stop tam çizdiğin fiyata; olmazsa emirle giden stop durur
      const sembol = Number(p.position?.tradeData?.symbolId ?? o?.tradeData?.symbolId ?? d?.symbolId); if (sembol === this.sid) this.on.olay?.({ tur, yon: satis(o?.tradeData?.tradeSide ?? d?.tradeSide) ? -1 : 1, bekleyen: [2, 3, 'LIMIT', 'STOP'].includes(o?.orderType), fiyat: Number(d?.executionPrice ?? o?.executionPrice ?? 0), kar: k ? (satis(d.tradeSide) ? 1 : -1) * (Number(d.executionPrice) - Number(k.entryPrice)) * Number(k.closedVolume ?? d.filledVolume) / 100 : null });
      this.islemOku();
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
      const no = this.bek.has(m.clientMsgId) ? m.clientMsgId : tip === 2132 ? [...this.bek].find(([, b]) => EMIR.has(b.tip))?.[0] : null, b = this.bek.get(no); if (b) { this.bek.delete(no); clearTimeout(b.z); }
      if (tip === 2126) { b?.ok(p); return void setTimeout(() => this.olay(p)); } if (!b) return;
      if (tip === 2142 || tip === 50 || tip === 2132) { const e = new Hata(p.errorCode ?? 'BILINMIYOR', p.description); e.sure = Number(p.retryAfter ?? 0); b.no(e); } else b.ok(p);
    }
    fiyat(p) {
      if (Number(p.symbolId) !== this.sid) return; let t = Number(p.timestamp ?? 0); t = t > 1e11 ? t / 1000 : t; if (!t) t = Date.now() / 1000; this.saat = Math.max(this.saat, t);
      if (p.bid !== undefined) { this.bid = P(p.bid); this.taze.b = true; } if (p.ask !== undefined) { this.ask = P(p.ask); this.taze.a = true; } if (!this.taze.b) return;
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
