const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm"), ts = require("typescript");
function load(file, mocks = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, {
    module, exports: module.exports, require: name => mocks[name] || {}, URL,
    process: { env: { NEXT_PUBLIC_BACKEND_URL: "https://backend.test" } },
    console: { error() {} },
  });
  return module.exports;
}
const policy = load("lib/utils/profilePrivacy.ts", { "./connections": load("lib/utils/connections.ts") });
const schemas = load("lib/utils/privacy-settings.ts", { zod: require("zod"), "./profilePrivacy": policy });
const plain = value => JSON.parse(JSON.stringify(value));
const jsx = (type, props) => ({ type, props });
function nodes(tree) {
  if (!tree || typeof tree !== "object") return [];
  return Array.isArray(tree) ? tree.flatMap(nodes) : [tree, ...nodes(tree.props?.children)];
}
function screen(slug = "privacy/profile", initialPrivacy = {}, links = [], action = async () => ({ status: "7400" })) {
  const cells = [], calls = [], messages = [];
  let cursor = 0, effects = [];
  const props = { slugPath: slug, initialPrivacy, initialNotification: {}, currentUser: { _id: "one", isTalent: true, morePersonalInfo: { socialLinks: links } } };
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in cells)) cells[i] = typeof initial === "function" ? initial() : initial;
      return [cells[i], value => { cells[i] = typeof value === "function" ? value(cells[i]) : value; }];
    },
    useRef(value) { return cells[cursor++] ||= { current: value }; },
    useEffect(fn, deps) {
      const i = cursor++, old = cells[i];
      if (!old || deps.some((v, index) => !Object.is(v, old.deps[index]))) {
        cells[i] = { deps };
        effects.push(() => { old?.cleanup?.(); cells[i].cleanup = fn(); });
      }
    },
    useTransition: () => [false, fn => fn()],
  };
  const Component = load("components/widgets/settings/SettingsScreen.tsx", {
    react, "react/jsx-runtime": { jsx, jsxs: jsx }, "@/lib/utils/profilePrivacy": policy,
    "@/context/AuthProvider": { useUserContext: () => ({ user: { isTalent: true }, setUser() {} }) },
    "@/actions/settings.action": Object.fromEntries(["updatePrivacySettingsAction", "updateSocialLinksPrivacyAction"].map(key => [key, payload => { calls.push(plain(payload)); return action(payload); }])),
    sonner: { toast: { error: m => messages.push(m), success: m => messages.push(m) } },
  }).default;
  const render = () => { cursor = 0; const tree = Component(props), pending = effects; effects = []; pending.forEach(fn => fn()); return tree; };
  render();
  return { props, calls, messages, render,
    control: title => nodes(render()).find(n => n.props?.title === title && (n.props.onToggle || n.props.onChange)),
  };
}

