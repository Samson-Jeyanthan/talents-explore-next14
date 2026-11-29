const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), ts = require("typescript");
function load(file, mocks = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, { module, exports: module.exports, URL, Error,
    require(name) {
      if (name in mocks) return mocks[name];
      if (name.startsWith("@/") || name.startsWith(".")) {
        const base = name.startsWith("@/") ? name.slice(2) : path.join(path.dirname(file), name);
        const target = [base + ".ts", base + ".tsx"].find(f => fs.existsSync(f));
        if (target) return load(target, mocks);
      }
      return require(name);
    },
  });
  return module.exports;
}
const ratings = load("lib/utils/ratings.ts"), { FeedPagination } = load("lib/utils/feedPagination.ts");
const { postHashtags } = load("lib/utils/post-hashtags.ts");
const plain = value => JSON.parse(JSON.stringify(value));
const jsx = (type, props) => ({ type, props });
const runtime = { "react/jsx-runtime": { jsx, jsxs: jsx }, "@/lib/utils/ratings": ratings };
function nodes(n) { return !n || typeof n !== "object" ? [] : Array.isArray(n) ? n.flatMap(nodes) : [n, ...nodes(n.props?.children)]; }
const text = tree => nodes(tree).flatMap(n => [n.props?.children].flat()).filter(v => typeof v === "string").join(" ");

