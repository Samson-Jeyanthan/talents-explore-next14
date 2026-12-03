const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const a = "111111111111111111111111",
  b = "222222222222222222222222",
  roomId = "333333333333333333333333";
const jsx = {
  jsx: (type, props, key) => ({ type, props, key }),
  jsxs: (type, props, key) => ({ type, props, key }),
};
function load(file, mocks = {}, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    {
      module,
      exports: module.exports,
      Error,
      AbortController,
      AbortSignal,
      URL,
      URLSearchParams,
      console: { error() {}, log() {} },
      process: { env: { NEXT_PUBLIC_BACKEND_URL: "https://backend.test" } },
      require(name) {
        if (name in mocks) return mocks[name];
        if (name === "react/jsx-runtime") return jsx;
        if (name.startsWith("@/") || name.startsWith(".")) {
          const base = name.startsWith("@/")
            ? name.slice(2)
            : path.join(path.dirname(file), name);
          const next = [base, base + ".ts", base + ".tsx"].find(
            (p) => fs.existsSync(p) && fs.statSync(p).isFile(),
          );
          if (next) return load(next, mocks, globals);
        }
        return require(name);
      },
      ...globals,
    },
  );
  return module.exports;
}
function hooks() {
  const cells = [];
  let cursor = 0,
    effects = [],
    closed = false,
    lateWrites = 0;
  const changed = (x, y) =>
    !x || x.length !== y.length || x.some((v, i) => !Object.is(v, y[i]));
  const react = {
    useState(initial) {
      const i = cursor++;
      cells[i] ||= {
        value: typeof initial === "function" ? initial() : initial,
      };
      return [
        cells[i].value,
        (value) => {
          if (closed) {
            lateWrites++;
            return;
          }
          cells[i].value =
            typeof value === "function" ? value(cells[i].value) : value;
        },
      ];
    },
    useRef(initial) {
      const i = cursor++;
      return (cells[i] ||= { current: initial });
    },
    useCallback(fn, deps) {
      const i = cursor++;
      if (changed(cells[i]?.deps, deps)) cells[i] = { value: fn, deps };
      return cells[i].value;
    },
    useMemo(fn, deps) {
      const i = cursor++;
      if (changed(cells[i]?.deps, deps)) cells[i] = { value: fn(), deps };
      return cells[i].value;
    },
    useEffect(fn, deps = []) {
      const i = cursor++;
      if (changed(cells[i]?.deps, deps)) {
        const old = cells[i];
        cells[i] = { deps, setup: fn };
        effects.push(() => {
          old?.cleanup?.();
          cells[i].cleanup = fn();
        });
      }
    },
    createContext: () => ({ Provider: "provider" }),
    useTransition: () => [false, (fn) => fn()],
  };
  return {
    react,
    render(fn) {
      cursor = 0;
      const tree = fn();
      const jobs = effects;
      effects = [];
      jobs.forEach((fn) => fn());
      return tree;
    },
    unmount() {
      closed = true;
      cells.forEach((c) => c?.cleanup?.());
    },
    lateWrites: () => lateWrites,
  };
}
function all(tree, predicate) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return tree.flatMap((t) => all(t, predicate));
  return [
    ...(predicate(tree) ? [tree] : []),
    ...all(tree.props?.children, predicate),
  ];
}
const flush = () => new Promise((resolve) => setImmediate(resolve));
const chat = (name = "Own conversation") => ({
  _id: roomId,
  roomId,
  member: [{ userId: a, userName: name }],
  lastMessage: name,
  unread: 7,
});
const result = (viewerId, rooms = [], status = 200) => ({
  ok: status < 400,
  status,
  json: async () => ({ viewerId, rooms }),
});
function dashboard(accountId, fetch, storage = new Map(), initialChats = []) {
  const host = hooks(),
    calls = [],
    reads = [];
  const Component = load(
    "components/widgets/chat/ChatDashboard.tsx",
    {
      react: host.react,
      "next/link": "link",
      "date-fns": {},
      "lucide-react": {},
      "@/components/others/UserProfileImg": "avatar",
      "@/components/ui/button": { Button: "button" },
      "@/lib/utils/postSharing": {},
    },
    {
      window: {
        localStorage: {
          getItem: (key) => {
            reads.push(key);
            return storage.get(key);
          },
          removeItem: (key) => storage.delete(key),
        },
      },
      fetch: (url, options) => {
        calls.push({ url, options });
        return fetch(url, options);
      },
    },
  ).default;
  const props = {
    accountId,
    isTalent: true,
    initialChats,
    initialRequests: [],
    initialGroups: [],
    initialUnreadCount: { oneToOne: 0, group: 0, request: 0 },
  };
  const wrapper = Component(props);
  const render = () => host.render(() => wrapper.type(wrapper.props));
  return { render, host, calls, reads, wrapper };
}
test("a new account never restores the previous account's cached conversations or unread badges", async () => {
  const storage = new Map([
    ["te-web-recent-chats", JSON.stringify([chat("A PRIVATE DIRECT MESSAGE")])],
    ["te-web-recent-groups", JSON.stringify([chat("A PRIVATE GROUP")])],
    ["theme", "dark"],
  ]);
  const h = dashboard(b, async () => result(b), storage);
  assert.equal(JSON.stringify(h.render()).includes("A PRIVATE"), false);
  await flush();
  const tree = h.render();
  assert.equal(JSON.stringify(tree).includes("A PRIVATE"), false);
  assert.equal(JSON.stringify(tree).includes("No chat history found."), true);
  assert.equal(h.reads.length, 0, "Legacy chat data must never be read");
  assert.equal(storage.has("te-web-recent-chats"), false);
  assert.equal(storage.has("te-web-recent-groups"), false);
  assert.equal(storage.get("theme"), "dark");
  assert.ok(
    h.calls.every(
      (c) =>
        new URL(c.url, "https://local.test").searchParams.get("viewerId") === b,
    ),
  );
  h.host.unmount();
});
test("a successful empty refresh removes stale rooms rather than merging them back", async () => {
  const h = dashboard(a, async () => result(a), new Map(), [
    chat("Old confirmed room"),
  ]);
  assert.equal(JSON.stringify(h.render()).includes("Old confirmed room"), true);
  await flush();
  assert.equal(
    JSON.stringify(h.render()).includes("Old confirmed room"),
    false,
  );
  h.host.unmount();
});
test("account changes remount the list and late previous-account responses are aborted and ignored", async () => {
  const pending = [];
  const old = dashboard(
    a,
    () => new Promise((resolve) => pending.push(resolve)),
  );
  old.render();
  old.host.unmount();
  const current = dashboard(b, async () => result(b));
  current.render();
  assert.notEqual(old.wrapper.key, current.wrapper.key);
  assert.ok(old.calls.every((c) => c.options.signal.aborted));
  pending.forEach((resolve) =>
    resolve(result(a, [chat("A LATE PRIVATE DATA")])),
  );
  await flush();
  assert.equal(old.host.lateWrites(), 0);
  assert.equal(JSON.stringify(current.render()).includes("A LATE"), false);
  current.host.unmount();
});
test("a changed authenticated account blanks existing rooms instead of displaying the new account's response", async () => {
  const h = dashboard(
    a,
    async () => result(b, [chat("B PRIVATE DATA")]),
    new Map(),
    [chat("A OLD DATA")],
  );
  h.render();
  await flush();
  const tree = JSON.stringify(h.render());
  assert.equal(tree.includes("A OLD DATA"), false);
  assert.equal(tree.includes("B PRIVATE DATA"), false);
  assert.equal(tree.includes("Your account changed."), true);
  h.host.unmount();
});
test("network failures retain only the current account's confirmed rooms and show retry", async () => {
  const h = dashboard(
    a,
    async () => {
      throw Error("Offline");
    },
    new Map(),
    [chat("Current verified room")],
  );
  h.render();
  await flush();
  const tree = h.render();
  assert.equal(JSON.stringify(tree).includes("Current verified room"), true);
  assert.ok(all(tree, (n) => n.props?.role === "alert").length);
  assert.ok(
    all(tree, (n) => n.type === "button" && n.props.children === "Try again")
      .length,
  );
  h.host.unmount();
});
test("chat list HTTP responses belong to the cookie identity and cannot be cached or queried as another user", async () => {
  const calls = [];
  const route = load("app/api/chat/rooms/route.ts", {
    "@/lib/session": {
      getAuthHeaders: async () => ({ Authorization: "Bearer B" }),
    },
    "@/actions/auth.action": {
      getUserPersonalInfoAction: async () => ({
        status: "7400",
        response: { _id: b, isTalent: true },
      }),
    },
    axios: {
      get: async (url, options) => {
        calls.push({ url, options });
        return { data: { status: "7400", response: [] } };
      },
    },
    "next/server": {
      NextResponse: {
        json: (body, options) => ({
          body,
          ...options,
          status: options.status || 200,
        }),
      },
    },
  });
  const foreign = await route.GET({
    url: `https://local.test/api/chat/rooms?viewerId=${a}`,
  });
  assert.equal(foreign.status, 409);
  assert.equal(calls.length, 0);
  const own = await route.GET({
    url: `https://local.test/api/chat/rooms?viewerId=${b}`,
  });
  assert.equal(own.status, 200);
  assert.equal(own.body.viewerId, b);
  assert.equal(own.headers["Cache-Control"], "private, no-store, max-age=0");
  assert.equal(own.headers.Vary, "Cookie");
  assert.ok(calls[0].url.includes(`/getChatRooms/${b}/CHAT`));
  assert.equal(calls[0].options.headers.Authorization, "Bearer B");
});
function server(isTalent, member = false, failure = false, fixture) {
  const calls = [];
  const actions = load("actions/chat.action.tsx", {
    "@/lib/session": {
      getAuthHeaders: async () => ({ Authorization: "Bearer B" }),
    },
    "./auth.action": {
      getUserPersonalInfoAction: async () => ({
        status: "7400",
        response: { _id: b, userName: "B", isTalent },
      }),
    },
    "next/dist/client/components/redirect": { isRedirectError: () => false },
    axios: {
      get: async (url) => {
        calls.push({ method: "GET", url });
        if (fixture) return { data: fixture(url) };
        if (failure) {
          const e = Error("Denied");
          e.response = {
            data: {
              status: "7400",
              response: [{ _id: "foreign", content: "A PRIVATE DATA" }],
            },
          };
          throw e;
        }
        return {
          data: {
            status: "7400",
            response: url.includes("/members/")
              ? { info: { type: "CHAT" }, list: [{ userId: member ? b : a }] }
              : [],
          },
        };
      },
      post: async (url) => {
        calls.push({ method: "POST", url });
        return { status: 200, data: { status: "7400" } };
      },
    },
  });
  return { actions, calls };
}

