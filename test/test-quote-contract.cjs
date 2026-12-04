// Shared quote-contract fixtures for BOTH host forms (bundle lib/index.js and
// dynamic host.js). Extracts the real parsing/aggregation source and runs it
// against a stubbed fetch, so a fix in one form that forgets the other fails.
const fs = require("fs");
const path = require("path");

function cut(src, startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  const b = endMarker ? src.indexOf(endMarker, a) : src.length;
  if (a < 0 || (endMarker && b < 0)) throw new Error("marker not found: " + startMarker);
  return src.slice(a, b);
}

let failSources = {};
function loadHost(file, startMarker, endMarker) {
  const src = fs.readFileSync(path.join(__dirname, "..", file), "utf8").replace(/\r\n/g, "\n");
  let code = cut(src, startMarker, endMarker);
  code = code.replace(/\bexport\s+async\s+function\b/g, "async function");
  code = code.replace(/\bexport\s+function\b/g, "function");
  const factory = new Function(
    "CONFIG", "fetch", "Buffer", "AbortSignal",
    code + "\nreturn { toNum, fetchQuotes, groupBySource, inferSource };"
  );
  return factory({ symbols: [] }, mockFetch, Buffer, AbortSignal);
}

// ---- fixtures -------------------------------------------------------------
const TENCENT = [
  'v_sh000001="1~上证指数~000001~3577.62~x~32~-0.28~";',
  'v_sz000001="51~平安银行~000001~11.23~x~32~0.50~";',
  'v_sh000688="1~科创50~000688~~~x~32~1.83~";',       // empty price
  'v_hkHSI="100~恒生指数~HSI~not-a-number~x~32~0.00~";', // illegal
].join("\n");
const BINANCE = JSON.stringify([
  { symbol: "BTCUSDT", lastPrice: "63628.02", priceChangePercent: "-1.70" },
  { symbol: "ETHUSDT", lastPrice: null, priceChangePercent: "-0.71" }, // null price
  { symbol: "SOLUSDT", lastPrice: "150.00", priceChangePercent: "0" }, // real zero
]);
const SINA = 'var hq_str_hf_XAU="3732.25,3724.00,1";\nvar hq_str_hf_XAG="29.50,29.40,0";';

function mockFetch(url) {
  let text;
  if (url.indexOf("qt.gtimg.cn") !== -1) {
    if (failSources.tencent) return Promise.reject(new Error("tencent timeout"));
    text = TENCENT;
  } else if (url.indexOf("data-api.binance.vision") !== -1 && url.indexOf("/ticker/24hr") !== -1) {
    if (failSources.binance) return Promise.reject(new Error("binance down"));
    text = BINANCE;
  } else if (url.indexOf("hq.sinajs.cn") !== -1) {
    if (failSources.sina) return Promise.reject(new Error("sina down"));
    text = SINA;
  } else {
    return Promise.reject(new Error("unexpected URL " + url));
  }
  return Promise.resolve({ ok: true, status: 200, arrayBuffer: async () => Buffer.from(text, "utf8") });
}

const SYMBOLS = [
  { code: "sh000001", name: "上证指数" },
  { code: "sz000001", name: "平安银行" },
  { code: "sh000688", name: "科创50" },
  { code: "hkHSI", name: "恒生指数" },
  { code: "BTCUSDT", name: "BTC" },
  { code: "ETHUSDT", name: "ETH" },
  { code: "SOLUSDT", name: "SOL" },
  { code: "hf_XAU", name: "伦敦金" },
  { code: "hf_XAG", name: "伦敦银" },
];
const BAD = ["ETHUSDT", "hkHSI", "sh000688"].sort();

let pass = 0, fail = 0;
function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + "\n       got " + JSON.stringify(actual) + "\n       exp " + JSON.stringify(expected)); }
}

async function testHost(label, file, startMarker, endMarker) {
  console.log("\n=== " + label + " host ===");
  const api = loadHost(file, startMarker, endMarker);

  eq(label + " toNum empty string -> null", api.toNum(""), null);
  eq(label + " toNum whitespace -> null", api.toNum("   "), null);
  eq(label + " toNum null -> null", api.toNum(null), null);
  eq(label + " toNum undefined -> null", api.toNum(undefined), null);
  eq(label + " toNum illegal -> null", api.toNum("abc"), null);
  eq(label + " toNum '0' -> 0", api.toNum("0"), 0);
  eq(label + " toNum -0 -> 0", api.toNum(-0), 0);
  eq(label + " toNum 12.5", api.toNum("12.5"), 12.5);

  failSources = {};
  let r = await api.fetchQuotes(SYMBOLS);
  const byCode = Object.fromEntries(r.items.map((x) => [x.code, x]));
  eq(label + " empty price not zero (sh000688)", byCode["sh000688"], undefined);
  eq(label + " illegal price dropped (hkHSI)", byCode["hkHSI"], undefined);
  eq(label + " null Binance price dropped (ETHUSDT)", byCode["ETHUSDT"], undefined);
  eq(label + " real zero pct kept (SOLUSDT)", byCode["SOLUSDT"] && byCode["SOLUSDT"].changePct, 0);
  eq(label + " sh000001 price", byCode["sh000001"] && byCode["sh000001"].price, 3577.62);
  eq(label + " sz000001 price", byCode["sz000001"] && byCode["sz000001"].price, 11.23);
  eq(label + " sina price", byCode["hf_XAU"] && byCode["hf_XAU"].price, 3732.25);
  eq(label + " all ok", r.ok, true);
  eq(label + " not empty", r.empty, false);
  eq(label + " missing = bad-price codes", [...r.missing].sort(), BAD);

  failSources = { tencent: true };
  let p = await api.fetchQuotes(SYMBOLS);
  const pBy = Object.fromEntries(p.items.map((x) => [x.code, x]));
  eq(label + " partial ok still true", p.ok, true);
  eq(label + " partial tencent codes missing", p.missing.filter((c) => /^(sh|sz|hk)/.test(c)).sort(),
     ["hkHSI", "sh000001", "sh000688", "sz000001"].sort());
  eq(label + " partial keeps binance quote", pBy["BTCUSDT"] && pBy["BTCUSDT"].price, 63628.02);
  eq(label + " partial keeps sina quote", pBy["hf_XAG"] && pBy["hf_XAG"].price, 29.5);

  failSources = { tencent: true, binance: true, sina: true };
  let a = await api.fetchQuotes(SYMBOLS);
  eq(label + " all-fail ok false", a.ok, false);
  eq(label + " all-fail empty false", a.empty, false);
  eq(label + " all-fail items empty", a.items.length, 0);
  eq(label + " all-fail missing all", a.missing.length, SYMBOLS.length);

  failSources = {};
  let e = await api.fetchQuotes([]);
  eq(label + " empty list empty true", e.empty, true);
  eq(label + " empty list ok false", e.ok, false);
  eq(label + " empty list no items", e.items.length, 0);

  // recovery: source-level failures clear; permanently bad-price codes remain
  let rec = await api.fetchQuotes(SYMBOLS);
  eq(label + " recovery ok true", rec.ok, true);
  eq(label + " recovery missing only bad-price codes", [...rec.missing].sort(), BAD);
}

(async () => {
  await testHost("bundle", "lib/index.js", "const toNum = (s) => {", "// ---------------------------------------------------------------------------\n// Search");
  await testHost("dynamic", "host.js", "const toNum = (s) => {", "// ---- search ----");
  console.log("\n" + pass + " passed, " + fail + " failed");
  if (fail) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exitCode = 1; });