test("social switches save each provider off and on, retain raw API type, and expose checked state", async () => {
  for (const [type, title] of [["Facebook", "Facebook"], ["instagram", "Instagram"], ["linkedin", "LinkedIn"]]) {
    const h = screen(undefined, {}, [{ type, url: `https://${title.toLowerCase()}.com/qa`, show: true }]);
    await h.control(title).props.onToggle();
    assert.equal(h.control(title).props.value, false);
    await h.control(title).props.onToggle();
    assert.equal(h.control(title).props.value, true);
    assert.deepEqual(h.calls.map(p => [p[0].type, p[0].show]), [[type, false], [type, true]]);
    const row = h.control(title), button = nodes(row.type(row.props)).find(n => n.props?.role === "switch");
    assert.equal(button.props["aria-checked"], true);
    assert.equal(button.props["aria-label"], title);
  }
});
test("privacy save locks survive the async request and reject duplicate/stale clicks", async () => {
  let finish;
  const h = screen(undefined, {}, [{ type: "facebook", url: "https://facebook.com/qa" }], () => new Promise(resolve => { finish = resolve; }));
  const stale = h.control("Facebook");
  const pending = stale.props.onToggle();
  stale.props.onToggle();
  assert.equal(h.calls.length, 1);
  assert.equal(h.control("Facebook").props.disabled, true);
  assert.equal(h.control("Email").props.disabled, true);
  const shell = nodes(h.render()).find(n => n.type?.name === "PageShell");
  assert.equal(shell.props.saving, true);
  assert.ok(nodes(shell.type(shell.props)).some(n => n.props?.role === "status" && n.props.className.includes("left-1/2")));
  finish({ status: "7400" }); await pending;
  assert.equal(h.control("Facebook").props.value, false);
  assert.equal(h.control("Facebook").props.disabled, false);
});
test("returned and thrown save failures restore field state and allow retry", async () => {
  for (const fail of [() => ({ status: "7401" }), () => { throw Error("Network"); }]) {
    const h = screen(undefined, { email: true }, [{ type: "facebook", url: "https://facebook.com/qa", show: true }], fail);
    await h.control("Email").props.onToggle();
    assert.equal(h.control("Email").props.value, true);
    await h.control("Facebook").props.onToggle();
    assert.equal(h.control("Facebook").props.value, true);
    assert.equal(h.control("Facebook").props.disabled, false);
    assert.equal(h.messages.length, 2);
  }
});
test("late responses cannot change the next account's privacy state", async () => {
  let finish;
  const h = screen(undefined, {}, [{ type: "facebook", url: "https://facebook.com/old", show: true }], () => new Promise(r => { finish = r; }));
  const pending = h.control("Facebook").props.onToggle();
  h.props.currentUser = { _id: "two", isTalent: true, morePersonalInfo: { socialLinks: [{ type: "facebook", url: "https://facebook.com/new", show: true }] } };
  h.render(); finish({ status: "7400" }); await pending;
  assert.equal(h.control("Facebook").props.value, true);
  assert.equal(h.messages.length, 0);
});
test("all basic fields and mobile visibility controls submit their exact API keys", async () => {
  for (const [key, title] of Object.entries({ firstName: "First name", lastName: "Last name", gender: "Gender", dob: "Date of birth", location: "Location", language: "Language", email: "Email", phone: "Phone number" })) {
    const h = screen(undefined, { [key]: true });
    await h.control(title).props.onToggle();
    assert.deepEqual(h.calls, [{ [key]: false }]);
    assert.equal(h.control(title).props.value, false);
  }
  for (const [slug, title, key] of [
    ["profile", "Post View", "postView"], ["profile", "Share Link View", "postShare"],
    ["comments-tags", "Comments", "postComments"], ["comments-tags", "Tag / Mention", "mention"],
    ["star-ratings", "Post Rating", "postRating"], ["star-ratings", "Profile Rating", "profileRating"],
    ["following-followers", "Followers", "followers"], ["following-followers", "Following", "followings"],
  ]) for (const value of ["NO_ONE", "FOLLOW", "EVERY_ONE"]) {
    const h = screen(`privacy/${slug}`);
    await h.control(title).props.onChange(value);
    assert.deepEqual(h.calls, [{ [key]: value }]);
    assert.equal(h.control(title).props.value, value);
  }
  const h = screen("privacy/messages", { messageRequest: true });
  await h.control("New Message Requests").props.onChange(false);
  assert.deepEqual(h.calls, [{ messageRequest: false }]);
  assert.equal(screen().control("Profile View"), undefined);
});
test("settings and public social visibility agree for legacy and absent flags", () => {
  for (const [flag, value] of [["show", "false"], ["isShow", false], ["visible", 0]]) {
    const link = { platform: "Instagram", url: "https://instagram.com/qa", [flag]: value };
    assert.equal(screen(undefined, {}, [link]).control("Instagram").props.value, false);
    assert.equal(policy.getVisibleSocialLinks({ morePersonalInfo: { socialLinks: [link] } }, false).length, 0);
    assert.equal(policy.getVisibleSocialLinks({ morePersonalInfo: { socialLinks: [link] } }, true).length, 1);
  }
  assert.equal(screen(undefined, {}, [{ url: "https://facebook.com/qa" }]).control("Facebook").props.value, true);
  assert.equal(screen().control("Facebook").props.disabled, true);
});
test("visibility distinguishes owners, followers and strangers for every enum", () => {
  for (const key of schemas.PRIVACY_VISIBILITY_KEYS) for (const value of ["NO_ONE", "FOLLOW", "EVERY_ONE"]) for (const owner of [false, true]) for (const following of [false, true]) {
    assert.equal(policy.canViewByVisibility({ privacySettings: { [key]: value }, isFollowing: following }, key, owner), owner || value === "EVERY_ONE" || (value === "FOLLOW" && following));
  }
  for (const key of schemas.PRIVACY_BOOLEAN_KEYS.filter(k => k !== "messageRequest")) {
    assert.equal(policy.canViewBooleanField({ privacySettings: { [key]: "false" } }, key, false), false);
    assert.equal(policy.canViewBooleanField({ privacySettings: { [key]: true, profileView: "NO_ONE" } }, key, false), false);
    assert.equal(policy.canViewBooleanField({ privacySettings: { [key]: false } }, key, true), true);
  }
});
test("Shared Links follow postShare while Credits follow postView, including overall privacy", () => {
  let p = policy.getProfileVisibilityState({ isTalent: true, permissions: { canShare: true }, privacySettings: { postShare: "NO_ONE" } }, false);
  assert.equal(p.canViewSharedLinks, false); assert.equal(p.canViewSharedPosts, true);
  p = policy.getProfileVisibilityState({ isTalent: true, privacySettings: { postView: "NO_ONE" } }, false);
  assert.equal(p.canViewSharedLinks, true); assert.equal(p.canViewSharedPosts, false);
  p = policy.getProfileVisibilityState({ isTalent: true, privacySettings: { profileView: "NO_ONE" } }, false);
  for (const key of ["canViewProfile", "canViewSharedLinks", "canViewSharedPosts", "canViewFollowers", "canViewFollowings", "canViewProfileRatings"]) assert.equal(p[key], false);
});
test("post-level denials override author-level comment and rating allowances", () => {
  const post = { author: { permissions: { canComment: true, canRatePosts: true } }, permissions: { canComment: false, canRatePost: false } };
  const p = policy.getPostVisibilityState(post, false);
  assert.equal(p.canCommentOnPosts, false); assert.equal(p.canRatePosts, false);
  const own = policy.getPostVisibilityState(post, true);
  assert.equal(own.canCommentOnPosts, true);
});
function api(reply = { status: "7400", response: { email: true } }) {
  const calls = [], invalidated = [];
  const actions = load("actions/settings.action.tsx", {
    axios: { get: async () => ({ data: reply }), put: async (...args) => { calls.push(args); return { data: reply }; } },
    "@/lib/utils/privacy-settings": schemas, "@/lib/utils/profilePrivacy": policy,
    "@/lib/session": { getAuthHeaders: async () => ({ Authorization: "Bearer fresh" }) },
    "./auth.action": { getUserPersonalInfoAction: async () => ({ status: "7400", response: { _id: "one", isTalent: true, morePersonalInfo: { socialLinks: [{ type: "facebook", url: "https://facebook.com/qa" }] } } }) },
    "next/cache": { revalidatePath: (...args) => invalidated.push(args) },
    "next/dist/client/components/redirect": { isRedirectError: () => false },
  });
  return { actions, calls, invalidated };
}
test("privacy actions validate payloads and refresh views only after saved changes", async () => {
  const h = api();
  for (const payload of [{}, { arbitrary: true }, { email: "false" }, { postView: "INVALID" }]) assert.equal((await h.actions.updatePrivacySettingsAction(payload)).status, "7401");
  assert.equal(h.calls.length, 0);
  assert.equal((await h.actions.updatePrivacySettingsAction({ email: false })).status, "7400");
  assert.equal(h.calls[0][2].headers.Authorization, "Bearer fresh");
  assert.equal(h.calls[0][2].timeout, 15000);
  assert.ok(h.invalidated.length > 0);
  const rejected = api({ status: "7401" });
  await rejected.actions.updatePrivacySettingsAction({ email: false });
  assert.equal(rejected.invalidated.length, 0);
});
test("social action only updates connected links belonging to the current account", async () => {
  const h = api();
  for (const payload of [[{ type: "facebook", url: "https://facebook.com/other", show: false }], [{ type: "facebook", url: "https://facebook.com/qa", show: "false" }], []]) assert.equal((await h.actions.updateSocialLinksPrivacyAction(payload)).status, "7401");
  assert.equal(h.calls.length, 0);
  assert.equal((await h.actions.updateSocialLinksPrivacyAction([{ type: "facebook", url: "https://facebook.com/qa", show: false }])).status, "7400");
  assert.equal(h.calls[0][1][0].show, false);
});

