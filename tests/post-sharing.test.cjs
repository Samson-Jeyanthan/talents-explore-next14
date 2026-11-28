const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function load(file, mocks = {}, globals = {}) {
  const testModule = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    {
      module: testModule,
      exports: testModule.exports,
      require: (name) => mocks[name] || require(name),
      URL,
      URLSearchParams,
      Error,
      ...globals,
    },
  );
  return testModule.exports;
}
const sharing = load("lib/utils/postSharing.ts");
const post = { id: "6aff08a32e63b493d0e6e337", title: "Title & details ðŸŽ¬" };

for (const topPost of [false, true]) {
  test(`${topPost ? "overview Top Posts" : "profile post tabs"} expose sharing outside the post navigation link`, () => {
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const requests = [];
    const Card = load(`components/cards/${topPost ? "TopPostCard" : "AllPostCard"}.tsx`, {
      "react/jsx-runtime": require("react/jsx-runtime"),
      "next/link": ({ children, ...props }) => React.createElement("a", props, children),
      "next/image": ({ unoptimized, ...props }) => React.createElement("img", props),
      "../others/MotionDiv": { MotionDiv: ({ children, className }) => React.createElement("div", { className }, children) },
      "@/components/buttons/SharePostButton": (props) => {
        requests.push(props);
        return React.createElement("button", { type: "button", "aria-label": "Share post" }, props.label);
      },
      "@/components/others/ExpandableDescription": ({ text }) => React.createElement("p", {}, text),
      "@/public/assets/svgs": { StarIcon: () => null, PinIcon: () => null, MultiPostIcon: () => null },
      "react-icons/go": { GoDotFill: () => null },
      "react-icons/fa6": { FaLocationDot: () => null },
      "../options": { PostOptions: () => null },
      "../others": { RenderTag: () => null },
      "@/lib/utils/profile-feed": { profilePostThumbnail: () => "/assets/images/default-profile-cover-img.png" },
    }).default;
    const data = { _id: post.id, about: { title: post.title, description: "QA description" },
      author: { _id: "111111111111111111111111" }, media: [], postRating: 4, numberOfRating: 2 };
    const html = renderToStaticMarkup(React.createElement(Card, {
      ...(topPost ? { userTopPostCard: data } : { allPostCard: data }), index: 0,
    }));
    assert.equal(requests.length, 1);
    assert.equal(requests[0].postId, post.id);
    assert.equal(requests[0].title, post.title);
    assert.equal(requests[0].label, "Share");
    assert.ok(html.includes(`href="/post/${post.id}"`));
    assert.ok(html.includes('aria-label="Share post">Share</button>'));
    const stack = [];
    for (const tag of html.matchAll(/<(\/?)(a|button)\b[^>]*>/g)) {
      if (tag[1]) assert.equal(stack.pop(), tag[2]);
      else {
        assert.equal(stack.includes("a"), false, "Sharing and detail links must never be nested inside a card anchor");
        stack.push(tag[2]);
      }
    }
    assert.equal(stack.length, 0);
  });
}

test("post and shared-link sharing use the current site post route without query parameters", () => {
  const data = sharing.getPostShareData(
    "http://localhost:3000/home?q=old",
    post,
  );
  assert.equal(data.url, `http://localhost:3000/post/${post.id}`);
  assert.equal(data.title, post.title);
  assert.equal(
    sharing.getPostShareData("https://talentsexplore.com", post).url,
    `https://talentsexplore.com/post/${post.id}`,
  );
  assert.throws(() => sharing.getPostShareData("javascript:alert(1)", post));
  assert.throws(() =>
    sharing.getPostShareData("https://example.com", {
      ...post,
      id: "../logout",
    }),
  );
});

test("supported native sharing receives the title and post URL without touching clipboard", async () => {
  const data = sharing.getPostShareData("https://example.com", post);
  const calls = [];
  const result = await sharing.sharePostLink(data, {
    canShare: (value) => value.url === data.url,
    share: async (value) => calls.push(value),
    clipboard: { writeText: () => assert.fail("unnecessary clipboard write") },
  });
  assert.equal(result, "shared");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, data.url);
  assert.equal(calls[0].title, post.title);
});

