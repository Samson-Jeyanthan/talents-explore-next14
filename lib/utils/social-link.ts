import { z } from "zod";

export const socialLinkUrlValidation = z
  .string()
  .trim()
  .transform((value) => {
    if (!value || /^[a-z][a-z\d+.-]*:/i.test(value)) return value;
    return value.startsWith("//") ? `https:${value}` : `https://${value}`;
  })
  .refine((value) => {
    if (!value) return true; // An empty field removes the saved link.
    if (/[\s\\]/.test(value)) return false;
    try {
      const url = new URL(value);
      return (
        ["https:", "http:"].includes(url.protocol) &&
        !url.username &&
        !url.password &&
        url.hostname.includes(".")
      );
    } catch {
      return false;
    }
  }, "Enter a valid social profile link, for example facebook.com/yourname.");