test("group access checks active membership and current role status before reads or sends", async () => {
  for (const status of [
    "APPLIED",
    "DECLINED",
    "REJECTED",
    "ACCEPTED",
    "SHORTLISTED",
    "FINALIZED",
  ]) {
    const allowed = ["ACCEPTED", "SHORTLISTED", "FINALIZED"].includes(status);
    const h = server(true, true, false, (url) => ({
      status: "7400",
      response: url.includes("/members/")
        ? { list: [{ userId: b, roomType: "group", isLeft: false, status: 1 }] }
        : url.includes("/groupChatRoomDetails/")
          ? { _id: a, roomId }
          : url.endsWith("/details")
            ? {
                collaboration: { roomId },
                owner: { _id: a },
                roles: [{ myApplicant: { applicantStatus: status } }],
              }
            : [],
    }));
    assert.equal(
      (await h.actions.getChatMembersAction(roomId, b)).status,
      allowed ? "7400" : "403",
    );
    if (!allowed) {
      assert.equal(
        (await h.actions.getChatMessagesAction({ roomId })).length,
        0,
      );
      assert.equal(
        (await h.actions.getGroupChatSnapshotAction(roomId, b)).status,
        "403",
      );
      assert.equal(
        (
          await h.actions.sendChatMessageAction(
            { roomId, content: "Denied QA test" },
            b,
          )
        ).status,
        "ERROR",
      );
      assert.equal(
        h.calls.some(
          (call) => call.method === "POST" || call.url.endsWith("/getMessages"),
        ),
        false,
      );
    } else {
      assert.equal(
        (await h.actions.getGroupChatSnapshotAction(roomId, b)).status,
        "7400",
      );
    }
  }
  for (const flag of [{ isLeft: true }, { status: 0 }, { status: "0" }]) {
    const h = server(true, true, false, () => ({
      status: "7400",
      response: { list: [{ userId: b, roomType: "group", ...flag }] },
    }));
    assert.equal(
      (await h.actions.getChatMembersAction(roomId, b)).status,
      "403",
    );
    assert.equal(
      h.calls.some((call) => call.url.endsWith("/getMessages")),
      false,
    );
  }
});
test("normal and talent accounts cannot read or mutate a room belonging to a previous account", async () => {
  for (const isTalent of [false, true]) {
    const h = server(isTalent);
    assert.equal((await h.actions.getChatMembersAction(roomId)).status, "403");
    assert.equal((await h.actions.getChatMessagesAction({ roomId })).length, 0);
    assert.equal(
      (await h.actions.sendChatMessageAction({ roomId, content: "Never send" }))
        .status,
      "ERROR",
    );
    assert.equal(await h.actions.deleteChatMessageAction(roomId, a), false);
    assert.equal(await h.actions.deleteConversationAction(roomId), false);
    assert.ok(
      h.calls.every((c) => c.method === "GET" && c.url.includes("/members/")),
    );
  }
});

