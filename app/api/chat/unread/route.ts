import { getChatUnreadSnapshotAction } from "@/actions/chat.action";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const expectedViewer = request.nextUrl.searchParams.get("viewerId");
  const snapshot = await getChatUnreadSnapshotAction(
    expectedViewer || undefined,
  );
  const status = !snapshot.viewerId
    ? 401
    : expectedViewer && expectedViewer !== snapshot.viewerId
      ? 409
      : !snapshot.counts
        ? 503
        : 200;
  return NextResponse.json(snapshot, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      Vary: "Cookie",
    },
  });
}
