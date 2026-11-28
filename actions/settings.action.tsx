"use server";

import axios from "axios";
import { getAuthHeaders as resolveSessionHeaders } from "@/lib/session";
import { isRedirectError } from "next/dist/client/components/redirect";
import { getUserPersonalInfoAction } from "./auth.action";
import { deleteCurrentAccountAction } from "./account-deletion.action";
import { changePasswordRequestValidation } from "@/lib/validations/password.validation";
import { revalidatePath } from "next/cache";
import { privacyReadValidation, privacyUpdateValidation, socialPrivacyUpdateValidation } from "@/lib/utils/privacy-settings";
import { socialLinkType, socialLinkVisible } from "@/lib/utils/profilePrivacy";

type PrivacyPayload = Record<string, any>;

type NotificationPayload = {
  pushNotofication: boolean;
  quiteMode: boolean;
  quiteModeStartTime?: string | null;
  quiteModeEndTime?: string | null;
};

export type AdvertisementRequestPayload = {
  firstName: string;
  lastName: string;
  companyName: string;
  typeOfAdvertisement: string;
  targetAudience: string;
  preferredLocations: string;
  budget: string;
  startDate: string;
  finishDate: string;
  furtherDetails: string;
  contactInfo: string;
};

export type PaidPromotionRequestPayload = {
  firstName: string;
  lastName: string;
  dob: string;
  profession: string;
  teProfileUsername: string;
  skills: string;
  height: string;
  ethnic: string;
  language: string;
  location: string;
  previousExperience: string;
  availability: string;
  expectedPayPerPost: string;
  followersByPlatform: string;
  socialMediaLinks: string;
  contactInfo: string;
};

export type HelpSupportPayload = {
  name: string;
  email: string;
  accountType: string;
  priority: "Low" | "Medium" | "High";
  summary: string;
  description: string;
  attachmentUrl: string;
};

export type FeedbackPayload = {
  fullName: string;
  email: string;
  workingWell: string;
  improvements: string;
  attachmentUrl: string;
};

async function getAccessToken() {
  const headers = await resolveSessionHeaders();
  return headers.Authorization.slice("Bearer ".length);
}

function getAuthHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
}

async function getCurrentUser() {
  const token = await getAccessToken();

  if (!token) {
    return { token: "", user: null };
  }

  try {
    const userRes = await getUserPersonalInfoAction(token);
    if (userRes?.status !== "7400" || !userRes?.response?._id) {
      throw new Error(
        "Unable to load your settings profile. Please try again.",
      );
    }
    return {
      token,
      user: userRes?.response || null,
    };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    throw new Error("Unable to load your settings profile. Please try again.");
  }
}

export async function getCurrentSettingsUserAction() {
  const { user } = await getCurrentUser();
  return user || null;
}

async function getRequestList(path: string) {
  try {
    const token = await getAccessToken();
    if (!token) return [];

    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/${path}`,
      {
        headers: getAuthHeaders(token),
      },
    );
    const data = response.data;
    return data?.status === "7400" && Array.isArray(data?.response)
      ? data.response
      : [];
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error(`get ${path} failed:`, error);
    return [];
  }
}

async function submitRequest(path: string, payload: Record<string, string>) {
  try {
    const token = await getAccessToken();
    if (!token)
      return {
        status: "7401",
        message: "Your session has expired. Please sign in again.",
      };

    const response = await axios.post(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/${path}`,
      payload,
      {
        headers: {
          ...getAuthHeaders(token),
          "Content-Type": "application/json",
        },
      },
    );
    return response.data;
  } catch (error: any) {
    if (isRedirectError(error)) throw error;
    return {
      status: "5000",
      message:
        error?.response?.data?.message || "Unable to submit your request",
    };
  }
}

export async function getAdvertisementRequestsAction() {
  return getRequestList("advertisement-request");
}

