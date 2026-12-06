# Changelog

## 0.5.7

- Fixed the 0.5.6 client startup failure by registering the browser bundle under the new package name and aligning the Host and Client exports. The loader entry ID, quote routes, and saved watchlist key stay the same.
- Added a client registration regression test and made the Desktop profile the default in the README examples.

## 0.5.6

- Both clients now keep the last valid quotes and mark every symbol stale when a quote request throws or the host reports a failed round. The refresh ring freezes in red and recovers on the next successful round.
- Renamed the package to `dsh-stealth-ticker` and updated the bundle's module reference. The loader entry ID, quote routes, and watchlist storage key stay the same.
- Declared the supported DSH version range and documented profile selection, the package rename, and how to run the source tests.

## 0.5.5 — Missing-value safety & stale-quote indication
- **P1: missing prices no longer render as zero.** `toNum` now rejects `null`, `undefined`, empty strings and whitespace before `Number()` (which used to coerce all of them to `0`). Legal zero (`"0"`, `0`, `-0`) is preserved, so a genuine flat quote still shows `0.00%`.
- **P1: partial source failures are now visible.** Host returns a shared quote contract `{ok, empty, items, missing}`; `missing` lists codes that requested a quote but got no valid price (source timeout, empty field, illegal number). The client keeps the last valid price for those codes but marks the whole row stale — dimmed, grey dotted-underline italic price/pct, and a tooltip explaining the quote is from the last successful fetch. Recovery clears the mark.
- The refresh ring has a third state: **partial success** (amber, still draining because data did land) distinct from healthy (draining) and full failure (red, frozen). The three states are mutually exclusive and the full-failure state still takes precedence.
- **P2: the two host forms now agree on empty/all-fail semantics.** The dynamic `getQuotes` RPC used to return `ok:true` unconditionally; it now returns the same contract as the bundle route. Malformed entries in a `symbols` array return HTTP 400 for the bundle route and `{ok:false,error}` for the dynamic RPC.
- Added `test/test-quote-contract.cjs`: the same fixtures run against the real extracted `toNum`/`fetchQuotes` of **both** host forms (empty/illegal/null prices, real zero, same bare code across markets, partial failure, all-fail, empty list, recovery) — 62 assertions. Extended `test-refresh-ring.cjs` with the partial state (27 assertions) and added `test/test-stale-item.cjs` (11 assertions). Total 116 assertions, all passing.
- README: documented the quote contract, the three ring states, missing/stale semantics, corrected the dev-check commands to copy-pasteable `node -e` form, and listed all four test files. `package.json` bumped to 0.5.5.

## 0.5.4 — Docs: full README rewrite
- `README.md` rewritten from scratch for the 0.5.x feature set. The old text still described the 0.3.0 design (hand-editing `CONFIG.symbols`, `shell` + `curl` fetching, "UI untouched"), which no longer matched the code at all.
- Documented: bottom-bar rendering rules, the refresh ring's two states and why only a success advances the animation key, search-based symbol picking with the three data sources, drag reordering via flex `order`, the three color modes, `localStorage` key `dsh-market-ticker:settings`, the two HTTP routes with their parameters, per-source batching, self-scheduling polling, the two module forms, project layout, known limitations and the dev check commands.
- Added a data-source field table (which slice of the Tencent/Sina/Binance payloads is read) so future edits don't have to re-probe the wire format.
- `package.json`: version bumped to 0.5.4, description expanded to name the search/drag/ring features and the no-API-key property.
- Moved the two logic tests into `test/` as `.cjs` (the package is `"type": "module"`, so `.js` there would be parsed as ESM and fail on `require`), and dropped the absolute `D:/...` paths so they run from a fresh clone. Deleted `test-move-by-code.js` — it covered the rejected live-reorder approach and no longer matched any shipped code.

## 0.5.3 — Refresh countdown ring
- Added a small ring right of the "行情" label that empties over the 5-second refresh cycle, so you can see how long until the next update.
- The ring is also a status indicator: it restarts from full on every **successful** fetch, and on a failure it turns **red and freezes at a full ring**, with a tooltip telling you the last successful update time — so a stalled feed is visible at a glance instead of silently showing stale prices.
- Failures deliberately do **not** restart the ring: only a success advances the animation key, so the ring staying still is itself the "data is not updating" signal.
- Polling switched from a fixed `setInterval` to self-scheduling `setTimeout`: the next request now starts 5s after the previous one *finishes*, so slow responses no longer stack up requests.
- The ring spans `REFRESH_MS` **plus the previous request's duration**, so it empties exactly when the next poll's data is due instead of sitting empty (looking stalled) through the request window. The tooltip reports the actual span, e.g. "距离下次刷新（约 5.8 秒）".
- The cycle duration is driven by a `REFRESH_MS` constant used by both the timer and the ring animation, so they cannot drift apart.
- Applies to both client forms (`lib/client.js` bundle, `client.js` dynamic plugin).

