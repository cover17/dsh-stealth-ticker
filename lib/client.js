window.__ModuleLoader__.load({
  id: "dsh-stealth-ticker",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    var React = require("react");
    var h = React.createElement;
    var useState = React.useState;
    var useEffect = React.useEffect;
    var useRef = React.useRef;

    // ---- palette ----
    var UP_RED = "#ff3b30";
    var DOWN_GREEN = "#00e08a";
    var NEUTRAL = "var(--dsw-alias-label-primary)";
    var GRAY = "#8f96a3";

    // ---- settings (shared by the bar and the settings page) ----
    // Keep the legacy key so existing watchlists survive a package rename.
    var SETTINGS_KEY = "dsh-market-ticker:settings";
    var DEFAULT_SYMBOLS = [
      { code: "sh000001", name: "上证指数" },
      { code: "sz399006", name: "创业板指" },
      { code: "sh000688", name: "科创50" },
      { code: "hkHSTECH", name: "恒生科技" },
      { code: "BTCUSDT", name: "BTC" },
      { code: "ETHUSDT", name: "ETH" },
      { code: "hf_XAU", name: "伦敦金" },
    ];

    // Code -> display name, for migrating old `codes`-based settings.
    var NAME_MAP = {
      sh000001: "上证指数", sz399001: "深证成指", sz399006: "创业板指",
      sh000688: "科创50", sh000300: "沪深300", sh000016: "上证50",
      sh000905: "中证500", sh000852: "中证1000",
      hkHSI: "恒生指数", hkHSTECH: "恒生科技", hkHSCEI: "国企指数",
      BTCUSDT: "BTC", ETHUSDT: "ETH", SOLUSDT: "SOL", BNBUSDT: "BNB",
      XRPUSDT: "XRP", DOGEUSDT: "DOGE", ADAUSDT: "ADA", AVAXUSDT: "AVAX",
      hf_XAU: "伦敦金", hf_XAG: "伦敦银",
    };
    var METALS = [
      { code: "hf_XAU", name: "伦敦金" },
      { code: "hf_XAG", name: "伦敦银" },
    ];

    var VALID_MODES = { "red-up": 1, "green-up": 1, "gray": 1 };
    var MODE_LABELS = {
      "red-up": "红涨绿跌（A股习惯）",
      "green-up": "绿涨红跌（国际习惯）",
      "gray": "灰色伪装色（不区分涨跌）",
    };

    function readSettings() {
      var s = { symbols: DEFAULT_SYMBOLS.map(function (x) { return Object.assign({}, x); }), colorMode: "red-up", visible: true };
      try {
        var raw = window.localStorage.getItem(SETTINGS_KEY);
        if (raw) {
          var saved = JSON.parse(raw);
          if (saved && typeof saved === "object") {
            if (Array.isArray(saved.symbols)) {
              s.symbols = saved.symbols.filter(function (x) {
                return x && typeof x.code === "string";
              }).map(function (x) {
                return { code: x.code, name: String(x.name || NAME_MAP[x.code] || x.code) };
              });
            } else if (Array.isArray(saved.codes)) {
              // migrate v0.3/v0.4 codes-only settings
              s.symbols = saved.codes.filter(function (c) { return typeof c === "string"; })
                .map(function (c) { return { code: c, name: NAME_MAP[c] || c }; });
            }
            if (VALID_MODES[saved.colorMode]) s.colorMode = saved.colorMode;
            if (typeof saved.visible === "boolean") s.visible = saved.visible;
          }
        }
      } catch (e) { /* corrupted storage -> defaults */ }
      return s;
    }

    var listeners = [];
    function writeSettings(patch) {
      var next = Object.assign({}, readSettings(), patch || {});
      try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch (e) {}
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](next); } catch (e) {}
      }
      return next;
    }
    function subscribe(fn) {
      listeners.push(fn);
      return function () {
        var i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      };
    }
    function useSettings() {
      var pair = useState(readSettings);
      var settings = pair[0];
      var setSettings = pair[1];
      useEffect(function () {
        return subscribe(function (next) { setSettings(Object.assign({}, next)); });
      }, []);
      return [settings, writeSettings];
    }

    // ---- helpers ----
    function fmt(n) {
      var v = Number(n);
      return (n == null || !Number.isFinite(v)) ? "--" : v.toFixed(2);
    }
    function sign(n) { return n > 0 ? "+" : ""; }
    function colorFor(pct, mode) {
      if (pct == null) return NEUTRAL;
      if (mode === "gray") return GRAY;
      var up = mode === "red-up" ? UP_RED : DOWN_GREEN;
      var down = mode === "red-up" ? DOWN_GREEN : UP_RED;
      return pct > 0 ? up : pct < 0 ? down : NEUTRAL;
    }

    // ---- styles (bar + pill only; settings page uses inline styles) ----
    var CSS = '.shq-bar{position:relative;height:32px;display:flex;align-items:stretch;background:color-mix(in srgb, var(--dsw-alias-bg-overlay,#1a1c23) 85%, transparent);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-top:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.12));color:var(--dsw-alias-label-primary,#eef0f4);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}' +
      '.shq-bar-label{display:flex;align-items:center;padding:0 14px;font-size:12px;font-weight:600;letter-spacing:.04em;color:var(--dsw-alias-label-secondary,#c7ccd6);border-right:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.08));white-space:nowrap}' +
      '.shq-bar-list{display:flex;align-items:center;gap:2px;flex:1;min-width:0;overflow-x:auto;scrollbar-width:none;padding:0 4px}' +
      '.shq-bar-list::-webkit-scrollbar{display:none}' +
      '.shq-item{display:flex;align-items:baseline;gap:7px;padding:0 10px;white-space:nowrap;cursor:grab;user-select:none;transition:background .12s,opacity .12s}' +
      '.shq-item:active{cursor:grabbing}' +
      '.shq-item.shq-dragging{opacity:.45;background:var(--dsw-alias-border-l1,rgba(255,255,255,.06))}' +
      '.shq-item.shq-stale{opacity:.62}' +
      '.shq-item.shq-stale .shq-price,.shq-item.shq-stale .shq-pct{text-decoration:underline dotted;text-underline-offset:3px;font-style:italic}' +
      '.shq-item + .shq-item{border-left:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.07))}' +
      '.shq-grip{font-size:11px;opacity:.35;cursor:grab;letter-spacing:-2px}' +
      '.shq-item:hover .shq-grip{opacity:.8}' +
      '.shq-name{font-size:12px;color:var(--dsw-alias-label-secondary,#c7ccd6)}' +
      '.shq-price{font-size:13.5px;font-weight:700}' +
      '.shq-pct{font-size:12px;font-weight:700}' +
      '.shq-toggle{width:42px;flex:0 0 auto;border:none;border-left:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.08));background:transparent;color:var(--dsw-alias-label-secondary,#aab0bc);cursor:pointer;font-size:13px;line-height:1;display:flex;align-items:center;justify-content:center}' +
      '.shq-toggle:hover{background:var(--dsw-alias-border-l1,rgba(255,255,255,.08));color:var(--dsw-alias-label-primary,#eef0f4)}' +
      '.shq-pill{position:fixed;right:14px;bottom:14px;z-index:99999;display:flex;align-items:center;gap:6px;height:30px;padding:0 12px;border-radius:15px;background:color-mix(in srgb, var(--dsw-alias-bg-overlay,#1a1c23) 90%, transparent);border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.14));color:var(--dsw-alias-label-secondary,#c7ccd6);font-size:12px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.2)}' +
      '.shq-pill:hover{color:var(--dsw-alias-label-primary,#eef0f4)}' +
      '.shq-err{font-size:12px;color:var(--dsw-alias-label-secondary,#8f96a3);padding:0 14px;white-space:nowrap}' +
      '.shq-ring{width:13px;height:13px;flex:0 0 auto;margin-left:7px;transform:rotate(-90deg);overflow:visible}' +
      '.shq-ring circle{fill:none;stroke-width:2.4}' +
      '.shq-ring-bg{stroke:currentColor;opacity:.22}' +
      '.shq-ring-fg{stroke:currentColor;stroke-linecap:round;stroke-dasharray:31.416;stroke-dashoffset:0;animation:shq-ring-drain 5s linear forwards}' +
      '.shq-ring-bad{color:#ff3b30}' +
      '.shq-ring-bad .shq-ring-fg{animation:none;stroke-dashoffset:0}' +
      '.shq-ring-bad .shq-ring-bg{opacity:.35}' +
      '.shq-ring-partial .shq-ring-bg{opacity:.4}' +
      '@keyframes shq-ring-drain{from{stroke-dashoffset:0}to{stroke-dashoffset:-31.416}}';

    var TAG_ID = "dsh-stock-ticker/style.css";
    function injectStyle(css) {
      var tag = document.querySelector('style[data-plugin-css="' + TAG_ID + '"]');
      if (tag === null) {
        tag = document.createElement("style");
        tag.dataset.plugin = "dsh-stock-ticker";
        tag.dataset.pluginCss = TAG_ID;
        tag.textContent = css;
        document.head.appendChild(tag);
      }
      return function disposeStyle() { tag.remove(); };
    }

    // ---- ticker bar ----
    // Render by settings.symbols (user order). Price data is merged into a
    // by-code map and kept across refreshes, so a single failed source never
    // makes an instrument disappear. Drag an item to reorder -> write back to
    // the same symbols array shared with the settings page.
    function Item(entry, quote, mode, dragProps, order, stale) {
      var c = stale ? GRAY : colorFor(quote ? quote.changePct : null, mode);
      var style = order == null ? null : { order: order };
      var cls = "shq-item" + (stale ? " shq-stale" : "");
      var hint = stale
        ? "行情未更新（数据源暂时不可用，显示的是上一次有效报价）"
        : null;
      return h("div", Object.assign({ className: cls, key: entry.code, style: style, title: hint }, dragProps),
        h("span", { className: "shq-grip" }, "⋮⋮"),
        h("span", { className: "shq-name" }, entry.name),
        h("span", { className: "shq-price", style: { color: c } }, quote && quote.price != null ? fmt(quote.price) : "--"),
        h("span", { className: "shq-pct", style: { color: c } }, quote && quote.changePct != null ? sign(quote.changePct) + fmt(quote.changePct) + "%" : "--")
      );
    }

    // Drag-to-reorder with live insertion.
    //
    // Visual order during a drag comes from the flexbox `order` property, NOT from
    // re-ordering the DOM: moving the dragged node inside the DOM mid-drag makes
    // Chromium abort the drag. So we keep the rendered array stable, hand each row
    // an `order`, and commit the new sequence to settings only on drop.
    function makeDragController(write) {
      var dragCodeRef = useRef(null);
      var previewRef = useRef(null);
      var previewState = useState(null);
      var preview = previewState[0], setPreview = previewState[1];

      function currentOrder() {
        return readSettings().symbols.map(function (s) { return s.code; });
      }
      function moveInList(list, from, to) {
        var arr = list.slice();
        var f = arr.indexOf(from), t = arr.indexOf(to);
        if (f < 0 || t < 0 || f === t) return null;
        var m = arr.splice(f, 1)[0];
        arr.splice(t, 0, m);
        return arr;
      }
      function finish() {
        var prev = previewRef.current;
        dragCodeRef.current = null;
        previewRef.current = null;
        setPreview(null);
        if (!prev) return;
        var cur = readSettings().symbols;
        var now = cur.map(function (s) { return s.code; });
        if (now.join(",") === prev.join(",")) return;
        var byCode = {};
        for (var i = 0; i < cur.length; i++) byCode[cur[i].code] = cur[i];
        var next = [];
        for (var j = 0; j < prev.length; j++) { if (byCode[prev[j]]) next.push(byCode[prev[j]]); }
        // keep anything the preview didn't know about (e.g. added mid-drag)
        for (var k = 0; k < cur.length; k++) { if (prev.indexOf(cur[k].code) < 0) next.push(cur[k]); }
        write({ symbols: next });
      }
      return {
        orderOf: function (code) {
          if (!preview) return null;
          var i = preview.indexOf(code);
          return i < 0 ? null : i;
        },
        props: function (code) {
          return {
            draggable: true,
            onDragStart: function (e) {
              dragCodeRef.current = code;
              var base = currentOrder();
              previewRef.current = base;
              setPreview(base);
              if (e.currentTarget && e.currentTarget.classList) e.currentTarget.classList.add("shq-dragging");
              if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = "move";
                try { e.dataTransfer.setData("text/plain", code); } catch (er) {}
              }
            },
            onDragOver: function (e) {
              e.preventDefault();
              if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
              var from = dragCodeRef.current;
              if (!from || from === code) return;
              var base = previewRef.current || currentOrder();
              if (base.indexOf(from) === base.indexOf(code)) return;
              var movedList = moveInList(base, from, code);
              if (!movedList) return;
              previewRef.current = movedList;
              setPreview(movedList);
            },
            onDragEnter: function (e) { e.preventDefault(); },
            onDrop: function (e) { e.preventDefault(); finish(); },
            onDragEnd: function (e) {
              if (e.currentTarget && e.currentTarget.classList) e.currentTarget.classList.remove("shq-dragging");
              finish();
            },
          };
        },
      };
    }

    var REFRESH_MS = 5000;

    function hhmmss(ts) {
      var d = new Date(ts);
      function p(n) { return n < 10 ? "0" + n : "" + n; }
      return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
    }

    // Countdown ring right of the "行情" label. It is a status indicator, not
    // decoration:
    //   - healthy: drains over one refresh cycle, restarted by each successful
    //     fetch (re-keyed only on success, so a failure cannot restart it);
    //   - failed: turns red and freezes at a full ring, so a stalled feed is
    //     obvious at a glance instead of silently showing stale prices.
    //
    // The animation spans REFRESH_MS + the previous request's duration, because
    // the next poll starts REFRESH_MS after the previous one *finished*: the
    // ring therefore empties right when new data lands, instead of sitting
    // empty (looking stalled) for the whole request window.
    function RefreshRing(okCycle, failed, lastOkAt, lastDurationMs, partial) {
      var R = 5, C = 2 * Math.PI * R;
      var spanMs = REFRESH_MS + (lastDurationMs > 0 ? lastDurationMs : 0);
      var title = failed
        ? "刷新失败，行情未更新" + (lastOkAt ? "（上次成功 " + hhmmss(lastOkAt) + "）" : "（尚未成功获取过）")
        : partial
          ? "部分数据源未更新，部分行情为上次有效值（约 " + (spanMs / 1000).toFixed(1) + " 秒后重试）"
          : "距离下次刷新（约 " + (spanMs / 1000).toFixed(1) + " 秒）";
      return h("svg", {
        className: "shq-ring" + (failed ? " shq-ring-bad" : partial ? " shq-ring-partial" : ""),
        viewBox: "0 0 13 13",
        key: "ring-" + okCycle,
        style: failed ? { color: "#ff3b30" } : partial ? { color: "#f0a92e" } : null,
      },
        h("title", null, title),
        h("circle", { className: "shq-ring-bg", cx: 6.5, cy: 6.5, r: R }),
        h("circle", {
          className: "shq-ring-fg",
          cx: 6.5, cy: 6.5, r: R,
          style: {
            animationDuration: spanMs + "ms",
            strokeDasharray: C.toFixed(3),
            animationName: failed ? "none" : null,
            strokeDashoffset: failed ? 0 : null,
          },
        })
      );
    }

    function TickerBar() {
      var settingsState = useSettings();
      var settings = settingsState[0];
      var write = settingsState[1];
      var quoteMapRef = useRef({});
      var [, forceRender] = useState(0);
      var errState = useState(null);
      var err = errState[0], setErr = errState[1];
      var okCycleState = useState(0);
      var okCycle = okCycleState[0], setOkCycle = okCycleState[1];
      var lastOkAtRef = useRef(0);
      var lastDurationRef = useRef(0);
      // codes whose quote is older than the latest refresh (source failed this
      // round), and whether this round was only partially successful
      var staleRef = useRef({});
      var partialRef = useRef(false);

      var symKey = JSON.stringify(settings.symbols);
      useEffect(function () {
        var alive = true;
        var timer = null;
        function schedule() {
          timer = setTimeout(function () { load(); }, REFRESH_MS);
        }
        function finish(startedAt) {
          // How long the last round trip took, used to stretch the ring so it
          // empties exactly when the next poll's data is due, not before.
          lastDurationRef.current = Date.now() - startedAt;
          forceRender(function (n) { return n + 1; });
        }
        function markFailed(message) {
          var allStale = {};
          for (var k = 0; k < settings.symbols.length; k++) allStale[settings.symbols[k].code] = true;
          staleRef.current = allStale;
          partialRef.current = false;
          setErr(message);
        }
        function load() {
          var startedAt = Date.now();
          fetch("/dsh-stock-ticker/quotes?symbols=" + encodeURIComponent(symKey))
            .then(function (r) { return r.json(); })
            .then(function (data) {
              if (!alive) return;
              if (data && data.ok) {
                // merge: keep previous quote for any symbol missing this round
                var map = quoteMapRef.current;
                for (var i = 0; i < (data.items || []).length; i++) {
                  var it = data.items[i];
                  map[it.code] = it; // includes lastOkAt for freshly updated rows
                }
                // mark missing codes as stale instead of silently reusing them
                var stale = {};
                var missing = data.missing || [];
                for (var m = 0; m < missing.length; m++) stale[missing[m]] = true;
                staleRef.current = stale;
                partialRef.current = missing.length > 0;
                setErr(null);
                // Only a success advances okCycle, which restarts the ring.
                // A fully failed round freezes it (see RefreshRing).
                lastOkAtRef.current = Date.now();
                setOkCycle(function (n) { return n + 1; });
              } else if (data && data.empty) {
                // no symbols configured: not an error, nothing to show
                staleRef.current = {};
                partialRef.current = false;
                setErr(null);
              } else {
                markFailed((data && data.error) || "获取失败");
              }
              finish(startedAt);
              if (alive) schedule();
            })
            .catch(function (e) {
              if (!alive) return;
              markFailed(String((e && e.message) || e) || "获取失败");
              finish(startedAt);
              schedule();
            });
        }
        load();
        return function () { alive = false; if (timer) clearTimeout(timer); };
      }, [symKey]);

      var drag = makeDragController(write);

      if (!settings.visible) {
        return h("button", {
          className: "shq-pill",
          title: "展开行情",
          onClick: function () { write({ visible: true }); },
        }, h("span", null, "+"), h("span", null, "行情"));
      }

      var map = quoteMapRef.current;
      var stale = staleRef.current;
      var body = settings.symbols.length
        ? h("div", { className: "shq-bar-list" }, settings.symbols.map(function (s, i) {
            return Item(s, map[s.code], settings.colorMode, drag.props(s.code), drag.orderOf(s.code), !!stale[s.code]);
          }))
        : h("div", { className: "shq-err" }, err || "未添加标的（在设置 → 行情看板 中搜索添加）");

      return h("div", { className: "shq-bar" },
        h("div", { className: "shq-bar-label" }, "行情", RefreshRing(okCycle, !!err, lastOkAtRef.current, lastDurationRef.current, partialRef.current)),
        body,
        h("button", {
          className: "shq-toggle",
          title: "收起",
          onClick: function () { write({ visible: false }); },
        }, "—")
      );
    }

    // ---- settings page ----
    var S = {
      root: { display: "flex", flexDirection: "column", gap: "18px", maxWidth: "640px" },
      block: { display: "flex", flexDirection: "column", gap: "10px" },
      title: { margin: "0", fontSize: "15px", fontWeight: "600" },
      hint: { margin: "0", fontSize: "12px", opacity: 0.7, lineHeight: 1.5 },
      row: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", fontSize: "13px" },
      input: {
        flex: 1, minWidth: 0, font: "inherit", fontSize: "13px",
        padding: "7px 10px", borderRadius: "6px",
        border: "1px solid rgba(127,127,127,0.35)", background: "transparent", color: "inherit",
      },
      searchRow: { display: "flex", gap: "8px", alignItems: "center" },
      dropdown: {
        position: "absolute", left: 0, right: 0, top: "100%", zIndex: 30,
        display: "flex", flexDirection: "column", gap: "2px",
        maxHeight: "220px", overflowY: "auto",
        padding: "4px", marginTop: "2px",
        borderRadius: "8px",
        border: "1px solid rgba(127,127,127,0.35)",
        background: "var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-base, #1e1e1e))",
        boxShadow: "0 6px 20px rgba(0,0,0,.35)",
      },
      results: { display: "flex", flexDirection: "column", gap: "4px", maxHeight: "180px", overflowY: "auto" },
      resultRow: {
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px",
        padding: "5px 8px", borderRadius: "6px", fontSize: "12px",
        border: "1px solid rgba(127,127,127,0.18)",
      },
      addedGrid: { display: "flex", flexWrap: "wrap", gap: "6px" },
      addedChip: {
        display: "inline-flex", alignItems: "center", gap: "7px", fontSize: "12px",
        padding: "5px 8px", borderRadius: "6px",
        border: "1px solid rgba(127,127,127,0.28)",
      },
      addedGrip: { fontSize: "11px", opacity: 0.4, cursor: "grab", letterSpacing: "-2px" },
      addedName: { fontWeight: "600" },
      addedCode: { opacity: 0.6 },
      x: {
        border: "none", background: "transparent", color: "inherit", cursor: "pointer",
        fontSize: "14px", lineHeight: 1, padding: "0 2px", opacity: 0.7,
      },
      btn: {
        font: "inherit", fontSize: "12px", padding: "6px 12px", borderRadius: "6px",
        border: "1px solid rgba(127,127,127,0.35)", background: "transparent",
        color: "inherit", cursor: "pointer",
      },
      btnPrimary: { borderColor: "#4c8bf5", color: "#4c8bf5" },
      seg: { display: "flex", flexWrap: "wrap", gap: "8px" },
      notice: { fontSize: "12px", color: "#4c8bf5", minHeight: "16px" },
    };

    function flashMsg(setNotice, msg) {
      setNotice(msg);
      window.setTimeout(function () { setNotice(""); }, 2200);
    }

    // SearchBox: live search as you type -> Host /search -> dropdown of matches.
    // 280ms debounce avoids hammering the CN network search on every keystroke.
    function SearchBox(props) {
      var type = props.type;
      var placeholder = props.placeholder;
      var onFlash = props.onFlash;
      var qState = useState("");
      var q = qState[0], setQ = qState[1];
      var resState = useState([]);
      var results = resState[0], setResults = resState[1];
      var busyState = useState(false);
      var busy = busyState[0], setBusy = busyState[1];
      var openState = useState(false);
      var open = openState[0], setOpen = openState[1];

      var write = useSettings()[1];

      // live, debounced search on every query change
      useEffect(function () {
        var query = q.trim();
        if (!query) { setResults([]); setOpen(false); setBusy(false); return; }
        var alive = true;
        setBusy(true);
        var timer = setTimeout(function () {
          fetch("/dsh-stock-ticker/search?type=" + encodeURIComponent(type) + "&q=" + encodeURIComponent(query))
            .then(function (r) { return r.json(); })
            .then(function (data) {
              if (!alive) return;
              setBusy(false);
              if (data && data.ok) { setResults(data.items || []); setOpen(true); }
              else { setResults([]); onFlash((data && data.error) || "搜索失败"); }
            })
            .catch(function (e) {
              if (!alive) return;
              setBusy(false); setResults([]); onFlash(String((e && e.message) || e));
            });
        }, 280);
        return function () { alive = false; clearTimeout(timer); };
      }, [q, type]);

      function add(item) {
        var cur = readSettings();
        if (cur.symbols.some(function (s) { return s.code === item.code; })) {
          onFlash("已添加：" + item.name);
          return;
        }
        write({ symbols: cur.symbols.concat([{ code: item.code, name: item.name }]) });
        onFlash("已添加：" + item.name);
      }

      var showDropdown = open && q.trim() && (results.length || busy);
      return h("div", { style: Object.assign({}, S.block, { position: "relative" }) },
        h("div", { style: S.searchRow },
          h("input", {
            style: S.input, value: q, placeholder: placeholder,
            onChange: function (e) { setQ(e.target.value); },
            onFocus: function () { if (results.length) setOpen(true); },
            onKeyDown: function (e) { if (e.key === "Escape") setOpen(false); },
          }),
          busy ? h("span", { style: S.notice }, "…") : null
        ),
        showDropdown
          ? h("div", { style: S.dropdown }, results.length
              ? results.map(function (it) {
                  var added = readSettings().symbols.some(function (s) { return s.code === it.code; });
                  return h("div", { style: S.resultRow, key: it.code },
                    h("span", null,
                      h("span", { style: { fontWeight: "600" } }, it.name),
                      h("span", { style: { opacity: 0.6, marginLeft: "8px" } }, it.code)
                    ),
                    h("button", {
                      type: "button",
                      style: Object.assign({}, S.btn, added ? {} : S.btnPrimary),
                      onClick: function () { add(it); },
                    }, added ? "已添加" : "添加")
                  );
                })
              : (busy ? null : h("div", { style: S.hint }, "无匹配结果"))
            )
          : null
      );
    }

    function SettingsSection() {
      var settingsState = useSettings();
      var settings = settingsState[0];
      var write = settingsState[1];
      var noticeState = useState("");
      var notice = noticeState[0], setNotice = noticeState[1];

      function flash(msg) { flashMsg(setNotice, msg); }
      function remove(code) {
        var cur = readSettings();
        write({ symbols: cur.symbols.filter(function (s) { return s.code !== code; }) });
      }
      function addMetal(m) {
        var cur = readSettings();
        if (cur.symbols.some(function (s) { return s.code === m.code; })) { flash("已添加：" + m.name); return; }
        write({ symbols: cur.symbols.concat([{ code: m.code, name: m.name }]) });
        flash("已添加：" + m.name);
      }
      function restore() {
        write({ symbols: DEFAULT_SYMBOLS.map(function (x) { return Object.assign({}, x); }), colorMode: "red-up", visible: true });
        flash("已恢复默认");
      }
      var drag = makeDragController(write);

      return h("div", { style: S.root },
        h("div", { style: S.block },
          h("h3", { style: S.title }, "行情看板"),
          h("p", { style: S.hint }, "设置底部行情横条显示的标的、涨跌配色与开关。改动立即生效，并保存在本机浏览器中。")
        ),
        h("div", { style: S.block },
          h("h3", { style: S.title }, "显示"),
          h("label", { style: Object.assign({}, S.row, { cursor: "pointer" }) },
            h("span", null, "显示行情横条"),
            h("input", {
              type: "checkbox", checked: !!settings.visible,
              onChange: function (e) { write({ visible: !!e.target.checked }); },
            })
          )
        ),
        h("div", { style: S.block },
          h("h3", { style: S.title }, "涨跌配色"),
          h("div", { style: S.seg }, Object.keys(MODE_LABELS).map(function (mode) {
            var on = settings.colorMode === mode;
            return h("button", {
              key: mode, type: "button",
              style: Object.assign({}, S.btn, on ? S.btnPrimary : {}),
              onClick: function () { write({ colorMode: mode }); },
            }, MODE_LABELS[mode]);
          }))
        ),
        h("div", { style: S.block },
          h("h3", { style: S.title }, "A股 / 港股"),
          h("p", { style: S.hint }, "输入代码、名称或拼音，即时显示匹配候选，点击添加。例如 000001、腾讯、pingan。腾讯数据，免费无 Key。"),
          h(SearchBox, { type: "cn", placeholder: "代码 / 名称 / 拼音", onFlash: flash })
        ),
        h("div", { style: S.block },
          h("h3", { style: S.title }, "加密货币"),
          h("p", { style: S.hint }, "输入币种代码，即时显示匹配候选，点击添加 Binance USDT 交易对，例如 BTC、sol。"),
          h(SearchBox, { type: "crypto", placeholder: "币种代码，如 BTC / SOL", onFlash: flash })
        ),
        h("div", { style: S.block },
          h("h3", { style: S.title }, "贵金属现货"),
          h("div", { style: S.addedGrid }, METALS.map(function (m) {
            var added = settings.symbols.some(function (s) { return s.code === m.code; });
            return h("button", {
              key: m.code, type: "button",
              style: Object.assign({}, S.btn, added ? {} : S.btnPrimary),
              onClick: function () { addMetal(m); },
            }, (added ? "✓ " : "+ ") + m.name);
          }))
        ),
        h("div", { style: S.block },
          h("h3", { style: S.title }, "已添加标的（" + settings.symbols.length + "，拖动可排序）"),
          settings.symbols.length
            ? h("div", { style: S.addedGrid }, settings.symbols.map(function (s, i) {
                var chipStyle = Object.assign({}, S.addedChip, { cursor: "grab" });
                var o = drag.orderOf(s.code);
                if (o != null) chipStyle.order = o;
                return h("span", Object.assign({ style: chipStyle, key: s.code }, drag.props(s.code)),
                  h("span", { style: S.addedGrip }, "⋮⋮"),
                  h("span", { style: S.addedName }, s.name),
                  h("span", { style: S.addedCode }, s.code),
                  h("button", { type: "button", style: S.x, title: "移除", onClick: function () { remove(s.code); } }, "×")
                );
              }))
            : h("p", { style: S.hint }, "尚未添加标的，请用上方搜索栏添加。")
        ),
        h("div", { style: S.block },
          h("div", { style: S.row },
            h("button", { type: "button", style: S.btn, onClick: restore }, "恢复默认"),
            h("span", { style: S.notice }, notice)
          )
        )
      );
    }

    // ---- module apply ----
    var inject = ["slots"];
    function apply(ctx) {
      ctx.effect(function () {
        return injectStyle(CSS);
      }, "dsh-stock-ticker: styles");
      ctx.effect(function () {
        return ctx.slots.inject("shell.bottom", function () {
          return ctx.slots.register(
            { name: "shell.bottom", id: "dsh-stock-ticker" },
            function () { return h(TickerBar); }
          );
        });
      }, "dsh-stock-ticker: bottom bar");
      ctx.effect(function () {
        return ctx.slots.inject("settings.section", function () {
          return ctx.slots.register(
            { name: "settings.section", id: "dsh-stock-ticker", order: 96, label: "行情看板" },
            function () { return h(SettingsSection); }
          );
        });
      }, "dsh-stock-ticker: settings section");
    }

    exports.name = "dsh-stealth-ticker";
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  }
});