export async function submitAdvertisementRequestAction(
  payload: AdvertisementRequestPayload,
) {
  return submitRequest("advertisement-request", payload);
}

export async function getPaidPromotionRequestsAction() {
  return getRequestList("promo-request");
}

export async function submitPaidPromotionRequestAction(
  payload: PaidPromotionRequestPayload,
) {
  return submitRequest("promo-request", payload);
}

export async function submitHelpSupportAction(payload: HelpSupportPayload) {
  return submitRequest("help-support", payload);
}

export async function submitFeedbackAction(payload: FeedbackPayload) {
  return submitRequest("feedback", payload);
}

export async function getPrivacySettingsAction(accessToken?: string) {
  try {
    const { token, user } = await getCurrentUser();

    if (!token || user?.isTalent !== true) {
      return null;
    }

    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/user/privacy`,
      {
        headers: getAuthHeaders(token),
        timeout: 15000,
      },
    );

    const parsed = privacyReadValidation.safeParse(response.data?.response);
    return response.data?.status === "7400" && parsed.success ? parsed.data : null;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("getPrivacySettingsAction failed:", error);
    return null;
  }
}

function invalidatePrivacy() {
  revalidatePath("/settings/[[...slug]]", "page");
  revalidatePath("/profile/[username]/[userId]", "layout");
  revalidatePath("/home");
  revalidatePath("/share-feed");
  revalidatePath("/explore", "layout");
}

export async function updatePrivacySettingsAction(payload: PrivacyPayload) {
  try {
    const { token, user } = await getCurrentUser();

    if (!token || user?.isTalent !== true) {
      return {
        status: "7403",
        message: "Profile privacy controls are available to talent accounts.",
      };
    }

    const parsed = privacyUpdateValidation.safeParse(payload);
    if (!parsed.success) return { status: "7401", message: "Choose valid privacy settings." };
    const response = await axios.put(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/user/privacy`,
      parsed.data,
      {
        headers: getAuthHeaders(token),
        timeout: 15000,
      },
    );

    if (response.data?.status === "7400") invalidatePrivacy();
    return response.data;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("updatePrivacySettingsAction failed:", error);
    return false;
  }
}

export async function updateSocialLinksPrivacyAction(payload: any[]) {
  try {
    const { token, user } = await getCurrentUser();

    if (!token || user?.isTalent !== true) {
      return {
        status: "7403",
        message:
          "Social link privacy controls are available to talent accounts.",
      };
    }

    const parsed = socialPrivacyUpdateValidation.safeParse(payload);
    const links = Array.isArray(user?.morePersonalInfo?.socialLinks) ? user.morePersonalInfo.socialLinks : [];
    if (!parsed.success || !parsed.data.every((entry) => {
      const type = socialLinkType(entry);
      return ["facebook", "instagram", "linkedin"].includes(type) && links.some((link: any) =>
        socialLinkType(link) === type && link.url === entry.url && (link.type || type) === entry.type,
      );
    })) return { status: "7401", message: "Connect this social link in Edit Profile before changing visibility." };
    // This endpoint can replace the social-links array. Merge the requested
    // visibility into the fresh account data so other links are never removed.
    const socialLinks = links.map((link: any) => {
      const change = parsed.data.find((entry) =>
        socialLinkType(entry) === socialLinkType(link) && entry.url === link.url,
      );
      return {
        type: link.type || socialLinkType(link),
        url: link.url,
        show: change ? change.show : socialLinkVisible(link),
      };
    });
    const response = await axios.put(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/user/privacy/socialLinks`,
      socialLinks,
      {
        headers: getAuthHeaders(token),
        timeout: 15000,
      },
    );

    if (response.data?.status === "7400") invalidatePrivacy();
    return response.data?.status === "7400" ? { ...response.data, socialLinks } : response.data;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("updateSocialLinksPrivacyAction failed:", error);
    return false;
  }
}

export async function getNotificationSettingsAction(
  userId?: string,
  accessToken?: string,
) {
  try {
    const sessionUser = userId ? null : await getCurrentUser();
    const token = accessToken || sessionUser?.token || "";
    const currentUserId = userId || sessionUser?.user?._id;

    if (!token || !currentUserId) {
      return null;
    }

    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/notification/settings/${currentUserId}`,
      {
        headers: getAuthHeaders(token),
      },
    );

    return response.data?.status === "7400"
      ? response.data?.response || null
      : null;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("getNotificationSettingsAction failed:", error);
    return null;
  }
}

