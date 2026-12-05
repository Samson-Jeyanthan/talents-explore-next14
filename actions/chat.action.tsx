"use server";

import axios from "axios";
// import { getSession } from "@/lib/session";
import { getUserPersonalInfoAction } from "./auth.action";
import { getAuthHeaders as resolveSessionHeaders } from "@/lib/session";
import {
  chatMessageValidation,
  ChatMessageInput,
} from "@/lib/validations/chat.validation";
import { isRedirectError } from "next/dist/client/components/redirect";
import {
  canUseCollaborationChat,
  groupMemberAllowed,
} from "@/lib/utils/collaboration-schedule";

const SUCCESS_STATUS = "7400";

type CurrentChatUser = {
  _id: string;
  isTalent: boolean;
  userName: string;
  profileImage: string | null;
  professional: string;
};

type ChatUnreadCount = {
  oneToOne: number;
  group: number;
  request: number;
};

type ChatMessagesParams = {
  roomId: string;
  id?: string | null;
  direction?: "up" | "down";
  pageSize?: number;
  expectedViewerId?: string;
  throwOnFailure?: boolean;
};

type SendChatMessagePayload = ChatMessageInput;

async function getAccessToken() {
  const headers = await resolveSessionHeaders();
  return headers.Authorization.slice("Bearer ".length);
}

function getAuthHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
  };
}

function normalizeChatRoomResponse(responseData: any) {
  const looksLikeRoom = (item: any) =>
    item &&
    typeof item === "object" &&
    (typeof item.roomId === "string" ||
      typeof item._id === "string" ||
      Array.isArray(item.member));

  const findNestedRoomArray = (value: any): any[] => {
    if (!value) {
      return [];
    }

    if (Array.isArray(value)) {
      if (value.some(looksLikeRoom)) {
        return value;
      }

      for (const entry of value) {
        const nested = findNestedRoomArray(entry);
        if (nested.length > 0) {
          return nested;
        }
      }

      return [];
    }

    if (typeof value === "object") {
      for (const nestedValue of Object.values(value)) {
        const nested = findNestedRoomArray(nestedValue);
        if (nested.length > 0) {
          return nested;
        }
      }
    }

    return [];
  };

  if (Array.isArray(responseData?.response)) {
    return responseData.response;
  }

  if (Array.isArray(responseData?.response?.list)) {
    return responseData.response.list;
  }

  if (Array.isArray(responseData?.data)) {
    return responseData.data;
  }

  if (Array.isArray(responseData)) {
    return responseData;
  }

  return findNestedRoomArray(responseData);
}

function normalizeChatMessagesResponse(responseData: any): any[] {
  const looksLikeMessage = (item: any) =>
    item &&
    typeof item === "object" &&
    (typeof item._id === "string" ||
      typeof item.chatId === "string" ||
      typeof item.content === "string" ||
      typeof item.createdAt === "string");

  const findMessages = (value: any): any[] => {
    if (!value) return [];
    if (Array.isArray(value)) {
      if (value.some(looksLikeMessage)) return value;
      for (const item of value) {
        const nested = findMessages(item);
        if (nested.length) return nested;
      }
      return [];
    }

    if (typeof value === "object") {
      for (const key of ["messages", "list", "data", "response"]) {
        const nested = findMessages(value[key]);
        if (nested.length) return nested;
      }
    }
    return [];
  };

  return findMessages(responseData?.response ?? responseData);
}

async function getCurrentUserResponse() {
  const token = await getAccessToken();

  if (!token) {
    return { token: "", user: null };
  }

  try {
    const response = await getUserPersonalInfoAction(token);
    if (response?.status !== SUCCESS_STATUS || !response.response?._id)
      return { token: "", user: null };
    return {
      token,
      user: response?.response || null,
    };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("getCurrentUserResponse failed:");
    return { token: "", user: null };
  }
}

export async function getCurrentChatUserAction(): Promise<CurrentChatUser | null> {
  const { user } = await getCurrentUserResponse();

  if (!user?._id) {
    return null;
  }

  return {
    _id: user._id,
    isTalent: user.isTalent === true,
    userName: user.userName || "",
    profileImage: user?.personalInfo?.profileImage || null,
    professional: user?.personalInfo?.professional || "",
  };
}

