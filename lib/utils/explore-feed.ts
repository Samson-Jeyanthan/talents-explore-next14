import type { IPost } from "@/types/post.types";
import {
  exploreMedia,
  exploreThumbnail,
  type ExploreItem,
} from "@/lib/utils/explore";

/** Keep permissions and viewer ratings while adapting search records to feed cards. */
export function exploreFeedPost(item: ExploreItem): IPost | null {
  if (
    !item.author ||
    !/^[a-f\d]{24}$/i.test(item.author._id || "") ||
    typeof item.author.userName !== "string"
  )
    return null;
  const about = item.about && typeof item.about === "object" ? item.about : {};
  const media = exploreMedia(item).flatMap((asset) => {
    if (asset.url) return [asset];
    return asset.thumbnailUrl
      ? [{ ...asset, mediaType: "image", url: asset.thumbnailUrl }]
      : [];
  });
  if (!media.length)
    media.push({
      mediaType: "image",
      url: exploreThumbnail(item),
      thumbnailUrl: undefined,
    });
  const number = (value: unknown) =>
    Number.isFinite(Number(value)) ? Number(value) : 0;
  return {
    ...item,
    author: item.author,
    about: {
      ...about,
      title: typeof about.title === "string" ? about.title : "Untitled post",
      description:
        typeof about.description === "string" ? about.description : "",
    },
    media,
    totalComments: number(item.totalComments ?? item.numberOfComments),
    numberOfRating: number(item.numberOfRating),
    postRating: number(item.postRating),
    yourRating: number(item.yourRating),
  } as IPost;
}
