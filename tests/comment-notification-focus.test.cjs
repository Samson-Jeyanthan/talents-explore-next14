const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  ts = require("typescript");
function load(file, mocks = {}, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        target: ts.ScriptTarget.ES2020,
      },
    }).outputText,
    {
      module,
      exports: module.exports,
      Error,
      AbortSignal,
      URLSearchParams,
      require(name) {
        if (name in mocks) return mocks[name];
        if (name.startsWith("@/") || name.startsWith(".")) {
          const base = name.startsWith("@/")
            ? name.slice(2)
            : path.join(path.dirname(file), name);
          const target = [base, base + ".ts", base + ".tsx"].find(
            (file) => fs.existsSync(file) && fs.statSync(file).isFile(),
          );
          if (target) return load(target, mocks, globals);
        }
        return require(name);
      },
      ...globals,
    },
  );
  return module.exports;
}
const id = (n) => n.toString(16).padStart(24, "0");
const postId = id(1),
  rootId = id(2),
  replyId = id(3),
  viewer = id(4),
  notificationId = id(5);
const comment = (key, extra = {}) => ({
  _id: key,
  comment: "A comment",
  author: { _id: viewer, userName: "QA" },
  createdAt: "2026-12-01T10:00:00.000Z",
  totalReplies: 0,
  ...extra,
});
const roots20 = () =>
  Array.from({ length: 20 }, (_, i) => comment(id(i + 100)));