export async function getChatUnreadCountAction(): Promise<ChatUnreadCount> {
  const snapshot = await getChatUnreadSnapshotAction();
  return snapshot.counts || { oneToOne: 0, group: 0, request: 0 };
}

export async function getChatUnreadSnapshotAction(expectedViewerId?: string) {
  let viewerId: string | null = null;
  try {
    const { token, user } = await getCurrentUserResponse();
    viewerId = user?._id || null;
    if (
      !token ||
      !viewerId ||
      (expectedViewerId && viewerId !== expectedViewerId)
    )
      return { viewerId, counts: null };

    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/unreadTabCount/${user._id}`,
      {
        headers: getAuthHeaders(token),
        timeout: 15000,
      },
    );

    if (response.data?.status === SUCCESS_STATUS) {
      return {
        viewerId,
        counts: {
          oneToOne: Number(response.data?.response?.oneToOne || 0),
          group:
            user.isTalent === true
              ? Number(response.data?.response?.group || 0)
              : 0,
          request: Number(response.data?.response?.request || 0),
        },
      };
    }

    return { viewerId, counts: null };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("getChatUnreadCountAction failed:");
    return { viewerId, counts: null };
  }
}

export async function getChatRoomsAction(
  type: "chat" | "request" = "chat",
  pageNumber = 1,
  pageSize = 10,
) {
  try {
    const { token, user } = await getCurrentUserResponse();

    if (!token || !user?._id) {
      return [];
    }

    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/getChatRooms/${user._id}/${type.toUpperCase()}`,
      {
        headers: getAuthHeaders(token),
        params: {
          userId: user._id,
          pageNumber,
          pageSize,
        },
      },
    );

    const normalizedRooms = normalizeChatRoomResponse(response.data);

    if (response.data?.status === SUCCESS_STATUS) {
      return normalizedRooms;
    }

    console.error("getChatRoomsAction unexpected response:");
    return [];
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("getChatRoomsAction failed:");
    return [];
  }
}

export async function getGroupChatRoomsAction(pageNumber = 1, pageSize = 10) {
  try {
    const { token, user } = await getCurrentUserResponse();

    if (!token || !user?._id || user.isTalent !== true) {
      return [];
    }

    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/group/getChatRooms/${user._id}`,
      {
        headers: getAuthHeaders(token),
        params: {
          userId: user._id,
          pageNumber,
          pageSize,
        },
      },
    );

    const normalizedRooms = normalizeChatRoomResponse(response.data);

    if (response.data?.status === SUCCESS_STATUS) {
      return normalizedRooms;
    }

    console.error("getGroupChatRoomsAction unexpected response:");
    return [];
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("getGroupChatRoomsAction failed:");
    return [];
  }
}

export async function createOneToOneChatAction(userIdB: string) {
  try {
    const { token, user } = await getCurrentUserResponse();

    if (!token || !user?._id || !userIdB) {
      return null;
    }

    const response = await axios.post(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/oneToOneChat`,
      {
        userIdA: user._id,
        userIdB,
      },
      {
        headers: getAuthHeaders(token),
      },
    );

    return response.data?.status === SUCCESS_STATUS
      ? response.data?.response
      : null;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("createOneToOneChatAction failed:");
    return null;
  }
}