test("native dismissal is quiet and never copies the link", async () => {
  const error = Object.assign(new Error("User cancelled"), {
    name: "AbortError",
  });
  const result = await sharing.sharePostLink(
    sharing.getPostShareData("https://example.com", post),
    {
      share: async () => {
        throw error;
      },
      clipboard: { writeText: () => assert.fail("cancel must not copy") },
    },
  );
  assert.equal(result, "cancelled");
});

test("unsupported or failed native sharing copies the link only after clipboard success", async () => {
  const data = sharing.getPostShareData("https://example.com", post);
  for (const native of [
    {},
    {
      canShare: () => false,
      share: () => assert.fail("unsupported native share"),
    },
    {
      share: async () => {
        throw new Error("Not supported");
      },
    },
    {
      canShare: () => {
        throw new Error("Unavailable");
      },
      share: async () => {},
    },
  ]) {
    const copied = [];
    const result = await sharing.sharePostLink(data, {
      ...native,
      clipboard: { writeText: async (url) => copied.push(url) },
    });
    assert.equal(result, "copied");
    assert.deepEqual(copied, [data.url]);
  }
});

test("unavailable and denied clipboard access return a manual-copy fallback", async () => {
  for (const browser of [
    {},
    {
      clipboard: {
        writeText: async () => {
          throw new Error("Not allowed");
        },
      },
    },
  ]) {
    assert.equal(
      await sharing.copyPostLink("https://example.com/post/id", browser),
      "manual",
    );
    assert.equal(
      await sharing.sharePostLink(
        { title: "Title", url: "https://example.com/post/id" },
        browser,
      ),
      "manual",
    );
  }
});

test("chat handoff preserves special characters and validates incoming post identifiers", () => {
  const params = new URLSearchParams(sharing.postShareParams(post));
  const parsed = sharing.readSharedPost(Object.fromEntries(params));
  assert.equal(parsed.id, post.id);
  assert.equal(parsed.title, post.title);
  assert.equal(sharing.readSharedPost({ sharePost: [post.id] }), undefined);
  assert.equal(
    sharing.readSharedPost({ sharePost: "https://evil.example" }),
    undefined,
  );
  assert.equal(
    sharing.readSharedPost({ sharePost: post.id, shareTitle: "a".repeat(1000) })
      .title.length,
    300,
  );
  assert.equal(
    sharing.sharedPostDraft("https://example.com", post),
    `${post.title}\nhttps://example.com/post/${post.id}`,
  );
});

test("consuming a chat share removes only share parameters, preserving conversation state and hash", () => {
  const clean = sharing.removeShareParams(
    `https://example.com/chat/room?type=group&${sharing.postShareParams(post)}#latest`,
  );
  assert.equal(clean, "/chat/room?type=group#latest");
  assert.equal(
    sharing.readSharedPost(
      Object.fromEntries(
        new URLSearchParams(new URL(clean, "https://example.com").search),
      ),
    ),
    undefined,
  );
});

test("profile sharing preserves the canonical profile route through chat selection and cleanup", () => {
  const profile = { id: post.id, title: "Ignored private name", profileUsername: "qa.user" };
  const params = sharing.postShareParams(profile);
  const parsed = sharing.readSharedPost(Object.fromEntries(new URLSearchParams(params)));
  assert.equal(parsed.profileUsername, "qa.user");
  assert.equal(parsed.title, "@qa.user");
  assert.equal(sharing.getPostShareData("https://example.com/home?old=true", parsed).url, `https://example.com/profile/qa.user/${post.id}`);
  assert.equal(sharing.sharedPostDraft("https://example.com", parsed), `@qa.user\nhttps://example.com/profile/qa.user/${post.id}`);
  assert.equal(sharing.removeShareParams(`https://example.com/chat/room?type=group&${params}#latest`), "/chat/room?type=group#latest");
  for (const username of ["", "../home", "a/b", "a?x=y", "user\nname", "..", " "]) {
    assert.equal(sharing.readSharedPost({ shareProfile: post.id, shareUsername: username }), undefined);
    assert.throws(() => sharing.getPostShareData("https://example.com", { ...profile, profileUsername: username }));
  }
  assert.equal(sharing.readSharedPost({ shareProfile: [post.id], shareUsername: "qa" }), undefined);
});

