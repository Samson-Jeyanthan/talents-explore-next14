"use client";

import { FormControl, FormField, FormItem } from "../ui/form";
import {
  Dropdown,
  FormInput,
  ShareThumbnailInput,
  StarRating,
  TextArea,
  UserTagAndSearch,
} from "../inputs";
import { ToolTip } from "../others";
import { LEVEL_VALUES } from "@/constants";

const CreatePostAboutForm = ({
  form,
  langData,
  mainCategoryOptions,
  countryOptions,
  fetchStates,
  stateOptions,
  townLoading,
  townError,
  fetchSubcategories,
  subCategoryOptions,
  fetchSkills,
  skillOptions,
  formType,
}: any) => {
  const isPost = formType === "POST";
  const hashtags = (form.watch("keywords") || "")
    .split(/[\s,]+/)
    .filter((tag: string) => /^#[^#\s,]+$/.test(tag));
  return (
    <form className="flex w-full flex-col gap-6" onSubmit={(event) => event.preventDefault()}>
      <div className="flex w-full flex-col gap-2">
        {!isPost && (
          <div className="mb-4 flex w-full items-center gap-4 rounded-lg border border-solid border-dark-300 p-4">
            <FormField
              control={form.control}
              name="shareLinkThumbnail"
              render={({ field }) => (
                <ShareThumbnailInput
                  fieldChange={field.onChange}
                  values={form.getValues("shareLinkThumbnail")}
                />
              )}
            />
            <TextArea
              form={form}
              inputName="website"
              placeholder="Share Link URL"
              maxLength={500}
              className="h-20 w-auto"
            />
          </div>
        )}

        <FormInput
          form={form}
          inputName="title"
          inputType="text"
          placeholder="Add Title"
        />

        <TextArea
          form={form}
          inputName="description"
          placeholder={`${isPost ? "Add description to your work" : "Add description to share content"}`}
          maxLength={5000}
          className="h-80"
        />

        <div className="flex-between gap-2">
          <p className="text-sm text-light-500">
            Your rating{" "}
            {isPost ? "to your work / post" : "for this share content"}
          </p>
          <FormField
            control={form.control}
            name="ownRating"
            render={({ field }) => (
              <FormItem className="!m-0 flex items-center justify-start gap-2 !p-0">
                <FormControl>
                  <StarRating
                    prevRatingValue={form.getValues("ownRating")}
                    ratingFor="UPLOAD"
                    authorId=""
                    revalidatePath=""
                    onChange={(val) => field.onChange(val)}
                  />
                </FormControl>
              </FormItem>
            )}
          />
        </div>
      </div>

      <div className="flex w-full flex-col gap-2">
        <ToolTip
          title="Skills Info"
          description="Tell us what skills are showcased in this post. This helps people discover your work based on your expertise."
        />

        <Dropdown
          form={form}
          inputName="mainCategory"
          placeholder="Select Main Category"
          options={mainCategoryOptions}
          value={form.getValues("mainCategory")}
          onValueChange={(_id: string) => fetchSubcategories(_id)}
        />

        <Dropdown
          form={form}
          inputName="subCategory"
          placeholder="Select Sub Category"
          options={subCategoryOptions}
          value={form.getValues("subCategory")}
          onValueChange={(_id: string) => fetchSkills(_id)}
          dependentFieldPlaceholder="Please select main category"
          dependentFieldValue={form.getValues("mainCategory") !== ""}
        />

        {skillOptions.length > 0 ? (
          <div className="flex w-full gap-4">
            <Dropdown
              form={form}
              inputName="skill"
              placeholder="Select Skill Name"
              options={skillOptions}
              value={form.getValues("skill")}
              dependentFieldPlaceholder={"Please select sub category"}
              dependentFieldValue={form.getValues("subCategory") !== ""}
            />
            <Dropdown
              form={form}
              value={form.getValues("skillLevel")}
              inputName="skillLevel"
              placeholder="Level"
              options={LEVEL_VALUES}
            />
          </div>
        ) : null}
        <FormInput
          form={form}
          formLabel="Hashtags / keywords"
          inputName="keywords"
          inputType="text"
          placeholder={`Add #hashtags related to your ${isPost ? "post" : "shared content"}`}
          formDescription="Separate hashtags with spaces or commas, for example #art #design."
        />
        {hashtags.length > 0 && (
          <ul aria-label="Hashtag preview" className="flex flex-wrap gap-2">
            {hashtags.map((tag: string, index: number) => (
              <li key={`${tag}-${index}`} className="max-w-full break-all rounded-full bg-primary-500 px-3 py-1 text-sm text-white">
                {tag}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <ToolTip
          title="Language Info"
          description="Tell us which languages are used in this post. This helps people understand and discover your content by language."
        />
        <Dropdown
          form={form}
          value={form.getValues("primaryLanguage")}
          inputName="primaryLanguage"
          placeholder="Select Primary Language"
          options={langData}
        />
        <Dropdown
          form={form}
          value={form.getValues("secondaryLanguage")}
          inputName="secondaryLanguage"
          placeholder="Select Secondary Language"
          options={langData}
        />
      </div>

      <div className="flex flex-col gap-2">
        <ToolTip
          title="Location Info"
          description="Choose the country and town associated with this work or shared content."
        />
        <Dropdown
          form={form}
          value={form.getValues("country")}
          inputName="country"
          placeholder="Country"
          options={countryOptions}
          onValueChange={(country: string) => fetchStates(country)}
        />
        <Dropdown
          form={form}
          value={form.getValues("state")}
          inputName="state"
          placeholder={townLoading ? "Loading towns..." : "Town"}
          options={stateOptions}
          onValueChange={(town: string) =>
            form.setValue("state", town, {
              shouldDirty: true,
              shouldTouch: true,
              shouldValidate: true,
            })
          }
          disabled={!form.getValues("country") || townLoading || !!townError}
          dependentFieldPlaceholder="Please select country"
          dependentFieldValue={form.getValues("country") !== ""}
        />
        {townError ? (
          <div role="alert" className="text-sm text-light-700">
            <p>{townError}</p>
            <button
              type="button"
              className="text-blue-600 underline dark:text-blue-400"
              onClick={() => fetchStates(form.getValues("country"))}
            >
              Retry towns
            </button>
          </div>
        ) : !townLoading && form.getValues("country") && !stateOptions.length ? (
          <p role="status" className="text-sm text-light-700">
            No towns are available for this country.
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <p className="flex w-36 items-center gap-2 text-left text-sm text-light-800">
          Tags
        </p>
        <FormField
          control={form.control}
          name="peopleTag"
          render={({ field }) => (
            <UserTagAndSearch
              isTag={true}
              fieldChange={field.onChange}
              values={form.getValues("peopleTag")}
            />
          )}
        />
      </div>
    </form>
  );
};

export default CreatePostAboutForm;
