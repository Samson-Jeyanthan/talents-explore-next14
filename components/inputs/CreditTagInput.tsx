"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { ToolTip } from "../others";
import { Input } from "../ui/input";
import UserTagAndSearch from "./UserTagAndSearch";
import { MdClose } from "react-icons/md";
import UserProfileImg from "../others/UserProfileImg";

type ITaggedUser = {
  _id: string;
  firstName: string;
  lastName: string;
  profileImage: string | null;
};

export type CreditDraft = { creditTitle: string; peopleTag: ITaggedUser[] };

const CreditTagInput = ({
  fieldChange,
  values,
  draft,
  onDraftChange,
  errors,
}: {
  fieldChange: any;
  values: any;
  draft?: CreditDraft;
  onDraftChange?: Dispatch<SetStateAction<CreditDraft>>;
  errors?: any;
}) => {
  const [localDraft, setLocalDraft] = useState<CreditDraft>({
    creditTitle: "",
    peopleTag: [],
  });
  const creditTag = draft ?? localDraft;
  const setCreditTag = onDraftChange ?? setLocalDraft;
  const taggedUsers = creditTag.peopleTag;
  const addedCredits: CreditDraft[] = values || [];
  const [error, setError] = useState("");
  const hasDraft = !!creditTag.creditTitle || taggedUsers.length > 0;

  const handleSelectUserClick = ({
    _id,
    firstName,
    lastName,
    profileImage,
  }: any) => {
    const newTaggedUser = {
      _id,
      firstName,
      lastName,
      profileImage,
    };
    setCreditTag((current) => ({
      ...current,
      peopleTag: current.peopleTag.some((person) => person._id === _id)
        ? current.peopleTag
        : [...current.peopleTag, newTaggedUser],
    }));
    setError("");
  };

  const handleOkClick = () => {
    if (!creditTag.creditTitle.trim()) {
      setError("Enter a credit title.");
      return;
    }
    if (!taggedUsers.length) {
      setError("Tag at least one person for this credit.");
      return;
    }
    const newAddedCredit = {
      creditTitle: creditTag.creditTitle.trim(),
      peopleTag: taggedUsers,
    };
    fieldChange([...addedCredits, newAddedCredit]);
    setCreditTag({ creditTitle: "", peopleTag: [] });
    setError("");
  };

  const handleCreditsDelete = (index: number) => {
    const updatedCredits = addedCredits.filter(
      (_credit: any, i: number) => i !== index,
    );
    fieldChange(updatedCredits);
  };

  const updateCredit = (index: number, change: Partial<CreditDraft>) => {
    fieldChange(
      addedCredits.map((credit, row) =>
        row === index ? { ...credit, ...change } : credit,
      ),
    );
  };

  const handleTaggedUserDelete = (index: number) => {
    setCreditTag((current) => ({
      ...current,
      peopleTag: current.peopleTag.filter((_, i) => i !== index),
    }));
    setError("");
  };

  return (
    <div className="flex flex-col gap-2">
      <ToolTip
        title="Credit Info"
        description="Add a credit title and tag the people who contributed to this work."
      />
      {/* Display added credits with title and tagged users  */}

      <div className="grid w-full gap-3">
        {addedCredits.length > 0 &&
          addedCredits?.map((credit, index) => (
            <div
              key={index}
              className="flex min-w-0 flex-col gap-3 rounded-xl border border-dark-400 bg-dark-300 p-4 text-sm text-light-700"
            >
              <div className="flex w-full justify-between font-medium text-light-900">
                <span>Credit {index + 1}</span>

                <button
                  type="button"
                  aria-label={`Remove credit: ${credit.creditTitle || "Untitled"}`}
                  onClick={() => handleCreditsDelete(index)}
                  className="size-4 cursor-pointer text-light-500 hover:text-light-900"
                >
                  <MdClose aria-hidden="true" />
                </button>
              </div>
              <Input
                aria-label={`Credit ${index + 1} title`}
                value={credit.creditTitle}
                onChange={(event) =>
                  updateCredit(index, { creditTitle: event.target.value })
                }
                placeholder="Credit title"
                className="shad-auth_form_input"
                aria-invalid={!!errors?.[index]?.creditTitle}
              />
              {errors?.[index]?.creditTitle?.message && (
                <p
                  role="alert"
                  className="text-sm text-red-700 dark:text-red-300"
                >
                  {errors[index].creditTitle.message}
                </p>
              )}
              <div className="flex w-full flex-col items-start gap-2">
                {credit.peopleTag.length > 0 &&
                  credit.peopleTag?.map((user: any, personIndex: number) => (
                    <div className="flex items-center gap-2" key={personIndex}>
                      <UserProfileImg
                        userName={user.firstName}
                        src={user.profileImage}
                        className="size-6 min-h-6 min-w-6 rounded-full"
                      />
                      <p>
                        {user.firstName}&nbsp;{user.lastName}
                      </p>
                      <button
                        type="button"
                        aria-label={`Remove ${[user.firstName, user.lastName].filter(Boolean).join(" ")} from credit ${index + 1}`}
                        className="shrink-0 rounded-full p-2 text-light-700 hover:text-primary-500"
                        onClick={() =>
                          updateCredit(index, {
                            peopleTag: credit.peopleTag.filter(
                              (person) => person._id !== user._id,
                            ),
                          })
                        }
                      >
                        <MdClose aria-hidden="true" />
                      </button>
                    </div>
                  ))}
              </div>
              <UserTagAndSearch
                isTag
                isCreditTag
                values={credit.peopleTag}
                fieldChange={(person: ITaggedUser) => {
                  if (!credit.peopleTag.some((tag) => tag._id === person._id))
                    updateCredit(index, {
                      peopleTag: [...credit.peopleTag, person],
                    });
                }}
              />
              {errors?.[index]?.peopleTag?.message && (
                <p
                  role="alert"
                  className="text-sm text-red-700 dark:text-red-300"
                >
                  {errors[index].peopleTag.message}
                </p>
              )}
            </div>
          ))}
      </div>
      <Input
        aria-label="Credit title"
        value={creditTag.creditTitle}
        onChange={(e) => {
          setError("");
          setCreditTag({
            ...creditTag,
            creditTitle: e.target.value,
          });
        }}
        placeholder="Credit Title (eg. Singer, DOP, Editor)"
        className="shad-auth_form_input"
      />

      {/* Display tagged users for the current typed credit */}
      {taggedUsers?.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {taggedUsers?.map((user: any, index: number) => (
            <div
              key={index}
              className="flex w-max items-center justify-between gap-4 rounded-full bg-dark-400 p-2 text-sm text-light-500"
            >
              <div className="flex items-center gap-2">
                <UserProfileImg
                  userName={user.firstName}
                  src={user.profileImage}
                  className="size-6 min-h-6 min-w-6 rounded-full"
                />
                <p>
                  {user.firstName}&nbsp;{user.lastName}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Remove ${[user.firstName, user.lastName].filter(Boolean).join(" ")} from draft credit`}
                className="cursor-pointer text-light-500 hover:text-light-900"
                onClick={() => handleTaggedUserDelete(index)}
              >
                <MdClose aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
      <UserTagAndSearch
        isTag={true}
        isCreditTag={true}
        values={taggedUsers}
        fieldChange={handleSelectUserClick}
      />
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {(errors?.message || errors?.root?.message) && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {errors.message || errors.root.message}
        </p>
      )}
      {hasDraft && (
        <p className="text-sm text-light-700">
          This credit has not been added yet. Add it or clear the entry before
          publishing.
        </p>
      )}
      <footer className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="shad-button_primary min-h-11 items-center justify-center rounded-lg px-4 font-semibold !text-white"
          onClick={handleOkClick}
        >
          Add credit
        </button>
        <button
          type="button"
          disabled={!hasDraft}
          className="min-h-11 px-2 text-sm text-light-850 underline underline-offset-4 disabled:opacity-50"
          onClick={() => {
            setCreditTag({ creditTitle: "", peopleTag: [] });
            setError("");
          }}
        >
          Clear credit entry
        </button>
      </footer>
    </div>
  );
};

export default CreditTagInput;
