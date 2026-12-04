import * as z from "zod";

export const savedPostMediaValidation = z.object({
  mediaType: z.enum(["image", "video"]),
  url: z.string().url(),
  urlKey: z.string().nullish(),
  thumbnailUrl: z.string().nullish(),
  thumbnailUrlkey: z.string().nullish(),
});

export const savedThumbnailValidation = z.object({
  url: z.string().url(),
  urlKey: z.string().nullish(),
});

const optionalStringField = z.preprocess((value) => {
  if (value === "" || value === undefined) {
    return null;
  }
  return value;
}, z.string().nullable());

const optionalSkillLevelField = z.preprocess(
  (value) => {
    if (value === "" || value === undefined) {
      return null;
    }
    return value;
  },
  z.enum(["beginner", "intermediate", "advanced"]).nullable(),
);

const taggedPersonValidation = z.object({
  _id: z.string().trim().min(1),
  firstName: z.string(),
  lastName: z.string(),
  profileImage: z
    .string()
    .nullish()
    .transform((value) => value ?? ""),
});

const taggedPeopleValidation = z
  .array(taggedPersonValidation)
  .transform((people) =>
    people.filter(
      (person, index) =>
        people.findIndex((item) => item._id === person._id) === index,
    ),
  );

export function productionDateCutoff(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function validProductionDate(value: string): boolean {
  if (!value) return true;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return false;
  const calendar = /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)
    ? value.slice(0, 10)
    : "";
  if (
    calendar &&
    new Date(`${calendar}T12:00:00Z`).toISOString().slice(0, 10) !== calendar
  )
    return false;
  return (calendar || productionDateCutoff(parsed)) <= productionDateCutoff();
}

export const productionDateValidation = z.string().refine(validProductionDate, {
  message: "Choose a valid production date on or before today.",
});

export function validatePostCredits(
  data: {
    isCreditWork: string | boolean;
    credit: { creditTitle: string; peopleTag: unknown[] }[];
  },
  ctx: z.RefinementCtx,
) {
  if (data.isCreditWork !== true && data.isCreditWork !== "true") return;
  if (!data.credit.length)
    ctx.addIssue({
      code: "custom",
      path: ["credit"],
      message: "Add at least one credit with a title and tagged people.",
    });
  data.credit.forEach((credit, index) => {
    if (!credit.creditTitle.trim())
      ctx.addIssue({
        code: "custom",
        path: ["credit", index, "creditTitle"],
        message: "Credit title is required field",
      });
    if (!credit.peopleTag.length)
      ctx.addIssue({
        code: "custom",
        path: ["credit", index, "peopleTag"],
        message: "Tag people is required field",
      });
  });
}

const postShareFields = z.object({
  media: z.array(
    z.object({
      mediaType: z.enum(["image", "video"]),
      croppedData: z.custom<File>().optional(),
      originalAsset: savedPostMediaValidation.optional(),
      croppedPrev: z.string().nullable(),
      thumbnail: z.custom<File>().optional(),
      thumbnailPreview: z.string().optional(),
    }),
  ),
  title: z.string().trim().min(1, { message: "Title is required" }).max(130),
  description: z.string().max(5000),
  ownRating: z.number(),
  mainCategory: z.string().min(1, { message: "Main Category is required" }),
  subCategory: z.string().min(1, { message: "Sub Category is required" }),
  skill: optionalStringField,
  skillLevel: optionalSkillLevelField,
  primaryLanguage: z
    .string()
    .min(1, { message: "Primary Language is required" }),
  secondaryLanguage: z.string(),
  country: z.string().trim().min(1, "Country is required"),
  state: z.string().trim().min(1, "Town is required"),
  peopleTag: taggedPeopleValidation,
  keywords: z.string(),
  isCreditWork: z.string(),
  productionName: z.string().optional(),
  productionDate: productionDateValidation.optional(),
  credit: z.array(
    z.object({
      creditTitle: z.string(),
      peopleTag: taggedPeopleValidation,
    }),
  ),
  toolsUsed: z.array(
    z.object({
      toolName: z.string().trim().min(1, "Enter a tool name."),
      level: z.enum(["", "beginner", "intermediate", "advanced"]),
    }),
  ),
  // sharelink
  website: z.string().optional(),
  shareLinkThumbnail: z
    .union([
      z.custom<File>(
        (value) => typeof File !== "undefined" && value instanceof File,
      ),
      savedThumbnailValidation,
      z.string().url(),
    ])
    .nullish(),
});

export const createPostShareValidation =
  postShareFields.superRefine(validatePostCredits);
export const editPostShareValidation =
  postShareFields.superRefine(validatePostCredits);
