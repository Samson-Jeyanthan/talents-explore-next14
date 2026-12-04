const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const id = "6aff08a32e63b493d0e6e337";
const viewer = "6aff08a32e63b493d0e6e338";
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
      require: (name) => {
        if (name in mocks) return mocks[name];
        if (name.startsWith("@/") || name.startsWith(".")) {
          const base = name.startsWith("@/")
            ? name.slice(2)
            : path.join(path.dirname(file), name);
          const target = [base, base + ".ts", base + ".tsx"].find(
            (p) => fs.existsSync(p) && fs.statSync(p).isFile(),
          );
          if (target) return load(target, mocks, globals);
        }
        return require(name);
      },
      Error,
      AbortSignal,
      URLSearchParams,
      URL,
      setTimeout,
      clearTimeout,
      ...globals,
    },
  );
  return testModule.exports;
}
const utils = load("lib/utils/explore.ts");
const { FeedPagination } = load("lib/utils/feedPagination.ts");
const record = (key = id) => ({ _id: key, about: { title: "Example" } });
function api(responses = [], authError) {
  const calls = [];
  const actions = load(
    "actions/search.action.tsx",
    {
      "@/lib/utils/explore": utils,
      "@/lib/session": {
        getAuthHeaders: async () => {
          if (authError) throw authError;
          return { Authorization: "Bearer fresh-session" };
        },
      },
      "./tokenAndHeaders.action": {
        resolveViewerIdAction: async () => {
          if (authError) throw authError;
          return viewer;
        },
      },
    },
    {
      process: { env: { NEXT_PUBLIC_BACKEND_URL: "https://backend.test" } },
      fetch: async (url, options) => {
        calls.push({ url, options });
        const result = responses.shift();
        if (result instanceof Error) throw result;
        return {
          ok: !result.httpStatus,
          status: result.httpStatus || 200,
          json: async () => result,
        };
      },
    },
  );
  return { actions, calls };
}
test("ALL, FEED, SHARE and TALENT use fresh viewer identity and never include supplied tokens", async () => {
  const h = api(
    Array.from({ length: 4 }, () => ({ status: "7400", response: [] })),
  );
  for (const searchType of ["ALL", "FEED", "SHARE", "TALENT"]) {
    assert.equal(
      (
        await h.actions.searchAction({
          searchType,
          pageNo: 1,
          pageSize: 20,
          viewUserId: "secret.access.token",
        })
      ).status,
      "7400",
    );
  }
  for (const call of h.calls) {
    assert.equal(new URL(call.url).searchParams.get("viewUserId"), viewer);
    assert.ok(!call.url.includes("secret.access.token"));
    assert.equal(call.options.headers.Authorization, "Bearer fresh-session");
    assert.equal(call.options.cache, "no-store");
  }
  assert.equal(new URL(h.calls[3].url).searchParams.get("userId"), null);
  assert.equal(new URL(h.calls[3].url).searchParams.get("radiusKm"), "50");
});

test("nearby talent requests preserve coordinates, viewer and filters across pages without a user restriction", async () => {
  const query = utils.buildExploreQuery(
    "TALENT",
    `q=actor&location=Colombo&latitude=6.9271&longitude=79.8612&profileRating=4&country=India&state=OldTown`,
  );
  const h = api([
    { status: "7400", response: [record()] },
    { status: "7400", response: [] },
  ]);
  for (const pageNo of [1, 2]) {
    assert.equal(
      (await h.actions.searchAction({ ...query, pageNo })).status,
      "7400",
    );
  }
  for (const call of h.calls) {
    const params = new URL(call.url).searchParams;
    assert.equal(params.get("userId"), null);
    assert.equal(params.get("viewUserId"), viewer);
    assert.equal(params.get("latitude"), "6.9271");
    assert.equal(params.get("longitude"), "79.8612");
    assert.equal(params.get("radiusKm"), "50");
    assert.equal(params.get("userRating"), "4");
    assert.equal(params.get("searchText"), "actor");
    for (const key of ["location", "country", "state"])
      assert.equal(params.get(key), null);
  }
  assert.equal(new URL(h.calls[1].url).searchParams.get("pageNo"), "2");
});

test("nearby search rejects incomplete, out-of-range and non-finite coordinates before requesting the backend", async () => {
  const h = api();
  for (const coordinates of [
    { latitude: 1 },
    { longitude: 1 },
    { latitude: 91, longitude: 1 },
    { latitude: 1, longitude: -181 },
    { latitude: NaN, longitude: 1 },
    { latitude: 1, longitude: Infinity },
    { latitude: "6", longitude: 1 },
    { latitude: 0, longitude: 0, radiusKm: 500 },
    { latitude: 0, longitude: 0, searchType: "FEED" },
  ]) {
    assert.equal(
      (
        await h.actions.searchAction({
          searchType: "TALENT",
          pageNo: 1,
          pageSize: 20,
          ...coordinates,
        })
      ).status,
      400,
    );
  }
  assert.equal(h.calls.length, 0);
  for (const query of [
    "location=Colombo",
    "latitude=1",
    "latitude=abc&longitude=2",
  ]) {
    assert.throws(() => utils.buildExploreQuery("TALENT", query));
  }
  assert.equal(
    utils.buildExploreQuery("TALENT", "latitude=0&longitude=0").latitude,
    0,
  );
});