const { findNotificationComment } = load(
  "lib/utils/find-notification-comment.ts",
);
const notifications = load("lib/utils/notifications.ts");
const plain = (value) => JSON.parse(JSON.stringify(value));
function reader(responses) {
  const calls = [];
  const read = async (route) => {
    calls.push(route);
    assert.ok(responses.length, "Unexpected comment request");
    const value = responses.shift();
    if (value instanceof Error) throw value;
    return value;
  };
  return { read, calls };
}
test("notification links use nested comment IDs and preserve replies without placing comment text in URLs", () => {
  const base = {
    _id: notificationId,
    type: "post",
    jsonKey: "likeComment",
    contentId: postId,
    data: { commentId: rootId },
  };
  assert.equal(
    notifications.notificationPath(base),
    `/post/${postId}?comment=${rootId}&notification=${notificationId}#comments`,
  );
  assert.equal(
    notifications.notificationPath({
      ...base,
      type: "reply",
      data: { commentId: rootId, replyId },
    }),
    `/post/${postId}?comment=${replyId}&parentComment=${rootId}&notification=${notificationId}#comments`,
  );
  const text = "Private comment text & symbols";
  assert.equal(
    notifications.notificationPath({
      ...base,
      jsonKey: "commentPost",
      data: { comment: text },
    }),
    `/post/${postId}?notification=${notificationId}#comments`,
  );
  assert.equal(
    notifications
      .notificationPath({ ...base, data: { commentId: "../../bad" } })
      .includes("bad"),
    false,
  );
  assert.equal(
    notifications.notificationPath({
      ...base,
      jsonKey: "ratingPost",
      data: {},
    }),
    `/post/${postId}`,
  );
});
test("finds an older root comment beyond the first page", async () => {
  const h = reader([roots20(), [comment(rootId)]]);
  const result = await findNotificationComment(
    postId,
    { commentId: rootId },
    h.read,
  );
  assert.equal(result.status, "found");
  assert.equal(result.root._id, rootId);
  assert.equal(result.reply, null);
  assert.match(h.calls[1], /pageNo=2/);
});
test("finds paginated replies and preserves their root thread", async () => {
  const root = comment(rootId, { totalReplies: 21 });
  const h = reader([[root], roots20(), [comment(replyId)]]);
  const result = await findNotificationComment(
    postId,
    { commentId: replyId, parentCommentId: rootId },
    h.read,
  );
  assert.equal(result.status, "found");
  assert.equal(result.root._id, rootId);
  assert.equal(result.reply._id, replyId);
  assert.match(h.calls[2], /parentCommentId=.*pageNo=2/);
});
test("finds a reply to a reply even when the notification lacks a root ID", async () => {
  const h = reader([
    [comment(rootId, { totalReplies: 1 })],
    [comment(id(9), { totalReplies: 1 })],
    [comment(replyId)],
  ]);
  const result = await findNotificationComment(
    postId,
    { commentId: replyId },
    h.read,
  );
  assert.equal(result.status, "found");
  assert.equal(result.root._id, rootId);
  assert.equal(result.reply._id, replyId);
});
test("legacy notifications match exact author, text and creation time and reject ambiguous or unrelated matches", async () => {
  const fingerprint = {
    text: "A comment",
    authorId: viewer,
    createdAt: Date.parse("2026-12-01T10:00:00.051Z"),
  };
  const h = reader([
    [
      comment(rootId),
      comment(id(8), { author: { _id: id(88) } }),
      comment(id(9), { createdAt: "2026-11-30T10:00:00Z" }),
    ],
  ]);
  assert.equal(
    (await findNotificationComment(postId, {}, h.read, fingerprint)).commentId,
    rootId,
  );
  const duplicate = reader([[comment(rootId), comment(id(9))]]);
  assert.equal(
    (await findNotificationComment(postId, {}, duplicate.read, fingerprint))
      .status,
    "ambiguous",
  );
  const missing = reader([[comment(rootId, { comment: "Changed text" })]]);
  assert.equal(
    (await findNotificationComment(postId, {}, missing.read, fingerprint))
      .status,
    "missing",
  );
});
test("deleted comments return missing, outages throw, and repeating pages cannot loop forever", async () => {
  assert.equal(
    (
      await findNotificationComment(
        postId,
        { commentId: replyId },
        reader([[]]).read,
      )
    ).status,
    "missing",
  );
  await assert.rejects(
    findNotificationComment(
      postId,
      { commentId: replyId },
      reader([Error("Offline")]).read,
    ),
    /Offline/,
  );
  await assert.rejects(
    findNotificationComment(
      postId,
      { commentId: replyId },
      reader([roots20(), roots20()]).read,
    ),
    /did not advance/,
  );
});
function actionHarness(responses, authError) {
  const calls = [];
  let authCalls = 0;
  const actions = load(
    "actions/comment.action.tsx",
    {
      "@/lib/session": {
        getAuthHeaders: async () => {
          authCalls++;
          if (authError) throw authError;
          return { Authorization: "Bearer synthetic-session" };
        },
      },
      "next/cache": { revalidatePath() {} },
      "next/dist/client/components/redirect": {
        isRedirectError: (error) => error === authError,
      },
    },
    {
      process: { env: { NEXT_PUBLIC_BACKEND_URL: "https://backend.test" } },
      fetch: async (url, options) => {
        calls.push({ url, options });
        const value = responses.shift();
        if (value instanceof Error) throw value;
        return {
          ok: value?.httpOk !== false,
          json: async () => value || { status: "7400", response: [] },
        };
      },
    },
  );
  return { actions, calls, authCalls: () => authCalls };
}
test("lookup rejects invalid identifiers before authentication or requests", async () => {
  const h = actionHarness([]);
  for (const [post, target] of [
    ["bad", { commentId: rootId }],
    [postId, {}],
    [postId, { commentId: "../bad" }],
  ])
    assert.equal(
      (await h.actions.findNotificationCommentAction(post, target)).status,
      "error",
    );
  assert.equal(h.authCalls(), 0);
  assert.equal(h.calls.length, 0);
});
test("legacy resolution uses the authenticated inbox, verifies its post, and performs no writes", async () => {
  const notification = {
    _id: notificationId,
    type: "post",
    jsonKey: "commentPost",
    contentId: postId,
    senderId: viewer,
    data: { comment: "A comment" },
    createdOn: "2026-12-01T10:00:00.051Z",
  };
  const h = actionHarness([
    { status: "7400", response: [notification] },
    { status: "7400", response: [comment(rootId)] },
  ]);
  assert.equal(
    (await h.actions.findNotificationCommentAction(postId, { notificationId }))
      .status,
    "found",
  );
  assert.equal(h.authCalls(), 1);
  assert.ok(
    h.calls.every(
      (call) =>
        call.options.cache === "no-store" &&
        !call.options.body &&
        call.options.headers.Authorization === "Bearer synthetic-session",
    ),
  );
  const wrong = actionHarness([
    { status: "7400", response: [{ ...notification, contentId: id(99) }] },
  ]);
  assert.equal(
    (
      await wrong.actions.findNotificationCommentAction(postId, {
        notificationId,
      })
    ).status,
    "missing",
  );
  assert.equal(wrong.calls.length, 1);
});
test("lookup API failures stay retryable and session-refresh redirects are preserved", async () => {
  const h = actionHarness([
    { httpOk: false, status: "7400", response: [comment(rootId)] },
  ]);
  assert.equal(
    (
      await h.actions.findNotificationCommentAction(postId, {
        commentId: rootId,
      })
    ).status,
    "error",
  );
  const redirect = new Error("Session refresh");
  await assert.rejects(
    actionHarness([], redirect).actions.findNotificationCommentAction(postId, {
      commentId: rootId,
    }),
    (error) => error === redirect,
  );
});