test("inactive socket history allows re-entry only for a currently authorized collaboration role", async () => {
  for (const status of ["ACCEPTED", "REJECTED", "DECLINED", "APPLIED"]) {
    const h = server(true, true, false, (url) => ({
      status: "7400",
      response: url.includes("/members/")
        ? { list: [{ userId: b, roomType: "group", isLeft: true, status: 0 }] }
        : url.includes("/groupChatRoomDetails/")
          ? { _id: a }
          : url.endsWith("/details")
            ? {
                collaboration: { roomId },
                owner: { _id: a },
                roles: [{ myApplicant: { applicantStatus: status } }],
              }
            : [],
    }));
    assert.equal(
      (await h.actions.getChatMembersAction(roomId, b)).status,
      status === "ACCEPTED" ? "7400" : "403",
    );
  }
  const h = server(true, true, false, () => ({
    status: "7400",
    response: { list: [{ userId: b, roomType: "group", adminBlock: true }] },
  }));
  assert.equal((await h.actions.getChatMembersAction(roomId, b)).status, "403");
});

test("temporary identity lookup failures are retryable, not a permanent group access revocation", async () => {
  const actions = load("actions/chat.action.tsx", {
    "@/lib/session": {
      getAuthHeaders: async () => ({ Authorization: "Bearer B" }),
    },
    "./auth.action": {
      getUserPersonalInfoAction: async () => ({ status: "400" }),
    },
    axios: {
      get: async () => {
        throw Error("Do not read a room without identity");
      },
    },
  });
  assert.equal(
    (await actions.getGroupChatSnapshotAction(roomId, b)).status,
    "400",
  );
});
test("expected viewer checks stop stale chat operations before any room read or write", async () => {
  const h = server(true, true);
  assert.equal(
    (await h.actions.getChatMessagesAction({ roomId, expectedViewerId: a }))
      .length,
    0,
  );
  assert.equal(
    (
      await h.actions.sendChatMessageAction(
        { roomId, content: "Old account draft" },
        a,
      )
    ).status,
    "ERROR",
  );
  assert.equal(await h.actions.deleteChatMessageAction(roomId, b, a), false);
  assert.equal(await h.actions.deleteConversationAction(roomId, a), false);
  assert.equal(await h.actions.acceptChatRequestAction(roomId, a), false);
  assert.equal(h.calls.length, 0);
});
test("legitimate normal and talent members still read and send, while HTTP error payloads never become chat data", async () => {
  for (const isTalent of [false, true]) {
    const h = server(isTalent, true);
    assert.equal(
      (await h.actions.getChatMessagesAction({ roomId, expectedViewerId: b }))
        .length,
      0,
    );
    assert.equal(
      (
        await h.actions.sendChatMessageAction(
          { roomId, content: "Authorized" },
          b,
        )
      ).status,
      "7400",
    );
    assert.equal(h.calls.filter((c) => c.method === "POST").length, 1);
  }
  const denied = server(true, true, true);
  assert.equal(
    (await denied.actions.getChatMessagesAction({ roomId })).length,
    0,
  );
  assert.equal((await denied.actions.getChatRoomsAction()).length, 0);
  assert.equal((await denied.actions.getGroupChatRoomsAction()).length, 0);
});
function storage() {
  const values = new Map();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}
