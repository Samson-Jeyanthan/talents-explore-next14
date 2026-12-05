const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function load(file, mocks, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, {
    module, exports: module.exports, URLSearchParams, AbortController,
    require: (name) => mocks[name] || {},
    console: { error() {} }, process: { env: { NEXT_PUBLIC_BACKEND_URL: "https://backend.test/api" } },
    ...globals,
  });
  return module.exports;
}
const flush = () => new Promise(setImmediate);
function navHarness(fetch) {
  const cells = [], events = new Map(), intervals = new Map(), calls = [];
  let cursor = 0, jobs = [], pathname = "/home", unmounted = false, lateWrites = 0;
  const props = { accountId: "viewer", unreadCount: 3 };
  const react = {
    useState(initial) {
      const i = cursor++;
      cells[i] ||= { value: initial };
      return [cells[i].value, (value) => { if (unmounted) lateWrites++; else cells[i].value = value; }];
    },
    useEffect(setup, deps) {
      const i = cursor++;
      if (!cells[i] || deps.some((v, n) => v !== cells[i].deps[n])) {
        const previous = cells[i];
        cells[i] = { deps };
        jobs.push(() => { previous?.cleanup?.(); cells[i].cleanup = setup(); });
      }
    },
  };
  const listen = (prefix) => ({
    addEventListener: (name, fn) => events.set(prefix + name, fn),
    removeEventListener: (name, fn) => { if (events.get(prefix + name) === fn) events.delete(prefix + name); },
  });
  const document = { ...listen("doc:"), visibilityState: "visible" };
  const Component = load("components/widgets/ChatNavButton.tsx", {
    react,
    "next/link": "link",
    "next/navigation": { usePathname: () => pathname },
    "@/public/assets/svgs": { MessageIcon: "icon" },
    "react/jsx-runtime": { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
  }, {
    document,
    window: {
      ...listen("window:"),
      setInterval: (fn, delay) => { intervals.set(fn, delay); return fn; },
      clearInterval: (id) => intervals.delete(id),
    },
    fetch: (url, options) => { calls.push({ url, options }); return fetch(url, options); },
  }).default;
  const render = () => { cursor = 0; const tree = Component(props); const pending = jobs; jobs = []; pending.forEach((fn) => fn()); return tree; };
  return {
    props, calls, document, events, intervals, render,
    path: (value) => { pathname = value; },
    poll: () => [...intervals.keys()][0](),
    unmount: () => { unmounted = true; cells.forEach((c) => c?.cleanup?.()); },
    lateWrites: () => lateWrites,
  };
}
const response = (oneToOne, viewerId = "viewer", status = 200) => ({
  ok: status === 200, status,
  json: async () => ({ viewerId, counts: status === 200 ? { oneToOne } : null }),
});

test("reading a chat clears the header badge, which stays cleared on returning home", async () => {
  let unread = 3;
  const h = navHarness(async () => response(unread));
  assert.equal(h.render().props["aria-label"], "Messages, 3 unread");
  await flush();
  h.path("/chat/room"); h.render(); await flush();
  assert.equal([...h.intervals.values()][0], 3000);
  unread = 0;
  await h.poll();
  assert.equal(h.render().props["aria-label"], "Messages");
  h.path("/home"); h.render(); await flush();
  assert.equal(h.render().props["aria-label"], "Messages");
  assert.equal([...h.intervals.values()][0], 15000);
  assert.ok(h.calls.every((c) => c.url.includes("viewerId=viewer") && c.options.cache === "no-store"));
  h.unmount();
});

test("late requests from an old route cannot restore an already cleared badge", async () => {
  let resolve;
  const h = navHarness(() => h.calls.length === 1 ? new Promise((done) => { resolve = done; }) : Promise.resolve(response(0)));
  h.render();
  h.path("/chat/room"); h.render(); await flush();
  assert.equal(h.calls[0].options.signal.aborted, true);
  resolve(response(3)); await flush();
  assert.equal(h.render().props["aria-label"], "Messages");
  h.unmount();
  assert.equal(h.events.size, 0);
  assert.equal(h.intervals.size, 0);
});

test("failures keep confirmed counts, focus refreshes them, and other accounts are ignored", async () => {
  let result = () => response(3);
  const h = navHarness(async () => result());
  h.render(); await flush();
  result = () => { throw Error("offline"); };
  await h.poll();
  assert.equal(h.render().props["aria-label"], "Messages, 3 unread");
  result = () => response(0);
  await h.events.get("window:focus")();
  assert.equal(h.render().props["aria-label"], "Messages");
  result = () => response(50, "another-account");
  await h.poll();
  assert.equal(h.render().props["aria-label"], "Messages");
  h.document.visibilityState = "hidden";
  const before = h.calls.length;
  await h.poll();
  assert.equal(h.calls.length, before);
  h.unmount();
});

test("unmount cancels pending badge refreshes without state writes", async () => {
  let resolve;
  const h = navHarness(() => new Promise((done) => { resolve = done; }));
  h.render(); h.unmount(); resolve(response(0)); await flush();
  assert.equal(h.lateWrites(), 0);
});

test("unread snapshots verify the viewer and distinguish outages from zero unread", async () => {
  const calls = [];
  let failed = false;
  const actions = load("actions/chat.action.tsx", {
    "@/lib/session": { getAuthHeaders: async () => ({ Authorization: "Bearer qa" }) },
    "./auth.action": { getUserPersonalInfoAction: async () => ({ status: "7400", response: { _id: "viewer", isTalent: false } }) },
    "next/dist/client/components/redirect": { isRedirectError: () => false },
    axios: { get: async (url, options) => {
      calls.push({ url, options });
      if (failed) throw Error("offline");
      return { data: { status: "7400", response: { oneToOne: 0, group: 7, request: 0 } } };
    } },
  });
  const mismatch = await actions.getChatUnreadSnapshotAction("another-account");
  assert.equal(mismatch.counts, null);
  assert.equal(calls.length, 0);
  const read = await actions.getChatUnreadSnapshotAction("viewer");
  assert.equal(read.viewerId, "viewer");
  assert.equal(read.counts.oneToOne, 0);
  assert.equal(read.counts.group, 0);
  assert.equal(calls[0].options.timeout, 15000);
  failed = true;
  assert.equal((await actions.getChatUnreadSnapshotAction("viewer")).counts, null);
});

test("unread endpoint returns fresh private counts and rejects mismatched viewers", async () => {
  for (const [snapshot, status] of [
    [{ viewerId: "viewer", counts: { oneToOne: 0 } }, 200],
    [{ viewerId: "other", counts: null }, 409],
    [{ viewerId: null, counts: null }, 401],
    [{ viewerId: "viewer", counts: null }, 503],
  ]) {
    const route = load("app/api/chat/unread/route.ts", {
      "@/actions/chat.action": { getChatUnreadSnapshotAction: async (id) => { assert.equal(id, "viewer"); return snapshot; } },
      "next/server": { NextResponse: { json: (body, options) => ({ body, ...options }) } },
    });
    const result = await route.GET({ nextUrl: new URL("https://app.test/api/chat/unread?viewerId=viewer") });
    assert.equal(result.status, status);
    assert.equal(result.headers["Cache-Control"], "private, no-store, max-age=0");
    assert.equal(result.headers.Vary, "Cookie");
  }
});
