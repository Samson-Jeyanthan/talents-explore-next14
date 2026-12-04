const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  ts = require("typescript");
const jsx = {
  jsx: (type, props, key) => ({ type, props, key }),
  jsxs: (type, props, key) => ({ type, props, key }),
  Fragment: "fragment",
};
function load(file, mocks = {}, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    {
      module,
      exports: module.exports,
      URL,
      File: globalThis.File,
      console: { log() {}, error() {} },
      require(name) {
        if (name in mocks) return mocks[name];
        if (name === "react/jsx-runtime") return jsx;
        if (name.startsWith(".") || name.startsWith("@/")) {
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
      ...globals,
    },
  );
  return module.exports;
}
const utils = load("lib/utils/post-media.ts"),
  bucket = "https://te-files-media.s3.eu-west-2.amazonaws.com/";
const profile = load("lib/utils/profile-feed.ts"),
  explore = load("lib/utils/explore.ts"),
  editing = load("lib/utils/postEditing.ts");
const plain = (value) => JSON.parse(JSON.stringify(value));
const nodes = (tree) =>
  !tree || typeof tree !== "object"
    ? []
    : Array.isArray(tree)
      ? tree.flatMap(nodes)
      : [tree, ...nodes(tree.props?.children)];

test("shared thumbnails resolve strings, API objects, aliases and storage keys consistently across profile and Explore", () => {
  for (const value of [
    "https://example.test/thumb.jpg",
    { url: "https://example.test/thumb.jpg", urlKey: "thumb.jpg" },
    { thumbnailUrl: "https://example.test/thumb.jpg" },
  ]) {
    const post = {
      media: [],
      website: "https://example.test",
      shareLinkThumbnail: value,
    };
    assert.equal(
      profile.profilePostThumbnail(post),
      "https://example.test/thumb.jpg",
    );
    assert.equal(
      explore.exploreThumbnail(post),
      "https://example.test/thumb.jpg",
    );
    assert.equal(
      utils.postDisplayMedia(post)[0].url,
      "https://example.test/thumb.jpg",
    );
  }
  for (const key of ["urlKey", "thumbnailUrlkey", "thumbnailUrlKey"])
    assert.equal(
      utils.sharedLinkThumbnailUrl({ [key]: "folder/thumb.jpg" }),
      bucket + "folder/thumb.jpg",
    );
  assert.equal(
    utils.sharedLinkThumbnailUrl("/folder/thumb.jpg"),
    bucket + "folder/thumb.jpg",
  );
  assert.equal(
    utils.sharedLinkThumbnailUrl({
      url: "javascript:bad",
      urlKey: "thumb.jpg",
    }),
    bucket + "thumb.jpg",
  );
});

test("bad thumbnail sources fall back safely and cannot become executable or credential-bearing image URLs", () => {
  for (const value of [
    null,
    undefined,
    {},
    "",
    "javascript:alert(1)",
    "data:text/html,test",
    "file:///private/image",
    "//external.test/image",
    "https://",
    "https://user:password@example.test/image.jpg",
  ]) {
    assert.equal(utils.sharedLinkThumbnailUrl(value), undefined);
    assert.equal(
      utils.postThumbnailUrl({ shareLinkThumbnail: value }),
      utils.DEFAULT_POST_IMAGE,
    );
  }
  const missing = utils.postDisplayMedia({ type: "SHARELINK", media: [] });
  assert.equal(missing[0].url, utils.DEFAULT_POST_IMAGE);
});

test("actual media retains mobile's priority, video previews stay images and fallback slides never modify saved media", () => {
  const post = {
    media: [
      { mediaType: "image", urlKey: "photo.jpg" },
      { mediaType: "VIDEO", urlKey: "clip.mp4", thumbnailUrlKey: "poster.jpg" },
    ],
    shareLinkThumbnail: { urlKey: "share.jpg" },
  };
  const original = JSON.stringify(post),
    slides = utils.postDisplayMedia(post);
  assert.equal(slides.length, 2);
  assert.equal(slides[0].url, bucket + "photo.jpg");
  assert.equal(slides[1].mediaType, "video");
  assert.equal(slides[1].url, bucket + "clip.mp4");
  assert.equal(
    utils.postThumbnailUrl({
      media: [post.media[1]],
      shareLinkThumbnail: post.shareLinkThumbnail,
    }),
    bucket + "poster.jpg",
  );
  assert.equal(
    utils.postThumbnailUrl({
      media: [{ mediaType: "video", url: "https://example.test/clip.mp4" }],
      shareLinkThumbnail: post.shareLinkThumbnail,
    }),
    bucket + "share.jpg",
  );
  assert.equal(JSON.stringify(post), original);
  const share = {
    _id: "id",
    media: [],
    shareLinkThumbnail: { urlKey: "share.jpg" },
  };
  utils.postDisplayMedia(share);
  assert.equal(share.media.length, 0);
  const values = editing.getPostEditValues(share);
  assert.equal(values.media.length, 0);
  assert.equal(values.shareLinkThumbnail.url, bucket + "share.jpg");
  assert.equal(values.shareLinkThumbnail.urlKey, "share.jpg");
});

const id = "111111111111111111111111";
const share = () => ({
  _id: id,
  media: [],
  website: "https://example.test",
  shareLinkThumbnail: { urlKey: "thumb.jpg" },
  author: { _id: id, userName: "qa" },
  about: { title: "QA share", description: "", country: "", keywords: [] },
  totalComments: 0,
});

test("home/share feed cards pass thumbnail-only shared links to the existing media carousel", () => {
  const Card = load("components/cards/PostCard.tsx", {
    "@/components/others/ExpandableDescription": "description",
    "@/context/AuthProvider": {
      useUserContext: () => ({ user: { currentUserId: id } }),
    },
    "../others/MotionDiv": { MotionDiv: "motion" },
    "../others/UserProfileImg": "avatar",
    "next/link": "link",
    "@/public/assets/svgs": {},
    "@/lib/utils": { getFormattedDecimal: () => "0" },
    "../options": {},
    "@/components/buttons/SharePostButton": "share",
    "../widgets": { PostFeedCarousel: "feed-carousel" },
    "../inputs": {},
    "../modals": {},
    "@/lib/utils/profilePrivacy": {
      getPostVisibilityState: () => ({ canCommentOnPosts: true }),
    },
    "@/lib/utils/postEditing": { getPostType: () => "SHARELINK" },
    "next/navigation": { usePathname: () => "/share-feed" },
    "@/lib/utils/ratings": { ratingCount: () => 0, postViewerRating: () => 0 },
    "@/lib/utils/post-hashtags": { postHashtags: () => [] },
    "./ExplorePostCard": "compact-card",
  }).default;
  const item = share(),
    tree = Card({ postFeedCard: item, index: 0 });
  const carousel = nodes(tree).find((n) => n.type === "feed-carousel");
  assert.equal(carousel.props.slides[0].url, bucket + "thumb.jpg");
  assert.equal(carousel.props.length, 1);
  assert.equal(item.media.length, 0);
});

test("details and saved collections use the same shared thumbnail without receiving an object as image src", async () => {
  const item = share();
  const Page = load("app/(root)/post/[id]/page.tsx", {
    "@/actions/post.action": { getPostByIdAction: async () => item },
    "@/components/widgets": { MoreDetailPostCarousel: "detail-carousel" },
    "./not-found": "not-found",
    "@/lib/session": { getSession: async () => "token" },
    "@/actions/chat.action": {
      getCurrentChatUserAction: async () => ({ _id: id }),
    },
    "@/lib/utils/profilePrivacy": { getPostVisibilityState: () => ({}) },
    "next/navigation": {
      redirect: () => {
        throw Error("Unexpected redirect");
      },
    },
  }).default;
  const tree = await Page({ params: { id } });
  assert.equal(
    nodes(tree).find((n) => n.type === "detail-carousel").props.slides[0].url,
    bucket + "thumb.jpg",
  );
  const Card = load("components/cards/SavedItemCard.tsx", {
    "../others/MotionDiv": { MotionDiv: "motion" },
    "@/components/others/PostMediaImage": "image",
    "../others/UserProfileImg": "avatar",
    "next/link": "link",
    "@/lib/utils": { getFormattedDecimal: () => "0" },
    "@/public/assets/svgs": {},
  }).default;
  const image = nodes(Card({ itemCard: item, index: 0 })).find(
    (n) => n.type === "image",
  );
  assert.equal(image.props.src, bucket + "thumb.jpg");
  assert.equal(typeof image.props.src, "string");
});

function hooks() {
  const cells = [];
  let cursor = 0,
    effects = [];
  return {
    react: {
      useState(initial) {
        const i = cursor++;
        cells[i] ||= {
          value: typeof initial === "function" ? initial() : initial,
        };
        return [
          cells[i].value,
          (value) => {
            cells[i].value =
              typeof value === "function" ? value(cells[i].value) : value;
          },
        ];
      },
      useRef(initial) {
        const i = cursor++;
        return (cells[i] ||= { current: initial });
      },
      useEffect(fn, deps) {
        const i = cursor++;
        if (!cells[i] || deps.some((v, j) => !Object.is(v, cells[i].deps[j]))) {
          const old = cells[i];
          cells[i] = { deps };
          effects.push(() => {
            old?.cleanup?.();
            cells[i].cleanup = fn();
          });
        }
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

test("details background uses the shared thumbnail or a video poster, never a video file as an image", () => {
  const Background = load("components/widgets/postMoreDetails/BlurredMedia.tsx", {
    "@/context/UtilsProvider": { useUtils: () => ({ mdSelectedMediaIndex: 0 }) },
    "@/components/others/PostMediaImage": "image",
  }).default;
  assert.equal(Background({ postData: share() }).props.src, bucket + "thumb.jpg");
  assert.equal(Background({ postData: { media: [{ mediaType: "video", urlKey: "clip.mp4", thumbnailUrlKey: "poster.jpg" }] } }).props.src, bucket + "poster.jpg");
  assert.equal(Background({ postData: { media: [{ mediaType: "video", urlKey: "clip.mp4" }] } }), null);
});

test("failed images switch src safely, preserve alt text and retry a newly replaced source", () => {
  const host = hooks();
  let errors = 0;
  const Image = load("components/others/PostMediaImage.tsx", {
    react: host.react,
    "next/image": "image",
  }).default;
  let src = "https://external.test/old.jpg";
  const render = () =>
    host.render(() =>
      Image({ src, alt: "QA thumbnail", onError: () => errors++ }),
    );
  assert.equal(render().props.unoptimized, true);
  render().props.onError({});
  assert.equal(render().props.src, utils.DEFAULT_POST_IMAGE);
  assert.equal(render().props.alt, "QA thumbnail");
  render().props.onError({});
  assert.equal(errors, 1);
  src = bucket + "new.jpg";
  assert.equal(render().props.src, src);
  host.unmount();
});

test("upload preview contains the full image and replacement/removal release temporary blob URLs", () => {
  const host = hooks(),
    released = [];
  let counter = 0;
  class BrowserURL extends URL {
    static createObjectURL() {
      return `blob:qa-${++counter}`;
    }
    static revokeObjectURL(url) {
      released.push(url);
    }
  }
  const Input = load(
    "components/inputs/ShareThumbnailInput.tsx",
    {
      react: host.react,
      "@/components/others/PostMediaImage": "image",
      "lucide-react": {},
    },
    { URL: BrowserURL },
  ).default;
  let value = { urlKey: "thumb.jpg" };
  const render = () =>
    host.render(() =>
      Input({
        values: value,
        fieldChange: (next) => {
          value = next;
        },
      }),
    );
  let tree = render();
  tree = render();
  assert.equal(
    nodes(tree).find((n) => n.type === "image").props.src,
    bucket + "thumb.jpg",
  );
  assert.match(
    nodes(tree).find((n) => n.type === "image").props.className,
    /object-contain/,
  );
  value = new File(["image"], "qa.png", { type: "image/png" });
  render();
  tree = render();
  assert.equal(
    nodes(tree).find((n) => n.type === "image").props.src,
    "blob:qa-1",
  );
  nodes(tree)
    .find((n) => n.type === "image")
    .props.onError();
  assert.ok(nodes(render()).some((n) => n.props?.role === "alert"));
  value = new File(["replacement"], "next.png", { type: "image/png" });
  render();
  tree = render();
  assert.equal(
    nodes(tree).find((n) => n.type === "image").props.src,
    "blob:qa-2",
  );
  assert.deepEqual(released, ["blob:qa-1"]);
  assert.equal(
    nodes(tree).some((n) => n.props?.role === "alert"),
    false,
  );
  nodes(tree)
    .find((n) => n.props?.["aria-label"] === "Remove thumbnail")
    .props.onClick();
  render();
  tree = render();
  assert.equal(
    nodes(tree).some((n) => n.type === "image"),
    false,
  );
  assert.deepEqual(released, ["blob:qa-1", "blob:qa-2"]);
  host.unmount();
});
