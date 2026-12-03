"use client";
import LinkedText from "@/components/others/LinkedText";

import {
  acceptChatRequestAction,
  deleteChatMessageAction,
  getChatMembersAction,
  getChatMessagesAction,
  getGroupChatSnapshotAction,
  sendChatMessageAction,
} from "@/actions/chat.action";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ArrowLeft, Trash2 } from "lucide-react";
import ChatComposer from "./ChatComposer";
import ChatMessageMedia from "./ChatMessageMedia";
import type { ChatMessageInput } from "@/lib/validations/chat.validation";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { io, type Socket } from "socket.io-client";
import { toast } from "sonner";
import type { SharedPost } from "@/lib/utils/postSharing";
import { chatEntityId, chatCollaborationHref } from "@/lib/utils/chat-header";
import ChatHeaderActions from "./ChatHeaderActions";
import ChatAccessNotice from "./ChatAccessNotice";
import {
  chatMessageIds,
  mergeChatMessages,
  reconcileChatSnapshot,
} from "@/lib/utils/chat-messages";

type CurrentUser = {
  _id: string;
  userName: string;
  profileImage: string | null;
  professional: string;
};

type Props = {
  roomId: string;
  initialType: "chat" | "request" | "group";
  initialMessages: any[];
  initialMembers: any[];
  initialChatInfo: any;
  initialGroupChatDetails: any;
  currentUser: CurrentUser | null;
  sharedPost?: SharedPost;
};

function formatMessageTime(value?: string) {
  if (!value) {
    return "";
  }

  try {
    return format(new Date(value), "hh:mma");
  } catch {
    return "";
  }
}

function formatMessageDate(value?: string) {
  if (!value) {
    return "";
  }

  try {
    return format(new Date(value), "dd MMM yyyy");
  } catch {
    return "";
  }
}

function getSocketEndpoint() {
  return (
    process.env.NEXT_PUBLIC_BACKEND_URL?.replace(/\/api$/, "") ||
    "https://api.talentsexplore.com"
  );
}

