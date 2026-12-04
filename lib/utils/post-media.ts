const mediaBase = "https://te-files-media.s3.eu-west-2.amazonaws.com/";
export const DEFAULT_POST_IMAGE = "/assets/images/default-save-folder.png";

/** Mobile accepts public URLs and storage keys from several API versions. */
export function postMediaUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const raw = value.trim();
  if (raw.startsWith("/assets/")) return raw;
  if (raw.startsWith("//")) return undefined;
  if (/^[a-z][a-z\d+.-]*:/i.test(raw) && !/^https?:\/\//i.test(raw))
    return undefined;
  try {
    const url = new URL(
      /^https?:\/\//i.test(raw) ? raw : mediaBase + raw.replace(/^\/+/, ""),
    );
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

export function sharedLinkThumbnailUrl(value: unknown): string | undefined {
  const thumbnail =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  return [
    typeof value === "string" ? value : thumbnail.url,
    thumbnail.thumbnailUrl,
    thumbnail.urlKey,
    thumbnail.thumbnailUrlkey,
    thumbnail.thumbnailUrlKey,
  ]
    .map(postMediaUrl)
    .find(Boolean);
}

type PostMediaSource = {
  media?: unknown;
  shareLinkThumbnail?: unknown;
  website?: unknown;
  type?: unknown;
};
export type DisplayPostMedia = {
  mediaType: "image" | "video";
  url: string;
  thumbnailUrl?: string;
  [key: string]: unknown;
};

/** Display-only: never write the fallback slide back into an edited post. */
export function postDisplayMedia(post: PostMediaSource): DisplayPostMedia[] {
  const list = Array.isArray(post.media)
    ? post.media
    : post.media
      ? [post.media]
      : [];
  const media: DisplayPostMedia[] = list.flatMap<DisplayPostMedia>((item) => {
    if (!item || typeof item !== "object") return [];
    const url = [item.url, item.urlKey].map(postMediaUrl).find(Boolean);
    const thumbnailUrl = [
      item.thumbnailUrl,
      item.thumbnailUrlkey,
      item.thumbnailUrlKey,
    ]
      .map(postMediaUrl)
      .find(Boolean);
    const video = String(item.mediaType || "image").toLowerCase() === "video";
    if (video && url)
      return [{ ...item, mediaType: "video" as const, url, thumbnailUrl }];
    const image = video ? thumbnailUrl : url || thumbnailUrl;
    return image
      ? [{ ...item, mediaType: "image" as const, url: image, thumbnailUrl }]
      : [];
  });
  if (media.length) return media;
  const thumbnail = sharedLinkThumbnailUrl(post.shareLinkThumbnail);
  if (thumbnail) return [{ mediaType: "image", url: thumbnail }];
  return post.website ||
    post.type === "SHARELINK" ||
    post.shareLinkThumbnail != null
    ? [{ mediaType: "image", url: DEFAULT_POST_IMAGE }]
    : [];
}

export function postThumbnailUrl(
  post: PostMediaSource,
  fallback = DEFAULT_POST_IMAGE,
): string {
  const preview = postDisplayMedia(post)
    .map((media) =>
      media.mediaType === "video" ? media.thumbnailUrl : media.url,
    )
    .find(Boolean);
  return preview || sharedLinkThumbnailUrl(post.shareLinkThumbnail) || fallback;
}