const cached = (id) => ({
  currentUserId: id,
  username: id === a ? "A" : "B",
  email: "qa@example.test",
  firstName: "QA",
  lastName: "Test",
  isTalent: false,
});
test("auth restoration rejects a prior tab's cached profile and logout removes only legacy chat storage", () => {
  const localStorage = storage(),
    sessionStorage = storage();
  const utils = load(
    "lib/utils/auth-user-cache.ts",
    {},
    { window: { localStorage, sessionStorage } },
  );
  sessionStorage.setItem(utils.AUTH_USER_CACHE_KEY, JSON.stringify(cached(a)));
  localStorage.setItem("te-web-recent-chats", "private");
  localStorage.setItem("te-web-recent-groups", "private");
  localStorage.setItem("theme", "dark");
  utils.publishAuthSessionChange(b);
  assert.equal(utils.readCachedAuthUser(), null);
  assert.equal(localStorage.getItem("te-web-recent-chats"), null);
  assert.equal(localStorage.getItem("te-web-recent-groups"), null);
  assert.equal(localStorage.getItem("theme"), "dark");
  assert.equal(utils.writeCachedAuthUser(cached(b)), true);
  assert.equal(utils.readCachedAuthUser().currentUserId, b);
  utils.publishAuthSessionChange(null);
  assert.equal(utils.readCachedAuthUser(), null);
});
test("a late auth restoration cannot replace the newly signed-in account", async () => {
  const host = hooks(),
    localStorage = storage(),
    sessionStorage = storage();
  let resolve;
  const response = new Promise((r) => {
    resolve = r;
  });
  const Component = load(
    "context/AuthProvider.tsx",
    {
      react: host.react,
      "@/actions/session.action": {
        getCurrentSessionUserAction: () => response,
      },
      sonner: { toast: { error() {}, info() {} } },
    },
    { window: { localStorage, sessionStorage } },
  ).default;
  const render = () => host.render(() => Component({ children: "test" }));
  render().props.value.setUser(cached(b));
  resolve({
    status: "7400",
    response: {
      _id: a,
      userName: "A",
      email: "qa@example.test",
      personalInfo: { firstName: "A" },
    },
  });
  await flush();
  assert.equal(render().props.value.user.currentUserId, b);
  host.unmount();
});
test("another tab's account change clears the current identity and navigates to a fresh document", () => {
  const host = hooks(),
    localStorage = storage(),
    sessionStorage = storage(),
    listeners = new Map(),
    navigations = [];
  const window = {
    localStorage,
    sessionStorage,
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: (name) => listeners.delete(name),
    location: { assign: (path) => navigations.push(path) },
  };
  const cache = load("lib/utils/auth-user-cache.ts", {}, { window });
  cache.writeCachedAuthUser(cached(a));
  const Component = load(
    "context/AuthProvider.tsx",
    {
      react: host.react,
      "@/actions/session.action": {},
      sonner: { toast: { error() {}, info() {} } },
    },
    { window },
  ).default;
  const render = () => host.render(() => Component({ children: "test" }));
  render();
  assert.equal(render().props.value.user.currentUserId, a);
  cache.publishAuthSessionChange(b);
  listeners.get("storage")({ key: cache.AUTH_SESSION_CHANGE_KEY });
  assert.equal(render().props.value.user.currentUserId, "");
  assert.deepEqual(navigations, ["/home"]);
  host.unmount();
  assert.equal(listeners.size, 0);
});
test("returning to an anonymous signup or password-recovery tab does not redirect or discard the form", async () => {
  const host = hooks(),
    listeners = new Map(),
    navigations = [];
  let checks = 0;
  const window = {
    localStorage: storage(),
    sessionStorage: storage(),
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener() {},
    location: { assign: (path) => navigations.push(path) },
  };
  const Component = load(
    "context/AuthProvider.tsx",
    {
      react: host.react,
      "@/actions/session.action": {
        getCurrentSessionUserAction: async () => {
          checks++;
          return null;
        },
      },
      sonner: { toast: { error() {}, info() {} } },
    },
    { window },
  ).default;
  host.render(() => Component({ children: "registration draft" }));
  await flush();
  listeners.get("focus")();
  await flush();
  assert.equal(checks, 1);
  assert.equal(navigations.length, 0);
  host.unmount();
});
test("focusing an authenticated tab rechecks the cookie identity when cross-tab storage events are unavailable", async () => {
  const host = hooks(),
    listeners = new Map(),
    navigations = [];
  const window = {
    sessionStorage: storage(),
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener() {},
    location: { assign: (path) => navigations.push(path) },
  };
  const cache = load("lib/utils/auth-user-cache.ts", {}, { window });
  cache.writeCachedAuthUser(cached(a));
  const Component = load(
    "context/AuthProvider.tsx",
    {
      react: host.react,
      "@/actions/session.action": {
        getCurrentSessionUserAction: async () => ({
          status: "7400",
          response: { _id: b },
        }),
      },
      sonner: { toast: { error() {}, info() {} } },
    },
    { window },
  ).default;
  const render = () => host.render(() => Component({ children: "test" }));
  render();
  render();
  listeners.get("focus")();
  await flush();
  assert.equal(render().props.value.user.currentUserId, "");
  assert.deepEqual(navigations, ["/home"]);
  host.unmount();
});
test("chat sockets use server-verified identity and ignore other rooms and messages after unmount", () => {
  const host = hooks(),
    events = new Map(),
    emitted = [];
  let disconnected = false;
  const socket = {
    on: (name, fn) => events.set(name, fn),
    emit: (...args) => emitted.push(args),
    disconnect: () => {
      disconnected = true;
    },
  };
  const Component = load(
    "components/widgets/chat/ChatRoom.tsx",
    {
      react: host.react,
      "next/link": "link",
      "next/navigation": { useRouter: () => ({}) },
      "@/lib/utils": { cn: (...values) => values.filter(Boolean).join(" ") },
      "@/context/AuthProvider": {
        useUserContext: () => ({ user: { currentUserId: b } }),
      },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/alert-dialog": {},
      "@/actions/chat.action": {},
      "./ChatHeaderActions": "header",
      "./ChatComposer": "composer",
      "./ChatMessageMedia": "media",
      "socket.io-client": { io: () => socket },
      "lucide-react": {},
      "date-fns": { format: () => "date" },
      sonner: { toast: { error() {}, success() {} } },
    },
    { requestAnimationFrame: (fn) => fn() },
  ).default;
  const props = {
    roomId,
    initialType: "chat",
    initialMessages: [],
    initialMembers: [{ userId: a }, { userId: b, userName: "Recipient" }],
    initialChatInfo: { type: "CHAT" },
    initialGroupChatDetails: null,
    currentUser: { _id: a, userName: "A" },
  };
  const render = () => host.render(() => Component(props));
  render();
  events.get("connect")();
  assert.equal(emitted[0][1].userId, a);
  events.get("newMessage")({ _id: "one", roomId, content: "Current room" });
  assert.ok(JSON.stringify(render()).includes("Current room"));
  events.get("newMessage")({
    _id: "two",
    roomId: b,
    content: "Other room private message",
  });
  assert.equal(
    JSON.stringify(render()).includes("Other room private message"),
    false,
  );
  host.unmount();
  assert.equal(disconnected, true);
  events.get("newMessage")({ _id: "late", roomId, content: "Late message" });
  assert.equal(host.lateWrites(), 0);
});