test("clearing nearby filters removes coordinates and switching to posts keeps Country/Town without nearby filtering", () => {
  const original =
    "q=actor&location=Colombo&latitude=6&longitude=79&country=Sri+Lanka&state=Colombo";
  const cleared = utils.buildExploreQuery(
    "TALENT",
    utils.clearExploreFilters(original),
  );
  assert.equal(cleared.latitude, undefined);
  assert.equal(cleared.longitude, undefined);
  assert.equal(cleared.searchText, "actor");
  const post = utils.buildExploreQuery("FEED", original);
  assert.equal(post.latitude, undefined);
  assert.equal(post.longitude, undefined);
  assert.equal(post.radiusKm, undefined);
  assert.equal(post.country, "Sri Lanka");
  assert.equal(post.state, "Colombo");
});
test("all supported post filters, including zero rating and special characters, reach the API", async () => {
  const h = api([{ status: "7400", response: [] }]);
  const input = {
    searchType: "SHARE",
    pageNo: 2,
    pageSize: 20,
    searchText: "Art & music + film",
    mainCategoryId: id,
    subCategoryId: id,
    skillId: id,
    level: "advanced",
    primaryLanguage: id,
    secondaryLanguage: viewer,
    publicRating: 0,
    privateRating: 3,
    keywords: ["camera", "creative art"],
    description: "A & B",
    country: "Sri Lanka",
    state: "Western",
    creditTitle: "Director",
    creditPeopleTag: id,
    resultTime: "six month",
  };
  await h.actions.searchAction(input);
  const params = new URL(h.calls[0].url).searchParams;
  for (const [key, value] of Object.entries(input))
    assert.equal(
      params.get(key),
      Array.isArray(value) ? value.join(",") : String(value),
    );
});
test("talent query maps URL filters and does not accidentally apply post-only rating or language", () => {
  const query = utils.buildExploreQuery(
    "TALENT",
    `q=actor&profileRating=4&gender=female&userEthnicity=${id}&userLanguage=${viewer}&mainCategory=${id}&creditTitle=Producer&publicRating=5&primaryLanguage=${id}`,
  );
  assert.equal(query.userRating, 4);
  assert.equal(query.userGender, "female");
  assert.equal(query.ethnic, id);
  assert.equal(query.userLanguage, viewer);
  assert.equal(query.mainCategoryId, id);
  assert.equal(query.creditTitle, "Producer");
  assert.equal(query.publicRating, undefined);
  assert.equal(query.primaryLanguage, undefined);
});
test("legacy filter aliases map correctly and absent numeric filters are omitted", () => {
  const query = utils.buildExploreQuery(
    "FEED",
    `q=%20hello%20&mainCategoryId=${id}&subCategoryId=${viewer}&description=Film&resultTime=one+year`,
  );
  assert.equal(query.mainCategoryId, id);
  assert.equal(query.subCategoryId, viewer);
  assert.equal(query.description, "Film");
  assert.equal(query.resultTime, "one year");
  assert.equal(query.searchText, "hello");
  assert.equal(query.publicRating, undefined);
});

test("the All landing page recognizes canonical and legacy filters before fetching recommendations", async () => {
  let requests = 0;
  const Page = load("app/(root)/(search&explore)/explore/(all)/page.tsx", {
    "react/jsx-runtime": jsx,
    "@/lib/utils/explore": utils,
    "@/actions/search.action": {
      searchAction: async () => {
        requests++;
      },
      getExploreFilterOptionsAction: async () => {
        requests++;
      },
    },
    "@/components/widgets/explore/ExploreCategories": "categories",
    "@/components/widgets/explore/ExploreTopPosts": "top-posts",
    "@/components/widgets/explore/ExploreTopTalents": "top-talents",
    "@/components/widgets/explore/ExploreResultsPage": "results",
    "@/components/widgets/explore/RetryExplore": "retry",
  }).default;
  for (const [key, value] of [
    ["mainCategory", id],
    ["mainCategoryId", id],
    ["subCategoryId", id],
    ["skillId", id],
    ["description", "Film"],
    ["resultTime", "one month"],
    ["userRating", "4"],
    ["userGender", "male"],
    ["ethnic", id],
  ]) {
    const tree = await Page({ searchParams: { [key]: value } });
    assert.equal(tree.type, "results");
    assert.equal(tree.props.searchParams[key], value);
  }
  assert.equal(requests, 0);
  for (const query of ["", "q=%20%20", "pageNo=2&unrelated=value"])
    assert.equal(utils.hasExploreFilters(query), false);
});

