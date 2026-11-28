import Image from "next/image";
import { StarIcon } from "@/public/assets/svgs";
import { formatRating } from "@/lib/utils/ratings";

type Props = {
  avgRating?: number;
  coverPhoto: string | null;
  isTalent: boolean;
  showRating?: boolean;
};

const ProfileCover = ({
  avgRating,
  coverPhoto,
  isTalent,
  showRating = true,
}: Props) => {
  return (
    <div className="sticky top-20 z-0 w-full rounded-2xl">
      {isTalent && showRating ? (
        <div className="flex-center absolute top-8 gap-3 rounded-r-lg bg-dark-200 fill-custom-100 px-5 py-3 text-light-900">
          <StarIcon width="18px" height="18px" />
          {formatRating(avgRating)}
        </div>
      ) : null}

      <Image
        src={coverPhoto || "/assets/images/default-profile-cover-img.png"}
        width={2048}
        height={1024}
        alt="cover photo"
        className={`${isTalent ? "h-52 lg:h-[35vh] 2xl:h-[35vh]" : "h-[30vh]"} w-full rounded-2xl bg-dark-400 object-cover`}
      />
    </div>
  );
};

export default ProfileCover;
