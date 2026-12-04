// Extracts Item from lib/client.js and checks the stale-quote rendering:
// an unchanged quote keeps its price but is visibly marked (grey + dotted
// underline + tooltip), and a missing price never renders as "0.00".
const fs = require("fs");
const src = fs.readFileSync(require("path").join(__dirname, "..", "lib", "client.js"), "utf8");
const a = src.indexOf("function Item(entry, quote, mode, dragProps, order, stale)");
const b = src.indexOf("// Drag-to-reorder", a);
if (a < 0 || b < 0) throw new Error("cannot locate Item");
const code = src.slice(a, b) + "\nreturn { Item: Item };";

const h = (type, props, ...kids) => {
  const r = { type, props: props || {} };
  const flat = kids.flat().filter((k) => k !== null && k !== undefined && k !== false);
  if (flat.length) r.children = flat;
  return r;
};
const mod = new Function("h", "GRAY", "colorFor", "fmt", "sign",
  code + "\nreturn { Item };")(h, "#8f96a3", (pct, mode) => mode === "gray" ? "#8f96a3" : "#ff3b30",
    (n) => (n == null || !Number.isFinite(Number(n))) ? "--" : Number(n).toFixed(2),
    (n) => n > 0 ? "+" : "");
const { Item } = mod;

let pass = 0, fail = 0;
function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + "\n       got " + JSON.stringify(actual) + "\n       exp " + JSON.stringify(expected)); }
}
function span(node, cls) {
  return node.children.find((c) => c.props.className === cls);
}

const entry = { code: "sh000001", name: "上证指数" };
const drag = { draggable: true };
{
  const n = Item(entry, { price: 3577.62, changePct: -0.28 }, "red-up", drag, null, false);
  eq("fresh: no stale class", n.props.className, "shq-item");
  eq("fresh: no stale tooltip", n.props.title == null, true);
  eq("fresh: price shown", span(n, "shq-price").children[0], "3577.62");
  eq("fresh: red-up negative -> green", span(n, "shq-price").props.style.color, "#ff3b30"); // colorFor stub
}
{
  const n = Item(entry, { price: 3577.62, changePct: -0.28 }, "red-up", drag, null, true);
  eq("stale: has stale class", n.props.className, "shq-item shq-stale");
  eq("stale: tooltip explains", n.props.title, "行情未更新（数据源暂时不可用，显示的是上一次有效报价）");
  eq("stale: keeps last price", span(n, "shq-price").children[0], "3577.62");
  eq("stale: forced grey, not up/down color", span(n, "shq-price").props.style.color, "#8f96a3");
}
{
  const n = Item(entry, null, "red-up", drag, null, true);
  eq("no quote: price is -- not 0.00", span(n, "shq-price").children[0], "--");
  eq("no quote: pct is --", span(n, "shq-pct").children[0], "--");
}
{
  const n = Item(entry, { price: null, changePct: null }, "red-up", drag, null, false);
  eq("null price: -- not 0.00", span(n, "shq-price").children[0], "--");
}

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