test("Explore rating filter legends distinguish public, personal and profile ratings", () => {
  const state = hooks();
  const Filter = load("components/widgets/explore/ExploreFilters.tsx", {
    react: state.react,
    "react/jsx-runtime": jsx,
    "next/navigation": {
      useRouter: () => ({}),
      usePathname: () => "/explore/posts",
      useSearchParams: () => new URLSearchParams(),
      useParams: () => ({}),
    },
    "@/lib/utils/explore": utils,
    "@/components/inputs/SearchLookupSelect": "lookup",
    "@/components/inputs/StarRating": "stars",
    "@/components/ui/button": { Button: "button" },
    "@/components/widgets/collaboration/CollaborationFieldPickers": {
      LocationPickerDialog: "location-picker",
    },
  }).default;
  const posts = state.render(() => Filter({ type: "FEED", onClose() {} }));
  const talent = state.render(() => Filter({ type: "TALENT", onClose() {} }));
  const labels = [...allNodes(posts), ...allNodes(talent)]
    .filter((node) => node.type === "stars")
    .map((node) => node.props.label);
  assert.deepEqual(labels, [
    "Minimum public rating",
    "Minimum rating given by you",
    "Minimum profile rating",
  ]);
  const Rating = load("components/inputs/StarRating.tsx", {
    react: state.react,
    "react/jsx-runtime": jsx,
    "@/context/AuthProvider": { useUserContext: () => ({ user: {} }) },
    "@/public/assets/svgs": { StarIcon: "icon" },
    "next/navigation": { useRouter: () => ({}) },
    "@/lib/hooks/useRating": { useRating: () => ({ rating: 0, local: true }) },
  }).default;
  for (const label of labels) {
    const tree = state.render(() =>
      Rating({
        ratingFor: "FILTER",
        prevRatingValue: 0,
        authorId: "",
        revalidatePath: "",
        label,
      }),
    );
    assert.equal(
      find(tree, (node) => node.type === "legend").props.children,
      label,
    );
  }
});
test("filter apply, clear and tab switching preserve search text and reset pagination", () => {
  const original = `q=Art+%26+film&publicRating=4&mainCategoryId=${id}&page=3&pageNo=4`;
  const values = utils.getExploreFilterValues(original);
  assert.equal(values.mainCategory, id);
  values.creditTitle = "Music & sound";
  const applied = new URLSearchParams(
    utils.replaceExploreFilters(original, values),
  );
  assert.equal(applied.get("q"), "Art & film");
  assert.equal(applied.get("mainCategory"), id);
  assert.equal(applied.get("mainCategoryId"), null);
  assert.equal(applied.get("page"), null);
  const cleared = new URLSearchParams(utils.clearExploreFilters(original));
  assert.equal(cleared.get("q"), "Art & film");
  assert.equal(cleared.get("publicRating"), null);
  const tab = new URL(
    utils.exploreTabHref("/explore/shared", original),
    "https://site.test",
  );
  assert.equal(tab.searchParams.get("q"), "Art & film");
  assert.equal(tab.searchParams.get("publicRating"), "4");
  assert.equal(tab.searchParams.get("pageNo"), null);
});
test("malformed filters, target IDs and page bounds cannot reach backend", async () => {
  const h = api();
  for (const input of [
    { searchType: "UNKNOWN" },
    { pageNo: 0 },
    { pageSize: 101 },
    { publicRating: NaN },
    { userRating: 6 },
    { mainCategoryId: "../bad" },
    { resultTime: "tomorrow" },
  ]) {
    assert.notEqual(
      (
        await h.actions.searchAction({
          searchType: "ALL",
          pageNo: 1,
          pageSize: 20,
          ...input,
        })
      ).status,
      "7400",
    );
  }
  assert.equal(h.calls.length, 0);
  assert.throws(() =>
    utils.buildExploreQuery("FEED", "publicRating=not-a-rating"),
  );
});
test("empty results differ from malformed payloads, HTTP failures and outages", async () => {
  const h = api([
    { status: "7400", response: [] },
    { status: "7400", response: null },
    { status: "7400", response: [{}] },
    { status: "7400", response: [], httpStatus: 500 },
    new Error("Offline"),
  ]);
  assert.equal(
    (
      await h.actions.searchAction({
        searchType: "ALL",
        pageNo: 1,
        pageSize: 20,
      })
    ).status,
    "7400",
  );
  for (let i = 0; i < 4; i++) {
    const result = await h.actions.searchAction({
      searchType: "ALL",
      pageNo: 1,
      pageSize: 20,
    });
    assert.notEqual(result.status, "7400");
    assert.ok(result.message);
  }
});
test("refresh redirects survive results, people lookup and filter lookup", async () => {
  const redirect = new Error("redirect");
  redirect.digest = "NEXT_REDIRECT;replace;/sign-in;307;";
  const h = api([], redirect);
  for (const pending of [
    h.actions.searchAction({ searchType: "ALL", pageNo: 1, pageSize: 20 }),
    h.actions.searchPeopleTag(viewer, "Artist", 1, 5),
    h.actions.getExploreFilterOptionsAction("languages"),
  ])
    await assert.rejects(pending, (error) => error === redirect);
});
test("people lookup encodes special characters, derives identity and respects requested page size", async () => {
  const h = api([{ status: "7400", response: [record()] }]);
  await h.actions.searchPeopleTag("secret.token", "  A&B + artist  ", 2, 5);
  const params = new URL(h.calls[0].url).searchParams;
  assert.equal(params.get("filter"), "A&B + artist");
  assert.equal(params.get("pageSize"), "5");
  assert.equal(params.get("pageNo"), "2");
  assert.equal(params.get("userId"), viewer);
  await h.actions.searchPeopleTag(viewer, "   ", 1, 5);
  assert.equal(h.calls.length, 1);
});
test("shared category metadata uses mobile shared endpoints and wrapped data is readable", async () => {
  const h = api([
    { status: "7400", response: { list: [{ _id: id, name: "Music" }] } },
    { status: "7400", response: [{ _id: id, name: "Film" }] },
    { status: "7400", response: [{ _id: id, name: "Lighting" }] },
  ]);
  assert.equal(
    (await h.actions.getExploreFilterOptionsAction("categories", "", true))
      .data[0].label,
    "Music",
  );
  await h.actions.getExploreFilterOptionsAction("subcategories", id, true);
  await h.actions.getExploreFilterOptionsAction("skills", id, true);
  assert.deepEqual(
    h.calls.map((call) => new URL(call.url).pathname),
    [
      "/category/mainCategory/shared",
      `/category/subCategory/shared/${id}`,
      `/category/skill/shared/${id}`,
    ],
  );
});
test("ethnicity uses ethnicity data, languages use language IDs, countries and states use names", async () => {
  const h = api([
    { status: "7400", response: [{ _id: id, ethnic: "Example ethnicity" }] },
    { status: "7400", response: [{ _id: id, language: "Tamil" }] },
    { status: "7400", response: [{ country: "Sri Lanka" }] },
    { status: "7400", response: [{ state: "Western" }] },
  ]);
  assert.equal(
    (await h.actions.getExploreFilterOptionsAction("ethnic")).data[0].value,
    id,
  );
  assert.equal(
    (await h.actions.getExploreFilterOptionsAction("languages")).data[0].label,
    "Tamil",
  );
  assert.equal(
    (await h.actions.getExploreFilterOptionsAction("countries")).data[0].value,
    "Sri Lanka",
  );
  assert.equal(
    (await h.actions.getExploreFilterOptionsAction("states", "Sri Lanka"))
      .data[0].value,
    "Western",
  );
  assert.equal(new URL(h.calls[3].url).pathname, "/country/states/Sri%20Lanka");
});
test("profession options use professional ids and labels", async () => {
  const h = api([
    { status: "7400", response: [{ _id: id, professional: "Director" }] },
  ]);
  const result = await h.actions.getExploreFilterOptionsAction("professions");
  assert.equal(result.success, true);
  assert.equal(result.data[0].value, id);
  assert.equal(result.data[0].label, "Director");
  assert.equal(new URL(h.calls[0].url).pathname, "/private-info/professional");
});

