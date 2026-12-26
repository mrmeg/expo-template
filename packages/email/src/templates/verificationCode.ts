import { code, finePrint, heading, paragraph } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type RenderedEmail } from "../render";
import { baseValues, copyReader, requireText, type TemplateOptions } from "./shared";

/** What the code is for; picks the subject, heading and the sentence after the code. */
export type VerificationPurpose = "signUp" | "signIn" | "emailChange" | "passwordReset";

export interface VerificationCodeData {
  /** Six or eight digits, or a provider's placeholder such as Cognito's `{####}`. */
  code: string;
  /** Without one, the copy stays generic (what Cognito needs: one template for every code). */
  purpose?: VerificationPurpose;
}

/**
 * The words. Shaped for one-time-code detection: "verification code is" sits
 * directly before the code (and in the preheader), and nothing else in the email
 * is a run of digits, so it says "expires shortly", never a number of minutes.
 */
export const verificationCodeCopy = {
  subject: "Your {product} verification code",
  subjectSignUp: "Your {product} verification code",
  subjectSignIn: "Your {product} sign-in code",
  subjectEmailChange: "Confirm your new {product} email",
  subjectPasswordReset: "Your {product} password reset code",
  heading: "Your verification code",
  headingSignUp: "Confirm your email",
  headingSignIn: "Sign in to {product}",
  headingEmailChange: "Confirm your new email",
  headingPasswordReset: "Reset your password",
  lead: "Your {product} verification code is:",
  next: "Enter it in {product} to continue.",
  nextSignUp: "Enter it in {product} to finish creating your account.",
  nextSignIn: "Enter it in {product} to sign in.",
  nextEmailChange: "Enter it in {product} to confirm this address. Until you do, your account keeps your current email.",
  nextPasswordReset: "Enter it in {product} to choose a new password.",
  ignore: "This code works once and expires shortly. If you didn't ask for it, you can ignore this email; nothing changes without the code.",
  preheader: "Your {product} verification code is {code}",
  footerNote: "You're getting this because this address was entered in {product}.",
};

export type VerificationCodeCopy = typeof verificationCodeCopy;

const SUFFIX: Record<VerificationPurpose, string> = {
  signUp: "SignUp",
  signIn: "SignIn",
  emailChange: "EmailChange",
  passwordReset: "PasswordReset",
};

export const verificationCodeSample: VerificationCodeData = { code: "482913", purpose: "signIn" };

/** Sign-up, sign-in, email-change and reset codes. */
export function verificationCode(
  brand: EmailBrand,
  data: VerificationCodeData,
  options: TemplateOptions<VerificationCodeCopy> = {},
): RenderedEmail {
  const value = requireText("verificationCode", data?.code, "code");
  if (/\s/.test(value)) throw new Error("verificationCode: data.code must be one unbroken value with no spaces");
  if (data.purpose !== undefined && !Object.hasOwn(SUFFIX, data.purpose)) {
    throw new Error(`verificationCode: data.purpose must be one of ${Object.keys(SUFFIX).join(", ")}`);
  }
  const t = copyReader("verificationCode", verificationCodeCopy, options.copy, { ...baseValues(brand), code: value });
  const suffix = data.purpose ? SUFFIX[data.purpose] : "";
  const pick = (base: "subject" | "heading" | "next") => t(`${base}${suffix}` as keyof VerificationCodeCopy);

  return renderEmail({
    brand,
    mode: "product",
    kind: "transactional",
    subject: pick("subject"),
    preheader: t("preheader"),
    footerNote: t("footerNote"),
    lang: options.lang,
    dir: options.dir,
    footerCopy: options.footerCopy,
    sender: options.sender,
    allowInsecureUrls: options.allowInsecureUrls,
    blocks: [heading(pick("heading")), paragraph(t("lead")), code(value), paragraph(pick("next")), finePrint(t("ignore"))],
  });
}
