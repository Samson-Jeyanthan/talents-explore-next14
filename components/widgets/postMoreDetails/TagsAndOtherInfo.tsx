import { TPostProps } from "@/types/post.types";
import { getFormattedDate } from "@/lib/utils";
import { GiFilmStrip } from "react-icons/gi";
import { IoCalendar } from "react-icons/io5";
import Link from "next/link";
import { postHashtags } from "@/lib/utils/post-hashtags";

function languageLabel(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object") {
    const language = value as Record<string, unknown>;
    for (const key of ["language", "name", "label"]) {
      const label = language[key];
      if (typeof label === "string" && label.trim()) return label.trim();
    }
  }
  return "";
}

type Props = {
  postData: TPostProps;
};

const TagsAndOtherInfo = ({ postData }: Props) => {
  const hashtags = postHashtags(postData?.about?.keywords);
  const primaryLanguage = languageLabel(postData?.about?.primaryLanguage);
  const secondaryLanguage = languageLabel(postData?.about?.secondaryLanguage);
  const people = Array.isArray(postData?.about?.peopleTag)
    ? postData.about.peopleTag
    : [];
  const credits = Array.isArray(postData?.credit) ? postData.credit : [];
  const tools = Array.isArray(postData?.toolsUsed) ? postData.toolsUsed : [];
  return (
    <section
      aria-label="Post information"
      className="flex w-full min-w-0 max-w-[320px] flex-col gap-8 text-sm text-light-500 lg:shrink-0"
    >
      {(primaryLanguage || secondaryLanguage) && (
        <div className="flex flex-col gap-2">
          <h2 className="font-medium text-light-900">Languages</h2>
          <dl className="flex flex-col gap-3 rounded-2xl border border-dark-300 bg-dark-250 p-3">
            {primaryLanguage && (
              <div className="flex flex-col gap-1">
                <dt className="text-[13px] font-medium text-primary-500">
                  Primary Language
                </dt>
                <dd className="break-words text-[13px] text-light-850">
                  {primaryLanguage}
                </dd>
              </div>
            )}
            {secondaryLanguage && (
              <div className="flex flex-col gap-1">
                <dt className="text-[13px] font-medium text-primary-500">
                  Secondary Language
                </dt>
                <dd className="break-words text-[13px] text-light-850">
                  {secondaryLanguage}
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}
      {postData?.about?.productionName || postData?.about?.productionDate ? (
        <div className="flex flex-col gap-2">
          <h2 className="font-medium text-light-900">Production Details</h2>
          {postData?.about?.productionName && (
            <p className="flex gap-3 text-[13px] font-medium text-primary-500 first-letter:capitalize">
              <GiFilmStrip className="shrink-0 text-xl text-light-500" />
              {postData?.about?.productionName}
            </p>
          )}{" "}
          {postData?.about?.productionDate && (
            <p className="flex gap-3 text-[13px] font-medium text-primary-500">
              <IoCalendar className="shrink-0 text-xl text-light-500" />
              Production Date {getFormattedDate(postData?.about.productionDate)}
            </p>
          )}
        </div>
      ) : null}

      {people.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-medium text-light-900">Tagged People</h2>
          <div className="flex flex-wrap gap-2 text-[13px] lowercase">
            {people.map((tag, index) => (
              <Link
                key={index}
                href={`/profile/${tag?.userName}/${tag?._id}`}
                className="break-all font-semibold text-primary-500 underline-offset-4 hover:underline focus-visible:underline"
              >
                @{tag?.userName}
              </Link>
            ))}
          </div>
        </div>
      )}

      {hashtags.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-medium text-light-900">Hashtags</h2>
          <div className="flex flex-wrap gap-2" aria-label="Post hashtags">
            {hashtags.map((tag) => (
              <Link
                key={tag}
                href={`/explore?q=${encodeURIComponent(tag)}`}
                className="inline-flex max-w-full rounded-lg bg-dark-300 px-3 py-2 text-[13px] text-blue-600 hover:underline dark:text-blue-400"
              >
                <span className="min-w-0 break-all">{tag}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {credits.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-medium text-light-900">Credits</h2>
          <div className="flex flex-col gap-0 rounded-2xl border border-solid border-dark-300 bg-dark-250 p-3">
            {credits.map((credit, index) => {
              const isLast = index === credits.length - 1;
              return (
                <div
                  key={index}
                  className={`flex flex-col gap-1 text-[13px] ${isLast ? "pt-3" : "border-b border-solid border-dark-300 py-3"} ${index === 0 && "pt-0"}`}
                >
                  <p className="text-light-700 first-letter:capitalize">
                    {credit?.creditTitle}
                  </p>
                  <div className="flex flex-wrap gap-2 lowercase">
                    {(Array.isArray(credit?.peopleTag)
                      ? credit.peopleTag
                      : []
                    ).map((tag, index) => (
                      <Link
                        key={index}
                        href={`/profile/${tag?.userName}/${tag?._id}`}
                        className="break-all font-semibold text-primary-500 underline-offset-4 hover:underline focus-visible:underline"
                      >
                        @{tag?.userName}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tools.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-medium text-light-900">Used Tools</h2>
          <div className="flex flex-col gap-0 rounded-2xl border border-solid border-dark-300 bg-dark-250 p-3">
            {tools.map((tool, index) => {
              const isLast = index === tools.length - 1;
              return (
                <p
                  key={index}
                  className={`text-[13px] font-medium capitalize text-primary-500 ${isLast ? `${index === 0 ? "pt-0" : "pt-3"}` : "border-b border-solid border-dark-300 py-3"} `}
                >
                  {tool.toolName} - {tool.level}
                </p>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

export default TagsAndOtherInfo;

// <FaTags style={{ fontSize: "1.6rem", marginBottom: "5px" }} />
// No Credits or Tags provided
// <BsTools
// style={{ fontSize: "1.6rem", marginBottom: "5px" }}
// />
// No tools provided
