import { z } from "zod";
import { RESERVED_SLUGS, SLUG_RULES } from "./constants";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .email("Enter a valid email address.");

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .max(200, "Password is too long.");

export const signupSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(200),
});

export const tokenSchema = z.object({
  token: z.string().min(20).max(200),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(SLUG_RULES.minLength, `Use at least ${SLUG_RULES.minLength} characters.`)
  .max(SLUG_RULES.maxLength, `Use at most ${SLUG_RULES.maxLength} characters.`)
  .regex(SLUG_RULES.pattern, "Use letters, numbers, hyphens or underscores.")
  .refine((s) => !RESERVED_SLUGS.has(s), "That back-half is reserved. Try another.");

export const targetUrlSchema = z
  .string()
  .trim()
  .max(2048, "That URL is too long.")
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "Enter a full web address starting with http:// or https://.");

export const createLinkSchema = z.object({
  url: targetUrlSchema,
  slug: slugSchema.optional(),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateLinkInput = z.infer<typeof createLinkSchema>;

export const checkoutSchema = z.object({
  interval: z.enum(["month", "year"], { message: "Choose monthly or yearly billing." }),
});

export const reportLinkSchema = z.object({
  slug: z.string().trim().min(1, "Enter the short link.").max(64),
  reason: z
    .string()
    .trim()
    .min(5, "Tell us briefly why this link should be reviewed.")
    .max(500, "Keep the reason under 500 characters."),
});

export const userStatusSchema = z.object({
  status: z.enum(["active", "suspended"], { message: "Choose active or suspended." }),
});

export const linkStatusSchema = z.object({
  status: z.enum(["active", "disabled", "flagged"], { message: "Choose a valid link status." }),
});

export const resolveReportSchema = z.object({
  action: z.enum(["dismiss", "disable_link"], { message: "Choose dismiss or disable_link." }),
});

export type ReportLinkInput = z.infer<typeof reportLinkSchema>;
