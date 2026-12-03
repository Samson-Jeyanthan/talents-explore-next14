export type ActiveAdvertisement = {
  id: string;
  mediaUrl: string;
  isVideo: boolean;
  title: string;
  description: string;
};

// The mobile app resolves stored media keys against this same public bucket.
const mediaBase = "https://te-files-media.s3.eu-west-2.amazonaws.com/";

export function normalizeActiveAdvertisement(
  payload: any,
): ActiveAdvertisement | null {
  const response = payload?.response?.data ?? payload?.response ?? null;
  const ad = Array.isArray(response) ? response[0] : response;
  if (!ad || typeof ad !== "object") return null;
  const raw = [
    ad.posterImage,
    ad.poster?.url,
    ad.poster?.thumbnailUrl,
    ad.posterUrl,
    ad.image,
    ad.bannerImage,
    ad.thumbnail,
    ad.media?.url,
    ad.media?.thumbnailUrl,
    ad.posterImageKey,
    ad.poster?.urlKey,
    ad.poster?.thumbnailUrlKey,
    ad.imageKey,
    ad.bannerImageKey,
    ad.thumbnailKey,
  ].find((value) => typeof value === "string" && value.trim());
  if (!raw) return null;
  const value = raw.trim();
  // Media can be a public URL or a storage key, never an executable/local URL.
  if (/^[a-z][a-z\d+.-]*:/i.test(value) && !/^https?:\/\//i.test(value))
    return null;
  try {
    const url = new URL(
      /^https?:\/\//i.test(value)
        ? value
        : mediaBase + value.replace(/^\/+/, ""),
    );
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return null;
    return {
      id:
        typeof ad._id === "string"
          ? ad._id
          : typeof ad.id === "string"
            ? ad.id
            : "active-ad",
      mediaUrl: url.href,
      isVideo: /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(url.pathname),
      title: typeof ad.title === "string" ? ad.title : "",
      description: typeof ad.description === "string" ? ad.description : "",
    };
  } catch {
    return null;
  }
}