test("rating displays round consistently and normalize strings and invalid values", () => {
  for (const [input, expected] of [[4.29, "4.3"], ["4.29", "4.3"], [0, "0.0"], [undefined, "0.0"], [NaN, "0.0"], [Infinity, "0.0"], [8, "5.0"], [-2, "0.0"]]) assert.equal(ratings.formatRating(input), expected);
  assert.equal(ratings.ratingCount("319"), 319);
  for (const input of [NaN, Infinity, -1, "wrong", 1.5]) assert.equal(ratings.ratingCount(input), 0);
});
test("creators see their saved self-rating while visitors see their own vote, for posts and shares", () => {
  for (const website of [undefined, "https://example.com"]) {
    const post = { website, author: { _id: "owner" }, about: { ownRating: 4 }, yourRating: 2 };
    assert.equal(ratings.postViewerRating(post, "owner"), 4);
    assert.equal(ratings.postViewerRating(post, "visitor"), 2);
    post.about.ownRating = 0;
    assert.equal(ratings.postViewerRating(post, "owner"), 0);
    delete post.about.ownRating;
    assert.equal(ratings.postViewerRating(post, "owner"), 2);
  }
});
test("main feed renders saved hashtags, encoded search links and the creator rating", () => {
  const Card = load("components/cards/PostCard.tsx", {
    ...runtime, "../others/MotionDiv": { MotionDiv: "article" }, "../others/UserProfileImg": "avatar",
    "../options": { PostOptions: "options" }, "../widgets": { PostFeedCarousel: "carousel" }, "../inputs": { StarRating: "stars" },
    "../modals": { CommentModal: "comments", SaveCollectionModal: "save" },
    "@/components/others/ExpandableDescription": "description", "@/components/buttons/SharePostButton": "share",
    "@/public/assets/svgs": { StarIcon: "star" }, "next/link": "a",
    "next/navigation": { usePathname: () => "/home" },
    "@/context/AuthProvider": { useUserContext: () => ({ user: { currentUserId: "owner" } }) },
  }).default;
  const post = { _id: "post", author: { _id: "owner", userName: "qa" }, about: { title: "Post", description: "Text", ownRating: 4, keywords: ["#Film", "editing", "#film", "#தமிழ்"] }, media: [], yourRating: 0, postRating: "4.29", numberOfRating: "3" };
  for (const website of [undefined, "https://example.com"]) {
    const tree = Card({ postFeedCard: { ...post, website }, index: 0 });
    const tags = nodes(tree).find(n => n.props?.["aria-label"] === "Post hashtags");
    const links = nodes(tags).filter(n => n.type === "a");
    assert.deepEqual(links.map(n => n.props.children), ["#Film", "#editing", "#தமிழ்"]);
    assert.equal(links[0].props.href, "/explore?q=%23Film");
    assert.equal(nodes(tree).find(n => n.type === "stars").props.prevRatingValue, 4);
    for (const control of ["comments", "share", "save"]) assert.equal(nodes(tree).find(n => n.type === control).props.postId, "post");
    if (website) assert.equal(nodes(tree).find(n => n.type === "a" && n.props.target === "_blank").props.href, website);
    const compact = Card({ postFeedCard: { ...post, website }, index: 0, compact: true });
    for (const control of ["comments", "share", "save", "stars"]) assert.ok(nodes(compact).some(n => n.type === control));
    assert.ok(!nodes(compact).some(n => n.type === "carousel" || n.type === "description"));
    assert.equal(compact.props.postCard._id, "post");
    assert.ok(text(tree).includes("4.3"));
  }
  assert.deepEqual(plain(postHashtags("  #film, #editing  #film ")), ["#film", "#editing"]);
  assert.deepEqual(plain(postHashtags(undefined)), []);
});
test("profile cards, cover and public histogram use normalized real values", () => {
  const Cover = load("components/widgets/profile/ProfileCover.tsx", { ...runtime, "next/image": "img", "@/public/assets/svgs": { StarIcon: "star" } }).default;
  assert.ok(text(Cover({ avgRating: "4.29", isTalent: true })).includes("4.3"));
  const All = load("components/cards/AllPostCard.tsx", {
    ...runtime, "../others/MotionDiv": { MotionDiv: "article" }, "next/link": "a", "next/image": "img",
    "@/public/assets/svgs": { StarIcon: "star" }, "../options": { PostOptions: "options" },
    "@/components/buttons/SharePostButton": "share", "@/components/others/ExpandableDescription": "description",
  }).default;
  assert.ok(text(All({ allPostCard: { _id: "post", postRating: 4.29, about: { title: "Post" }, author: {}, media: [] }, index: 0 })).includes("4.3"));
  const Bar = load("components/others/HorzBar.tsx", runtime).default;
  assert.ok(nodes(Bar({ ratingCounts: [{ no: 5, value: "3", percentage: 100 }] })).some(n => n.type === "p" && n.props.children === 3));
});
test("detail ratings distinguish creator self-rating from public averages and handle zero safely", () => {
  const Detail = load("components/widgets/postMoreDetails/RatingDetails.tsx", {
    ...runtime, "@/components/others": { HorzBar: "histogram", RadialBar: "average" }, "@/public/assets/svgs": { StarIcon: "star" },
  }).default;
  for (const website of [undefined, "https://example.com"]) {
    const tree = Detail({ postData: { website, type: website ? "SHARELINK" : "POST", about: { ownRating: 4 }, postRating: "4.29", numberOfRating: "3", rating: { fiveStar: "3" } } });
    assert.ok(text(tree).includes(website ? "User Rating" : "Talent Rating"));
    assert.ok(nodes(tree).some(n => n.props?.["aria-label"] === "Creator rating: 4 out of 5 stars"));
    assert.equal(nodes(tree).find(n => n.type === "average").props.avgRating, 4.29);
    assert.equal(nodes(tree).find(n => n.type === "histogram").props.ratingCounts[0].value, 3);
  }
  const empty = Detail({ postData: { about: {} } });
  assert.ok(nodes(empty).find(n => n.type === "histogram").props.ratingCounts.every(r => r.percentage === 0));
});
test("talent rating ring uses its real circumference for every score and stays inside its viewBox", () => {
  const Ring = load("components/others/RadialBar.tsx", { ...runtime, "@/public/assets/svgs": { StarIcon: "star" } }).UserRatingRadialBar;
  for (const value of [0, 1, 4.5, 4.8, 4.99, 5]) {
    const tree = Ring({ avgRating: value }), circle = nodes(tree).find(n => n.type === "circle" && n.props.strokeDasharray);
    const circumference = 2 * Math.PI * circle.props.r;
    assert.equal(circle.props.strokeDasharray, circumference);
    assert.ok(Math.abs(circle.props.strokeDashoffset - circumference * (1 - value / 5)) < 1e-10);
    assert.equal(nodes(tree).find(n => n.type === "svg").props.viewBox, "0 0 200 200");
  }
});
test("refresh reloads all visible pages and ratings without losing pagination", async () => {
  const feed = new FeedPagination([{ _id: "a" }, { _id: "b" }], 2);
  await feed.load(async () => [{ _id: "c", rating: 1 }, { _id: "d" }]);
  await feed.load(async () => [{ _id: "e" }]);
  const calls = [];
  await feed.refresh([{ _id: "a", rating: 4 }, { _id: "b" }], async page => { calls.push(page); return page === 2 ? [{ _id: "c", rating: 5 }, { _id: "d" }] : [{ _id: "e" }]; });
  assert.deepEqual(calls, [2, 3]);
  assert.equal(feed.snapshot().page, 3);
  assert.equal(feed.snapshot().items.length, 5);
  assert.equal(feed.snapshot().items[2].rating, 5);
  assert.equal(feed.snapshot().hasMore, false);
});
test("failed refresh preserves visible content and retries refresh instead of skipping to the next page", async () => {
  const feed = new FeedPagination([{ _id: "a" }, { _id: "b" }], 2);
  await feed.load(async () => [{ _id: "c" }]);
  let failed = true;
  await feed.refresh([{ _id: "a", rating: 4 }, { _id: "b" }], async page => {
    assert.equal(page, 2); if (failed) throw Error("Offline"); return [{ _id: "c", rating: 5 }];
  });
  assert.equal(feed.snapshot().items.length, 3);
  assert.equal(feed.snapshot().error, "Offline");
  failed = false;
  await feed.load(async () => assert.fail("must retry refresh"));
  assert.equal(feed.snapshot().items[2].rating, 5);
  assert.equal(feed.snapshot().error, "");
});
test("reset and unmount invalidate late refresh results and release the request lock", async () => {
  for (const reset of [false, true]) {
    const feed = new FeedPagination([{ _id: "a" }, { _id: "b" }], 2);
    await feed.load(async () => [{ _id: "c" }, { _id: "d" }]);
    let finish;
    const request = feed.refresh([{ _id: "a" }, { _id: "b" }], () => new Promise(r => { finish = r; }));
    reset ? feed.reset([{ _id: "new" }]) : feed.invalidate();
    finish([{ _id: "stale" }]); await request;
    assert.ok(!feed.snapshot().items.some(item => item._id === "stale"));
    assert.equal(feed.snapshot().loading, false);
  }
});

