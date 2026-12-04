// Host half of dsh-stock-ticker (customizable multi-source build).
//
// Registers two same-origin HTTP routes:
//   /dsh-stock-ticker/quotes  - fetch only the instruments the client asks for
//   /dsh-stock-ticker/search  - search instruments (A-share/HK, crypto, metals)
//
// Both run on the host (Node fetch) so the client avoids CORS + GBK issues.
//
// Data sources (all free, no API key):
//   - tencent : A-share / HK / CN indices via qt.gtimg.cn (quotes) and
//               smartbox.gtimg.cn (search)
//   - binance : crypto via data-api.binance.vision (api.binance.com is blocked
//               in some networks)
//   - sina    : spot gold / silver via hq.sinajs.cn (needs Referer)
//
// CONFIG.symbols is the fallback / default pool. The client normally sends its
// own symbols list with each quotes request; nothing is fetched that is not
// in that list.

export const name = "dsh-stock-ticker";

export const inject = ["webServer"];

const CONFIG = {
  // Default symbols (used only when the client sends no list).
  symbols: [
    { type: "cn",    source: "tencent", code: "sh000001", name: "上证指数" },
    { type: "cn",    source: "tencent", code: "sz399006", name: "创业板指" },
    { type: "cn",    source: "tencent", code: "sh000688", name: "科创50" },
    { type: "hk",    source: "tencent", code: "hkHSTECH",  name: "恒生科技" },
    { type: "crypto", source: "binance", code: "BTCUSDT",  name: "BTC" },
    { type: "crypto", source: "binance", code: "ETHUSDT",  name: "ETH" },
    { type: "gold",  source: "sina",     code: "hf_XAU",    name: "伦敦金" },
  ],
  refreshHint: "价格仅供参考，以交易所为准",
};

const toNum = (s) => {
  // Number("") / Number(null) / Number("   ") are all 0 — without this guard a
  // missing quote renders as a usable zero. A real zero ("0", 0, -0) stays 0.
  if (s == null) return null;
  if (typeof s === "string" && s.trim() === "") return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Object.is(n, -0) ? 0 : n;
};

