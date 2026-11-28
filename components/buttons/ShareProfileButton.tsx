"use client";

import SharePostButton from "./SharePostButton";

export default function ShareProfileButton({
  userId,
  username,
}: {
  userId: string;
  username: string;
}) {
  return (
    <SharePostButton
      postId={userId}
      profileUsername={username}
      label="Share profile"
      className="min-h-10 shrink-0 px-4 py-2"
    />
  );
}
