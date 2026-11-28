import { Checkbox } from "@/components/ui/checkbox";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { AtomicIcon, AwardsIcon, GraduationIcon } from "@/public/assets/svgs";
import { CheckIcon, UserIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import React from "react";
import { FOOTER_LINKS } from "@/constants";

const CompleteForm = ({ form }: any) => {
  const TalentForms = [
    {
      title: "More Info",
      icon: <UserIcon />,
    },
    {
      title: "Skills",
      icon: <AtomicIcon />,
    },
    {
      title: "Education",
      icon: <GraduationIcon />,
    },
    {
      title: "Awards",
      icon: <AwardsIcon />,
    },
  ];

  return (
    <form className="mt-6 flex min-h-[90%] w-full flex-col items-center gap-6">
      <div className="flex w-full flex-col items-center gap-4">
        <Image
          src="/assets/images/complete-te-form-img.png"
          width={320}
          height={320}
          alt="complete-form-img"
        />
        <h1 className="text-2xl font-semibold text-light-900">
          You&apos;re Almost Done!
        </h1>
        <p className="text-light-900">
          Confirm your details and create your talent profile to join the
          Talents Explore Community.
        </p>
      </div>

      <div className="flex flex-wrap gap-4">
        {TalentForms.map((item, index) => (
          <div
            key={index}
            className="flex min-w-52 items-center justify-between gap-2 rounded-lg border border-dark-400 bg-dark-300 px-3 py-2"
          >
            <div className="flex-center gap-2">
              <span className="flex-center !size-10 min-w-10 rounded-full border border-light-500 fill-light-500 p-1 text-light-500">
                {item.icon}
              </span>
              <p className="w-max text-center text-base text-light-850">
                {item.title}
              </p>
            </div>
            <span className="flex-center size-8 min-w-8 rounded-full border border-red-600">
              <CheckIcon className="size-4 text-sm text-light-900" />
            </span>
          </div>
        ))}
      </div>

      <FormField
        control={form.control}
        name="completeForm"
        render={({ field }) => {
          return (
            <FormItem
              className={`flex items-start gap-3 space-y-0 rounded-xl border-2 p-4 transition-colors ${field.value === true ? "border-primary-500 bg-primary-500/10" : "border-dark-400 bg-dark-250"}`}
            >
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    field.onChange(checked === true);
                  }}
                />
              </FormControl>
              <FormLabel className="cursor-pointer text-sm leading-6 text-light-850">
                I confirm that the information provided is accurate, and I agree
                to the{" "}
                <Link
                  href={FOOTER_LINKS[0].path}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Terms & Conditions
                </Link>{" "}
                and{" "}
                <Link
                  href={FOOTER_LINKS[1].path}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Privacy Policy
                </Link>{" "}
                to create my talent profile.
              </FormLabel>
            </FormItem>
          );
        }}
      />
      <label htmlFor="agree" className="text-sm text-light-850"></label>
    </form>
  );
};

export default CompleteForm;