test("invalid lookup kinds and missing dependent selections never reach backend", async () => {
  const h = api();
  for (const [kind, parent] of [
    ["unknown", ""],
    ["subcategories", ""],
    ["skills", "../bad"],
    ["states", ""],
  ])
    assert.equal(
      (await h.actions.getExploreFilterOptionsAction(kind, parent)).success,
      false,
    );
  assert.equal(h.calls.length, 0);
});
test("missing media, video previews and string/object shared thumbnails have safe image fallbacks", () => {
  assert.equal(
    utils.exploreThumbnail(record()),
    "/assets/images/default-save-folder.png",
  );
  assert.equal(
    utils.exploreThumbnail({
      _id: id,
      shareLinkThumbnail: { url: "https://image.test/share.jpg" },
    }),
    "https://image.test/share.jpg",
  );
  assert.equal(
    utils.exploreThumbnail({
      _id: id,
      shareLinkThumbnail: "https://image.test/string.jpg",
    }),
    "https://image.test/string.jpg",
  );
  assert.equal(
    utils.exploreThumbnail({
      _id: id,
      media: [
        { mediaType: "video", thumbnailUrl: "https://image.test/video.jpg" },
      ],
    }),
    "https://image.test/video.jpg",
  );
  assert.equal(
    utils.exploreThumbnail({
      _id: id,
      shareLinkThumbnail: "javascript:alert(1)",
    }),
    "/assets/images/default-save-folder.png",
  );
});

test("Explore previews resolve storage keys, thumbnail aliases and later usable media without rendering video URLs as images", () => {
  const bucket = "https://te-files-media.s3.eu-west-2.amazonaws.com/";
  for (const key of ["thumbnailUrlkey", "thumbnailUrlKey"]) {
    assert.equal(
      utils.exploreThumbnail({
        _id: id,
        media: [{ mediaType: "VIDEO", urlKey: "clip.mp4", [key]: "thumb.jpg" }],
      }),
      bucket + "thumb.jpg",
    );
  }
  assert.equal(
    utils.exploreThumbnail({
      _id: id,
      media: [
        { mediaType: "image" },
        { mediaType: "image", urlKey: "folder/photo.jpg" },
      ],
    }),
    bucket + "folder/photo.jpg",
  );
  assert.equal(
    utils.exploreThumbnail({
      _id: id,
      shareLinkThumbnail: { urlKey: "share.jpg" },
    }),
    bucket + "share.jpg",
  );
  assert.equal(
    utils.exploreThumbnail({
      _id: id,
      media: [{ mediaType: "video", url: "https://example.com/clip.mp4" }],
    }),
    "/assets/images/default-save-folder.png",
  );
  for (const value of [
    "javascript:alert(1)",
    "data:text/html,test",
    "//external.test/image",
    "https://",
    "",
  ])
    assert.equal(utils.exploreMediaUrl(value), undefined);
});