test("profile share dialog copies and natively shares the profile URL and hands it to TE chat", async () => {
  const cells = [], copied = [], native = [], messages = [];
  let cursor = 0;
  const Component = load("components/buttons/SharePostButton.tsx", {
    react: {
      useState(initial) { const i = cursor++; if (!(i in cells)) cells[i] = initial; return [cells[i], value => { cells[i] = value; }]; },
      useRef(initial) { return cells[cursor++] ||= { current: initial }; },
    },
    "react/jsx-runtime": { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    "next/link": "a", "lucide-react": {}, "@/public/assets/svgs": {},
    "@/lib/utils": { cn: (...classes) => classes.filter(Boolean).join(" ") },
    "@/lib/utils/postSharing": sharing,
    "@/components/ui/dialog": { Dialog: "dialog", DialogTrigger: "trigger", DialogContent: "content", DialogTitle: "heading", DialogClose: "close", DialogDescription: "description" },
    "@/components/ui/button": { Button: "button" }, "@/components/ui/input": { Input: "input" },
    sonner: { toast: { success: message => messages.push(message), error: message => messages.push(message) } },
  }, {
    window: { location: { origin: "https://example.com" } },
    navigator: { clipboard: { writeText: async text => copied.push(text) }, share: async data => native.push(data) },
  }).default;
  const render = () => { cursor = 0; return Component({ postId: post.id, profileUsername: "qa.user", label: "Share profile" }); };
  const all = n => !n || typeof n !== "object" ? [] : Array.isArray(n) ? n.flatMap(all) : [n, ...all(n.props?.children)];
  render().props.onOpenChange(true);
  let tree = render();
  assert.ok(all(tree).some(n => n.props?.["aria-label"] === "Share profile"));
  assert.equal(all(tree).find(n => n.type === "input").props.value, `https://example.com/profile/qa.user/${post.id}`);
  const link = all(tree).find(n => n.type === "a").props.href;
  assert.equal(sharing.readSharedPost(Object.fromEntries(new URL(link, "https://example.com").searchParams)).profileUsername, "qa.user");
  await all(tree).find(n => n.type === "button" && n.props.className === "shad-button_primary").props.onClick();
  assert.deepEqual(copied, [`https://example.com/profile/qa.user/${post.id}`]);
  assert.equal(messages[0], "Profile link copied");
  tree = render();
  await all(tree).find(n => n.type === "button" && n.props.className === "shad-button_secondary justify-start" && !n.props.asChild).props.onClick();
  assert.equal(native[0].url, copied[0]);
  assert.equal(native[0].title, "@qa.user");
});

test("only talent headers expose profile sharing for owners, visitors and signed-out viewers", () => {
  const React = require("react"), { renderToStaticMarkup } = require("react-dom/server");
  const connections = load("lib/utils/connections.ts");
  const privacy = load("lib/utils/profilePrivacy.ts", { "./connections": connections });
  const userData = { _id: post.id, userName: "qa.user", personalInfo: {}, privacySettings: { profileView: "NO_ONE" } };
  for (const normal of [false, true]) for (const owner of [false, true]) for (const signedIn of [false, true]) {
    const requests = [];
    const Share = load("components/buttons/ShareProfileButton.tsx", {
      "react/jsx-runtime": require("react/jsx-runtime"),
      "./SharePostButton": props => { requests.push(props); return React.createElement("button", { "aria-label": "Share profile" }, props.label); },
    }).default;
    const Header = load(`components/widgets/profile/${normal ? "NormalUserProfileHeader" : "ProfileHeader"}.tsx`, {
      "react/jsx-runtime": require("react/jsx-runtime"),
      "next/image": props => React.createElement("img", props),
      "next/link": ({ children, ...props }) => React.createElement("a", props, children),
      "next/navigation": { useRouter: () => ({ push() {} }), usePathname: () => "/profile/qa.user/id" },
      "../../ui/button": { Button: props => React.createElement("button", props) },
      "../../options": { ProfileOptions: () => null }, "../../modals": { PhotoViewModal: () => null },
      "../../ui/dialog": { Dialog: () => null }, "../../modals/ConnectionListModal": () => null,
      "../ChatLauncher": () => null, "@/components/buttons/ConnectionButton": () => null,
      "@/components/inputs": { StarRating: () => null },
      "@/components/others/LinkedText": () => null,
      "@/context/AuthProvider": { useUserContext: () => ({ user: { currentUserId: signedIn ? "viewer" : "" } }) },
      "@/lib/utils/profilePrivacy": privacy, "@/lib/utils/connections": connections,
      "@/components/buttons/ShareProfileButton": Share,
    }).default;
    const html = renderToStaticMarkup(React.createElement(Header, { userData, isOwnProfile: owner }));
    assert.equal(html.includes('aria-label="Share profile"'), !normal);
    assert.equal(requests.length, normal ? 0 : 1);
    if (!normal) {
      assert.equal(requests[0].postId, post.id);
      assert.equal(requests[0].profileUsername, "qa.user");
    }
  }
});

function composerHarness(sharedPost) {
  const state = [];
  const effects = [];
  let cursor = 0;
  let firstRender = true;
  const sends = [];
  const history = [];
  const react = {
    useState: (initial) => {
      const index = cursor++;
      if (firstRender) state[index] = initial;
      return [
        state[index],
        (next) => {
          state[index] = typeof next === "function" ? next(state[index]) : next;
        },
      ];
    },
    useRef: (initial) => {
      const index = cursor++;
      if (firstRender) state[index] = { current: initial };
      return state[index];
    },
    useEffect: (callback) => {
      if (firstRender) effects.push(callback);
    },
  };
  const exported = load(
    "components/widgets/chat/ChatComposer.tsx",
    {
      react,
      "react/jsx-runtime": {
        jsx: (type, props) => ({ type, props }),
        jsxs: (type, props) => ({ type, props }),
      },
      "lucide-react": {},
      "@/components/ui/button": {},
      "@/lib/validations/chat.validation": load(
        "lib/validations/chat.validation.ts",
      ),
      "@/lib/utils/chatMedia": {},
      "@/lib/utils/uploadFile": {},
      "@/lib/utils/postSharing": sharing,
    },
    {
      window: {
        location: {
          origin: "https://example.com",
          href: `https://example.com/chat/room?type=chat&${sharing.postShareParams(sharedPost || post)}`,
        },
        history: {
          state: { retained: true },
          replaceState: (...args) => history.push(args),
        },
      },
    },
  );
  function render() {
    cursor = 0;
    const tree = exported.default({
      roomId: "room",
      userName: "tester",
      sharedPost,
      onTyping() {},
      onSend: async (payload) => {
        sends.push(payload);
        return { success: true };
      },
    });
    firstRender = false;
    return tree;
  }
  return { render, effects, sends, history };
}

test("profile chat sharing opens an editable draft without automatically sending it", () => {
  const profile = { id: post.id, title: "@qa.user", profileUsername: "qa.user" };
  const h = composerHarness(profile);
  h.render(); h.effects.forEach(effect => effect());
  const input = find(h.render(), "textarea");
  assert.equal(input.props.value, `@qa.user\nhttps://example.com/profile/qa.user/${post.id}`);
  assert.equal(h.sends.length, 0);
  assert.equal(h.history[0][2], "/chat/room?type=chat");
});

function find(tree, type) {
  if (!tree || typeof tree !== "object") return;
  if (tree.type === type) return tree;
  const children = tree.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const result = find(child, type);
    if (result) return result;
  }
}