export async function updateNotificationSettingsAction(
  id: string,
  payload: NotificationPayload,
) {
  try {
    const { token } = await getCurrentUser();

    if (!token || !id) {
      return false;
    }

    const response = await axios.put(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/notification/settings/${id}`,
      payload,
      {
        headers: getAuthHeaders(token),
      },
    );

    return response.data;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("updateNotificationSettingsAction failed:", error);
    return false;
  }
}

export async function changePasswordSettingsAction(payload: unknown) {
  const parsed = changePasswordRequestValidation.safeParse(payload);
  if (!parsed.success)
    return { status: "400", message: parsed.error.issues[0].message };
  try {
    const { token } = await getCurrentUser();

    if (!token) {
      return false;
    }

    const response = await axios.put(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/user/changePassword`,
      parsed.data,
      {
        headers: getAuthHeaders(token),
        timeout: 15000,
      },
    );

    return response.data;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    return {
      status: "400",
      message: "Unable to change your password. Please try again.",
    };
  }
}

export async function deactivateAccountSettingsAction() {
  try {
    const { token } = await getCurrentUser();

    if (!token) {
      return false;
    }

    const response = await axios.delete(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/user/deactivateAccount`,
      {
        headers: getAuthHeaders(token),
      },
    );

    return response.data;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("deactivateAccountSettingsAction failed:", error);
    return false;
  }
}

export async function deleteAccountSettingsAction(
  expectedAccountId: unknown,
  confirmed: unknown,
) {
  return deleteCurrentAccountAction(expectedAccountId, confirmed);
}

export async function getSettingsActivityFeedAction(
  feedType: "deleted-post" | "deleted-share" | "star-post" | "star-share",
  pageNo = 1,
  pageSize = 12,
) {
  try {
    const { token, user } = await getCurrentUser();

    if (!token || !user?._id) {
      return [];
    }

    const endpointMap = {
      "deleted-post": "/feeds/profile/deleted/post",
      "deleted-share": "/feeds/profile/deleted/share",
      "star-post": "/feeds/starRating/post",
      "star-share": "/feeds/starRating/shareLink",
    } as const;

    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}${endpointMap[feedType]}`,
      {
        headers: getAuthHeaders(token),
        params: {
          pageNo,
          pageSize,
          viewUserId: user._id,
        },
      },
    );

    return response.data?.status === "7400" &&
      Array.isArray(response.data?.response)
      ? response.data.response
      : [];
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("getSettingsActivityFeedAction failed:", error);
    return [];
  }
}

export async function restoreDeletedPostSettingsAction(postId: string) {
  try {
    const { token } = await getCurrentUser();

    if (!token || !postId) {
      return false;
    }

    const response = await axios.put(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/te-post/restore/${postId}`,
      undefined,
      {
        headers: getAuthHeaders(token),
      },
    );

    return response.data;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("restoreDeletedPostSettingsAction failed:", error);
    return false;
  }
}

export async function permanentlyDeletePostSettingsAction(postId: string) {
  try {
    const { token } = await getCurrentUser();

    if (!token || !postId) {
      return false;
    }

    const response = await axios.delete(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/te-post/permantely/${postId}`,
      {
        headers: getAuthHeaders(token),
      },
    );

    return response.data;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("permanentlyDeletePostSettingsAction failed:", error);
    return false;
  }
}