test("Explore feed cards retain API permissions, ratings and comment counts and adapt shared thumbnails safely", () => {
  const normalize = load("lib/utils/explore-feed.ts", {
    "@/lib/utils/explore": utils,
  }).exploreFeedPost;
  const item = {
    _id: id,
    author: { _id: viewer, userName: "qa" },
    permissions: { canRatePosts: false, canComment: false },
    yourRating: "3",
    postRating: "4.2",
    numberOfComments: "7",
    website: "https://example.com",
    shareLinkThumbnail: { urlKey: "share.jpg" },
    about: { title: "Shared", ownRating: 4 },
  };
  const post = normalize(item);
  assert.equal(post.permissions, item.permissions);
  assert.equal(post.yourRating, 3);
  assert.equal(post.postRating, 4.2);
  assert.equal(post.totalComments, 7);
  assert.equal(post.about.ownRating, 4);
  assert.equal(post.about.description, "");
  assert.equal(
    post.media[0].url,
    "https://te-files-media.s3.eu-west-2.amazonaws.com/share.jpg",
  );
  assert.equal(normalize({ _id: id }), null);
  const Card = load("components/cards/ExploreFeedCard.tsx", {
    "react/jsx-runtime": jsx,
    "./PostCard": "interactive-card",
    "./ExplorePostCard": "preview-card",
    "@/lib/utils/explore-feed": { exploreFeedPost: normalize },
  }).default;
  assert.equal(Card({ item, index: 0 }).type, "interactive-card");
  assert.equal(Card({ item: { _id: id }, index: 0 }).type, "preview-card");
});

function hooks() {
  const cells = [];
  let cursor = 0;
  let effects = [];
  const changed = (a, b) =>
    !a || a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));
  return {
    react: {
      useState(initial) {
        const i = cursor++;
        if (!(i in cells))
          cells[i] = typeof initial === "function" ? initial() : initial;
        return [
          cells[i],
          (value) => {
            cells[i] = typeof value === "function" ? value(cells[i]) : value;
          },
        ];
      },
      useRef(initial) {
        const i = cursor++;
        return (cells[i] ||= { current: initial });
      },
      useId() {
        const i = cursor++;
        return `search-${i}`;
      },
      useEffect(fn, deps) {
        const i = cursor++;
        if (changed(cells[i]?.deps, deps)) {
          const previous = cells[i];
          cells[i] = { deps };
          effects.push(() => {
            previous?.cleanup?.();
            cells[i].cleanup = fn();
          });
        }
      },
      useCallback(fn, deps) {
        const i = cursor++;
        if (changed(cells[i]?.deps, deps)) cells[i] = { deps, fn };
        return cells[i].fn;
      },
    },
    render(fn) {
      cursor = 0;
      const tree = fn();
      const pending = effects;
      effects = [];
      pending.forEach((fn) => fn());
      return tree;
    },
    unmount() {
      cells.forEach((cell) => cell?.cleanup?.());
    },
  };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));
const jsx = {
  jsx: (type, props) => ({ type, props }),
  jsxs: (type, props) => ({ type, props }),
};
function find(tree, predicate) {
  if (!tree || typeof tree !== "object") return;
  if (Array.isArray(tree)) {
    for (const node of tree) {
      const found = find(node, predicate);
      if (found) return found;
    }
    return;
  }
  return predicate(tree) ? tree : find(tree.props?.children, predicate);
}
test("each result tab loads successive pages with unchanged filters and retries the same failed page", async () => {
  for (const type of ["ALL", "FEED", "SHARE", "TALENT"]) {
    const state = hooks();
    const calls = [];
    const query = utils.buildExploreQuery(
      type,
      "q=Music" +
        (type === "TALENT" ? "&location=Colombo&latitude=6&longitude=79" : ""),
    );
    const component = load("components/widgets/explore/ExploreResults.tsx", {
      react: state.react,
      "react/jsx-runtime": jsx,
      "@/lib/utils/feedPagination": { FeedPagination },
      "@/lib/utils/explore": utils,
      "@/components/cards/ExplorePostCard": {},
      "@/components/cards/AllTalentsCard": {},
      "@/components/cards/ExploreFeedCard": "feed-card",
      "@/components/ui/button": { Button: "button" },
      "@/actions/search.action": {
        searchAction: async (params) => {
          calls.push(params);
          return calls.length === 2
            ? { status: 500, message: "Offline" }
            : {
                status: "7400",
                response:
                  calls.length === 1
                    ? Array.from({ length: 20 }, (_, i) =>
                        record(i.toString(16).padStart(24, "0")),
                      )
                    : [record()],
              };
        },
      },
    }).default;
    const render = () => state.render(() => component({ query }));
    render();
    await flush();
    assert.equal(
      !!find(render(), (node) => node.type === "feed-card"),
      type === "FEED" || type === "SHARE",
    );
    await find(
      render(),
      (node) =>
        node.type === "button" &&
        node.props["aria-label"] !== "Refresh search results",
    ).props.onClick();
    assert.ok(find(render(), (node) => node.props?.role === "alert"));
    await find(
      render(),
      (node) =>
        node.type === "button" &&
        node.props["aria-label"] !== "Refresh search results",
    ).props.onClick();
    assert.deepEqual(
      calls.map((call) => call.pageNo),
      [1, 2, 2],
    );
    assert.ok(
      calls.every(
        (call) =>
          call.searchType === type &&
          call.searchText === "Music" &&
          call.pageSize === 20,
      ),
    );
    if (type === "TALENT")
      assert.ok(
        calls.every(
          (call) =>
            call.latitude === 6 &&
            call.longitude === 79 &&
            call.radiusKm === 50,
        ),
      );
  }
});

