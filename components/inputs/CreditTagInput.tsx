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
  profileImage: string;
};

export type CreditDraft = { creditTitle: string; peopleTag: ITaggedUser[] };

const CreditTagInput = ({
  fieldChange,
  values,
  draft,
  onDraftChange,
}: {
  fieldChange: any;
  values: any;
  draft?: CreditDraft;
  onDraftChange?: Dispatch<SetStateAction<CreditDraft>>;
}) => {
  const [localDraft, setLocalDraft] = useState<CreditDraft>({
    creditTitle: "",
    peopleTag: [],
  });
  const creditTag = draft ?? localDraft;
  const setCreditTag = onDraftChange ?? setLocalDraft;
  const taggedUsers = creditTag.peopleTag;
  const [addedCredits, setAddedCredits] = useState(values || []);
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
      peopleTag: [...current.peopleTag, newTaggedUser],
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
    setAddedCredits([...addedCredits, newAddedCredit]);
    setCreditTag({ creditTitle: "", peopleTag: [] });
    setError("");
  };

  const handleCreditsDelete = (index: number) => {
    const updatedCredits = addedCredits.filter(
      (_credit: any, i: number) => i !== index
    );
    fieldChange(updatedCredits);
    setAddedCredits(updatedCredits);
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
        description="List individuals or contributors who participated in this work or post. include their titles and tag their names if applicable. Propper credit recognition is fosters a sense of community and collaboration"
      />
      {/* Display added credits with title and tagged users  */}

      <div className="flex w-full gap-2">
        {addedCredits.length > 0 &&
          addedCredits?.map((credit: any, index: number) => (
            <div
              key={index}
              className="flex w-1/2 flex-col items-center justify-between gap-4 rounded-md bg-dark-400 p-4 text-sm text-light-500"
            >
              <div className="flex w-full justify-between font-medium text-light-900">
                {credit.creditTitle}

                <button
                  type="button"
                  aria-label={`Remove credit: ${credit.creditTitle || "Untitled"}`}
                  onClick={() => handleCreditsDelete(index)}
                  className="size-4 cursor-pointer text-light-500 hover:text-light-900"
                >
                  <MdClose aria-hidden="true" />
                </button>
              </div>
              <div className="flex w-full flex-col items-start gap-2">
                {credit.peopleTag.length > 0 &&
                  credit.peopleTag?.map((user: any, index: number) => (
                    <div className="flex items-center gap-2" key={index}>
                      <UserProfileImg
                        userName={user.firstName}
                        src={user.profileImage}
                        className="size-6 min-h-6 min-w-6 rounded-full"
                      />
                      <p>
                        {user.firstName}&nbsp;{user.lastName}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          ))}
      </div>
      <Input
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
        fieldChange={handleSelectUserClick}
      />
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>
      )}
      {hasDraft && (
        <p className="text-sm text-light-700">
          This credit has not been added yet. Add it or clear the entry before publishing.
        </p>
      )}
      <footer className="flex flex-wrap items-center gap-3">
        <button type="button" className="shad-button_primary min-h-11 items-center justify-center rounded-lg px-4 font-semibold !text-white" onClick={handleOkClick}>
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