test("the rendered feed retains loaded cards during a rating refresh and continues from the next page", async () => {
  const cells = []; let cursor = 0, effects = [];
  const changed = (old, deps) => !old || deps.some((v, i) => !Object.is(v, old.deps[i]));
  const react = {
    useState(initial) { const i = cursor++; if (!(i in cells)) cells[i] = typeof initial === "function" ? initial() : initial; return [cells[i], value => { cells[i] = typeof value === "function" ? value(cells[i]) : value; }]; },
    useRef(initial) { return cells[cursor++] ||= { current: initial }; },
    useCallback(fn, deps) { const i = cursor++; if (changed(cells[i], deps)) cells[i] = { deps, fn }; return cells[i].fn; },
    useEffect(fn, deps) { const i = cursor++, old = cells[i]; if (changed(old, deps)) { cells[i] = { deps }; effects.push(() => { old?.cleanup?.(); cells[i].cleanup = fn(); }); } },
  };
  const Feed = load("components/widgets/feed/PaginatedPostFeed.tsx", { ...runtime, react, "@/components/cards/PostCard": "postcard", "@/components/ui/button": { Button: "button" } }).default;
  let initialPosts = [{ _id: "a" }, { _id: "b" }], refreshing = false, finish;
  const pages = [];
  const loadPage = async page => { pages.push(page); return refreshing ? new Promise(r => { finish = r; }) : [{ _id: "c" }, { _id: "d" }]; };
  const render = () => { cursor = 0; const tree = Feed({ initialPosts, pageSize: 2, loadPage, emptyMessage: "Empty" }), pending = effects; effects = []; pending.forEach(fn => fn()); return tree; };
  const flush = () => new Promise(r => setImmediate(r));
  const cards = () => nodes(render()).filter(n => n.type === "postcard");
  render(); await flush();
  await nodes(render()).find(n => n.type === "button").props.onClick();
  assert.equal(cards().length, 4);
  refreshing = true; initialPosts = [{ _id: "a", postRating: 5 }, { _id: "b" }];
  render(); assert.equal(cards().length, 4);
  finish([{ _id: "c", postRating: 4 }, { _id: "d" }]); await flush();
  assert.equal(cards().length, 4);
  assert.equal(cards()[2].props.postFeedCard.postRating, 4);
  refreshing = false;
  await nodes(render()).find(n => n.type === "button").props.onClick();
  assert.deepEqual(pages, [2, 2, 3]);
});

test("category feed treats refreshed copies of the same query as the same source", async () => {
  let deps, callback;
  const calls = [];
  const Feed = load("app/(root)/category/[id]/feed.tsx", {
    ...runtime, "@/components/widgets/feed/PaginatedPostFeed": "feed",
    react: { useCallback(fn, next) { if (!deps || next[0] !== deps[0]) { deps = next; callback = fn; } return callback; } },
    "@/actions/category.action": { getCategoryPostsAction: async (...args) => { calls.push(args); return []; } },
  }).default;
  const query = { categoryId: "category", publicRating: 3 };
  const first = Feed({ initialPosts: [], query });
  const refreshed = Feed({ initialPosts: [], query: { ...query } });
  assert.equal(first.props.loadPage, refreshed.props.loadPage);
  await refreshed.props.loadPage(2);
  assert.deepEqual(plain(calls[0]), [query, 2]);
  const changed = Feed({ initialPosts: [], query: { ...query, publicRating: 4 } });
  assert.notEqual(first.props.loadPage, changed.props.loadPage);
});