async function readChatMembers(token: string, user: any, roomId: string) {
  if (!token || !user?._id || !roomId)
    return { status: "400", list: [], info: null };
  const response = await axios.get(
    `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/members/${roomId}/${user._id}`,
    { headers: getAuthHeaders(token), timeout: 15000 },
  );
  const list = response.data?.response?.list;
  if (response.data?.status !== SUCCESS_STATUS || !Array.isArray(list))
    return { status: "400", list: [], info: null };
  const info = response.data.response.info;
  const isGroup =
    info?.type?.toUpperCase() === "GROUP" ||
    list.some((member: any) => member?.roomType?.toLowerCase() === "group");
  // Group socket leave/disconnect history is not a collaboration permission.
  // Current owner/role authorization below controls re-entry for old members.
  const belongsToViewer = groupMemberAllowed(user, list, isGroup);
  if (
    !belongsToViewer ||
    (user.isTalent !== true && !["CHAT", "REQUEST"].includes(info?.type))
  )
    return { status: "403", list: [], info: null };
  if (isGroup) {
    if (user.isTalent !== true) return { status: "403", list: [], info: null };
    const group = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/groupChatRoomDetails/${roomId}`,
      { headers: getAuthHeaders(token), timeout: 15000 },
    );
    const collaborationId = group.data?.response?._id;
    if (
      group.data?.status !== SUCCESS_STATUS ||
      !/^[a-f\d]{24}$/i.test(collaborationId || "")
    )
      return { status: "403", list: [], info: null };
    const details = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/collaboration/${collaborationId}/details`,
      { headers: getAuthHeaders(token), timeout: 15000 },
    );
    if (
      details.data?.status !== SUCCESS_STATUS ||
      !details.data?.response?.collaboration ||
      !canUseCollaborationChat(user, details.data.response)
    )
      return { status: "403", list: [], info: null };
    return { status: SUCCESS_STATUS, list, info: { ...info, type: "GROUP" } };
  }
  return { status: SUCCESS_STATUS, list, info: info || null };
}

export async function getChatMembersAction(
  roomId: string,
  expectedViewerId?: string,
) {
  try {
    const { token, user } = await getCurrentUserResponse();
    if (expectedViewerId && user?._id !== expectedViewerId)
      return { status: "403", list: [], info: null };
    return await readChatMembers(token, user, roomId);
  } catch (error) {
    if (isRedirectError(error)) throw error;
    return { status: "400", list: [], info: null };
  }
}

export async function getGroupChatRoomDetailsAction(roomId: string) {
  try {
    const { token, user } = await getCurrentUserResponse();

    if (!token || !roomId || user?.isTalent !== true) {
      return null;
    }
    if ((await readChatMembers(token, user, roomId)).status !== SUCCESS_STATUS)
      return null;

    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/groupChatRoomDetails/${roomId}`,
      {
        headers: getAuthHeaders(token),
        timeout: 15000,
      },
    );

    return response.data?.status === SUCCESS_STATUS
      ? response.data?.response || null
      : null;
  } catch (error) {
    if (isRedirectError(error)) throw error;

    return null;
  }
}

export async function getChatMessagesAction({
  roomId,
  id = null,
  direction = "down",
  pageSize = 10,
  expectedViewerId,
  throwOnFailure = false,
}: ChatMessagesParams) {
  try {
    const { token, user } = await getCurrentUserResponse();

    if (!token || !user?._id || !roomId) {
      if (throwOnFailure) throw new Error("Conversation unavailable.");
      return [];
    }
    if (
      (expectedViewerId && user._id !== expectedViewerId) ||
      (await readChatMembers(token, user, roomId)).status !== SUCCESS_STATUS
    ) {
      if (throwOnFailure) throw new Error("Conversation unavailable.");
      return [];
    }

    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/getMessages`,
      {
        headers: getAuthHeaders(token),
        params: {
          roomId,
          direction,
          pageSize,
          id,
          userId: user._id,
        },
      },
    );

    const messages = normalizeChatMessagesResponse(response.data);
    if (response.data?.status === SUCCESS_STATUS) {
      return messages;
    }

    if (throwOnFailure) throw new Error("Unable to load messages.");
    return [];
  } catch (error) {
    if (isRedirectError(error)) throw error;
    if (throwOnFailure) throw new Error("Unable to load messages.");
    console.error("getChatMessagesAction failed:");
    return [];
  }
}