test("Explore rating refresh reloads visible pages, keeps cards during refresh and retries failures without losing pagination", async () => {
  const state = hooks();
  let query = utils.buildExploreQuery("FEED", "q=Music");
  let fail = false;
  const calls = [];
  const component = load("components/widgets/explore/ExploreResults.tsx", {
    react: state.react,
    "react/jsx-runtime": jsx,
    "@/lib/utils/feedPagination": { FeedPagination },
    "@/lib/utils/explore": utils,
    "@/components/cards/ExplorePostCard": "preview-card",
    "@/components/cards/AllTalentsCard": "talent-card",
    "@/components/cards/ExploreFeedCard": "feed-card",
    "@/components/ui/button": { Button: "button" },
    "@/actions/search.action": {
      searchAction: async (params) => {
        calls.push(params.pageNo);
        if (fail) {
          fail = false;
          return { status: 500, message: "Offline" };
        }
        return {
          status: "7400",
          response: Array.from({ length: 20 }, (_, i) =>
            record((params.pageNo * 20 + i).toString(16).padStart(24, "0")),
          ),
        };
      },
    },
  }).default;
  const render = () => state.render(() => component({ query }));
  const count = (tree) =>
    allNodes(tree).filter((node) => node.type === "feed-card").length;
  render();
  assert.equal(
    find(
      render(),
      (node) => node.props?.["aria-label"] === "Refresh search results",
    ).props.disabled,
    true,
  );
  await flush();
  await find(
    render(),
    (node) =>
      node.type === "button" &&
      node.props["aria-label"] !== "Refresh search results",
  ).props.onClick();
  assert.equal(count(render()), 40);
  find(
    render(),
    (node) => node.props?.["aria-label"] === "Refresh search results",
  ).props.onClick();
  assert.equal(count(render()), 40);
  await flush();
  assert.equal(count(render()), 40);
  assert.deepEqual(calls, [1, 2, 1, 2]);
  fail = true;
  query = { ...query };
  render();
  await flush();
  assert.ok(find(render(), (node) => node.props?.role === "alert"));
  assert.equal(count(render()), 40);
  await find(
    render(),
    (node) =>
      node.type === "button" &&
      node.props["aria-label"] !== "Refresh search results",
  ).props.onClick();
  assert.equal(count(render()), 40);
  await find(
    render(),
    (node) =>
      node.type === "button" &&
      node.props["aria-label"] !== "Refresh search results",
  ).props.onClick();
  assert.equal(calls.at(-1), 3);
  state.unmount();
});

function allNodes(tree) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return tree.flatMap(allNodes);
  return [tree, ...allNodes(tree.props?.children)];
}