const jsx = {
  jsx: (type, props, key) => ({ type, props, key }),
  jsxs: (type, props, key) => ({ type, props, key }),
};
function find(tree, match) {
  if (!tree || typeof tree !== "object") return;
  if (Array.isArray(tree)) {
    for (const child of tree) {
      const hit = find(child, match);
      if (hit) return hit;
    }
    return;
  }
  return match(tree) ? tree : find(tree.props?.children, match);
}
function hooks() {
  const cells = [];
  let cursor = 0,
    pending = [],
    mounted = true,
    lateWrites = 0;
  const changed = (before, after) =>
    !before ||
    !after ||
    before.length !== after.length ||
    before.some((item, index) => item !== after[index]);
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in cells))
        cells[index] = typeof initial === "function" ? initial() : initial;
      return [
        cells[index],
        (value) => {
          if (!mounted) {
            lateWrites++;
            return;
          }
          cells[index] =
            typeof value === "function" ? value(cells[index]) : value;
        },
      ];
    },
    useRef(initial) {
      const index = cursor++;
      return (cells[index] ||= { current: initial });
    },
    useCallback(callback, deps) {
      const index = cursor++;
      if (changed(cells[index]?.deps, deps)) cells[index] = { deps, callback };
      return cells[index].callback;
    },
    useEffect(callback, deps) {
      const index = cursor++;
      if (changed(cells[index]?.deps, deps)) {
        const before = cells[index];
        cells[index] = { deps };
        pending.push(() => {
          before?.cleanup?.();
          cells[index].cleanup = callback();
        });
      }
    },
  };
  return {
    react,
    render: (callback) => {
      cursor = 0;
      return callback();
    },
    flush: () => {
      const batch = pending;
      pending = [];
      batch.forEach((fn) => fn());
    },
    unmount: () => {
      mounted = false;
      cells.forEach((cell) => cell?.cleanup?.());
    },
    reset: () => {
      cells.forEach((cell) => cell?.cleanup?.());
      cells.length = 0;
      pending = [];
      cursor = 0;
      mounted = true;
    },
    lateWrites: () => lateWrites,
  };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));