test("a group joins only after authorization and clears messages and disconnects after access is revoked", async () => {
  const host = hooks();
  let poll,
    removed = false,
    sockets = 0,
    denied = false;
  const Component = load(
    "components/widgets/chat/ChatRoom.tsx",
    {
      react: host.react,
      "next/link": "link",
      "next/navigation": { useRouter: () => ({}) },
      "@/lib/utils": { cn: () => "" },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/alert-dialog": {},
      "@/actions/chat.action": {
        getGroupChatSnapshotAction: async () =>
          denied
            ? { status: "403", list: [], messages: [] }
            : {
                status: "7400",
                list: [{ userId: a }],
                messages: [{ _id: "one", content: "Verified group message" }],
              },
      },
      "./ChatHeaderActions": "header",
      "./ChatComposer": "composer",
      "./ChatMessageMedia": "media",
      "./ChatAccessNotice": "access-notice",
      "socket.io-client": {
        io: () => {
          sockets++;
          return { on() {}, emit() {}, disconnect() {} };
        },
      },
      "lucide-react": {},
      "date-fns": { format: () => "date" },
      sonner: { toast: {} },
    },
    {
      window: {
        setInterval: (fn) => {
          poll = fn;
          return 1;
        },
        clearInterval: () => {
          removed = true;
        },
        addEventListener() {},
        removeEventListener() {},
      },
    },
  ).default;
  const props = {
    roomId,
    initialType: "group",
    initialMessages: [],
    initialMembers: [{ userId: a }],
    initialGroupChatDetails: { _id: b, title: "QA group" },
    currentUser: { _id: a },
  };
  const render = () => host.render(() => Component(props));
  render();
  await flush();
  assert.ok(JSON.stringify(render()).includes("Verified group message"));
  assert.equal(sockets, 1);
  denied = true;
  await poll();
  const tree = render();
  assert.equal(tree.type, "access-notice");
  assert.equal(JSON.stringify(tree).includes("Verified group message"), false);
  host.unmount();
  assert.equal(removed, true);
});

