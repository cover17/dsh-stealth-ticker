// dsh-stock-ticker — Host half (dynamic-plugin form, customizable multi-source).
//
// Registers two package-private RPCs used by client.js:
//   getQuotes(symbols) - fetch only the given symbols (no list -> defaults)
//   search({type,q})   - search A-share/HK (Tencent smartbox), crypto (Binance)
//                        or metals (fixed list), returning {code,name}
// Data is fetched via the runtime's global fetch (no shell dependency).

return {
  apply(ctx) {
    const CONFIG = {
      symbols: [
        { source: 'tencent', code: 'sh000001', name: '上证指数' },
        { source: 'tencent', code: 'sz399006', name: '创业板指' },
        { source: 'tencent', code: 'sh000688', name: '科创50' },
        { source: 'tencent', code: 'hkHSTECH', name: '恒生科技' },
        { source: 'binance', code: 'BTCUSDT', name: 'BTC' },
        { source: 'binance', code: 'ETHUSDT', name: 'ETH' },
        { source: 'sina', code: 'hf_XAU', name: '伦敦金' },
      ],
    }

    const toNum = (s) => {
      // Number("") / Number(null) / Number("   ") are all 0 — a missing quote
      // must not render as a usable zero. A real zero stays zero.
      if (s == null) return null
      if (typeof s === 'string' && s.trim() === '') return null
      const n = Number(s)
      if (!Number.isFinite(n)) return null
      return Object.is(n, -0) ? 0 : n
    }

    async function fetchText(url, headers) {
      const res = await fetch(url, {
        headers: headers || {},
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const buf = Buffer.from(await res.arrayBuffer())
      return buf.toString('utf8')
    }

    async function fetchTencent(symbols) {
      const codes = symbols.map((s) => s.code).join(',')
      const byCode = new Map(symbols.map((s) => [s.code, s]))
      const text = await fetchText('https://qt.gtimg.cn/q=' + codes)
      const items = []
      for (const line of text.split('\n')) {
        if (line.indexOf('="') === -1) continue
        const a = line.indexOf('"'), b = line.lastIndexOf('"')
        if (b <= a) continue
        const vi = line.indexOf('v_'), eq = line.indexOf('=')
        const full = vi >= 0 && eq > vi ? line.slice(vi + 2, eq).trim() : ''
        const f = line.slice(a + 1, b).split('~')
        const raw = f[2]
        const entry = byCode.get(full) || byCode.get(raw) ||
          symbols.find((s) => s.code.replace(/^(sh|sz|hk)/, '') === raw)
        if (!entry) continue
        items.push({ name: entry.name, code: entry.code, price: toNum(f[3]), changePct: toNum(f[32]) })
      }
      return items
    }

    async function fetchBinance(symbols) {
      if (!symbols.length) return []
      const byCode = new Map(symbols.map((s) => [s.code, s]))
      const q = encodeURIComponent(JSON.stringify(symbols.map((s) => s.code)))
      const text = await fetchText('https://data-api.binance.vision/api/v3/ticker/24hr?symbols=' + q)
      let rows
      try { rows = JSON.parse(text) } catch { return [] }
      if (!Array.isArray(rows)) return []
      const items = []
      for (const row of rows) {
        const entry = byCode.get(row.symbol)
        if (!entry) continue
        items.push({ name: entry.name, code: row.symbol, price: toNum(row.lastPrice), changePct: toNum(row.priceChangePercent) })
      }
      return items
    }

    async function fetchSina(symbols) {
      if (!symbols.length) return []
      const codes = symbols.map((s) => s.code).join(',')
      const byCode = new Map(symbols.map((s) => [s.code, s]))
      const text = await fetchText('https://hq.sinajs.cn/list=' + codes, { Referer: 'https://finance.sina.com.cn' })
      const items = []
      for (const line of text.split('\n')) {
        if (line.indexOf('="') === -1) continue
        const key = line.slice(line.indexOf('hq_str_') + 7, line.indexOf('="'))
        const entry = byCode.get(key)
        if (!entry) continue
        const a = line.indexOf('"'), b = line.lastIndexOf('"')
        if (b <= a) continue
        const f = line.slice(a + 1, b).split(',')
        const price = toNum(f[0]), prev = toNum(f[1])
        let changePct = null
        if (price != null && prev != null && prev !== 0) {
          changePct = Number((((price - prev) / prev) * 100).toFixed(2))
        }
        items.push({ name: entry.name, code: key, price, changePct })
      }
      return items
    }

    function inferSource(s) {
      if (s.source && ['tencent', 'binance', 'sina'].indexOf(s.source) !== -1) return s.source
      const c = s.code || ''
      if (/^hf_/.test(c)) return 'sina'
      if (/^(sh|sz|hk)/.test(c)) return 'tencent'
      return 'binance'
    }

    function groupBySource(symbols) {
      const g = { tencent: [], binance: [], sina: [] }
      for (const s of symbols) {
        if (!s || !s.code || s.enabled === false) continue
        const src = inferSource(s)
        if (g[src]) g[src].push(s)
      }
      return g
    }

    // Same quote contract as the bundle form:
    //   ok/empty/items/missing — see lib/index.js for the field semantics.
    async function fetchQuotes(symbols) {
      const list = Array.isArray(symbols) ? symbols : CONFIG.symbols
      const valid = list.filter((s) => s && typeof s.code === 'string' && s.code)
      const g = groupBySource(valid)
      const results = await Promise.allSettled([
        g.tencent.length ? fetchTencent(g.tencent) : Promise.resolve([]),
        g.binance.length ? fetchBinance(g.binance) : Promise.resolve([]),
        g.sina.length ? fetchSina(g.sina) : Promise.resolve([]),
      ])
      const order = new Map(valid.map((s, i) => [s.code, i]))
      const items = []
      for (const r of results) {
        if (r.status === 'fulfilled' && Array.isArray(r.value)) items.push(...r.value)
      }
      const priced = items.filter((it) => it.price != null)
      priced.sort((a, b) => (order.get(a.code) ?? 999) - (order.get(b.code) ?? 999))
      const got = new Set(priced.map((it) => it.code))
      const missing = valid.map((s) => s.code).filter((c) => !got.has(c))
      return { ok: priced.length > 0, empty: valid.length === 0, items: priced, missing }
    }

    // ---- search ----
    const decodeEscapes = (s) => s.replace(/\\u([0-9a-fA-F]{4})/g,
      (_, h) => String.fromCharCode(parseInt(h, 16)))

    async function searchCN(query) {
      const text = await fetchText('https://smartbox.gtimg.cn/s3/?q=' + encodeURIComponent(query) + '&t=all')
      const a = text.indexOf('"'), b = text.lastIndexOf('"')
      if (a < 0 || b <= a) return []
      const body = decodeEscapes(text.slice(a + 1, b))
      if (body.trim() === 'N') return []
      const out = []
      for (const row of body.split('^')) {
        const f = row.split('~')
        if (f.length < 3) continue
        const [market, code, name] = f
        if (['sh', 'sz', 'hk'].indexOf(market) === -1 || !name || !code) continue
        out.push({ code: market + code, name })
      }
      return out.slice(0, 12)
    }

    let cryptoCache = null, cryptoCacheAt = 0
    async function searchCrypto(query) {
      if (!cryptoCache || Date.now() - cryptoCacheAt > 5 * 60 * 1000) {
        cryptoCache = JSON.parse(await fetchText('https://data-api.binance.vision/api/v3/ticker/price'))
        cryptoCacheAt = Date.now()
      }
      const ql = query.trim().toUpperCase().replace(/USDT$/, '')
      const out = []
      for (const row of cryptoCache) {
        const s = row.symbol || ''
        if (!s.endsWith('USDT') || s === 'USDT') continue
        const base = s.slice(0, -4)
        if (ql && base.indexOf(ql) === -1 && s.indexOf(ql) === -1) continue
        out.push({ code: s, name: base })
      }
      out.sort((a, b) => a.code.length - b.code.length || a.code.localeCompare(b.code))
      return out.slice(0, 12)
    }

    function searchMetal(query) {
      const list = [{ code: 'hf_XAU', name: '伦敦金' }, { code: 'hf_XAG', name: '伦敦银' }]
      const q = (query || '').trim().toLowerCase()
      return q ? list.filter((m) => m.name.indexOf(query) !== -1 || m.code.toLowerCase().indexOf(q) !== -1) : list
    }

    harness.handle('getQuotes', async (symbols) => {
      try {
        if (symbols != null && (!Array.isArray(symbols) ||
            symbols.some((s) => !s || typeof s.code !== 'string' || !s.code))) {
          return { ok: false, error: 'symbols must be an array of {code, name}' }
        }
        return await fetchQuotes(symbols)
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e) }
      }
    })

    harness.handle('search', async (arg) => {
      try {
        const type = (arg && arg.type) || 'cn'
        const q = (arg && arg.q) || ''
        let items
        if (type === 'crypto') items = await searchCrypto(q)
        else if (type === 'metal') items = searchMetal(q)
        else items = await searchCN(q)
        return { ok: true, items }
      } catch (e) {
        return { ok: false, items: [], error: String((e && e.message) || e) }
      }
    })
  },
}
