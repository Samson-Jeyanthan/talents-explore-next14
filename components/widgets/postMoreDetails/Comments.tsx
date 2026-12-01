"use client";

import CommentThread from "./CommentThread";
import { useSearchParams } from "next/navigation";
import { isNotificationId } from "@/lib/utils/notifications";

export default function Comments({
  params,
  numberOfComments,
  canComment = true,
  postAuthorId,
}: {
  params: { id: string };
  numberOfComments: number;
  canComment?: boolean;
  postAuthorId?: string;
}) {
  const search = useSearchParams();
  const id = (key: string) => {
    const value = search.get(key);
    return isNotificationId(value) ? value : undefined;
  };
  const focusReference = {
    commentId: id("comment"),
    parentCommentId: id("parentComment"),
    notificationId: id("notification"),
  };
  const focusKey = [
    params.id,
    focusReference.commentId,
    focusReference.parentCommentId,
    focusReference.notificationId,
    search.get("focus"),
  ].join(":");
  return (
    <div id="comments" className="scroll-mt-20">
      <CommentThread
        key={params.id}
        postId={params.id}
        numberOfComments={numberOfComments}
        canComment={canComment}
        postAuthorId={postAuthorId}
        commentType="PAGE"
        focusReference={focusReference}
        focusRequestKey={focusKey}
      />
    </div>
  );
}
