import React from "react";
import {
  ProfileCover,
  ProfileHeader,
  NormalUserProfileHeader,
  ProfileTabs,
  Footer,
} from "@/components/widgets";
import type { Metadata, ResolvingMetadata } from "next";
import { fetchUserDataAction } from "@/actions/user.action";
import NotFound from "../../not-found";
import { TProfileURLProps } from "@/types/utils.types";
import { getProfileTabs } from "@/lib/utils/profile-tabs";
import { getUserPersonalInfoAction } from "@/actions/auth.action";
import { canViewBooleanField, getProfileVisibilityState } from "@/lib/utils/profilePrivacy";
import BackButton from "@/components/buttons/BackButton";

export async function generateMetadata(
  { params }: TProfileURLProps,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const userData = await fetchUserDataAction(params.userId, params.username);
  // const visibility = getProfileVisibilityState(userData, isOwnProfile);
  // optionally access and extend (rather than replace) parent metadata
  // const previousImages = (await parent).openGraph?.images || [];

  if (!userData) {
    return {
      title: "User Not Found",
    };
  } else
    return {
      title: ([
        canViewBooleanField(userData, "firstName", false) ? userData?.personalInfo?.firstName : "",
        canViewBooleanField(userData, "lastName", false) ? userData?.personalInfo?.lastName : "",
      ].filter(Boolean).join(" ") || userData.userName || "User") + " | Profile",

      // openGraph: {
      //   images: ["/some-specific-page-image.jpg", ...previousImages],
      // },
    };
}

async function layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { userId: string; username: string };
}) {
  // await new Promise((resolve) => setTimeout(resolve, 1000));
  const userData = await fetchUserDataAction(params.userId, params.username);

  const res = await getUserPersonalInfoAction("");
  const currentUser = res?.response;

  const isOwnProfile = currentUser?._id === params.userId;

  if (!userData) {
    return <NotFound />;
  }

  const isTalent = userData?.isTalent;
  const visibility = getProfileVisibilityState(userData, isOwnProfile);
  const tabs = getProfileTabs(
    userData,
    isOwnProfile,
    params.username,
    params.userId,
  );

  return (
    <main className="container-wrapper -mt-4 flex-col gap-6 pb-6">
      <BackButton />
      <ProfileCover
        coverPhoto={userData?.personalInfo?.coverImage}
        isTalent={isTalent}
        avgRating={userData?.avgRating}
        showRating={visibility.canViewProfileRatings}
      />

      <section
        className={`${isTalent ? "z-10" : "-mt-4"} flex-center w-full flex-col`}
      >
        {isTalent ? (
          <ProfileHeader userData={userData} isOwnProfile={isOwnProfile} />
        ) : (
          <NormalUserProfileHeader
            userData={userData}
            isOwnProfile={isOwnProfile}
          />
        )}

        <div className="flex-center w-full max-w-screen-xl flex-col gap-6 bg-dark-200 pt-8">
          {isTalent || tabs.length > 1 ? <ProfileTabs tabs={tabs} /> : null}
          {children}
        </div>
      </section>
      <Footer />
    </main>
  );
}

export default layout;