test("chat list requests match mobile pagination and omit the backend-rejected pageNo field", async () => {
  const calls = [];
  const actions = load("actions/chat.action.tsx", {
    "@/lib/session": {
      getAuthHeaders: async () => ({ Authorization: "Bearer B" }),
    },
    "./auth.action": {
      getUserPersonalInfoAction: async () => ({
        status: "7400",
        response: { _id: b, isTalent: true },
      }),
    },
    axios: {
      get: async (url, options) => {
        calls.push({ url, options });
        assert.equal("pageNo" in options.params, false);
        return { data: { status: "7400", response: [{ roomId }] } };
      },
    },
  });
  assert.equal((await actions.getChatRoomsAction("chat", 2, 10)).length, 1);
  assert.equal((await actions.getGroupChatRoomsAction(3, 20)).length, 1);
  assert.deepEqual(
    calls.map((c) => [c.options.params.pageNumber, c.options.params.pageSize]),
    [
      [2, 10],
      [3, 20],
    ],
  );
});

test("message merging keeps chronological order, reconciles acknowledgements and skips unchanged polls", () => {
  const { mergeChatMessages } = load("lib/utils/chat-messages.ts");
  const row = (id, minute, content = id) => ({
    _id: id,
    createdAt: `2026-12-03T12:${minute}:00Z`,
    content,
  });
  const first = row("1", "01"),
    second = row("2", "02"),
    third = row("3", "03");
  const result = mergeChatMessages([second], [third, first, second]);
  assert.deepEqual(
    Array.from(result, (r) => r._id),
    ["1", "2", "3"],
  );
  assert.equal(mergeChatMessages(result, [third, first, second]), result);
  assert.equal(
    mergeChatMessages(result, [
      { ...second, content: "Server acknowledgement" },
    ])[1].content,
    "Server acknowledgement",
  );
  assert.equal(
    mergeChatMessages(result, [{ content: "Malformed event" }]),
    result,
  );
});

