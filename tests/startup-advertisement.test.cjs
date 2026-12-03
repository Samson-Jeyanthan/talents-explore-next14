const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), ts = require("typescript");
function load(file, mocks = {}, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2020 } }).outputText, {
    module, exports: module.exports, URL, Error, AbortSignal,
    require(name) {
      if (name in mocks) return mocks[name];
      if (name.startsWith("@/") || name.startsWith(".")) {
        const base = name.startsWith("@/") ? name.slice(2) : path.join(path.dirname(file), name);
        const target = [base, base + ".ts", base + ".tsx"].find(file => fs.existsSync(file) && fs.statSync(file).isFile());
        if (target) return load(target, mocks, globals);
      }
      return require(name);
    }, ...globals,
  });
  return module.exports;
}
const { normalizeActiveAdvertisement: normalize } = load("lib/utils/startup-advertisement.ts");
const viewer = "6aff08a32e63b493d0e6e337";
const ad = { id: "ad-one", mediaUrl: "https://example.test/banner.png", isVideo: false, title: "Sponsor title", description: "Visit https://example.test for details." };
const raw = { _id: "ad-one", posterImage: ad.mediaUrl, title: ad.title, description: ad.description };
const plain = value => JSON.parse(JSON.stringify(value));
test("normalizes mobile response shapes and selects the first active advertisement", () => {
  for (const response of [raw, [raw, { posterImage: "https://example.test/second.png" }], { data: raw }, { data: [raw] }])
    assert.deepEqual(plain(normalize({ response })), ad);
  for (const response of [null, [], {}, [{ title: "No media" }, raw]]) assert.equal(normalize({ response }), null);
});
test("resolves every mobile media alias and storage keys against the same bucket", () => {
  for (const fields of [
    { posterImage: "folder/ad.png" }, { poster: { url: "folder/ad.png" } }, { poster: { thumbnailUrl: "folder/ad.png" } },
    { posterUrl: "folder/ad.png" }, { image: "folder/ad.png" }, { bannerImage: "folder/ad.png" },
    { thumbnail: "folder/ad.png" }, { media: { url: "folder/ad.png" } }, { media: { thumbnailUrl: "folder/ad.png" } },
    { posterImageKey: "folder/ad.png" }, { poster: { urlKey: "folder/ad.png" } }, { poster: { thumbnailUrlKey: "folder/ad.png" } },
    { imageKey: "folder/ad.png" }, { bannerImageKey: "folder/ad.png" }, { thumbnailKey: "folder/ad.png" },
  ]) assert.equal(normalize({ response: fields }).mediaUrl, "https://te-files-media.s3.eu-west-2.amazonaws.com/folder/ad.png");
  for (const posterImage of ["javascript:alert(1)", "data:image/svg+xml,bad", "file:///private/image.png", "https://user:secret@example.test/image.png"])
    assert.equal(normalize({ response: { posterImage } }), null);
});
test("recognizes mobile video extensions with signed URL queries and fragments", () => {
  for (const extension of ["MP4", "mov", "m4v", "webm", "mkv", "avi"])
    assert.equal(normalize({ response: { posterImage: `https://example.test/ad.${extension}?v=2#video` } }).isVideo, true);
  assert.equal(normalize({ response: { posterImage: "https://example.test/ad.png?file=ad.mp4" } }).isVideo, false);
});
function api(options = {}) {
  const calls = []; let auth = 0;
  const actions = load("actions/advertisement.action.ts", {
    "@/lib/session": { getAuthHeaders: async () => { auth++; if (options.authError) throw options.authError; return { Authorization: "Bearer private-test-token" }; } },
    "jwt-decode": { jwtDecode: () => ({ sub: options.subject || viewer }) },
    "next/dist/client/components/redirect": { isRedirectError: error => error === options.authError },
  }, { process: { env: { NEXT_PUBLIC_BACKEND_URL: "https://backend.test" } }, fetch: async (url, init) => {
    calls.push({ url, init }); if (options.error) throw options.error;
    return { ok: options.ok !== false, json: async () => options.result || { status: "7400", response: raw } };
  } });
  return { action: actions.getActiveAdvertisementAction, calls, auth: () => auth };
}
test("fetches the existing active-ad API with fresh auth and no caching or writes", async () => {
  const h = api(); assert.deepEqual(plain(await h.action(viewer)), ad);
  assert.equal(h.auth(), 1); assert.equal(h.calls[0].url, "https://backend.test/advertisement/active");
  assert.equal(h.calls[0].init.cache, "no-store"); assert.equal(h.calls[0].init.body, undefined);
  assert.equal(h.calls[0].init.headers.Authorization, "Bearer private-test-token");
});
test("rejects stale account identities before fetching and keeps advertising failures non-blocking", async () => {
  const invalid = api(); assert.equal(await invalid.action("bad"), null); assert.equal(invalid.auth(), 0);
  const stale = api({ subject: "6aff08a32e63b493d0e6e338" }); assert.equal(await stale.action(viewer), null); assert.equal(stale.calls.length, 0);
  for (const options of [{ ok: false }, { error: Error("Offline") }, { result: { status: "7401", response: raw } }, { result: { status: "7400", response: [] } }])
    assert.equal(await api(options).action(viewer), null);
  const redirect = Error("Session refresh"); await assert.rejects(api({ authError: redirect }).action(viewer), error => error === redirect);
});
function hooks() {
  const cells = []; let cursor = 0, pending = [], mounted = true, late = 0;
  const changed = (a, b) => !a || !b || a.length !== b.length || a.some((item, index) => item !== b[index]);
  const react = {
    useState(initial) { const i = cursor++; if (!(i in cells)) cells[i] = typeof initial === "function" ? initial() : initial; return [cells[i], next => { if (!mounted) { late++; return; } cells[i] = typeof next === "function" ? next(cells[i]) : next; }]; },
    useRef(initial) { const i = cursor++; return cells[i] ||= { current: initial }; },
    useEffect(callback, deps) { const i = cursor++; if (changed(cells[i]?.deps, deps)) { const previous = cells[i]; cells[i] = { deps, callback }; pending.push(() => { previous?.cleanup?.(); cells[i].cleanup = callback(); }); } },
  };
  return { react, render: fn => { cursor = 0; return fn(); }, flush: () => { const effects = pending; pending = []; effects.forEach(fn => fn()); }, replay: () => cells.filter(cell => cell?.callback).forEach(cell => { cell.cleanup?.(); cell.cleanup = cell.callback(); }), unmount: () => { mounted = false; cells.forEach(cell => cell?.cleanup?.()); }, late: () => late };
}
const jsx = { jsx: (type, props, key) => ({ type, props, key }), jsxs: (type, props, key) => ({ type, props, key }) };
function find(tree, predicate) {
  if (!tree || typeof tree !== "object") return;
  if (Array.isArray(tree)) { for (const child of tree) { const match = find(child, predicate); if (match) return match; } return; }
  return predicate(tree) ? tree : find(tree.props?.children, predicate);
}
const tick = () => new Promise(resolve => setImmediate(resolve));
function popup(result = async () => ad, initialPath = "/home") {
  const host = hooks(), calls = [], listeners = new Map(); let pathname = initialPath;
  const document = { hidden: false, addEventListener: (event, listener) => listeners.set(event, listener), removeEventListener: event => listeners.delete(event) };
  const Component = load("components/widgets/StartupAdvertisement.tsx", {
    react: host.react, "react/jsx-runtime": jsx, "next/navigation": { usePathname: () => pathname },
    "@/context/AuthProvider": { useUserContext: () => ({ user: { currentUserId: viewer } }) },
    "@/actions/advertisement.action": { getActiveAdvertisementAction: async id => { calls.push(id); return result(); } },
    "next/image": "image", "lucide-react": { X: "x" }, "@/components/others/LinkedText": "linked-text",
    "@/components/ui/dialog": { Dialog: "dialog", DialogContent: "content", DialogTitle: "title", DialogDescription: "description" },
  }, { document }).default;
  const render = () => { const session = Component(); return host.render(() => session.type(session.props)); };
  return { host, calls, document, listeners, render, setPath: value => { pathname = value; } };
}
test("shows an image ad once across feed navigation and keeps it dismissed after X or Escape", async () => {
  for (const close of ["button", "escape"]) {
    const h = popup(); assert.equal(h.render(), null); h.host.flush(); await tick();
    const tree = h.render(); h.host.flush();
    assert.equal(find(tree, n => n.type === "image").props.src, ad.mediaUrl);
    assert.equal(find(tree, n => n.type === "linked-text").props.text, ad.description);
    if (close === "button") find(tree, n => n.props?.["aria-label"] === "Close advertisement").props.onClick();
    else tree.props.onOpenChange(false);
    assert.equal(h.render(), null);
    h.setPath("/explore"); h.render(); h.host.flush(); h.setPath("/share-feed"); h.render(); h.host.flush(); await tick();
    assert.equal(h.render(), null); assert.equal(h.calls.length, 1); h.host.unmount();
  }
});
test("does not fetch before entering the dashboard, ignores late results, and survives Strict Mode effects", async () => {
  let resolve;
  const h = popup(() => new Promise(done => { resolve = done; }), "/settings");
  h.render(); h.host.flush(); assert.equal(h.calls.length, 0);
  h.setPath("/home"); h.render(); h.host.flush(); h.host.replay(); assert.equal(h.calls.length, 1);
  h.setPath("/profile/test"); h.render(); h.host.flush(); resolve(ad); await tick();
  assert.equal(h.render(), null);
  h.setPath("/home"); h.render(); h.host.flush(); await tick(); assert.ok(h.render());
  assert.equal(h.calls.length, 1); h.host.unmount();
  let lateResolve;
  const late = popup(() => new Promise(done => { lateResolve = done; })); late.render(); late.host.flush(); late.host.unmount(); lateResolve(ad); await tick(); assert.equal(late.host.late(), 0);
});
test("empty or failing ad requests never open a blank modal or refetch on every visit", async () => {
  for (const result of [async () => null, async () => { throw Error("Offline"); }]) {
    const h = popup(result); h.render(); h.host.flush(); await tick(); assert.equal(h.render(), null);
    h.setPath("/settings"); h.render(); h.host.flush(); h.setPath("/home"); h.render(); h.host.flush(); await tick();
    assert.equal(h.calls.length, 1); assert.equal(h.render(), null); h.host.unmount();
  }
});
test("plays video muted with controls, pauses in the background, and stops when closed", async () => {
  const h = popup(async () => ({ ...ad, isVideo: true, mediaUrl: "https://example.test/ad.mp4" }));
  h.render(); h.host.flush(); await tick();
  const tree = h.render(), video = find(tree, n => n.type === "video");
  for (const prop of ["autoPlay", "muted", "loop", "playsInline", "controls"]) assert.equal(video.props[prop], true);
  let pauses = 0, plays = 0;
  const player = { paused: false, pause() { pauses++; this.paused = true; }, play() { plays++; this.paused = false; return Promise.resolve(); } };
  video.props.ref.current = player; h.host.flush();
  h.document.hidden = true; h.listeners.get("visibilitychange")(); assert.equal(pauses, 1);
  h.document.hidden = false; h.listeners.get("visibilitychange")(); assert.equal(plays, 1);
  player.paused = true; h.document.hidden = true; h.listeners.get("visibilitychange")(); h.document.hidden = false; h.listeners.get("visibilitychange")(); assert.equal(plays, 1, "Respect a manually paused video");
  find(tree, n => n.props?.["aria-label"] === "Close advertisement").props.onClick(); h.render(); h.host.flush(); assert.equal(h.listeners.size, 0); assert.ok(pauses >= 3); h.host.unmount();
});
test("media failures retain the close control and copy without broken images blocking the app", async () => {
  const h = popup(); h.render(); h.host.flush(); await tick();
  find(h.render(), n => n.type === "image").props.onError(); const tree = h.render();
  assert.ok(find(tree, n => n.props?.role === "status")); assert.ok(find(tree, n => n.props?.["aria-label"] === "Close advertisement"));
  assert.equal(find(tree, n => n.type === "image"), undefined);
  let prevented = false; find(tree, n => n.type === "content").props.onInteractOutside({ preventDefault: () => { prevented = true; } }); assert.equal(prevented, true); h.host.unmount();
});
test("signed-out users have no popup and account changes remount a separate session", () => {
  let userId = "";
  const Component = load("components/widgets/StartupAdvertisement.tsx", {
    react: {}, "react/jsx-runtime": jsx, "next/navigation": { usePathname: () => "/home" },
    "@/context/AuthProvider": { useUserContext: () => ({ user: { currentUserId: userId } }) },
    "@/actions/advertisement.action": {}, "next/image": "image", "lucide-react": {}, "@/components/ui/dialog": {}, "@/components/others/LinkedText": "text",
  }).default;
  assert.equal(Component(), null); userId = viewer; const first = Component(); userId = "6aff08a32e63b493d0e6e338"; assert.notEqual(Component().key, first.key);
});
