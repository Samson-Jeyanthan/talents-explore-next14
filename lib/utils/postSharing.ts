// Profiles and collaborations reuse the post conversation picker and draft.
export type SharedPost = {
  id: string;
  title: string;
  profileUsername?: string;
  kind?: "collaboration";
};
type PostShareData = { title: string; url: string };
type ShareBrowser = {
  share?: (data: PostShareData) => Promise<void>;
  canShare?: (data: PostShareData) => boolean;
  clipboard?: { writeText: (text: string) => Promise<void> };
};

export function readSharedPost(
  params: Record<string, string | string[] | undefined>,
): SharedPost | undefined {
  if (params.shareCollaboration !== undefined) {
    if (
      typeof params.shareCollaboration !== "string" ||
      !/^[a-f\d]{24}$/i.test(params.shareCollaboration)
    )
      return;
    return {
      id: params.shareCollaboration,
      kind: "collaboration",
      title:
        typeof params.shareTitle === "string"
          ? params.shareTitle.trim().slice(0, 300) ||
            "Talents Explore collaboration"
          : "Talents Explore collaboration",
    };
  }
  if (params.shareProfile !== undefined) {
    if (
      typeof params.shareProfile !== "string" ||
      !/^[a-f\d]{24}$/i.test(params.shareProfile) ||
      typeof params.shareUsername !== "string" ||
      !validProfileUsername(params.shareUsername)
    )
      return;
    return {
      id: params.shareProfile,
      title: `@${params.shareUsername}`,
      profileUsername: params.shareUsername,
    };
  }
  if (
    typeof params.sharePost !== "string" ||
    !/^[a-f\d]{24}$/i.test(params.sharePost)
  )
    return;
  return {
    id: params.sharePost,
    title:
      typeof params.shareTitle === "string"
        ? params.shareTitle.trim().slice(0, 300) || "Talents Explore post"
        : "Talents Explore post",
  };
}

export function postShareParams(post: SharedPost) {
  if (post.kind === "collaboration")
    return new URLSearchParams({
      shareCollaboration: post.id,
      shareTitle: post.title,
    }).toString();
  if (post.profileUsername !== undefined)
    return new URLSearchParams({
      shareProfile: post.id,
      shareUsername: post.profileUsername,
    }).toString();
  return new URLSearchParams({
    sharePost: post.id,
    shareTitle: post.title,
  }).toString();
}

export function getPostShareData(origin: string, post: SharedPost) {
  if (!/^[a-f\d]{24}$/i.test(post.id))
    throw new Error("This post cannot be shared.");
  const base = new URL(origin);
  if (!["http:", "https:"].includes(base.protocol))
    throw new Error("This post cannot be shared.");
  if (post.profileUsername !== undefined) {
    if (!validProfileUsername(post.profileUsername))
      throw new Error("This profile cannot be shared.");
    return {
      title: `@${post.profileUsername}`,
      url: `${base.origin}/profile/${encodeURIComponent(post.profileUsername)}/${post.id}`,
    };
  }
  return {
    title:
      post.title.trim().slice(0, 300) ||
      (post.kind === "collaboration"
        ? "Talents Explore collaboration"
        : "Talents Explore post"),
    url: `${base.origin}/${post.kind === "collaboration" ? "collaboration" : "post"}/${post.id}`,
  };
}

function validProfileUsername(value: string) {
  return (
    value.length > 0 &&
    value.length <= 100 &&
    value.trim() === value &&
    !/[\s/\\?#]/.test(value) &&
    !Array.from(value).some(
      (character) =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    ) &&
    value !== "." &&
    value !== ".."
  );
}

export async function copyPostLink(
  url: string,
  browser: ShareBrowser,
): Promise<"copied" | "manual"> {
  try {
    if (!browser.clipboard?.writeText) return "manual";
    await browser.clipboard.writeText(url);
    return "copied";
  } catch {
    return "manual";
  }
}

export async function sharePostLink(
  data: { title: string; url: string },
  browser: ShareBrowser,
): Promise<"shared" | "cancelled" | "copied" | "manual"> {
  try {
    if (browser.share && (!browser.canShare || browser.canShare(data))) {
      await browser.share(data);
      return "shared";
    }
  } catch (error) {
    // Dismissing the native chooser is an ordinary cancellation.
    if (
      error &&
      typeof error === "object" &&
      "name" in error &&
      error.name === "AbortError"
    )
      return "cancelled";
  }
  return copyPostLink(data.url, browser);
}

export function sharedPostDraft(origin: string, post: SharedPost) {
  const data = getPostShareData(origin, post);
  return `${data.title}\n${data.url}`;
}

export function removeShareParams(href: string) {
  const url = new URL(href);
  url.searchParams.delete("sharePost");
  url.searchParams.delete("shareTitle");
  url.searchParams.delete("shareProfile");
  url.searchParams.delete("shareUsername");
  url.searchParams.delete("shareCollaboration");
  return `${url.pathname}${url.search}${url.hash}`;
}