## 0.5.2 — Drag others out of the way while dragging
- Dragging a symbol now **pushes the others aside live**: as you move over another row, the list shifts immediately instead of only reordering when you let go.
- Implemented with the flexbox `order` property rather than re-ordering the DOM: the rendered array stays stable during the drag (moving a dragged node in the DOM makes Chromium abort the drag), and the new order is committed once, on drop.
- Sweeping across several rows keeps following the pointer; dropping over the original slot writes nothing.
- Symbols added while a drag is in flight are preserved when the new order is committed.
- Applies to both the bottom bar and the "已添加标的" chips, in both client forms.

## 0.5.1 — Live search, drag reorder & no-more-flicker
- Search boxes now search **as you type** (280ms debounce) and show a live dropdown of the best matches; click a result to add it. No "搜索" button needed.
- Added symbols can be **drag-reordered** both in the "已添加标的" list on the settings page and directly in the bottom bar. Both reorder the same `symbols` array, so the two stay in sync.
- Fixed "个别标的有时会消失": the bar now renders strictly from `settings.symbols` (the user's list and order), using the fetched quotes only as a per-code price lookup. Failed/partial fetches keep the last known price instead of dropping the symbol. Instrument membership and order no longer depend on network results.
- Fixed 0.5.0 search bug where `SearchBox` was called as a component but written with positional params, so `type`/`onFlash` were undefined.
- Applies to both client forms (`lib/client.js` bundle, `client.js` dynamic plugin).

## 0.5.0 — Search-based symbol picking
- Replaced the fixed checkbox grid with search boxes in **Settings > 行情看板**: type a code, Chinese name or pinyin to find and add A-share/HK instruments (Tencent smartbox), and a coin code to find Binance USDT pairs. Spot gold/silver stay as one-click quick-add buttons. Added symbols are removable from an "已添加标的" list; "恢复默认" resets everything.
- Symbols are now stored as `{code,name}` pairs in localStorage (migrated automatically from the old `codes` array), so search-discovered instruments outside the old catalog display correct names.
- The host now fetches **only** the symbols currently in the bar (sent with each quotes request); unselected instruments are not requested at all — 3 source-batched requests per refresh regardless of catalog size.
- Host infers the data source from the code prefix when the client omits it (`sh`/`sz`/`hk` -> Tencent, `hf_` -> Sina, otherwise Binance), so search results feed straight into quotes.
- Added `/dsh-stock-ticker/search` route (bundle) and `search` RPC (dynamic plugin). Both client forms (`lib/client.js`, `client.js`) and both host forms (`lib/index.js`, `host.js`) updated in sync.

## 0.4.1 — Fix missing A-share/HK symbols in bar
- Fixed the settings page showing A-share and HK instruments as checked while the bar omitted them. The host returned Tencent quotes keyed by the bare exchange code (`000001`, `HSI`), but settings store prefixed codes (`sh000001`, `hkHSI`), so the bar's code filter dropped them. Host items now carry the configured full code; symbol ordering also matches the catalog again. Applies to both `lib/index.js` (bundle) and `host.js` (dynamic plugin).

## 0.4.0 — In-app settings page
- Added a dedicated **Settings > 行情看板** page (via the `settings.section` slot, same mechanism as dsh-stealth-reader): pick symbols, choose the up/down color scheme, toggle the bar, and restore defaults. Changes are saved to `localStorage` key `dsh-market-ticker:settings` and apply instantly to the bar.
- Up/down color modes: 红涨绿跌 (A-share convention, default), 绿涨红跌 (international), and 灰色伪装色 (neutral gray, no up/down differentiation).
- Candidate pool expanded to 21 verified instruments: 8 A-share indices, 3 HK indices, 8 crypto pairs, and 2 spot metals (London gold/silver). The client filters the shared feed by the selected codes.
- `host.js` (dynamic-plugin form) mirrors the enlarged pool; both client forms share the same settings module.

## 0.3.1 — Loadout fixes (data + UI)
- Host data now fetched via the runtime global `fetch` instead of the unsupported `shell.run()`; the `/dsh-stock-ticker/quotes` route returns live quotes again (7 instruments).
- `host.js` (dynamic-plugin form) synced to the same fetch-based data layer.
- Moved the bar from the floating `shell.overlay` layer into the native `shell.bottom` content row and dropped `position:fixed`/`z-index:99999`. It no longer covers the composer's tokens/cache-hit pills (`conversation.composer.dock`), the sidebar avatars/settings, or any other panel; it now simply occupies its own row above the bottom edge.
- Bar height reduced 42px -> 32px.

## 0.3.0 — Independent project, multi-source configurable build
- Forked off from FeiZhuNiU-INFJA/dsh-stock-ticker UI, rewritten as an independent project.
- `CONFIG.symbols` in `lib/index.js`: instruments are now configurable (any number, `enabled` toggle).
- Three data sources: Tencent (A-shares / HK), Binance (`data-api.binance.vision`, crypto), Sina (`hf_XAU` spot gold).
- Sources fetched concurrently via `Promise.allSettled`; a single failing source no longer blanks the bar.
- Added bundle metadata: `locale/en.json`, `locale/zh.json`, `icon.svg`.
- UI (`lib/client.js`, `client.js`) unchanged from upstream.

## 0.2.0 — Upstream
- Fixed bottom ticker bar with four hardcoded A/HK indices via Tencent `qt.gtimg.cn`.