test("authoritative group snapshots remove deleted messages without losing older pages or concurrent sends", () => {
  const { reconcileChatSnapshot, chatMessageIds } = load(
    "lib/utils/chat-messages.ts",
  );
  const row = (id, hour) => ({
    _id: id,
    createdAt: `2026-12-03T${hour}:00:00Z`,
    content: id,
  });
  const old = row("old", "08"),
    deleted = row("deleted", "10"),
    latest = row("latest", "11"),
    sent = row("sent-during-request", "12");
  const known = chatMessageIds([old, deleted, latest]);
  const full = reconcileChatSnapshot(
    [old, deleted, latest, sent],
    [row("recent", "09"), latest],
    known,
    2,
  );
  assert.deepEqual(
    Array.from(full, (r) => r._id),
    ["old", "recent", "latest", "sent-during-request"],
  );
  const complete = reconcileChatSnapshot(
    [old, deleted, latest, sent],
    [latest],
    known,
    100,
  );
  assert.deepEqual(
    Array.from(complete, (r) => r._id),
    ["latest", "sent-during-request"],
  );
  assert.equal(reconcileChatSnapshot(complete, [latest], known, 100), complete);
  const withDate = reconcileChatSnapshot(
    [old, deleted, latest],
    [
      { _id: "date", type: "date", createdAt: "2026-12-03T00:00:00Z" },
      row("recent", "09"),
      latest,
    ],
    known,
    3,
  );
  assert.ok(
    withDate.some((row) => row._id === "old"),
    "Date separators must not make a full page look incomplete",
  );
  assert.equal(
    withDate.some((row) => row._id === "deleted"),
    false,
  );
  assert.equal(
    reconcileChatSnapshot([latest], [], chatMessageIds([latest]), 100).length,
    0,
  );
});

function groupRoomHarness(
  actions = {},
  transport = { on() {}, emit() {}, disconnect() {} },
) {
  const host = hooks();
  let poll;
  const Component = load(
    "components/widgets/chat/ChatRoom.tsx",
    {
      react: host.react,
      "next/link": "link",
      "next/navigation": { useRouter: () => ({ refresh() {} }) },
      "@/lib/utils": { cn: (...values) => values.filter(Boolean).join(" ") },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/alert-dialog": {
        AlertDialog: "confirm",
        AlertDialogAction: "confirm-action",
      },
      "@/actions/chat.action": actions,
      "./ChatHeaderActions": "header",
      "./ChatComposer": "composer",
      "./ChatMessageMedia": "media",
      "./ChatAccessNotice": "denied",
      "socket.io-client": {
        io: () => transport,
      },
      "lucide-react": {},
      "date-fns": { format: () => "date" },
      sonner: { toast: { error() {}, success() {} } },
    },
    {
      window: {
        setInterval: (fn) => {
          poll = fn;
          return 1;
        },
        clearInterval() {},
        addEventListener() {},
        removeEventListener() {},
        setTimeout: (fn) => {
          timers.set(1, fn);
          return 1;
        },
        clearTimeout: (id) => timers.delete(id),
      },
    },
  ).default;
  const props = {
    roomId,
    initialType: "group",
    initialMessages: [],
    initialMembers: [{ userId: a }, { userId: b, userName: "QA Participant" }],
    initialGroupChatDetails: { _id: b, title: "QA group" },
    currentUser: { _id: a, userName: "QA Owner" },
  };
  const timers = new Map();
  return {
    host,
    props,
    render: () => host.render(() => Component(props)),
    poll: () => poll(),
    timers,
  };
}

test("group refresh keeps the reader's position, shows authors and recovers from outages", async () => {
  let messages = [
      {
        _id: "one",
        userId: b,
        userName: "QA Participant",
        content: "First",
        createdAt: "2026-12-03T12:00:00Z",
      },
    ],
    failed = false;
  const h = groupRoomHarness({
    getGroupChatSnapshotAction: async () =>
      failed
        ? { status: "400" }
        : { status: "7400", list: h.props.initialMembers, messages },
  });
  const first = h.render();
  const scroller = all(first, (n) => n.props?.onScroll)[0];
  const container = { scrollTop: 0, scrollHeight: 1000, clientHeight: 200 };
  scroller.props.ref.current = container;
  await flush();
  let tree = h.render();
  assert.equal(container.scrollTop, 1000);
  container.scrollTop = 50;
  scroller.props.onScroll({ currentTarget: container });
  messages = [
    ...messages,
    {
      _id: "two",
      userId: b,
      content: "Second",
      createdAt: "2026-12-03T12:01:00Z",
    },
  ];
  await h.poll();
  tree = h.render();
  assert.equal(container.scrollTop, 50);
  assert.ok(JSON.stringify(tree).includes("QA Participant"));
  assert.ok(JSON.stringify(tree).includes("Second"));
  failed = true;
  await h.poll();
  tree = h.render();
  assert.ok(JSON.stringify(tree).includes("Reconnecting automatically"));
  assert.ok(JSON.stringify(tree).includes("First"));
  failed = false;
  await h.poll();
  assert.equal(
    JSON.stringify(h.render()).includes("Reconnecting automatically"),
    false,
  );
  h.host.unmount();
});

