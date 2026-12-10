import React from "react";
import { getAllSharesAction } from "@/actions/post.action";
import { redirect } from "next/navigation";
import Feed from "./feed";
import { SHARE_PAGE_SIZE } from "@/lib/utils/categoryFeed";

function FeedShell({ children }: { children: React.ReactNode }) {
  return (
    <section className="w-full min-w-0 overflow-x-clip">
      <div className="mx-auto w-full min-w-0 max-w-[1500px] px-3 pt-8 sm:px-6 lg:px-8">
        {children}
      </div>
    </section>
  );
}

function FeedMessage({
  message,
  retry = false,
}: {
  message: string;
  retry?: boolean;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl rounded-[28px] border-2 border-dark-300 bg-dark-250 p-6 text-sm text-light-700">
      {message}
      {retry && (
        <a href="/share-feed" className="mt-3 block text-primary-500">
          Try again
        </a>
      )}
    </div>
  );
}

export default async function Home() {
  const data = await getAllSharesAction(1, SHARE_PAGE_SIZE);

  if (!Array.isArray(data)) {
    if (data.status === 401) {
      redirect("/sign-in");
    }

    return (
      <FeedShell>
        <FeedMessage message={data.message} retry />
      </FeedShell>
    );
  }

  if (data.length === 0) {
    return (
      <FeedShell>
        <FeedMessage message="No shared content found yet." />
      </FeedShell>
    );
  }

  return (
    <FeedShell>
      <Feed initialPosts={data} />
    </FeedShell>
  );
}