test("searchable filters match labels, preserve selected values and clear search after choosing an option", async () => {
  const state = hooks();
  let value = "English";
  const component = load("components/inputs/SearchLookupSelect.tsx", {
    react: state.react,
    "react/jsx-runtime": jsx,
    "@/actions/search.action": {
      getExploreFilterOptionsAction: async () => ({
        success: true,
        data: [
          { value: "Tamil", label: "Tamil" },
          { value: "English", label: "English" },
        ],
      }),
    },
  }).default;
  const render = () =>
    state.render(() =>
      component({
        label: "Language",
        kind: "languages",
        value,
        onChange(next) {
          value = next;
        },
      }),
    );
  render();
  await flush();
  find(render(), (node) => node.type === "input").props.onChange({
    target: { value: " tAm " },
  });
  assert.deepEqual(
    allNodes(render())
      .filter((node) => node.type === "option")
      .map((node) => node.props.children),
    ["Any language", "English", "Tamil"],
  );
  find(render(), (node) => node.type === "input").props.onChange({
    target: { value: "zzzz" },
  });
  assert.ok(find(render(), (node) => node.props?.role === "status"));
  assert.equal(
    find(render(), (node) => node.type === "select").props.value,
    "English",
  );
  let prevented = false;
  find(render(), (node) => node.type === "input").props.onKeyDown({
    key: "Enter",
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  find(render(), (node) => node.type === "select").props.onChange({
    target: { value: "Tamil" },
  });
  assert.equal(find(render(), (node) => node.type === "input").props.value, "");
  assert.equal(value, "Tamil");
});

test("dependent filter searches reset on parent changes, ignore stale options and support retry", async () => {
  const state = hooks();
  let parent = "Sri Lanka",
    finishOld,
    fail = true;
  const component = load("components/inputs/SearchLookupSelect.tsx", {
    react: state.react,
    "react/jsx-runtime": jsx,
    "@/actions/search.action": {
      getExploreFilterOptionsAction: async (_kind, country) => {
        if (country === "Sri Lanka")
          return new Promise((resolve) => {
            finishOld = resolve;
          });
        if (fail) {
          fail = false;
          return { success: false, message: "Offline" };
        }
        return {
          success: true,
          data: [{ value: "Chennai", label: "Chennai" }],
        };
      },
    },
  }).default;
  const render = () =>
    state.render(() =>
      component({
        label: "Town",
        kind: "states",
        parent,
        value: "",
        onChange() {},
      }),
    );
  render();
  parent = "India";
  render();
  await flush();
  assert.ok(find(render(), (node) => node.props?.role === "alert"));
  find(
    render(),
    (node) =>
      node.type === "button" &&
      node.props["aria-label"] !== "Refresh search results",
  ).props.onClick();
  render();
  await flush();
  finishOld({ success: true, data: [{ value: "Colombo", label: "Colombo" }] });
  await flush();
  assert.ok(
    find(
      render(),
      (node) => node.type === "option" && node.props.children === "Chennai",
    ),
  );
  assert.equal(
    find(
      render(),
      (node) => node.type === "option" && node.props.children === "Colombo",
    ),
    undefined,
  );
  find(render(), (node) => node.type === "input").props.onChange({
    target: { value: "Chen" },
  });
  parent = "";
  render();
  assert.equal(find(render(), (node) => node.type === "input").props.value, "");
  assert.equal(
    find(render(), (node) => node.type === "input").props.disabled,
    true,
  );
});

test("talent filter selection, reopening, location clearing and apply retain consistent nearby state", () => {
  const state = hooks();
  let query = "q=actor";
  let destination;
  const component = load("components/widgets/explore/ExploreFilters.tsx", {
    react: state.react,
    "react/jsx-runtime": jsx,
    "next/navigation": {
      useRouter: () => ({
        push: (url) => {
          destination = url;
        },
      }),
      usePathname: () => "/explore/talents",
      useSearchParams: () => new URLSearchParams(query),
      useParams: () => ({}),
    },
    "@/lib/utils/explore": utils,
    "@/components/inputs/SearchLookupSelect": "lookup",
    "@/components/inputs/StarRating": "stars",
    "@/components/ui/button": { Button: "button" },
    "@/components/widgets/collaboration/CollaborationFieldPickers": {
      LocationPickerDialog: "location-picker",
    },
  }).default;
  const render = () =>
    state.render(() => component({ type: "TALENT", onClose() {} }));
  render();
  let tree = render();
  assert.equal(
    find(
      tree,
      (node) => node.type === "lookup" && node.props.kind === "countries",
    ),
    undefined,
  );
  find(
    tree,
    (node) =>
      node.type === "button" && node.props["aria-haspopup"] === "dialog",
  ).props.onClick();
  assert.equal(
    find(render(), (node) => node.type === "location-picker").props.open,
    true,
  );
  find(render(), (node) => node.type === "location-picker").props.onApply({
    address: "Colombo",
    latitude: 6,
    longitude: 79,
  });
  tree = render();
  assert.equal(
    find(tree, (node) => node.type === "location-picker").props.open,
    false,
  );
  tree.props.onSubmit({ preventDefault() {} });
  assert.equal(
    new URL(destination, "https://site.test").searchParams.get("latitude"),
    "6",
  );
  query = destination.split("?")[1];
  render();
  tree = render();
  assert.equal(
    find(tree, (node) => node.type === "location-picker").props.initialAddress,
    "Colombo",
  );
  find(
    tree,
    (node) =>
      node.type === "button" && node.props.children === "Clear location",
  ).props.onClick();
  render().props.onSubmit({ preventDefault() {} });
  const cleared = new URL(destination, "https://site.test").searchParams;
  for (const key of ["location", "latitude", "longitude"])
    assert.equal(cleared.has(key), false);
  assert.equal(cleared.get("q"), "actor");
});
test("changing search filters invalidates old results before the new request finishes", async () => {
  const pages = new FeedPagination([], 20, 0);
  let finishOld;
  let finishNew;
  const old = pages.load(
    () =>
      new Promise((resolve) => {
        finishOld = resolve;
      }),
  );
  pages.reset([]);
  const current = pages.load(
    () =>
      new Promise((resolve) => {
        finishNew = resolve;
      }),
  );
  finishOld([record(id)]);
  await old;
  assert.equal(pages.snapshot().loading, true);
  assert.equal(pages.snapshot().items.length, 0);
  finishNew([record(viewer)]);
  await current;
  assert.equal(pages.snapshot().items[0]._id, viewer);
});
function people() {
  const state = hooks();
  const timers = new Map();
  let timerId = 0;
  const calls = [];
  const replies = [];
  const props = { query: "artist", viewer };
  const hook = load(
    "lib/hooks/usePeopleSearch.ts",
    {
      react: state.react,
      "@/lib/utils/profilePrivacy": load("lib/utils/profilePrivacy.ts", {
        "./connections": load("lib/utils/connections.ts"),
      }),
      "@/actions/search.action": {
        searchPeopleTag: async (...args) => {
          calls.push(args);
          return new Promise((resolve) => replies.push(resolve));
        },
      },
    },
    {
      setTimeout: (fn) => {
        timers.set(++timerId, fn);
        return timerId;
      },
      clearTimeout: (id) => timers.delete(id),
    },
  );
  const render = () =>
    state.render(() => hook.usePeopleSearch(props.query, props.viewer));
  render();
  const run = () => {
    const pending = [...timers.values()];
    timers.clear();
    pending.forEach((fn) => fn());
  };
  return { render, props, run, calls, replies, unmount: state.unmount };
}
test("people search debounces input and ignores responses for old terms", async () => {
  const h = people();
  assert.equal(h.calls.length, 0);
  h.run();
  h.props.query = "new artist";
  h.render();
  h.run();
  assert.equal(h.calls.length, 2);
  h.replies[0]({ status: "7400", response: [record(id)] });
  await flush();
  assert.equal(h.render().items.length, 0);
  h.replies[1]({
    status: "7400",
    response: [
      {
        _id: viewer,
        userName: "newArtist",
        personalInfo: { firstName: "New" },
      },
    ],
  });
  await flush();
  assert.equal(h.render().items[0]._id, viewer);
  assert.equal(h.render().items[0].firstName, "New");
  assert.equal(h.calls[1][3], 20);
});
test("clearing or unmounting people search rejects late results and failures can be retried", async () => {
  const h = people();
  h.run();
  h.replies[0]({ status: 500, message: "Offline" });
  await flush();
  assert.equal(h.render().error, "Offline");
  h.render().retry();
  h.render();
  h.run();
  h.props.query = "";
  h.render();
  h.replies[1]({ status: "7400", response: [record()] });
  await flush();
  assert.equal(h.render().items.length, 0);
  assert.equal(h.render().loading, false);
  h.props.query = "again";
  h.render();
  h.run();
  h.unmount();
  h.replies[2]({ status: "7400", response: [record()] });
  await flush();
  assert.equal(h.render().items.length, 0);
});
test("removing a person tag returns an array and external form resets synchronize tags", () => {
  const state = hooks();
  const changes = [];
  let values = [{ _id: id, firstName: "Artist", lastName: "" }];
  const component = load("components/inputs/UserTagAndSearch.tsx", {
    react: state.react,
    "react/jsx-runtime": jsx,
    "next/link": {},
    "next/navigation": { useRouter: () => ({ push() {} }) },
    "@/components/ui/input": {},
    "@/context/AuthProvider": {
      useUserContext: () => ({ user: { currentUserId: viewer } }),
    },
    "../others/UserProfileImg": {},
    "react-icons/ci": {},
    "lucide-react": {},
    "@/lib/hooks/usePeopleSearch": {
      usePeopleSearch: () => ({
        items: [],
        loading: false,
        error: "",
        retry() {},
      }),
    },
  }).default;
  const render = () =>
    state.render(() =>
      component({
        isTag: true,
        values,
        fieldChange: (value) => changes.push(value),
      }),
    );
  render();
  find(
    render(),
    (node) =>
      node.type === "button" &&
      node.props["aria-label"] !== "Refresh search results",
  ).props.onClick();
  assert.ok(Array.isArray(changes[0]));
  assert.equal(changes[0].length, 0);
  values = [{ _id: viewer, firstName: "New", lastName: "" }];
  render();
  assert.ok(
    find(
      render(),
      (node) => node.props?.["aria-label"] === "Remove tag for New",
    ),
  );
});

test("people picker loads beyond twenty, locks duplicate requests and retries the failed page without losing selections", async () => {
  const h = people();
  h.run();
  const page = Array.from({ length: 20 }, (_, i) => ({
    _id: (i + 1).toString(16).padStart(24, "0"),
    userName: `QA${i}`,
  }));
  h.replies[0]({ status: "7400", response: page });
  await flush();
  assert.equal(h.render().hasMore, true);
  assert.equal(h.render().items.length, 20);
  h.render().loadMore();
  h.render().loadMore();
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[1][2], 2);
  h.replies[1]({ status: 500, message: "Offline on page two" });
  await flush();
  assert.equal(h.render().items.length, 20);
  assert.equal(h.render().error, "Offline on page two");
  h.render().retry();
  assert.equal(h.calls[2][2], 2);
  h.replies[2]({
    status: "7400",
    response: [
      page[0],
      { _id: viewer, userName: "QA next page", profileImage: null },
    ],
  });
  await flush();
  assert.equal(h.render().items.length, 21);
  assert.equal(h.render().items.at(-1)._id, viewer);
  assert.equal(h.render().hasMore, false);
  assert.equal(h.render().error, "");
  h.unmount();
});

test("late page-two people results cannot enter a new query or account and repeated API pages stop pagination", async () => {
  const h = people();
  h.run();
  const page = Array.from({ length: 20 }, (_, i) => ({
    _id: (i + 1).toString(16).padStart(24, "0"),
    userName: `QA${i}`,
  }));
  h.replies[0]({ status: "7400", response: page });
  await flush();
  h.render().loadMore();
  h.props.query = "different";
  h.props.viewer = id;
  h.render();
  h.run();
  h.replies[1]({
    status: "7400",
    response: [{ _id: viewer, userName: "Old query page two" }],
  });
  await flush();
  assert.equal(h.render().items.length, 0);
  h.replies[2]({ status: "7400", response: page });
  await flush();
  h.render().loadMore();
  h.replies[3]({ status: "7400", response: page });
  await flush();
  assert.equal(h.render().items.length, 20);
  assert.equal(h.render().hasMore, false);
  h.unmount();
});
