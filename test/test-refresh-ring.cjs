// Extracts RefreshRing + hhmmss from lib/client.js and checks the three states:
// healthy / failed-with-previous-success / failed-never-succeeded.
const fs = require("fs");
const src = fs.readFileSync(require("path").join(__dirname, "..", "lib", "client.js"), "utf8");

function cut(startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  const b = src.indexOf(endMarker, a);
  if (a < 0 || b < 0) throw new Error("marker not found: " + startMarker);
  return src.slice(a, b);
}

const code =
  cut("function hhmmss(ts) {", "// Countdown ring") +
  cut("function RefreshRing(okCycle", "function TickerBar()") +
  "\nreturn { RefreshRing: RefreshRing, hhmmss: hhmmss };";

const h = (type, props, ...kids) => {
  const r = { type, props: props || {} };
  const flat = kids.flat().filter((k) => k !== null && k !== undefined && k !== false);
  if (flat.length) r.children = flat;
  return r;
};
const useRef = (v) => ({ current: v });
const useState = (v) => [v, () => {}];
const useEffect = () => {};
const REFRESH_MS = 5000;

const mod = new Function("h", "useRef", "useState", "useEffect", "REFRESH_MS", code)(
  h, useRef, useState, useEffect, REFRESH_MS
);
const { RefreshRing } = mod;

let pass = 0, fail = 0;
function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + "\n       got " + JSON.stringify(actual) + "\n       exp " + JSON.stringify(expected)); }
}

function fgOf(node) {
  return node.children.find((c) => c.props.className === "shq-ring-fg");
}
function titleOf(node) {
  const t = node.children.find((c) => c.type === "title");
  return t ? t.children[0] : null;
}

console.log("RefreshRing");
{
  const n = RefreshRing(3, false, 0);
  eq("healthy: no bad class", n.props.className, "shq-ring");
  eq("healthy: keyed by okCycle", n.props.key, "ring-3");
  eq("healthy: no red color", n.props.style, null);
  eq("healthy: animation runs", fgOf(n).props.style.animationName, null);
  eq("healthy: no frozen offset", fgOf(n).props.style.strokeDashoffset, null);
  eq("healthy: title", titleOf(n), "距离下次刷新（约 5.0 秒）");
}
{
  // ring span = REFRESH_MS + last request duration, so it empties exactly when
  // the next poll's data is due (the next poll starts 5s *after* completion).
  const n = RefreshRing(3, false, 0, 800);
  eq("duration: span includes request time", fgOf(n).props.style.animationDuration, "5800ms");
  eq("duration: title shows the span", titleOf(n), "距离下次刷新（约 5.8 秒）");
}
{
  const n = RefreshRing(3, false, 0, 0);
  eq("duration: no history falls back to REFRESH_MS", fgOf(n).props.style.animationDuration, "5000ms");
}
{
  const n = RefreshRing(3, false, 0, -1);
  eq("duration: negative is ignored", fgOf(n).props.style.animationDuration, "5000ms");
}
{
  const n = RefreshRing(3, true, 0, 800);
  eq("duration: failed state still frozen", fgOf(n).props.style.animationName, "none");
  eq("duration: failed keeps full-ring offset", fgOf(n).props.style.strokeDashoffset, 0);
}
{
  const ts = new Date(2026, 10, 19, 16, 5, 7).getTime();
  const n = RefreshRing(3, true, ts);
  eq("failed: bad class", n.props.className, "shq-ring shq-ring-bad");
  eq("failed: red", n.props.style.color, "#ff3b30");
  eq("failed: animation frozen", fgOf(n).props.style.animationName, "none");
  eq("failed: frozen at full ring", fgOf(n).props.style.strokeDashoffset, 0);
  eq("failed: title has last success", titleOf(n), "刷新失败，行情未更新（上次成功 16:05:07）");
}
{
  const n = RefreshRing(0, true, 0);
  eq("failed-before-any-success: title", titleOf(n), "刷新失败，行情未更新（尚未成功获取过）");
}
{
  // a failure must not restart the animation: same okCycle => same key
  const a = RefreshRing(5, false, 0);
  const b = RefreshRing(5, true, 0);
  eq("failure keeps the same key (no restart)", [a.props.key, b.props.key], ["ring-5", "ring-5"]);
}
{
  const c = RefreshRing(6, false, 0);
  eq("success advances the key", c.props.key, "ring-6");
}
{
  // partial success: amber ring, keeps draining (data did refresh), tooltip says
  // some feeds are stale. Distinct from the frozen red full-failure state.
  const n = RefreshRing(6, false, 0, 800, true);
  eq("partial: amber class", n.props.className, "shq-ring shq-ring-partial");
  eq("partial: amber color", n.props.style.color, "#f0a92e");
  eq("partial: animation still runs", fgOf(n).props.style.animationName, null);
  eq("partial: not frozen", fgOf(n).props.style.strokeDashoffset, null);
  eq("partial: title", titleOf(n), "部分数据源未更新，部分行情为上次有效值（约 5.8 秒后重试）");
}
{
  // full failure wins over partial (failed takes precedence)
  const n = RefreshRing(6, true, 0, 800, true);
  eq("failed beats partial: red class", n.props.className, "shq-ring shq-ring-bad");
  eq("failed beats partial: frozen", fgOf(n).props.style.animationName, "none");
}

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
