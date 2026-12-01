import { normalizeComment } from "./commentPages";

export type CommentReference = {
  commentId?: string;
  parentCommentId?: string;
  notificationId?: string;
};
export type CommentFingerprint = {
  text: string;
  authorId: string;
  createdAt: number;
};
export type CommentLookupResult =
  | { status: "found"; root: any; reply: any | null; commentId: string }
  | { status: "missing" | "ambiguous" }
  | { status: "error"; message: string };

// Uses only the existing, authenticated post-comment and reply list APIs.
export async function findNotificationComment(
  postId: string,
  reference: CommentReference,
  read: (path: string) => Promise<any[]>,
  fingerprint?: CommentFingerprint,
): Promise<CommentLookupResult> {
  if (!reference.commentId && !fingerprint) return { status: "missing" };
  const matches = new Map<string, { root: any; reply: any | null }>();
  const seen = new Set<string>();
  const readParents = new Set<string>();
  const roots: any[] = [];
  const match = (raw: any, root: any) => {
    const comment = normalizeComment(raw);
    if (!comment || seen.has(comment._id)) return;
    seen.add(comment._id);
    const delay = fingerprint
      ? fingerprint.createdAt - Date.parse(comment.createdAt)
      : NaN;
    if (
      reference.commentId
        ? comment._id === reference.commentId
        : comment.author._id === fingerprint!.authorId &&
          comment.comment.trim() === fingerprint!.text.trim() &&
          delay >= 0 &&
          delay <= 1000
    ) {
      matches.set(comment._id, { root, reply: raw === root ? null : raw });
    }
  };
  const found = (): CommentLookupResult => {
    const entry = Array.from(matches.entries())[0];
    return matches.size === 1
      ? { status: "found", commentId: entry[0], ...entry[1] }
      : { status: matches.size ? "ambiguous" : "missing" };
  };
  const scanReplies = async (root: any) => {
    const queue = [root];
    while (queue.length) {
      const parent = queue.shift();
      const normalized = normalizeComment(parent);
      if (!normalized || readParents.has(normalized._id)) continue;
      readParents.add(normalized._id);
      if (
        !normalized.totalReplies &&
        normalized._id !== reference.parentCommentId
      )
        continue;
      const replyIds = new Set<string>();
      for (let page = 1; ; page++) {
        const rows = await read(
          `/comments/replies?parentCommentId=${normalized._id}&pageNo=${page}&pageSize=20`,
        );
        let added = 0;
        for (const row of rows) {
          const item = normalizeComment(row);
          if (!item || replyIds.has(item._id)) continue;
          replyIds.add(item._id);
          added++;
          match(row, root);
          if (item.totalReplies > 0) queue.push(row);
        }
        if (reference.commentId && matches.size) return;
        if (rows.length < 20) break;
        if (!added) throw new Error("Comment pages did not advance.");
      }
    }
  };
  const rootIds = new Set<string>();
  for (let page = 1; ; page++) {
    const rows = await read(
      `/comments?postId=${postId}&pageNo=${page}&pageSize=20`,
    );
    let added = 0;
    for (const row of rows) {
      const item = normalizeComment(row);
      if (!item || rootIds.has(item._id)) continue;
      rootIds.add(item._id);
      roots.push(row);
      added++;
      match(row, row);
      if (reference.commentId && matches.size) return found();
      if (item._id === reference.parentCommentId) {
        await scanReplies(row);
        if (reference.commentId && matches.size) return found();
      }
    }
    if (rows.length < 20) break;
    if (!added) throw new Error("Comment pages did not advance.");
  }
  for (const root of roots) {
    await scanReplies(root);
    if (reference.commentId && matches.size) return found();
    if (matches.size > 1) return { status: "ambiguous" };
  }
  return found();
}