test("older message loads are locked, preserve scroll position and can retry after failure", async () => {
  let fail = true,
    requests = 0,
    finish;
  const latest = {
    _id: "latest",
    userId: a,
    content: "Latest",
    createdAt: "2026-12-03T12:00:00Z",
  };
  const h = groupRoomHarness({
    getGroupChatSnapshotAction: async () => ({
      status: "7400",
      list: h.props.initialMembers,
      messages: [latest],
    }),
    getChatMessagesAction: async (params) => {
      requests++;
      assert.equal(params.throwOnFailure, true);
      if (fail) throw Error("Offline");
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
  });
  h.props.initialMessages = [latest];
  const first = h.render();
  const scroller = all(first, (n) => n.props?.onScroll)[0];
  const container = { scrollTop: 0, scrollHeight: 1000, clientHeight: 200 };
  scroller.props.ref.current = container;
  await flush();
  let tree = h.render();
  container.scrollTop = 20;
  scroller.props.onScroll({ currentTarget: container });
  let button = all(
    tree,
    (n) => n.type === "button" && n.props.children === "Load older messages",
  )[0];
  button.props.onClick();
  await flush();
  tree = h.render();
  assert.ok(JSON.stringify(tree).includes("Unable to load older messages"));
  fail = false;
  button = all(
    tree,
    (n) => n.type === "button" && n.props.children === "Load older messages",
  )[0];
  button.props.onClick();
  button.props.onClick();
  assert.equal(requests, 2);
  finish([
    {
      _id: "older",
      userId: b,
      content: "Older",
      createdAt: "2026-12-03T11:00:00Z",
    },
  ]);
  await flush();
  container.scrollHeight = 1300;
  tree = h.render();
  assert.equal(container.scrollTop, 320);
  assert.ok(JSON.stringify(tree).includes("Older"));
  h.host.unmount();
});

test("confirmed deletion cannot be resurrected by an older in-flight group refresh", async () => {
  let finish,
    pending = false;
  const message = {
    _id: "delete-me",
    userId: a,
    content: "QA delete message",
    createdAt: "2026-12-03T12:00:00Z",
  };
  const h = groupRoomHarness({
    getGroupChatSnapshotAction: async () =>
      pending
        ? new Promise((resolve) => {
            finish = resolve;
          })
        : { status: "7400", list: h.props.initialMembers, messages: [message] },
    deleteChatMessageAction: async () => ({ status: "7400" }),
  });
  h.render();
  await flush();
  let tree = h.render();
  pending = true;
  const request = h.poll();
  all(
    tree,
    (n) => n.props?.["aria-label"] === "Delete message",
  )[0].props.onClick();
  tree = h.render();
  all(tree, (n) => n.type === "confirm-action")[0].props.onClick();
  await flush();
  assert.equal(JSON.stringify(h.render()).includes("QA delete message"), false);
  finish({ status: "7400", list: h.props.initialMembers, messages: [message] });
  await request;
  assert.equal(JSON.stringify(h.render()).includes("QA delete message"), false);
  h.host.unmount();
});

test("group socket events trigger authorized reads, typing expires, and revoked or late events are ignored", async () => {
  const events = new Map(),
    emitted = [];
  let disconnected = false,
    denied = false,
    reads = 0;
  const transport = {
    on: (event, fn) => events.set(event, fn),
    emit: (...args) => emitted.push(args),
    disconnect: () => {
      disconnected = true;
    },
  };
  const h = groupRoomHarness(
    {
      getGroupChatSnapshotAction: async () => {
        reads++;
        return denied
          ? { status: "403", list: [], messages: [] }
          : { status: "7400", list: h.props.initialMembers, messages: [] };
      },
    },
    transport,
  );
  h.render();
  assert.equal(events.size, 0, "Do not connect before server authorization");
  await flush();
  events.get("connect")();
  await flush();
  assert.equal(emitted[0][0], "join");
  assert.equal(emitted[0][1].userId, a);
  const before = reads;
  events.get("newMessage")({
    roomId,
    _id: "untrusted",
    content: "Unchecked socket text",
  });
  await flush();
  assert.ok(reads > before);
  assert.equal(
    JSON.stringify(h.render()).includes("Unchecked socket text"),
    false,
  );
  events.get("typing")({ roomId: b, userId: b, isTyping: true });
  assert.equal(JSON.stringify(h.render()).includes("typing..."), false);
  events.get("typing")({
    roomId,
    userId: "999999999999999999999999",
    isTyping: true,
  });
  assert.equal(JSON.stringify(h.render()).includes("typing..."), false);
  events.get("typing")({ roomId, userId: b, isTyping: true });
  assert.ok(JSON.stringify(h.render()).includes("typing..."));
  h.timers.get(1)();
  assert.equal(JSON.stringify(h.render()).includes("typing..."), false);
  denied = true;
  await h.poll();
  assert.equal(h.render().type, "denied");
  assert.equal(disconnected, true);
  assert.equal(
    emitted.some(([event]) => event === "leave"),
    false,
    "Disconnecting must not leave the collaboration",
  );
  h.host.unmount();
  events.get("typing")({ roomId, userId: b, isTyping: true });
  events.get("newMessage")({ roomId });
  assert.equal(h.host.lateWrites(), 0);
});