test("opening a shared post prefills an editable composer once, never sending automatically", async () => {
  const h = composerHarness(post);
  h.render();
  h.effects.forEach((effect) => effect());
  let tree = h.render();
  assert.equal(
    find(tree, "textarea").props.value,
    `${post.title}\nhttps://example.com/post/${post.id}`,
  );
  assert.equal(h.sends.length, 0);
  assert.equal(h.history[0][2], "/chat/room?type=chat");
  assert.equal(h.history[0][0].retained, true);
  find(tree, "textarea").props.onChange({
    target: { value: "My edited post link" },
  });
  tree = h.render();
  await tree.props.onSubmit({ preventDefault() {} });
  assert.equal(h.sends.length, 1);
  assert.equal(h.sends[0].content, "My edited post link");
  assert.equal(find(h.render(), "textarea").props.value, "");
  h.effects[0]();
  assert.equal(find(h.render(), "textarea").props.value, "");
});

test("share prefill preserves an existing draft and ordinary chat starts empty", () => {
  const h = composerHarness(post);
  find(h.render(), "textarea").props.onChange({
    target: { value: "Already typing" },
  });
  h.effects.forEach((effect) => effect());
  assert.equal(find(h.render(), "textarea").props.value, "Already typing");
  const ordinary = composerHarness(undefined);
  ordinary.render();
  ordinary.effects.forEach((effect) => effect());
  assert.equal(find(ordinary.render(), "textarea").props.value, "");
  assert.equal(ordinary.history.length, 0);
});

