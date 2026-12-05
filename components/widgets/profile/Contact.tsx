import { EmptyDetails } from "@/components/others";
import { socialLinkUrlValidation } from "@/lib/utils/social-link";
import {
  EnvelopeIcon,
  PhoneBookIcon,
  PhoneIcon,
  SocialMediaIcon,
  FacebookIcon,
  InstagramIcon,
  LinkedInIcon,
} from "@/public/assets/svgs";
import { TCurrentUserData, TPublicUserData } from "@/types/profile.types";
import {
  canViewBooleanField,
  getVisibleSocialLinks,
  socialLinkType,
} from "@/lib/utils/profilePrivacy";

const socialIcons: Record<
  string,
  { Icon: typeof FacebookIcon; label: string }
> = {
  facebook: { Icon: FacebookIcon, label: "Facebook" },
  instagram: { Icon: InstagramIcon, label: "Instagram" },
  linkedin: { Icon: LinkedInIcon, label: "LinkedIn" },
};

const Contact = ({
  userData,
  isOwnProfile,
}: {
  userData: TCurrentUserData | TPublicUserData;
  isOwnProfile: boolean;
}) => {
  const showEmail = canViewBooleanField(userData, "email", isOwnProfile);
  const showPhone = canViewBooleanField(userData, "phone", isOwnProfile);
  const visibleSocialLinks = getVisibleSocialLinks(
    userData,
    isOwnProfile,
  ).filter((mediaLink: any) => mediaLink?.url);

  return (
    <section className="flex flex-col gap-2">
      <div className="profile-detail-heading mb-3">
        <PhoneBookIcon width="20px" height="20px" />
        {userData.isTalent === true ? "Contact & Social Media" : "Contact Info"}
      </div>

      <h3 className="text-[13px]">Contact</h3>

      {showEmail && userData?.email ? (
        <div className="flex flex-col gap-2">
          <div className="bio-element-wrap">
            <span className="bio-details-icon">
              <EnvelopeIcon width="16px" height="16px" />
            </span>
            <p>{userData?.email}</p>
          </div>
        </div>
      ) : null}

      {showPhone && userData?.mobile ? (
        <div className="bio-element-wrap">
          <span className="bio-details-icon">
            <PhoneIcon width="16px" height="16px" />
          </span>
          <p>
            {userData?.callingCode} {userData?.mobile}
          </p>
        </div>
      ) : null}

      {userData.isTalent === true && (
        <>
          <h3 className="mt-4 text-[13px]">Social Media</h3>

          {visibleSocialLinks.length > 0 ? null : (
            <EmptyDetails
              Icon={SocialMediaIcon}
              text="There are no social media links"
              size="64px"
            />
          )}

          <div className="flex flex-wrap gap-3">
            {visibleSocialLinks.map((mediaLink: any, index: number) => {
              const url = socialLinkUrlValidation.safeParse(mediaLink.url);
              if (!url.success || !url.data) return null;
              const { Icon, label } = socialIcons[
                socialLinkType(mediaLink)
              ] || {
                Icon: SocialMediaIcon,
                label: "Social media",
              };
              return (
                <a
                  key={index}
                  href={url.data}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${label} profile`}
                  title={label}
                  className="inline-flex size-11 items-center justify-center rounded-xl border border-dark-400 bg-dark-250 text-primary-500 transition hover:border-primary-500 hover:bg-dark-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  <Icon
                    width="20px"
                    height="20px"
                    fill="currentColor"
                    aria-hidden="true"
                  />
                </a>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
};

export default Contact;