test("replacement-style social API preserves every other link through independent toggles", async () => {
  let links = [
    { type: "facebook", url: "https://facebook.com/qa", show: true },
    { type: "instagram", url: "https://instagram.com/qa", show: true },
    { type: "linkedin", url: "https://linkedin.com/in/qa", show: false },
    { type: "website", url: "https://example.com", isShow: false },
  ];
  const originalUrls = links.map(link => link.url);
  const actions = load("actions/settings.action.tsx", {
    axios: { put: async (url, payload) => {
      assert.ok(url.endsWith("/user/privacy/socialLinks"));
      links = plain(payload); // Model a backend that replaces its saved array.
      return { data: { status: "7400" } };
    } },
    "@/lib/utils/privacy-settings": schemas, "@/lib/utils/profilePrivacy": policy,
    "@/lib/session": { getAuthHeaders: async () => ({ Authorization: "Bearer fresh" }) },
    "./auth.action": { getUserPersonalInfoAction: async () => ({ status: "7400", response: { _id: "one", isTalent: true, morePersonalInfo: { socialLinks: plain(links) } } }) },
    "next/cache": { revalidatePath() {} },
    "next/dist/client/components/redirect": { isRedirectError: () => false },
  });
  const toggle = async (type, show) => {
    const link = links.find(link => link.type === type);
    const result = await actions.updateSocialLinksPrivacyAction([{ type, url: link.url, show }]);
    assert.equal(result.status, "7400");
    assert.deepEqual(links.map(link => link.url), originalUrls);
    assert.deepEqual(plain(result.socialLinks), links);
  };
  await toggle("facebook", false);
  assert.deepEqual(links.map(link => link.show), [false, true, false, false]);
  await toggle("facebook", true);
  await toggle("linkedin", true);
  assert.deepEqual(links.map(link => link.show), [true, true, true, false]);
  // A newer change from another device must be preserved by the fresh read.
  links[1].show = false;
  await toggle("facebook", false);
  assert.deepEqual(links.map(link => link.show), [false, false, true, false]);
});