function thread(reply) {
  const host = hooks(),
    inserts = [];
  let calls = 0;
  const pages = {
    items: [],
    loading: false,
    error: "",
    hasMore: false,
    prepend: (item) => {
      inserts.push(item);
      pages.items = [item];
    },
    update() {},
    refresh() {},
  };
  const Component = load(
    "components/widgets/postMoreDetails/CommentThread.tsx",
    {
      react: host.react,
      "react/jsx-runtime": jsx,
      "next/navigation": { usePathname: () => `/post/${postId}` },
      "@/context/AuthProvider": {
        useUserContext: () => ({ user: { currentUserId: viewer } }),
      },
      "@/actions/comment.action": {
        findNotificationCommentAction: async () => {
          calls++;
          return reply();
        },
      },
      "@/lib/hooks/useCommentPages": { useCommentPages: () => pages },
      "@/components/inputs/CommentInput": "composer",
      "@/components/cards/CommentCard": "card",
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/alert-dialog": {},
    },
  ).default;
  const render = () =>
    host.render(() =>
      Component({
        postId,
        numberOfComments: 10,
        commentType: "PAGE",
        focusReference: { commentId: replyId },
      }),
    );
  return { host, inserts, render, calls: () => calls };
}
test("resolved reply targets are inserted once and passed to their existing root thread", async () => {
  const h = thread(async () => ({
    status: "found",
    commentId: replyId,
    root: comment(rootId, { totalReplies: 1 }),
    reply: comment(replyId),
  }));
  h.render();
  h.host.flush();
  await settle();
  const card = find(h.render(), (node) => node.type === "card");
  assert.equal(card.props.notificationTarget.commentId, replyId);
  assert.equal(card.props.notificationTarget.reply._id, replyId);
  assert.equal(h.inserts.length, 1);
  assert.equal(h.calls(), 1);
  h.host.unmount();
});
test("lookup failures show retry and late results after leaving cannot inject comments", async () => {
  let attempt = 0;
  const h = thread(async () =>
    ++attempt === 1
      ? { status: "error", message: "Offline" }
      : { status: "missing" },
  );
  h.render();
  h.host.flush();
  await settle();
  find(
    h.render(),
    (node) =>
      node.type === "button" &&
      node.props.children === "Try finding comment again",
  ).props.onClick();
  h.render();
  h.host.flush();
  await settle();
  assert.equal(h.calls(), 2);
  assert.equal(h.inserts.length, 0);
  assert.ok(JSON.stringify(h.render()).includes("no longer available"));
  h.host.unmount();
  let resolve;
  const late = thread(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  late.render();
  late.host.flush();
  late.host.unmount();
  resolve({
    status: "found",
    commentId: replyId,
    root: comment(rootId),
    reply: comment(replyId),
  });
  await settle();
  assert.equal(late.inserts.length, 0);
  assert.equal(late.host.lateWrites(), 0);
});
test("a notification expands the reply thread and seeds the exact reply without highlighting its parent", () => {
  const host = hooks();
  const seeded = [];
  const mockPages = {
    items: [comment(replyId)],
    prepend: (item) => seeded.push(item),
    refresh() {},
    loading: false,
    error: "",
    hasMore: false,
  };
  const Component = load("components/cards/CommentCard.tsx", {
    react: host.react,
    "react/jsx-runtime": jsx,
    "@/actions/comment.action": {},
    "@/context/AuthProvider": {
      useUserContext: () => ({ user: { currentUserId: viewer } }),
    },
    "@/lib/hooks/useCommentPages": { useCommentPages: () => mockPages },
    "@/components/ui/button": { Button: "button" },
    "./CommentCardBody": "body",
  }).default;
  const props = {
    commentDetails: comment(rootId, { totalReplies: 1 }),
    onReply() {},
    notificationTarget: { commentId: replyId, reply: comment(replyId) },
  };
  const render = () => host.render(() => Component(props));
  render();
  host.flush();
  const tree = render();
  assert.equal(
    find(tree, (node) => node.type === "body").props.highlighted,
    false,
  );
  const replies = find(
    tree,
    (node) => typeof node.type === "function" && node.type.name === "Replies",
  );
  assert.ok(replies);
  host.reset();
  const replyTree = host.render(() => replies.type(replies.props));
  host.flush();
  assert.equal(seeded[0]._id, replyId);
  assert.equal(
    find(replyTree, (node) => node.type === "body").props.highlighted,
    true,
  );
  host.unmount();
});
test("the exact comment scrolls into view, receives focus and loses its pink highlight after six seconds", () => {
  const host = hooks(),
    scrolls = [],
    focuses = [],
    timers = [],
    cleared = [];
  const Component = load(
    "components/cards/CommentCardBody.tsx",
    {
      react: host.react,
      "react/jsx-runtime": jsx,
      "next/link": "link",
      "../others/UserProfileImg": "avatar",
      "@/components/others/LinkedText": "text",
      "@/context/AuthProvider": {
        useUserContext: () => ({ user: { currentUserId: viewer } }),
      },
      "@/actions/comment.action": {},
      "lucide-react": {},
      "date-fns": { format: () => "date" },
      sonner: { toast: {} },
    },
    {
      window: {
        requestAnimationFrame: (callback) => {
          callback();
          return 1;
        },
        cancelAnimationFrame() {},
        matchMedia: () => ({ matches: true }),
        setTimeout: (callback, ms) => {
          timers.push({ callback, ms });
          return timers.length;
        },
        clearTimeout: (id) => cleared.push(id),
      },
    },
  ).default;
  let highlighted = true;
  const render = () =>
    host.render(() =>
      Component({
        commentDetails: comment(replyId),
        isReply: true,
        highlighted,
      }),
    );
  const initial = render();
  initial.props.ref.current = {
    scrollIntoView: (value) => scrolls.push(value),
    focus: (value) => focuses.push(value),
  };
  host.flush();
  assert.equal(render().props["data-notification-highlight"], true);
  assert.deepEqual(plain(scrolls), [{ behavior: "auto", block: "center" }]);
  assert.deepEqual(plain(focuses), [{ preventScroll: true }]);
  assert.equal(timers[0].ms, 6000);
  timers[0].callback();
  assert.equal(render().props["data-notification-highlight"], undefined);
  highlighted = false;
  render();
  host.flush();
  host.unmount();
  assert.ok(cleared.length);
});
