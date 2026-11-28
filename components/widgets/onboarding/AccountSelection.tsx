"use client";

import { Check } from "lucide-react";
import { motion as m } from "framer-motion";
import { useUserContext } from "@/context/AuthProvider";
import { useRouter } from "next/navigation";

const normalUserFeatures = [
  "Basic access to the platform.",
  "Share Content & Talents via Sharelink",
  "Like & Comment",
  "Give Ratings to talent and content",
  "Search Talents, Talents Content and Shared content",
  "Follow your favourite Talents",
  "Save Collection - save your favourite content into folders",
  "Chat with users",
];

const talentFeatures = [
  "Full access to the platform.",
  "Post Talent content related to your skills",
  "Share Content & Talents via Sharelink",
  "Collaborate with other Talents",
  "Like & Comment",
  "Give Ratings to talent and content",
  "Search Talents, Talents Content and Shared content",
  "Follow other talents",
  "Save Collection - save your favourite content into folders",
  "Chat with users",
];

function ProfileTypeCard({
  title,
  features,
}: {
  title: string;
  features: string[];
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-[18px] border border-dark-400 bg-dark-250 px-5 pt-5 shadow-lg shadow-black/5 sm:px-6">
      <h2 className="text-base font-bold text-primary-500">{title}</h2>
      <ul className="mb-5 mt-4 flex flex-1 flex-col gap-3">
        {features.map((feature) => (
          <li
            key={feature}
            className="flex items-start gap-3 text-[13px] leading-5 text-light-850"
          >
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-500 text-white">
              <Check className="size-3.5" aria-hidden="true" />
            </span>
            <span>{feature}</span>
          </li>
        ))}
      </ul>
      <p className="border-t border-dark-400 py-4 text-[22px] font-bold tracking-wide text-light-900">
        FREE
      </p>
    </section>
  );
}

const AccountSelection = () => {
  const { user } = useUserContext();
  const router = useRouter();

  const handleAccountSelection = (skip: boolean) => {
    if (skip) {
      router.push(`/profile/${user.username}/${user.currentUserId}`);
    } else {
      router.push("/talent-registration");
    }
  };

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4, ease: "easeInOut" }}
      className="relative z-10 mx-auto w-full max-w-4xl px-4 pb-8 pt-16 sm:px-8"
    >
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-semibold text-light-900 sm:text-3xl">
          Choose Your Account Type
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-sm text-light-600">
          Choose the profile type that best fits how you want to use the app.
        </p>
      </header>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <ProfileTypeCard title="NORMAL USER" features={normalUserFeatures} />
        <ProfileTypeCard title="TALENT PROFILE" features={talentFeatures} />
      </div>
      <div className="mx-auto mt-6 flex w-full max-w-md flex-col gap-4">
        <button
          type="button"
          onClick={() => handleAccountSelection(true)}
          className="min-h-[50px] w-full rounded-lg bg-primary-500 px-4 py-3 text-base font-semibold text-white transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-dark-200"
        >
          Continue As Normal User
        </button>
        <button
          type="button"
          onClick={() => handleAccountSelection(false)}
          className="min-h-[50px] w-full rounded-lg bg-[#0A1938] px-4 py-3 text-base font-semibold text-white transition hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-dark-200 dark:border dark:border-dark-400"
        >
          Create A Talent Profile
        </button>
      </div>
    </m.div>
  );
};

export default AccountSelection;