function ChatRoom({
  roomId,
  initialType,
  initialMessages,
  initialMembers,
  initialChatInfo,
  initialGroupChatDetails,
  currentUser,
  sharedPost,
}: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState<any[]>(initialMessages || []);
  const [members, setMembers] = useState<any[]>(initialMembers || []);
  const [chatInfo, setChatInfo] = useState<any>(initialChatInfo || null);
  const [typing, setTyping] = useState<any>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [hasOlder, setHasOlder] = useState(true);
  const [syncError, setSyncError] = useState(false);
  const [deleteMessageId, setDeleteMessageId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const followLatest = useRef(true);
  const olderScroll = useRef<{ height: number; top: number } | null>(null);
  const loadingOlder = useRef(false);
  const deletingMessage = useRef(false);
  const acceptingRequest = useRef(false);
  const deletedIds = useRef(new Set<string>());
  const activeUserId = currentUser?._id || "";
  const activeUserName = currentUser?.userName || "";
  const sessionKey = `${activeUserId}:${roomId}`;
  const activeRoom = useRef(sessionKey);
  activeRoom.current = sessionKey;
  useEffect(() => {
    activeRoom.current = sessionKey;
    return () => {
      activeRoom.current = "";
    };
  }, [sessionKey]);
  const sender = useMemo(
    () =>
      members.find((member) => {
        const id = chatEntityId(member?.userId);
        return id && id !== chatEntityId(activeUserId);
      }),
    [members, activeUserId],
  );
  const selfMember = useMemo(
    () =>
      members.find(
        (member) => chatEntityId(member?.userId) === chatEntityId(activeUserId),
      ),
    [members, activeUserId],
  );

  const isRequestInviteSent =
    chatInfo?.type === "REQUEST" &&
    messages.filter((item) => !item?.type).length > 0 &&
    chatInfo?.requestedBy === activeUserId;

  const isRequestAccept =
    chatInfo?.type === "REQUEST" && chatInfo?.requestedBy !== activeUserId;

  const title =
    initialType === "group"
      ? initialGroupChatDetails?.title || "Group chat"
      : sender?.userName || "Chat";

  const subtitle =
    typing?.isTyping && typing?.userId !== activeUserId
      ? "typing..."
      : initialType === "group"
        ? `${members.length} ${members.length === 1 ? "member" : "members"}`
        : sender?.professional || chatInfo?.type || "";

  const recipientId = chatEntityId(sender?.userId);
  const headerHref =
    initialType === "group"
      ? chatCollaborationHref(initialGroupChatDetails)
      : recipientId
        ? `/profile/${encodeURIComponent(sender?.userName || "user")}/${recipientId}`
        : null;
  const headerContent = (
    <>
      <p className="truncate text-base font-semibold">{title}</p>
      <p className="truncate text-xs text-light-500">{subtitle}</p>
    </>
  );

  useEffect(() => {
    setMessages(initialMessages || []);
    setMembers(initialMembers || []);
    setChatInfo(initialChatInfo || null);
  }, [roomId, initialMessages, initialMembers, initialChatInfo]);

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    if (olderScroll.current) {
      const previous = olderScroll.current;
      container.scrollTop =
        previous.top + container.scrollHeight - previous.height;
      olderScroll.current = null;
    } else if (followLatest.current) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (!activeUserId || !roomId) {
      return;
    }

    // Join only after the server verifies current membership and role access.
    // Socket events are notifications to refetch, never trusted message content.
    if (initialType === "group") {
      let stopped = false;
      let pending = false;
      let socket: Socket | null = null;
      let verifiedMembers: any[] = [];
      let typingTimer: number | undefined;
      const disconnectGroup = () => {
        if (typingTimer !== undefined) window.clearTimeout(typingTimer);
        // The backend's leave event changes group membership. Navigating away
        // only closes this connection; it must not remove the collaborator.
        socket?.disconnect();
        if (socketRef.current === socket) socketRef.current = null;
        socket = null;
      };
      const refresh = async () => {
        if (pending || stopped) return;
        pending = true;
        const knownAtRequest = chatMessageIds(messagesRef.current);
        try {
          const snapshot = await getGroupChatSnapshotAction(
            roomId,
            activeUserId,
          );
          if (stopped || activeRoom.current !== sessionKey) return;
          if (snapshot.status === "403") {
            stopped = true;
            disconnectGroup();
            setTyping(null);
            setMessages([]);
            setMembers([]);
            setAccessDenied(true);
          } else if (snapshot.status === "7400") {
            verifiedMembers = snapshot.list;
            setSyncError(false);
            setMembers(snapshot.list);
            setMessages((previous) =>
              reconcileChatSnapshot(
                previous,
                snapshot.messages.filter(
                  (message: any) => !deletedIds.current.has(message._id),
                ),
                knownAtRequest,
                100,
              ),
            );
            if (!socket) {
              socket = io(`${getSocketEndpoint()}/stream`, {
                timeout: 20000,
                transports: ["websocket"],
                reconnectionAttempts: 500,
              });
              socketRef.current = socket;
              socket.on("connect", () => {
                if (stopped || activeRoom.current !== sessionKey) return;
                // Mobile's join event also acknowledges that the room was read.
                socket?.emit("join", { roomId, userId: activeUserId });
                refresh();
              });
              const changed = (event: any) => {
                if (
                  stopped ||
                  activeRoom.current !== sessionKey ||
                  (event?.roomId && event.roomId !== roomId)
                )
                  return;
                refresh();
              };
              socket.on("newMessage", changed);
              socket.on("messageDeleted", changed);
              socket.on("typing", (event: any) => {
                if (
                  stopped ||
                  activeRoom.current !== sessionKey ||
                  (event?.roomId && event.roomId !== roomId)
                )
                  return;
                const id = chatEntityId(event?.userId);
                if (
                  !id ||
                  id === chatEntityId(activeUserId) ||
                  !verifiedMembers.some(
                    (member) =>
                      chatEntityId(member.userId) === id &&
                      member.adminBlock !== true,
                  )
                )
                  return;
                if (typingTimer !== undefined) window.clearTimeout(typingTimer);
                setTyping(
                  event.isTyping ? { userId: id, isTyping: true } : null,
                );
                if (event.isTyping)
                  typingTimer = window.setTimeout(() => setTyping(null), 5000);
              });
            }
          } else setSyncError(true);
        } catch {
          // A temporary connection failure does not revoke membership.
          if (!stopped && activeRoom.current === sessionKey) setSyncError(true);
        } finally {
          pending = false;
        }
      };
      refresh();
      const timer = window.setInterval(refresh, 3000);
      window.addEventListener("focus", refresh);
      return () => {
        stopped = true;
        disconnectGroup();
        window.clearInterval(timer);
        window.removeEventListener("focus", refresh);
      };
    }

    const socket = io(`${getSocketEndpoint()}/stream`, {
      timeout: 1000000,
      transports: ["websocket"],
      reconnectionAttempts: 500,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      if (activeRoom.current !== sessionKey) return;
      socket.emit("join", { roomId, userId: activeUserId });
    });

    socket.on("newMessage", (data: any) => {
      if (
        activeRoom.current !== sessionKey ||
        (data?.roomId && data.roomId !== roomId)
      )
        return;
      setMessages((prev) => {
        if (!data?._id || deletedIds.current.has(data._id)) {
          return prev;
        }

        return mergeChatMessages(prev, [data]);
      });
    });

    socket.on("onlineUsers", (data: any) => {
      if (activeRoom.current !== sessionKey) return;
      if (Array.isArray(data?.members)) {
        setMembers(data.members);
      }
    });

    socket.on("typing", (data: any) => {
      if (activeRoom.current !== sessionKey) return;
      setTyping(data?.isTyping ? data : null);
    });

    return () => {
      socket.emit("leave", { roomId, userId: activeUserId });
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [activeUserId, roomId, sessionKey, initialType]);

  const emitTyping = (isTyping: boolean) => {
    socketRef.current?.emit("typing", {
      roomId,
      userId: activeUserId,
      userName: activeUserName,
      isTyping,
    });
  };

  const loadOlderMessages = () => {
    if (loadingOlder.current || !hasOlder) return;
    const firstMessageId = messages.find((item) => item?.type !== "date")?._id;

    if (!firstMessageId) {
      return;
    }

    loadingOlder.current = true;
    setIsLoadingOlder(true);
    setHistoryError("");

    startTransition(async () => {
      try {
        const older = await getChatMessagesAction({
          roomId,
          expectedViewerId: activeUserId,
          direction: "up",
          id: firstMessageId,
          pageSize: 10,
          throwOnFailure: true,
        });
        if (activeRoom.current !== sessionKey) return;

        if (Array.isArray(older) && older.length > 0) {
          const container = listRef.current;
          if (container)
            olderScroll.current = {
              height: container.scrollHeight,
              top: container.scrollTop,
            };
          setMessages((prev) => {
            const merged = mergeChatMessages(
              prev,
              older.filter((item) => !deletedIds.current.has(item._id)),
            );
            if (merged === prev) olderScroll.current = null;
            return merged;
          });
        } else setHasOlder(false);
      } catch {
        if (activeRoom.current === sessionKey)
          setHistoryError("Unable to load older messages. Please try again.");
      } finally {
        loadingOlder.current = false;
        if (activeRoom.current === sessionKey) setIsLoadingOlder(false);
      }
    });
  };

  const refreshChatMeta = async () => {
    const memberRes = await getChatMembersAction(roomId, activeUserId);
    if (activeRoom.current !== sessionKey) return;
    setMembers(memberRes?.list || []);
    setChatInfo(memberRes?.info || null);
  };

  const handleSendMessage = async (payload: ChatMessageInput) => {
    if (activeRoom.current !== sessionKey)
      return {
        success: false,
        message: "Your chat session changed. Reload chat to continue.",
      };
    const res = await sendChatMessageAction(
      {
        ...payload,
        roomId,
        colorCode: selfMember?.colorCode || null,
      },
      activeUserId,
    );
    if (!res || res.status !== "7400")
      return {
        success: false,
        message:
          res?.message || "Unable to send your message. Please try again.",
      };
    if (activeRoom.current !== sessionKey) return { success: true };
    followLatest.current = true;

    const result = res.response?.message || res.response?.data || res.response;
    if (result && typeof result === "object" && result._id) {
      const saved = {
        ...payload,
        userId: activeUserId,
        userName: activeUserName,
        createdAt: new Date().toISOString(),
        ...result,
      };
      setMessages((prev) => mergeChatMessages(prev, [saved]));
    }

    // The backend has acknowledged the send. A failed list refresh must not
    // turn it into a retryable send failure and produce a duplicate message.
    try {
      const latest = await getChatMessagesAction({
        roomId,
        expectedViewerId: activeUserId,
        id: messages[messages.length - 1]?._id || null,
        direction: "down",
        pageSize: 10,
      });
      if (
        activeRoom.current === sessionKey &&
        Array.isArray(latest) &&
        latest.length
      ) {
        setMessages((prev) =>
          mergeChatMessages(
            prev,
            latest.filter((item) => !deletedIds.current.has(item._id)),
          ),
        );
      }
      if (
        (!result || typeof result !== "object" || !result._id) &&
        !latest.length
      )
        router.refresh();
    } catch {
      /* Sending succeeded; realtime updates or refresh can reload it. */
    }

    if (activeRoom.current !== sessionKey) return { success: true };
    return { success: true };
  };

  const handleDeleteMessage = () => {
    if (!deleteMessageId || deletingMessage.current) {
      return;
    }

    deletingMessage.current = true;
    startTransition(async () => {
      try {
        const res = await deleteChatMessageAction(
          roomId,
          deleteMessageId,
          activeUserId,
        );
        if (activeRoom.current !== sessionKey) return;

        if (!res || res.status !== "7400") {
          toast.error("Couldn't delete message", { duration: 4000 });
          return;
        }

        deletedIds.current.add(deleteMessageId);
        setMessages((prev) =>
          prev.filter((item) => item?._id !== deleteMessageId),
        );
        setDeleteMessageId(null);
      } catch {
        if (activeRoom.current === sessionKey)
          toast.error("Couldn't delete message. Please try again.");
      } finally {
        deletingMessage.current = false;
      }
    });
  };

  const handleAcceptRequest = () => {
    if (!chatInfo?._id || acceptingRequest.current) {
      return;
    }

    acceptingRequest.current = true;
    startTransition(async () => {
      try {
        const res = await acceptChatRequestAction(chatInfo._id, activeUserId);
        if (activeRoom.current !== sessionKey) return;

        if (!res || res.status !== "7400") {
          toast.error("Couldn't accept request", { duration: 4000 });
          return;
        }

        await refreshChatMeta();
        toast.success("Message request accepted", { duration: 3000 });
      } catch {
        if (activeRoom.current === sessionKey)
          toast.error("Couldn't accept request. Please try again.");
      } finally {
        acceptingRequest.current = false;
      }
    });
  };

  if (accessDenied) return <ChatAccessNotice denied />;

  return (
    <>
      <div className="flex h-[calc(100vh-3.5rem)] w-full max-w-6xl flex-col p-4 text-light-900 sm:px-6">
        <div className="flex items-center justify-between rounded-t-[28px] border border-dark-300 bg-dark-250 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              aria-label="Back to conversations"
              className="rounded-full bg-dark-200 px-3 text-light-900 hover:bg-dark-300"
              onClick={() => router.push("/chat")}
            >
              <ArrowLeft className="size-4" />
            </Button>

            {headerHref ? (
              <Link
                href={headerHref}
                aria-label={
                  initialType === "group"
                    ? `Open collaboration: ${title}`
                    : `Open profile: ${title}`
                }
                className="block min-w-0 hover:text-primary-500"
              >
                {headerContent}
              </Link>
            ) : (
              <div className="min-w-0">{headerContent}</div>
            )}
          </div>

          <ChatHeaderActions
            key={`${roomId}:${initialType}:${recipientId || "none"}`}
            roomId={roomId}
            type={initialType}
            activeUserId={activeUserId}
            recipientId={recipientId}
          />
        </div>

        <div className="flex flex-1 flex-col overflow-hidden rounded-b-[28px] border border-t-0 border-dark-300 bg-dark-200">
          {initialType === "group" && initialGroupChatDetails?.title ? (
            <div className="border-b border-dark-300 px-4 py-3 text-sm text-light-500">
              Welcome to the collaboration group{" "}
              <span className="font-medium text-light-900">
                {initialGroupChatDetails.title}
              </span>
              . This space is for general communication.
            </div>
          ) : null}

          <div className="border-b border-dark-300 px-4 py-3">
            {syncError && (
              <p role="status" className="mb-2 text-sm text-light-600">
                Unable to refresh messages. Reconnecting automatically…
              </p>
            )}
            {historyError && (
              <p
                role="alert"
                className="mb-2 text-sm text-red-700 dark:text-red-300"
              >
                {historyError}
              </p>
            )}
            <Button
              type="button"
              disabled={isLoadingOlder || isPending || !hasOlder}
              className="rounded-full bg-dark-250 text-light-500 hover:text-light-900"
              onClick={loadOlderMessages}
            >
              {isLoadingOlder
                ? "Loading..."
                : hasOlder
                  ? "Load older messages"
                  : "No older messages"}
            </Button>
          </div>

          <div
            ref={listRef}
            className="min-h-0 flex-1 overflow-y-auto p-4"
            onScroll={(event) => {
              const container = event.currentTarget;
              followLatest.current =
                container.scrollHeight -
                  container.scrollTop -
                  container.clientHeight <
                80;
            }}
          >
            <div className="flex flex-col gap-3">
              {messages.length === 0 ? (
                <div className="rounded-[22px] border border-dashed border-dark-300 bg-dark-250 px-4 py-10 text-center text-sm text-light-500">
                  No chat history found
                </div>
              ) : null}

              {messages.map((item, index) => {
                if (item?.type === "date") {
                  return (
                    <div
                      key={`date-${item?._id || index}`}
                      className="py-2 text-center text-xs text-light-500"
                    >
                      {formatMessageDate(item?.dateGroup)}
                    </div>
                  );
                }

                if (item?.type === "join" || item?.isLeft || item?.isDeleted) {
                  const statusText =
                    item?.type === "join"
                      ? `${item?.name || item?.userName} joined`
                      : item?.isLeft
                        ? `${item?.name || item?.userName} left`
                        : `${item?.name || item?.userName} removed`;

                  return (
                    <div
                      key={item?._id || index}
                      className="py-1 text-center text-xs italic text-light-500"
                    >
                      {statusText}
                    </div>
                  );
                }

                const isOwn =
                  chatEntityId(item?.userId) === chatEntityId(activeUserId);

                return (
                  <div
                    key={item?._id || index}
                    className={cn(
                      "flex",
                      isOwn ? "justify-end" : "justify-start",
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[85%] rounded-[22px] px-4 py-3 shadow-sm",
                        isOwn
                          ? "bg-light-900 text-dark-200"
                          : "bg-dark-250 text-light-900",
                      )}
                    >
                      {initialType === "group" && !isOwn && (
                        <p className="mb-1 text-xs font-semibold text-primary-500">
                          {item?.userName ||
                            members.find(
                              (member) =>
                                chatEntityId(member.userId) ===
                                chatEntityId(item.userId),
                            )?.userName ||
                            "Participant"}
                        </p>
                      )}
                      {item?.media ? (
                        <ChatMessageMedia
                          media={item.media}
                          mediaType={item.mediaType}
                          videoThumbnail={item.videoThumbnail}
                        />
                      ) : null}

                      {item?.content ? (
                        <p className="whitespace-pre-wrap break-words text-sm">
                          <LinkedText text={item.content} inverted={isOwn} />
                        </p>
                      ) : null}

                      <div className="mt-2 flex items-center justify-end gap-2 text-[11px] opacity-70">
                        <span>{formatMessageTime(item?.createdAt)}</span>
                        {isOwn ? (
                          <button
                            type="button"
                            aria-label="Delete message"
                            className="inline-flex items-center"
                            onClick={() => setDeleteMessageId(item?._id)}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {!isRequestInviteSent && !isRequestAccept ? (
            <ChatComposer
              key={roomId}
              roomId={roomId}
              sharedPost={sharedPost}
              userName={activeUserName}
              onTyping={emitTyping}
              onSend={handleSendMessage}
            />
          ) : null}

          {isRequestInviteSent ? (
            <div className="border-t border-dark-300 bg-dark-250 px-4 py-5 text-center">
              <p className="text-sm font-medium text-light-900">Invite sent</p>
              <p className="pt-1 text-xs text-light-500">
                You can send more messages after your invite is accepted.
              </p>
            </div>
          ) : null}

          {isRequestAccept ? (
            <div className="border-t border-dark-300 bg-dark-250 px-4 py-5 text-center">
              <p className="text-sm text-light-500">
                Accept message request from{" "}
                <span className="font-medium text-light-900">
                  {sender?.userName || "this user"}
                </span>
                ?
              </p>
              <Button
                type="button"
                disabled={isPending}
                className="mt-3 rounded-full bg-primary-500 px-5 text-light-900 hover:bg-primary-500"
                onClick={handleAcceptRequest}
              >
                {isPending ? "Accepting..." : "Accept"}
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <AlertDialog
        open={deleteMessageId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteMessageId(null);
          }
        }}
      >
        <AlertDialogContent className="border-dark-300 bg-dark-200 text-light-900">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Message?</AlertDialogTitle>
            <AlertDialogDescription className="text-light-500">
              This message will be removed from the conversation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-dark-300 bg-dark-250 text-light-900 hover:bg-dark-300">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-primary-500 text-light-900"
              onClick={handleDeleteMessage}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default ChatRoom;