test("settings uses the complete saved social snapshot and keeps other providers available", async () => {
  const links = [
    { type: "facebook", url: "https://facebook.com/qa", show: true },
    { type: "instagram", url: "https://instagram.com/qa", show: true },
    { type: "linkedin", url: "https://linkedin.com/in/qa", show: false },
  ];
  const h = screen(undefined, {}, links, async payload => {
    const change = payload[0];
    links.find(link => link.type === change.type).show = change.show;
    return { status: "7400", socialLinks: plain(links) };
  });
  await h.control("Facebook").props.onToggle();
  assert.equal(h.control("Facebook").props.value, false);
  assert.equal(h.control("Instagram").props.value, true);
  assert.equal(h.control("LinkedIn").props.disabled, false);
  await h.control("LinkedIn").props.onToggle();
  assert.equal(h.control("LinkedIn").props.value, true);
  assert.equal(h.control("Instagram").props.value, true);
  await h.control("Facebook").props.onToggle();
  assert.equal(h.control("Facebook").props.value, true);
  assert.equal(h.control("LinkedIn").props.value, true);
});
test("failed or malformed privacy reads cannot render invented editable settings", async () => {
  for (const reply of [{ status: "7401" }, { status: "7400", response: {} }, { status: "7400", response: { email: "garbage" } }]) assert.equal(await api(reply).actions.getPrivacySettingsAction(), null);
  assert.equal((await api({ status: "7400", response: { email: "false" } }).actions.getPrivacySettingsAction()).email, false);
  const Page = load("app/(root)/settings/[[...slug]]/page.tsx", {
    "@/lib/session": { getAuthHeaders: async () => ({ Authorization: "Bearer fresh" }) },
    "@/actions/settings.action": { getCurrentSettingsUserAction: async () => ({ _id: "one", isTalent: true }), getPrivacySettingsAction: async () => null },
  }).default;
  await assert.rejects(Page({ params: { slug: ["privacy", "profile"] } }), /Unable to load your privacy settings/);
});

