/**
 * Framework-free validation rules, password strength calculation, and Zod
 * schema for the form demo screen, shared by Expo (`app/(main)/(demos)/form-demo.tsx`),
 * NitroUI, and Web (`web-app/src/features/form-demo/FormDemoPage.tsx`).
 */
import * as z from "zod/mini";

/** Email check: no spaces, one `@`, and a dot after it. Run on the value as typed. */
export const FORM_DEMO_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidFormDemoEmail(email: string): boolean {
  return FORM_DEMO_EMAIL_REGEX.test(email);
}

export type PasswordRule = "length" | "upper" | "lower" | "number";

/** What a password still lacks, in display order. Empty once it passes. */
export function passwordNeeds(password: string): PasswordRule[] {
  const needs: PasswordRule[] = [];
  if (password.length < 8) needs.push("length");
  if (!/[A-Z]/.test(password)) needs.push("upper");
  if (!/[a-z]/.test(password)) needs.push("lower");
  if (!/[0-9]/.test(password)) needs.push("number");
  return needs;
}

export type PasswordStrength = "weak" | "fair" | "good" | "strong";

/** A point for each rule met; one or none is weak. */
export function passwordStrength(password: string): PasswordStrength {
  const score = 4 - passwordNeeds(password).length;
  if (score <= 1) return "weak";
  if (score === 2) return "fair";
  if (score === 3) return "good";
  return "strong";
}

export interface FormDemoValues {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  agreeToTerms: boolean;
}

export const DEFAULT_PASSWORD_RULE_LABELS: Readonly<Record<PasswordRule, string>> = {
  length: "At least 8 characters",
  upper: "One uppercase letter",
  lower: "One lowercase letter",
  number: "One number",
};

export interface FormDemoMessages {
  nameRequired: string;
  nameTooShort: string;
  emailRequired: string;
  invalidEmail: string;
  passwordRequired: string;
  passwordNeeds: (rules: readonly PasswordRule[]) => string;
  confirmPasswordRequired: string;
  passwordMismatch: string;
  termsRequired: string;
}

export const DEFAULT_FORM_DEMO_MESSAGES: FormDemoMessages = {
  nameRequired: "Name is required",
  nameTooShort: "Name must be at least 2 characters",
  emailRequired: "Email is required",
  invalidEmail: "Please enter a valid email address",
  passwordRequired: "Password is required",
  passwordNeeds: (rules) =>
    `Password needs: ${rules.map((rule) => DEFAULT_PASSWORD_RULE_LABELS[rule]).join(", ")}`,
  confirmPasswordRequired: "Please confirm your password",
  passwordMismatch: "Passwords do not match",
  termsRequired: "You must agree to the terms",
};

/** Validates one field against the shared rules, returning its first failing error or `undefined`. */
export function validateFormDemoField(
  field: keyof FormDemoValues,
  values: FormDemoValues,
  messages: FormDemoMessages = DEFAULT_FORM_DEMO_MESSAGES,
): string | undefined {
  switch (field) {
  case "name":
    if (!values.name.trim()) return messages.nameRequired;
    if (values.name.trim().length < 2) return messages.nameTooShort;
    return undefined;
  case "email":
    if (!values.email.trim()) return messages.emailRequired;
    if (!isValidFormDemoEmail(values.email)) return messages.invalidEmail;
    return undefined;
  case "password": {
    if (!values.password) return messages.passwordRequired;
    const needs = passwordNeeds(values.password);
    return needs.length > 0 ? messages.passwordNeeds(needs) : undefined;
  }
  case "confirmPassword":
    if (!values.confirmPassword) return messages.confirmPasswordRequired;
    if (values.password !== values.confirmPassword) return messages.passwordMismatch;
    return undefined;
  case "agreeToTerms":
    return values.agreeToTerms ? undefined : messages.termsRequired;
  }
}

/** Zod schema for the form demo, parameterized by a `FormDemoMessages` table. */
export function createFormDemoSchema(
  messages: FormDemoMessages = DEFAULT_FORM_DEMO_MESSAGES,
) {

  return z
    .object({
      // Trimmed first, so the name submitted has no stray spaces either.
      name: z.string().check(
        z.trim(),
        z.minLength(1, messages.nameRequired),
        z.minLength(2, messages.nameTooShort),
      ),
      email: z.string().check(
        z.refine((value) => value.trim() !== "", messages.emailRequired),
        z.regex(FORM_DEMO_EMAIL_REGEX, messages.invalidEmail),
      ),
      password: z.string().check(
        z.minLength(1, messages.passwordRequired),
        z.refine((value) => value === "" || passwordNeeds(value).length === 0, {
          error: (issue) =>
            messages.passwordNeeds(passwordNeeds(typeof issue.input === "string" ? issue.input : "")),
        }),
      ),
      confirmPassword: z.string().check(z.minLength(1, messages.confirmPasswordRequired)),
      agreeToTerms: z.boolean().check(z.refine((value) => value, messages.termsRequired)),
    })
    .check(
      z.refine(
        (values) => values.confirmPassword === "" || values.confirmPassword === values.password,
        {
          message: messages.passwordMismatch,
          path: ["confirmPassword"],
        },
      ),
    );
}
