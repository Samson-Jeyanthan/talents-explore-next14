import { z } from "zod";
import { privacyBoolean } from "./profilePrivacy";

export const PRIVACY_BOOLEAN_KEYS = [
  "firstName", "lastName", "gender", "dob", "location", "language", "email", "phone", "messageRequest",
] as const;
export const PRIVACY_VISIBILITY_KEYS = [
  "profileView", "postView", "postShare", "postComments", "mention", "profileRating", "postRating", "followers", "followings",
] as const;
const visibility = z.enum(["NO_ONE", "FOLLOW", "EVERY_ONE"]);
const updateShape = {
  ...Object.fromEntries(PRIVACY_BOOLEAN_KEYS.map((key) => [key, z.boolean().optional()])),
  ...Object.fromEntries(PRIVACY_VISIBILITY_KEYS.map((key) => [key, visibility.optional()])),
};
export const privacyUpdateValidation = z.object(updateShape).strict()
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), "Choose a privacy setting.");

const savedBoolean = z.preprocess(
  (value) => typeof value === "string" ? value.trim().toLowerCase() : value,
  z.union([z.boolean(), z.enum(["true", "false", "0", "1"]), z.literal(0), z.literal(1)]),
).transform((value) => privacyBoolean(value));
export const privacyReadValidation = z.object({
  ...Object.fromEntries(PRIVACY_BOOLEAN_KEYS.map((key) => [key, savedBoolean.optional()])),
  ...Object.fromEntries(PRIVACY_VISIBILITY_KEYS.map((key) => [key, visibility.optional()])),
}).passthrough().refine((value) => [...PRIVACY_BOOLEAN_KEYS, ...PRIVACY_VISIBILITY_KEYS].some((key) => value[key] !== undefined));

export const socialPrivacyUpdateValidation = z.array(z.object({
  type: z.string().trim().min(1).max(100),
  url: z.string().url().refine((value) => /^https?:\/\//i.test(value)),
  show: z.boolean(),
}).strict()).min(1).max(3);
