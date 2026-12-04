// Verifies makeDragController drag-reorder semantics by extracting the real
// function source from lib/client.js and running it against a minimal
// re-render simulation (refs persist, state values persist, setters rerender).
const fs = require("fs");

const src = fs.readFileSync(
  require("path").join(__dirname, "..", "lib", "client.js"),
  "utf8"
);
const start = src.indexOf("function makeDragController(write)");
const end = src.indexOf("function TickerBar()", start);
if (start < 0 || end < 0) throw new Error("cannot locate makeDragController");
const fnSrc = src.slice(start, end);

let store = { symbols: [] };
const readSettings = () => JSON.parse(JSON.stringify(store));
const write = (patch) => { store = Object.assign({}, store, patch); };

// hooks are resolved through this indirection so one controller instance can be
// "re-rendered" the way React would.
let hookCtx = null;
const useRef = (init) => hookCtx.ref(init);
const useState = (init) => hookCtx.state(init);

const makeDragController = new Function(
  "readSettings", "write", "useRef", "useState",
  fnSrc + "\nreturn makeDragController;"
)(readSettings, write, useRef, useState);

let refSlots, stateSlots, ctl;

function renderOnce() {
  let ri = 0, si = 0;
  hookCtx = {
    ref(init) {
      if (!refSlots[ri]) refSlots[ri] = { current: init };
      return refSlots[ri++];
    },
    state(init) {
      if (!stateSlots[si]) {
        const slot = { v: init };
        slot.set = (next) => {
          slot.v = typeof next === "function" ? next(slot.v) : next;
          ctl = renderOnce(); // React re-renders on setState
        };
        stateSlots[si] = slot;
      }
      return [stateSlots[si++].v, stateSlots[si - 1].set];
    },
  };
  return makeDragController(write);
}

function setup(codes) {
  store = { symbols: codes.map((c) => ({ code: c, name: c })) };
  refSlots = [];
  stateSlots = [];
  ctl = renderOnce();
  return {
    props: (code) => ctl.props(code),
    orderOf: (code) => ctl.orderOf(code),
    preview: () => (stateSlots[0] ? stateSlots[0].v : null),
  };
}

const ev = () => ({ preventDefault() {}, currentTarget: null, dataTransfer: null });
const codes = () => store.symbols.map((s) => s.code);

let pass = 0, fail = 0;
function check(label, got, want) {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; console.log("PASS " + label); }
  else { fail++; console.log("FAIL " + label + "\n  got  " + JSON.stringify(got) + "\n  want " + JSON.stringify(want)); }
}

// 1. dragging A over C: preview reorders live, settings untouched until drop
{
  const d = setup(["A", "B", "C", "D"]);
  d.props("A").onDragStart(ev());
  d.props("C").onDragOver(ev());
  check("mid-drag preview", d.preview(), ["B", "C", "A", "D"]);
  check("mid-drag settings untouched", codes(), ["A", "B", "C", "D"]);
  check("orderOf A = 2", d.orderOf("A"), 2);
  check("orderOf B = 0", d.orderOf("B"), 0);
  d.props("A").onDragEnd(ev());
  check("drop commits preview", codes(), ["B", "C", "A", "D"]);
  check("preview cleared", d.preview(), null);
  check("orderOf null after end", d.orderOf("A"), null);
}

// 2. backwards drag: D over B
{
  const d = setup(["A", "B", "C", "D"]);
  d.props("D").onDragStart(ev());
  d.props("B").onDragOver(ev());
  check("D over B preview", d.preview(), ["A", "D", "B", "C"]);
  d.props("D").onDrop(ev());
  check("D over B commit", codes(), ["A", "D", "B", "C"]);
}

// 3. sweeping across several targets follows the pointer
{
  const d = setup(["A", "B", "C", "D"]);
  d.props("A").onDragStart(ev());
  d.props("C").onDragOver(ev());
  d.props("D").onDragOver(ev());
  check("sweep preview", d.preview(), ["B", "C", "D", "A"]);
  d.props("A").onDragEnd(ev());
  check("sweep commit", codes(), ["B", "C", "D", "A"]);
}

// 4. dragging over itself is a no-op
{
  const d = setup(["A", "B", "C"]);
  d.props("A").onDragStart(ev());
  d.props("A").onDragOver(ev());
  d.props("A").onDragEnd(ev());
  check("self-over no-op", codes(), ["A", "B", "C"]);
}

// 5. unknown target ignored
{
  const d = setup(["A", "B"]);
  d.props("A").onDragStart(ev());
  d.props("ZZ").onDragOver(ev());
  check("unknown ignored preview", d.preview(), ["A", "B"]);
  d.props("A").onDragEnd(ev());
  check("unknown ignored commit", codes(), ["A", "B"]);
}

// 6. symbol added mid-drag survives the commit
{
  const d = setup(["A", "B"]);
  d.props("B").onDragStart(ev());
  d.props("A").onDragOver(ev());
  store.symbols = store.symbols.concat([{ code: "N", name: "N" }]);
  d.props("B").onDragEnd(ev());
  check("mid-drag add preserved", codes(), ["B", "A", "N"]);
}

// 7. single item stays put
{
  const d = setup(["A"]);
  d.props("A").onDragStart(ev());
  d.props("A").onDragOver(ev());
  d.props("A").onDragEnd(ev());
  check("single item stable", codes(), ["A"]);
}

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
