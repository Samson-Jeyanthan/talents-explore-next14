"use client";

import SharePostButton from "./SharePostButton";

export default function ShareCollaborationButton({
  collaborationId,
  title,
}: {
  collaborationId: string;
  title: string;
}) {
  return (
    <SharePostButton
      postId={collaborationId}
      title={title}
      contentType="collaboration"
      label="Share"
      className="relative z-10 min-h-10 px-4 py-2"
    />
  );
}
