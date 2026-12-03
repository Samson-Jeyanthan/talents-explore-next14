function messageKey(message: any): string {
  return message?._id || message?.chatId || "";
}

function messageTime(message: any): number {
  const value = Date.parse(message?.createdAt || "");
  return Number.isFinite(value) ? value : 0;
}

// Keep API order for undated events and use server timestamps for messages.
// Returning the same array for unchanged polls avoids unnecessary scrolling.
export function mergeChatMessages(previous: any[], incoming: any[]): any[] {
  const rows = new Map<string, any>();
  for (const message of [...previous, ...incoming]) {
    const key = messageKey(message);
    if (key) rows.set(key, { ...rows.get(key), ...message });
  }
  const merged = Array.from(rows.values()).sort((left, right) => {
    const a = messageTime(left);
    const b = messageTime(right);
    return a && b ? a - b : 0;
  });
  return JSON.stringify(previous) === JSON.stringify(merged)
    ? previous
    : merged;
}

export function reconcileChatSnapshot(
  previous: any[],
  incoming: any[],
  knownAtRequest: Set<string>,
  pageSize: number,
): any[] {
  const ids = new Set(incoming.map(messageKey));
  const dated = incoming
    .filter((message) => message?.type !== "date")
    .map(messageTime)
    .filter(Boolean);
  const oldest = dated.length ? Math.min(...dated) : 0;
  // A full window can omit older pages that the reader has already loaded.
  // Keep those pages, but replace the authoritative recent window so deleted
  // messages disappear too. Preserve sends acknowledged during this request.
  const full = incoming.length >= pageSize;
  const retained = previous.filter((message) => {
    const key = messageKey(message);
    return (
      ids.has(key) ||
      !knownAtRequest.has(key) ||
      (full && (!oldest || messageTime(message) < oldest))
    );
  });
  const merged = mergeChatMessages(retained, incoming);
  return JSON.stringify(previous) === JSON.stringify(merged)
    ? previous
    : merged;
}

export function chatMessageIds(messages: any[]): Set<string> {
  return new Set(messages.map(messageKey).filter(Boolean));
}