test("gender and contact render only allowed fields while owners retain their details", () => {
  const mocks = {
    "@/lib/utils/social-link": load("lib/utils/social-link.ts", { zod: require("zod") }),
    "react/jsx-runtime": { jsx, jsxs: jsx }, "@/lib/utils/profilePrivacy": policy,
    "@/lib/utils/profile-gender": load("lib/utils/profile-gender.ts", { zod: require("zod") }),
    "@/lib/utils": { getFormattedDate: value => value },
  };
  const Bio = load("components/widgets/profile/BioDetails.tsx", mocks).default;
  const Contact = load("components/widgets/profile/Contact.tsx", mocks).default;
  const userData = {
    isTalent: true, personalInfo: { firstName: "PrivateFirst", lastName: "PrivateLast", gender: "female", dob: "PrivateBirthday", language: "PrivateLanguage" },
    location: "PrivateTown", email: "PrivateEmail", mobile: "PrivatePhone",
    morePersonalInfo: { socialLinks: [{ url: "https://facebook.com/hidden", show: false }] },
    privacySettings: Object.fromEntries(schemas.PRIVACY_BOOLEAN_KEYS.map(key => [key, false])),
  };
  const text = tree => nodes(tree).flatMap(n => [n.props?.children].flat().filter(v => typeof v === "string")).join(" ");
  let bio = text(Bio({ userData, isOwnProfile: false })), contact = JSON.stringify(Contact({ userData, isOwnProfile: false }));
  for (const value of ["PrivateFirst", "PrivateLast", "Female", "PrivateBirthday", "PrivateLanguage", "PrivateTown"]) assert.ok(!bio.includes(value));
  for (const value of ["PrivateEmail", "PrivatePhone", "https://facebook.com/hidden"]) assert.ok(!contact.includes(value));
  bio = text(Bio({ userData, isOwnProfile: true }));
  assert.ok(bio.includes("Female")); assert.ok(bio.includes("PrivateFirst"));
  contact = JSON.stringify(Contact({ userData, isOwnProfile: true }));
  assert.ok(contact.includes("PrivateEmail")); assert.ok(contact.includes("https://facebook.com/hidden"));
});
test("direct overview routes cannot render private bio, contact or professional details", async () => {
  const Overview = load("app/(root)/profile/[username]/[userId]/(overview)/page.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx }, "@/lib/utils/profilePrivacy": policy,
    "@/actions/user.action": { fetchUserDataAction: async () => ({ _id: "target", isTalent: true, personalInfo: { firstName: "PrivateName" }, privacySettings: { profileView: "NO_ONE" } }) },
    "@/actions/auth.action": { getUserPersonalInfoAction: async () => ({ response: { _id: "viewer" } }) },
  }).default;
  const tree = await Overview({ params: { userId: "target", username: "target" } });
  assert.equal(tree.type, "p");
  assert.ok(JSON.stringify(tree).includes("This profile is private"));
  assert.ok(!JSON.stringify(tree).includes("PrivateName"));
});
test("mention-denied users are excluded from tagging but remain in general profile search", () => {
  for (const isTag of [false, true]) {
    let cursor = 0;
    const Component = load("components/inputs/UserTagAndSearch.tsx", {
      "react/jsx-runtime": { jsx, jsxs: jsx },
      react: { useId: () => "search", useEffect() {}, useState: () => [["query", true, -1, []][cursor++], () => {}] },
      "next/navigation": { useRouter: () => ({ push() {} }) },
      "@/context/AuthProvider": { useUserContext: () => ({ user: { currentUserId: "viewer" } }) },
      "@/lib/hooks/usePeopleSearch": { usePeopleSearch: () => ({ items: [
        { _id: "denied", userName: "denied", firstName: "Denied", canMention: false },
        { _id: "allowed", userName: "allowed", firstName: "Allowed", canMention: true },
      ] }) },
    }).default;
    const options = nodes(Component({ isTag })).filter(n => n.props?.role === "option");
    assert.equal(options.length, isTag ? 1 : 2);
    if (isTag) assert.ok(JSON.stringify(options).includes("Allowed"));
  }
});