export async function getGroupChatSnapshotAction(
  roomId: string,
  expectedViewerId: string,
) {
  try {
    const { token, user } = await getCurrentUserResponse();
    if (!token || !user?._id) return { status: "400", list: [], messages: [] };
    if (user?._id !== expectedViewerId)
      return { status: "403", list: [], messages: [] };
    const members = await readChatMembers(token, user, roomId);
    if (members.status !== SUCCESS_STATUS) return { ...members, messages: [] };
    if (members.info?.type !== "GROUP")
      return { status: "403", list: [], messages: [] };
    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/getMessages`,
      {
        headers: getAuthHeaders(token),
        timeout: 15000,
        params: {
          roomId,
          direction: "down",
          pageSize: 100,
          id: null,
          userId: user._id,
        },
      },
    );
    if (response.data?.status !== SUCCESS_STATUS)
      return { status: "400", list: [], messages: [] };
    return {
      ...members,
      messages: normalizeChatMessagesResponse(response.data),
    };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    return { status: "400", list: [], messages: [] };
  }
}

export async function sendChatMessageAction(
  payload: SendChatMessagePayload,
  expectedViewerId?: string,
) {
  const parsed = chatMessageValidation.safeParse(payload);
  if (!parsed.success)
    return { status: "ERROR", message: parsed.error.issues[0].message };
  payload = parsed.data;
  try {
    const { token, user } = await getCurrentUserResponse();

    if (!token || !user?._id || !payload.roomId) {
      return {
        status: "ERROR",
        message: "Unable to identify your chat session. Please try again.",
      };
    }

    if (
      (expectedViewerId && user._id !== expectedViewerId) ||
      (await readChatMembers(token, user, payload.roomId)).status !==
        SUCCESS_STATUS
    )
      return {
        status: "ERROR",
        message: "This conversation is unavailable for your account.",
      };

    const response = await axios.post(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/sendMessage`,
      {
        roomId: payload.roomId,
        userId: user._id,
        userName: user.userName,
        colorCode: payload.colorCode ?? null,
        userProfilePicture: user?.personalInfo?.profileImage || null,
        mediaType: payload.mediaType ?? null,
        videoThumbnail: payload.videoThumbnail ?? null,
        content: payload.content || null,
        media: payload.media ?? null,
        url: payload.url ?? null,
      },
      {
        headers: getAuthHeaders(token),
        timeout: 15000,
      },
    );

    if (
      response.status >= 200 &&
      response.status < 300 &&
      response.data?.status === SUCCESS_STATUS
    )
      return response.data;
    return {
      status: "ERROR",
      message:
        typeof response.data?.message === "string"
          ? response.data.message
          : "Unable to send your message. Please try again.",
    };
  } catch (error: any) {
    if (isRedirectError(error)) throw error;
    const message = error?.response?.data?.message;
    return {
      status: "ERROR",
      message:
        typeof message === "string"
          ? message
          : "Unable to send your message. Please try again.",
    };
  }
}

export async function deleteChatMessageAction(
  roomId: string,
  chatId: string,
  expectedViewerId?: string,
) {
  try {
    const { token, user } = await getCurrentUserResponse();

    if (!token || !roomId || !chatId) {
      return false;
    }
    if (
      (expectedViewerId && user?._id !== expectedViewerId) ||
      (await readChatMembers(token, user, roomId)).status !== SUCCESS_STATUS
    )
      return false;

    const response = await axios.post(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/deleteMessage`,
      {
        roomId,
        chatId,
      },
      {
        headers: getAuthHeaders(token),
      },
    );

    return response.data;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("deleteChatMessageAction failed:");
    return false;
  }
}

export async function deleteConversationAction(
  roomId: string,
  expectedViewerId?: string,
) {
  try {
    const { token, user } = await getCurrentUserResponse();
    const userId = user?._id;

    if (!token || !userId || !roomId) {
      return false;
    }
    if (
      (expectedViewerId && user._id !== expectedViewerId) ||
      (await readChatMembers(token, user, roomId)).status !== SUCCESS_STATUS
    )
      return false;

    const response = await axios.post(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/deleteConversation/${userId}/${roomId}`,
      {},
      {
        headers: getAuthHeaders(token),
      },
    );

    return response.data;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("deleteConversationAction failed:");
    return false;
  }
}

export async function acceptChatRequestAction(
  requestId: string,
  expectedViewerId?: string,
) {
  try {
    const { token, user } = await getCurrentUserResponse();
    const userId = user?._id;
    if (expectedViewerId && userId !== expectedViewerId) return false;

    if (!token || !userId || !requestId) {
      return false;
    }

    const response = await axios.post(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/chat/acceptRequest/${userId}/${requestId}`,
      {},
      {
        headers: getAuthHeaders(token),
      },
    );

    return response.data;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error("acceptChatRequestAction failed:");
    return false;
  }
}
