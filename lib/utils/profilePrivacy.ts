import { followFlag } from "./connections";

type VisibilityValue = "NO_ONE" | "FOLLOW" | "EVERY_ONE" | string | undefined;

function getPrivacySource(userData: any) {
  return { ...userData?.profilePrivacy, ...userData?.privacy, ...userData?.privacySettings };
}

export function privacyBoolean(value: unknown, fallback = true): boolean {
  if (value === true || value === 1 || value === "1") return true;
  if (value === false || value === 0 || value === "0") return false;
  if (typeof value === "string") {
    if (value.trim().toLowerCase() === "true") return true;
    if (value.trim().toLowerCase() === "false") return false;
  }
  return fallback;
}

function settingAllows(userData: any, key: string): boolean {
  const value = getPrivacySource(userData)?.[key] ?? userData?.[`${key}Visibility`];
  if (value == null || value === "") return true;
  if (value === "NO_ONE") return false;
  if (value === "EVERY_ONE") return true;
  if (value === "FOLLOW") return followFlag(userData?.isFollowing ?? userData?.isFollow);
  return privacyBoolean(value, false);
}

export function socialLinkType(link: any): string {
  const raw = String(link?.type || link?.platform || link?.name || link?.label || "").trim().toLowerCase();
  if (raw.includes("face")) return "facebook";
  if (raw.includes("insta")) return "instagram";
  if (raw.includes("linked")) return "linkedin";
  try {
    const host = new URL(link?.url).hostname.toLowerCase().replace(/^www\./, "");
    for (const type of ["facebook", "instagram", "linkedin"])
      if (host === `${type}.com` || host.endsWith(`.${type}.com`)) return type;
  } catch {}
  return raw;
}

export function socialLinkVisible(link: any): boolean {
  for (const key of ["show", "isShow", "visible"])
    if (link?.[key] != null) return privacyBoolean(link[key]);
  return true;
}

export function canViewBooleanField(
  userData: any,
  key: string,
  isOwnProfile: boolean,
) {
  if (isOwnProfile) {
    return true;
  }

  return canViewByVisibility(userData, "profileView", false) && privacyBoolean(getPrivacySource(userData)?.[key]);
}

export function canViewByVisibility(
  userData: any,
  key: string,
  isOwnProfile: boolean,
) {
  if (isOwnProfile) {
    return true;
  }

  const permissionKeys: Record<string, string[]> = {
    profileView: ["canViewProfile"],
    postView: ["canViewPosts", "canViewPost"],
    followers: ["canViewFollowers", "canSeeFollowers"],
    followings: ["canViewFollowing", "canViewFollowings", "canSeeFollowing"],
    profileRating: ["canViewProfileRatings", "canViewRatings"],
    postRating: ["canRatePosts", "canRatePost"],
    postComments: ["canComment", "canCommentOnPosts", "canCommentPost"],
    mention: ["canMention", "canTag"],
  };
  for (const name of permissionKeys[key] || []) {
    const permission = userData?.permissions?.[name];
    if (permission !== undefined && permission !== null)
      return privacyBoolean(permission, false);
  }
  const direct = userData?.permissions?.[key] as VisibilityValue | boolean;
  if (direct != null && !["NO_ONE", "FOLLOW", "EVERY_ONE"].includes(String(direct)))
    return privacyBoolean(direct, false);
  return settingAllows(direct != null ? { ...userData, privacySettings: { ...getPrivacySource(userData), [key]: direct } } : userData, key);
}

export function getVisibleSocialLinks(userData: any, isOwnProfile: boolean) {
  const links = Array.isArray(userData?.morePersonalInfo?.socialLinks) ? userData.morePersonalInfo.socialLinks : [];

  if (isOwnProfile) {
    return links;
  }

  if (!canViewByVisibility(userData, "profileView", false)) return [];
  return links.filter(socialLinkVisible);
}

export function getProfileVisibilityState(
  userData: any,
  isOwnProfile: boolean,
) {
  const canViewProfile = canViewByVisibility(
    userData,
    "profileView",
    isOwnProfile,
  );
  const canViewPosts = canViewProfile && canViewByVisibility(userData, "postView", isOwnProfile);
  return {
    canViewProfile,
    canViewSharedLinks:
      isOwnProfile ||
      (canViewProfile &&
        settingAllows(userData, "postShare") &&
        followFlag(
          userData?.permissions?.canShare ??
            userData?.canShare ??
            userData?.isTalent,
        )),
    canViewPosts,
    // Credits are post content; postShare controls the separate Shared Links tab.
    canViewSharedPosts: canViewPosts,
    canViewFollowers: canViewProfile && canViewByVisibility(userData, "followers", isOwnProfile),
    canViewFollowings: canViewProfile && canViewByVisibility(
      userData,
      "followings",
      isOwnProfile,
    ),
    canViewProfileRatings: canViewProfile && canViewByVisibility(
      userData,
      "profileRating",
      isOwnProfile,
    ),
    canRateProfile:
      isOwnProfile ||
      (canViewProfile && (userData?.permissions?.canRateProfile != null
        ? followFlag(userData.permissions.canRateProfile)
        : settingAllows(userData, "profileRating"))),
    canRatePosts: canViewByVisibility(userData, "postRating", isOwnProfile),
    canCommentOnPosts: canViewByVisibility(
      userData,
      "postComments",
      isOwnProfile,
    ),
    canReceiveMessages: isOwnProfile
      ? true
      : privacyBoolean(userData?.permissions?.canReceiveMessages ?? userData?.permissions?.canMessage ?? getPrivacySource(userData)?.messageRequest),
  };
}

/** Feed/detail permissions live on the post, not just on its author. */
export function getPostVisibilityState(post: any, isOwnPost: boolean) {
  const author = post?.author || {};
  const permissions = { ...author.permissions, ...post?.permissions };
  // Resolve aliases within the post first, so an author-level alias cannot
  // override an explicit denial returned for this post.
  for (const aliases of [
    ["canRatePosts", "canRatePost"],
    ["canComment", "canCommentOnPosts", "canCommentPost"],
  ]) {
    const key = aliases.find((name) => post?.permissions?.[name] != null);
    if (key) permissions[aliases[0]] = post.permissions[key];
  }
  return getProfileVisibilityState({
    ...author,
    privacySettings: { ...getPrivacySource(author), ...getPrivacySource(post) },
    permissions,
  }, isOwnPost);
}
