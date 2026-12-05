import { getPostByIdAction } from "@/actions/post.action";
import { TPostProps, TPostURLProps } from "@/types/post.types";
import { Metadata, ResolvingMetadata } from "next";
import NotFound from "./not-found";
import {
  BlurredMedia,
  Comments,
  PostInfo,
  PostInfoHeader,
  RatingDetails,
  TagsAndOtherInfo,
  MoreDetailPostCarousel,
  Footer,
} from "@/components/widgets";
// import { getSession } from "@/lib/session";
import { getSession } from "@/lib/session";
import { EmblaOptionsType } from "embla-carousel";
import { getCurrentChatUserAction } from "@/actions/chat.action";
import { getPostVisibilityState } from "@/lib/utils/profilePrivacy";
import { redirect } from "next/navigation";
import { postDisplayMedia } from "@/lib/utils/post-media";
import BackButton from "@/components/buttons/BackButton";

export const revalidate = 1800;

export async function generateMetadata(
  { params }: TPostURLProps,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const session = await getSession();
  const postData: TPostProps = await getPostByIdAction(
    params.id,
    session || "no_user",
  );

  // optionally access and extend (rather than replace) parent metadata
  // const previousImages = (await parent).openGraph?.images || [];

  if (postData?.status === 400) {
    return {
      title: "Post Not Found",
    };
  } else
    return {
      title: postData?.about?.title + " | " + "Post",

      // openGraph: {
      //   images: ["/some-specific-page-image.jpg", ...previousImages],
      // },
    };
}

async function Post({ params }: TPostURLProps) {
  const session = await getSession();
  const userId = session || "no_user";
  const data: TPostProps = await getPostByIdAction(params.id, userId);
  console.log("post-more-data", data);
  const currentUser = await getCurrentChatUserAction();

  if (userId === "no_user") {
    redirect("/sign-in");
  }

  if (data?.status === 400) {
    return <NotFound />;
  }

  const isOwnProfile = currentUser?._id === data?.author?._id;
  const visibility = getPostVisibilityState(data, isOwnProfile);

  const media = postDisplayMedia(data);
  const loop = media.length / 2 > 1;
  const OPTIONS: EmblaOptionsType = { loop };

  return (
    <section className="container-wrapper mt-4 min-w-0 flex-col pb-6">
      <div className="mb-4 w-full">
        <BackButton />
      </div>
      <section className="relative flex w-full min-w-0 flex-col items-center gap-3">
        <MoreDetailPostCarousel slides={media} options={OPTIONS} />
        <div className="relative mt-4 h-auto w-[95%] items-center justify-center lg:w-[90%]">
          <BlurredMedia postData={data} />
          <div className="z-10 flex w-full flex-col gap-6 rounded-[28px] border-2 border-solid border-dark-300 bg-dark-200/50 p-5 backdrop-blur-[80px]">
            <PostInfoHeader postData={data} viewerId={currentUser?._id} />

            <div className="flex min-w-0 flex-col items-start justify-between gap-8 lg:flex-row">
              <div className="flex w-full min-w-0 flex-1 flex-col gap-6">
                <PostInfo postData={data} />
                <RatingDetails postData={data} />
                <Comments
                  numberOfComments={data?.totalComments}
                  params={params}
                  canComment={visibility.canCommentOnPosts}
                  postAuthorId={data?.author?._id}
                />
              </div>
              <TagsAndOtherInfo postData={data} />
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </section>
  );
}

export default Post;
