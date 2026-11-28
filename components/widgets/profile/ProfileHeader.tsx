"use client";
import LinkedText from "@/components/others/LinkedText";

import Image from "next/image";
import { Button } from "../../ui/button";
import { ProfileOptions } from "../../options";
import { useState } from "react";
import { PhotoViewModal } from "../../modals";
import { Dialog } from "../../ui/dialog";
import ConnectionListModal from "../../modals/ConnectionListModal";
import { useUserContext } from "@/context/AuthProvider";
import { StarRating } from "@/components/inputs";
import { TCurrentUserData, TPublicUserData } from "@/types/profile.types";
import { usePathname, useRouter } from "next/navigation";
import ChatLauncher from "../ChatLauncher";
import { getProfileVisibilityState } from "@/lib/utils/profilePrivacy";
import ConnectionButton from "@/components/buttons/ConnectionButton";
import { followFlag } from "@/lib/utils/connections";
import ShareProfileButton from "@/components/buttons/ShareProfileButton";
import { ratingCount } from "@/lib/utils/ratings";

const ProfileHeader = ({
  userData,
  isOwnProfile,
}: {
  userData: TCurrentUserData | TPublicUserData;
  isOwnProfile: boolean;
}) => {
  const { user } = useUserContext();
  const router = useRouter();
  const pathname = usePathname();
  const [showDP, setShowDP] = useState(false);
  const [showConnection, setShowConnection] = useState(false);
  const [currentTab, setCurrentTab] = useState(0);
  const visibility = getProfileVisibilityState(userData, isOwnProfile);

  const handleShowDP = () => {
    if (userData?.personalInfo?.profileImage) setShowDP(!showDP);
  };

  const handleConnectionModalOpen = async (currentTab: number) => {
    const canOpen =
      (currentTab === 0 && visibility.canViewProfileRatings) ||
      (currentTab === 1 && visibility.canViewFollowers) ||
      (currentTab === 2 && visibility.canViewFollowings);

    if (!canOpen) {
      return;
    }

    setShowConnection(!showConnection);
    setCurrentTab(currentTab);
  };

  const isFollowing =
    "isFollowing" in userData && followFlag(userData.isFollowing) ? 1 : 0;

  return (
    <header className="theme-profile-gradient flex w-full flex-col p-2 pt-1 backdrop-blur-lg 2xl:-mt-10 2xl:p-0">
      <section className="flex flex-wrap items-start justify-between gap-4 p-2 2xl:p-3">
        <div className="flex-start min-w-0 gap-5">
          <Image
            src={`${userData?.personalInfo?.profileImage ? userData?.personalInfo?.profileImage : "/assets/images/default_profile_pic_2.png"}`}
            width={1024}
            height={1024}
            alt="profile photo"
            className="size-16 cursor-pointer rounded-full bg-dark-400 object-cover xl:size-24"
            onClick={handleShowDP}
          />
          <div className="flex flex-col gap-2">
            <h1 className="break-all text-[22px] font-semibold lowercase text-light-900 sm:text-3xl 2xl:text-4xl">
              @{userData?.userName}
            </h1>
            {visibility.canViewProfile && (
              <p className="flex-start gap-1 text-sm text-light-900">
                {userData?.personalInfo?.professional}
              </p>
            )}
          </div>
        </div>
        <div className="flex-start flex-wrap gap-3 pt-2 2xl:pt-3">
          <ShareProfileButton
            userId={userData._id}
            username={userData.userName}
          />
          {user.currentUserId ? (
            <>
              {isOwnProfile ? (
                <Button
                  className="shad-button_secondary w-36 rounded-full"
                  onClick={() => router.push(`/profile/edit/${userData?._id}`)}
                >
                  Edit Profile
                </Button>
              ) : (
                <>
                  <ConnectionButton
                    userId={userData._id}
                    userName={userData.userName}
                    isFollow={isFollowing}
                    className="w-36"
                  />

                  {visibility.canReceiveMessages ? (
                    <ChatLauncher
                      userId={userData?._id}
                      iconOnly
                      className="shad-button_secondary rounded-full fill-light-900 !px-3"
                    />
                  ) : null}
                </>
              )}
              <ProfileOptions
                profileOwnerId={userData?._id}
                userName={userData?.userName}
              />
            </>
          ) : null}
        </div>
      </section>

      <section className="flex items-start justify-between">
        <div className="flex flex-col gap-1 2xl:gap-2">
          <div className="flex-center sm:flex-start">
            {visibility.canViewProfileRatings ? (
              <button
                type="button"
                className="connection-counting"
                onClick={() => handleConnectionModalOpen(0)}
              >
                {ratingCount(userData?.numberOfRating)}
                <span className="connection-counting-text">Ratings</span>
              </button>
            ) : null}

            {visibility.canViewFollowers ? (
              <button
                type="button"
                className="connection-counting"
                onClick={() => handleConnectionModalOpen(1)}
              >
                {userData?.followers}
                <span className="connection-counting-text">Followers</span>
              </button>
            ) : null}

            {visibility.canViewFollowings ? (
              <button
                type="button"
                className="connection-counting"
                onClick={() => handleConnectionModalOpen(2)}
              >
                {userData?.following}
                <span className="connection-counting-text">Followings</span>
              </button>
            ) : null}
          </div>

          {visibility.canViewProfile && userData?.personalInfo?.shortBio && (
            <p className="max-w-96 pl-3 text-xs text-light-600">
              <LinkedText text={userData?.personalInfo?.shortBio} />
            </p>
          )}
        </div>

        {user.currentUserId && visibility.canRateProfile ? (
          <div className="flex items-center gap-2 pr-3 text-sm text-light-500">
            <p>Rate {isOwnProfile ? "your" : "this"} profile</p>
            <StarRating
              prevRatingValue={userData.yourRating}
              ratingFor="PROFILE"
              authorId={userData._id}
              revalidatePath={pathname}
            />
          </div>
        ) : null}
      </section>

      {showDP && (
        <Dialog open={showDP}>
          <PhotoViewModal
            imgURL={`${userData?.personalInfo?.profileImage}`}
            onClick={() => setShowDP(!showDP)}
          />
        </Dialog>
      )}

      {showConnection && (
        <Dialog open={showConnection} onOpenChange={setShowConnection}>
          <ConnectionListModal
            isTalent={true}
            currentTab={currentTab}
            onClick={() => setShowConnection(!showConnection)}
            setCuurentTab={(currentTab: number) => setCurrentTab(currentTab)}
            canViewRatings={visibility.canViewProfileRatings}
            canViewFollowers={visibility.canViewFollowers}
            canViewFollowings={visibility.canViewFollowings}
          />
        </Dialog>
      )}
    </header>
  );
};

export default ProfileHeader;