async function fetchText(url, headers) {
  const res = await fetch(url, {
    headers: headers || {},
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  // GBK bytes for Chinese labels are irrelevant here: every field we parse
  // (codes, prices, percentages) is ASCII, and display names are supplied by
  // the caller. Search responses carry \uXXXX escapes, decoded explicitly.
  return buf.toString("utf8");
}

// ---------------------------------------------------------------------------
// Quotes: three sources, batched per source
// ---------------------------------------------------------------------------

async function fetchTencent(symbols) {
  const codes = symbols.map((s) => s.code).join(",");
  const byCode = new Map(symbols.map((s) => [s.code, s]));
  const text = await fetchText("https://qt.gtimg.cn/q=" + codes);
  const items = [];
  for (const line of text.split("\n")) {
    if (line.indexOf('="') === -1) continue;
    const a = line.indexOf('"');
    const b = line.lastIndexOf('"');
    if (b <= a) continue;
    // v_sh000001="..." -> full code sh000001 (exact, avoids bare-code clashes)
    const vi = line.indexOf("v_");
    const eq = line.indexOf("=");
    const fullCode = vi >= 0 && eq > vi ? line.slice(vi + 2, eq).trim() : "";
    const f = line.slice(a + 1, b).split("~");
    const rawCode = f[2];
    if (!rawCode && !fullCode) continue;
    const entry = byCode.get(fullCode) ||
      byCode.get(rawCode) ||
      symbols.find((s) => s.code.replace(/^(sh|sz|hk)/, "") === rawCode);
    if (!entry) continue;
    items.push({
      name: entry.name,
      code: entry.code,
      price: toNum(f[3]),
      changePct: toNum(f[32]),
    });
  }
  return items;
}

async function fetchBinance(symbols) {
  if (!symbols.length) return [];
  const codes = symbols.map((s) => s.code);
  const byCode = new Map(symbols.map((s) => [s.code, s]));
  const query = encodeURIComponent(JSON.stringify(codes));
  const text = await fetchText(
    "https://data-api.binance.vision/api/v3/ticker/24hr?symbols=" + query
  );
  let rows;
  try { rows = JSON.parse(text); } catch { return []; }
  if (!Array.isArray(rows)) return [];
  const items = [];
  for (const row of rows) {
    const entry = byCode.get(row.symbol);
    if (!entry) continue;
    items.push({
      name: entry.name,
      code: row.symbol,
      price: toNum(row.lastPrice),
      changePct: toNum(row.priceChangePercent),
    });
  }
  return items;
}

async function fetchSina(symbols) {
  if (!symbols.length) return [];
  const codes = symbols.map((s) => s.code).join(",");
  const byCode = new Map(symbols.map((s) => [s.code, s]));
  const text = await fetchText(
    "https://hq.sinajs.cn/list=" + codes,
    { Referer: "https://finance.sina.com.cn" }
  );
  const items = [];
  for (const line of text.split("\n")) {
    if (line.indexOf('="') === -1) continue;
    const key = line.slice(line.indexOf("hq_str_") + 7, line.indexOf('="'));
    const entry = byCode.get(key);
    if (!entry) continue;
    const a = line.indexOf('"');
    const b = line.lastIndexOf('"');
    if (b <= a) continue;
    const f = line.slice(a + 1, b).split(",");
    const price = toNum(f[0]);
    const prev = toNum(f[1]);
    let changePct = null;
    if (price != null && prev != null && prev !== 0) {
      changePct = Number((((price - prev) / prev) * 100).toFixed(2));
    }
    items.push({ name: entry.name, code: key, price, changePct });
  }
  return items;
}

function inferSource(s) {
  // The client sends only {code, name}; infer the source from the code when
  // the caller does not provide one explicitly.
  if (s.source && ["tencent", "binance", "sina"].indexOf(s.source) !== -1) return s.source;
  const c = s.code || "";
  if (/^hf_/.test(c)) return "sina";
  if (/^(sh|sz|hk)/.test(c)) return "tencent";
  return "binance"; // crypto pairs (e.g. BTCUSDT)
}

function groupBySource(symbols) {
  const groups = { tencent: [], binance: [], sina: [] };
  for (const s of symbols) {
    if (!s || !s.code || s.enabled === false) continue;
    const src = inferSource(s);
    if (groups[src]) groups[src].push(s);
  }
  return groups;
}

// Quote contract (shared by both host forms and the clients):
//   ok      - at least one requested symbol got a live quote
//   empty   - nothing was requested (no symbols configured)
//   items   - this round's valid quotes: {name, code, price, changePct}
//   missing - codes that were requested but produced no valid quote this round
//             (source timeout, empty field, or invalid number); the client keeps
//             the last known price for these and marks the row as stale.
export async function fetchQuotes(symbols) {
  const list = Array.isArray(symbols) ? symbols : CONFIG.symbols;
  const valid = list.filter((s) => s && typeof s.code === "string" && s.code);
  const g = groupBySource(valid);
  const results = await Promise.allSettled([
    g.tencent.length ? fetchTencent(g.tencent) : Promise.resolve([]),
    g.binance.length ? fetchBinance(g.binance) : Promise.resolve([]),
    g.sina.length ? fetchSina(g.sina) : Promise.resolve([]),
  ]);
  const order = new Map(valid.map((s, i) => [s.code, i]));
  const items = [];
  for (const r of results) {
    if (r.status === "fulfilled" && Array.isArray(r.value)) items.push(...r.value);
  }
  // Drop quotes without a real price — a row with price:null is not usable.
  const priced = items.filter((it) => it.price != null);
  priced.sort((a, b) => (order.get(a.code) ?? 999) - (order.get(b.code) ?? 999));
  const got = new Set(priced.map((it) => it.code));
  const missing = valid.map((s) => s.code).filter((c) => !got.has(c));
  return {
    ok: priced.length > 0,
    empty: valid.length === 0,
    items: priced,
    missing,
  };
}

// Back-compat: the old export returned just the item array. Keep it available
// (the declaration file already lists it) but expose the richer contract above.
export async function fetchAll(symbols) {
  return (await fetchQuotes(symbols)).items;
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

function decodeEscapes(s) {
  return s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) =>
    String.fromCharCode(parseInt(h, 16)));
}

// A-share + HK via Tencent smartbox. Accepts code, Chinese name or pinyin.
async function searchCN(query) {
  const url = "https://smartbox.gtimg.cn/s3/?q=" +
    encodeURIComponent(query) + "&t=all";
  const text = await fetchText(url);
  const a = text.indexOf('"');
  const b = text.lastIndexOf('"');
  if (a < 0 || b <= a) return [];
  const body = decodeEscapes(text.slice(a + 1, b));
  if (body.trim() === "N") return [];
  const out = [];
  for (const row of body.split("^")) {
    const f = row.split("~");
    if (f.length < 3) continue;
    const market = f[0], code = f[1], name = f[2];
    if (["sh", "sz", "hk"].indexOf(market) === -1) continue;
    if (!name || !code) continue;
    out.push({
      code: market + code,
      name,
      source: "tencent",
      type: market === "hk" ? "hk" : "cn",
    });
  }
  return out.slice(0, 12);
}

let cryptoCache = null;
let cryptoCacheAt = 0;
async function allCrypto() {
  if (cryptoCache && Date.now() - cryptoCacheAt < 5 * 60 * 1000) return cryptoCache;
  const text = await fetchText(
    "https://data-api.binance.vision/api/v3/ticker/price"
  );
  cryptoCache = JSON.parse(text);
  cryptoCacheAt = Date.now();
  return cryptoCache;
}

// Crypto: Binance USDT pairs, by base asset or full symbol.
async function searchCrypto(query) {
  const rows = await allCrypto();
  const q = query.trim().toUpperCase().replace(/USDT$/, "");
  const out = [];
  for (const row of rows) {
    const s = row.symbol || "";
    if (!s.endsWith("USDT") || s === "USDT") continue;
    const base = s.slice(0, -4);
    if (q && base.indexOf(q) === -1 && s.indexOf(q) === -1) continue;
    out.push({ code: s, name: base, source: "binance", type: "crypto" });
  }
  out.sort((a, b) => a.code.length - b.code.length || a.code.localeCompare(b.code));
  return out.slice(0, 12);
}

// Metals are a short fixed list; no network needed.
const METALS = [
  { code: "hf_XAU", name: "伦敦金", source: "sina", type: "metal" },
  { code: "hf_XAG", name: "伦敦银", source: "sina", type: "metal" },
];
function searchMetal(query) {
  const q = query.trim().toLowerCase();
  if (!q) return METALS.slice();
  return METALS.filter((m) =>
    m.name.indexOf(query) !== -1 || m.code.toLowerCase().indexOf(q) !== -1);
}

async function runSearch(type, query) {
  if (type === "crypto") return searchCrypto(query);
  if (type === "metal") return searchMetal(query);
  return searchCN(query);
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

function json(res, code, obj) {
  res.writeHead(code, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(obj));
}

function params(req) {
  try { return new URL(req.url || "", "http://localhost").searchParams; }
  catch { return new URLSearchParams(); }
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: "exact",
    path: "/dsh-stock-ticker/quotes",
    handler: async (req, res) => {
      try {
        let symbols = CONFIG.symbols;
        const raw = params(req).get("symbols");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) symbols = parsed; // incl. empty -> show none
        }
        // Reject malformed symbol lists at the boundary instead of letting
        // e.g. symbols=[null] throw further down (previous HTTP 500).
        if (!Array.isArray(symbols) || symbols.some((s) => !s || typeof s.code !== "string" || !s.code)) {
          json(res, 400, { ok: false, error: "symbols must be an array of {code, name}" });
          return;
        }
        const result = await fetchQuotes(symbols);
        json(res, 200, result);
      } catch (e) {
        json(res, 500, { ok: false, error: String((e && e.message) || e) });
      }
    },
  }), "dsh-stock-ticker: /quotes route");

  ctx.effect(() => ctx.webServer.register({
    kind: "exact",
    path: "/dsh-stock-ticker/search",
    handler: async (req, res) => {
      try {
        const p = params(req);
        const type = p.get("type") || "cn";
        const q = p.get("q") || "";
        const items = await runSearch(type, q);
        json(res, 200, { ok: true, items });
      } catch (e) {
        json(res, 200, { ok: false, items: [], error: String((e && e.message) || e) });
      }
    },
  }), "dsh-stock-ticker: /search route");
}