test("choosing a direct or group conversation preserves the shared post and special-character title", () => {
  for (const content of [post, { id: post.id, title: "@qa.user", profileUsername: "qa.user" }]) {
  for (const tab of ["chat", "group"]) {
    const dashboard = load("components/widgets/chat/ChatDashboard.tsx", {
      react: {
        useState: (initial) => [initial === "chat" ? tab : initial, () => {}],
        useMemo: (callback) => callback(),
        useCallback: (callback) => callback,
        useRef: (value) => ({ current: value }),
        useEffect() {},
        useTransition: () => [false, () => {}],
      },
      "react/jsx-runtime": {
        jsx: (type, props) => ({ type, props }),
        jsxs: (type, props) => ({ type, props }),
      },
      "next/link": "a",
      "lucide-react": {},
      "date-fns": {},
      "@/components/others/UserProfileImg": {},
      "@/components/ui/button": {},
      "@/lib/utils/postSharing": sharing,
      "@/lib/utils/chat-session": {},
    });
    const view = dashboard.default({
      accountId: "qa-account",
      isTalent: true,
      initialChats: [
        { roomId: "direct-room", member: [{ userName: "Test user" }] },
      ],
      initialRequests: [],
      initialGroups: [{ roomId: "group-room", title: "Test group" }],
      initialUnreadCount: { oneToOne: 0, group: 0, request: 0 },
      sharedPost: content,
    });
    const tree = view.type(view.props);
    const links = [];
    function visit(node) {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        node.forEach(visit);
        return;
      }
      if (node.type === "a") links.push(node.props.href);
      visit(node.props?.children);
    }
    visit(tree);
    const room = tab === "chat" ? "direct-room" : "group-room";
    const url = new URL(
      links.find((link) => link.startsWith(`/chat/${room}?`)),
      "https://example.com",
    );
    assert.equal(url.searchParams.get("type"), tab);
    const parsed = sharing.readSharedPost(Object.fromEntries(url.searchParams));
    assert.equal(parsed.id, content.id);
    assert.equal(parsed.title, content.title);
    assert.equal(parsed.profileUsername, content.profileUsername);
    assert(links.includes("/chat"));
  }
  }
});
