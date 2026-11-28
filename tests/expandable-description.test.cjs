const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function harness(initialText = "A long description https://example.com") {
  const cells = [], pending = [], resizeListeners = new Set(), observers = [];
  let cursor = 0, text = initialText;
  const element = { scrollHeight: 160 };
  const jsx = (type, props) => ({ type, props });
  const mocks = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "./LinkedText": { default: "linked-text" },
    react: {
      useState(initial) { const i = cursor++; if (!(i in cells)) cells[i] = initial;
        return [cells[i], (value) => { cells[i] = typeof value === "function" ? value(cells[i]) : value; }]; },
      useRef() { const i = cursor++; return cells[i] ||= { current: element }; },
      useId() { return `description-${cursor++}`; },
      useEffect(effect, deps) { const i = cursor++;
        if (!cells[i] || deps.some((dep, index) => dep !== cells[i].deps[index])) {
          const previous = cells[i]; cells[i] = { deps };
          pending.push(() => { previous?.cleanup?.(); cells[i].cleanup = effect(); });
        }
      },
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync("components/others/ExpandableDescription.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, {
    module, exports: module.exports, require: (name) => mocks[name],
    window: {
      getComputedStyle: () => ({ lineHeight: "20px" }),
      addEventListener: (_, listener) => resizeListeners.add(listener),
      removeEventListener: (_, listener) => resizeListeners.delete(listener),
    },
    document: {},
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; observers.push(this); }
      observe(node) { assert.equal(node, element); }
      disconnect() { this.disconnected = true; }
    },
  });
  const Component = module.exports.default;
  function render() { cursor = 0; const tree = Component({ text }); pending.splice(0).forEach((effect) => effect()); return tree; }
  function descendants(node) {
    if (!node || typeof node !== "object") return [];
    if (Array.isArray(node)) return node.flatMap(descendants);
    return [node, ...descendants(node.props?.children)];
  }
  return {
    render, element, observers, resizeListeners,
    find: (type) => descendants(render()).find((node) => node.type === type),
    text(value) { text = value; },
    resize(height) { element.scrollHeight = height; observers.at(-1).callback(); },
    unmount() { cells.forEach((cell) => cell?.cleanup?.()); },
  };
}

test("long descriptions expand and collapse locally without truncating text or losing links", () => {
  const text = "Read the full description at https://example.com";
  const h = harness(text);
  h.render();
  assert.equal(h.find("button").props.children, "Show more");
  assert.equal(h.find("button").props.type, "button");
  assert.equal(h.find("button").props["aria-controls"], h.find("p").props.id);
  assert.match(h.find("p").props.className, /line-clamp-3/);
  h.find("button").props.onClick();
  assert.equal(h.find("button").props.children, "Show less");
  assert.equal(h.find("button").props["aria-expanded"], true);
  assert.equal(h.find("p").props.className.includes("line-clamp-3"), false);
  assert.equal(h.find("linked-text").props.text, text);
  h.find("button").props.onClick();
  assert.equal(h.find("button").props["aria-expanded"], false);
  assert.match(h.find("p").props.className, /line-clamp-3/);
});

test("short descriptions have no toggle and overflow is recalculated on resize", () => {
  const h = harness("Short description");
  h.element.scrollHeight = 40; h.render();
  assert.equal(h.find("button"), undefined);
  h.resize(100);
  assert.equal(h.find("button").props.children, "Show more");
  h.resize(40);
  assert.equal(h.find("button"), undefined);
});

test("changing a post description resets expansion, and observers are released", () => {
  const h = harness(); h.render(); h.find("button").props.onClick(); h.render();
  h.text("Updated description"); h.render();
  assert.match(h.find("p").props.className, /line-clamp-3/);
  h.unmount();
  assert.equal(h.resizeListeners.size, 0);
  assert.ok(h.observers.every((observer) => observer.disconnected));
});

test("empty descriptions render no empty paragraph or toggle", () => {
  const h = harness("");
  assert.equal(h.render(), null);
});
