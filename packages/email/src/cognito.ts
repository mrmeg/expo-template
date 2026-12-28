/**
 * Cognito's two message templates, rendered through the same layout as every
 * other email. Cognito sends one verification template for every code (sign-up,
 * sign-in, reset, attribute change), so its copy stays generic; it fills `{####}`
 * and `{username}` at send time, so both stay literal here, each exactly once.
 */
import { button, details, finePrint, heading, paragraph } from "./blocks";
import type { EmailBrand } from "./brand";
import { renderEmail, type FooterCopy } from "./render";
import { copyReader } from "./templates/shared";
import { verificationCode, type VerificationCodeCopy, type VerificationPurpose } from "./templates/verificationCode";

/** Cognito replaces this with the code, or the temporary password in the invite. */
export const COGNITO_CODE_PLACEHOLDER = "{####}";
/** Cognito replaces this with the username, invite only. */
export const COGNITO_USERNAME_PLACEHOLDER = "{username}";
/** Cognito's limits on `EmailMessage` and `EmailSubject`. */
export const COGNITO_MAX_BODY_LENGTH = 20_000;
export const COGNITO_MAX_SUBJECT_LENGTH = 140;

/**
 * Cognito's documented pattern for `EmailMessage`: letters, marks, symbols,
 * numbers, punctuation and whitespace. One character at a time, so the first
 * one outside it can be named. `\s` is spelled out: JavaScript's also matches
 * U+00A0 and U+FEFF, which `\s` in most other engines does not.
 */
const COGNITO_MESSAGE_CHARACTER = /[\p{L}\p{M}\p{S}\p{N}\p{P} \t\n\v\f\r*]/u;

/**
 * Whitespace outside ASCII (the no-break spaces French puts before `?` and `:`)
 * as character references, which read the same and pass the pattern.
 */
function encodeWideSpaces(html: string): string {
  return html.replace(/[^\S \t\n\v\f\r]/g, (char) => `&#${char.charCodeAt(0)};`);
}

/**
 * The verification preheader. Cognito fills one `{####}`, so the code stays in
 * the code box and out of the hidden preheader, which comes first.
 */
const COGNITO_VERIFICATION_PREHEADER = "Here's your {product} verification code.";

export const cognitoInviteCopy = {
  subject: "Your {product} account",
  heading: "Your {product} account is ready",
  body: "An account was created for you in {product}. Sign in with this username and temporary password, then choose your own password.",
  usernameLabel: "Username",
  passwordLabel: "Temporary password",
  button: "Sign in to {product}",
  ignore: "The temporary password works once and expires after a few days. If you weren't expecting this, ignore this email; the account stays unused.",
  preheader: "Your {product} account is ready. Sign in with your temporary password.",
  footerNote: "You're getting this because an account was created for this address in {product}.",
};

export type CognitoInviteCopy = typeof cognitoInviteCopy;

export interface CognitoTemplate {
  subject: string;
  html: string;
}

export interface CognitoTemplates {
  /** `VerificationMessageTemplate.EmailSubject` / `EmailMessage`. */
  verification: CognitoTemplate;
  /** `AdminCreateUserConfig.InviteMessageTemplate.EmailSubject` / `EmailMessage`. */
  invite: CognitoTemplate;
}

export interface CognitoTemplatesOptions {
  /** `copy.verification.preheader` must not use `{code}`: Cognito fills `{####}` once. */
  copy?: { verification?: Partial<VerificationCodeCopy>; invite?: Partial<CognitoInviteCopy> };
  footerCopy?: Partial<FooterCopy>;
  lang?: string;
  /** Text direction; default from `lang`, as in `renderEmail`. */
  dir?: "ltr" | "rtl";
}

/** `U+200D`. */
function codePoint(char: string): string {
  return `U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`;
}

/** The first character outside Cognito's message pattern, or undefined. */
function outsidePattern(value: string): string | undefined {
  for (const char of value) {
    if (!COGNITO_MESSAGE_CHARACTER.test(char)) return char;
  }
  return undefined;
}

function occurrences(value: string, placeholder: string): number {
  return value.split(placeholder).length - 1;
}

/** Every rule of Cognito's that one template breaks. */
function templateProblems(name: string, template: CognitoTemplate, needsUsername: boolean): string[] {
  const problems: string[] = [];
  if (!needsUsername && template.html.includes(COGNITO_USERNAME_PLACEHOLDER)) {
    problems.push(`${name}: body contains ${COGNITO_USERNAME_PLACEHOLDER}, which only the invite takes`);
  }
  const placeholders = needsUsername ? [COGNITO_CODE_PLACEHOLDER, COGNITO_USERNAME_PLACEHOLDER] : [COGNITO_CODE_PLACEHOLDER];
  for (const placeholder of placeholders) {
    const count = occurrences(template.html, placeholder);
    if (count === 0) problems.push(`${name}: body must contain ${placeholder}`);
    if (count > 1) problems.push(`${name}: body contains ${placeholder} ${count} times; Cognito fills it once, so it must appear exactly once`);
  }
  for (const [part, value] of [["subject", template.subject], ["body", template.html]] as const) {
    const char = outsidePattern(value);
    if (char !== undefined) {
      problems.push(`${name}: ${part} contains ${codePoint(char)}, which Cognito's message pattern does not allow (letters, marks, symbols, numbers, punctuation, ASCII spaces and line breaks only)`);
    }
  }
  if (template.html.length > COGNITO_MAX_BODY_LENGTH) {
    problems.push(`${name}: body is ${template.html.length} characters; Cognito allows ${COGNITO_MAX_BODY_LENGTH}`);
  }
  if (template.subject.length === 0) problems.push(`${name}: subject is empty`);
  if (template.subject.length > COGNITO_MAX_SUBJECT_LENGTH) {
    problems.push(`${name}: subject is ${template.subject.length} characters; Cognito allows ${COGNITO_MAX_SUBJECT_LENGTH}`);
  }
  if (/[<>]/.test(template.subject)) problems.push(`${name}: subject must be plain text`);
  return problems;
}

/** Throws, naming the template and the rule, when a rendered template breaks one of Cognito's. */
export function assertCognitoTemplates(templates: CognitoTemplates): void {
  const problems = [...templateProblems("verification", templates.verification, false), ...templateProblems("invite", templates.invite, true)];
  if (problems.length > 0) throw new Error(`cognitoTemplates: ${problems.join("; ")}`);
}

export interface CognitoMessageOptions {
  /** `copy.preheader` must not use `{code}`: Cognito fills `{####}` once. */
  copy?: Partial<VerificationCodeCopy>;
  footerCopy?: Partial<FooterCopy>;
  lang?: string;
  /** Text direction; default from `lang`, as in `renderEmail`. */
  dir?: "ltr" | "rtl";
}

/** A code email with `{####}` in the code box and nowhere else, unchecked. */
function codeTemplate(brand: EmailBrand, purpose: VerificationPurpose | undefined, options: CognitoMessageOptions): CognitoTemplate {
  const copy: Partial<VerificationCodeCopy> = { ...options.copy };
  if (copy.preheader === undefined) copy.preheader = COGNITO_VERIFICATION_PREHEADER;
  const { subject, html } = verificationCode(
    brand,
    { code: COGNITO_CODE_PLACEHOLDER, purpose },
    { copy, footerCopy: options.footerCopy, lang: options.lang, dir: options.dir },
  );
  return { subject, html: encodeWideSpaces(html) };
}

/** The `emailSubject` and `emailMessage` for a CustomMessage Lambda trigger, worded for `purpose` and checked. */
export function cognitoMessage(brand: EmailBrand, purpose?: VerificationPurpose, options: CognitoMessageOptions = {}): CognitoTemplate {
  const message = codeTemplate(brand, purpose, options);
  const problems = templateProblems("message", message, false);
  if (problems.length > 0) throw new Error(`cognitoMessage: ${problems.join("; ")}`);
  return message;
}

/** The verification and invite templates for a Cognito user pool. */
export function cognitoTemplates(brand: EmailBrand, options: CognitoTemplatesOptions = {}): CognitoTemplates {
  const verification = codeTemplate(brand, undefined, {
    copy: options.copy?.verification,
    footerCopy: options.footerCopy,
    lang: options.lang,
    dir: options.dir,
  });

  const t = copyReader("cognitoTemplates", cognitoInviteCopy, options.copy?.invite, { product: brand.name });
  const invite = renderEmail({
    brand,
    mode: "product",
    kind: "transactional",
    subject: t("subject"),
    preheader: t("preheader"),
    footerNote: t("footerNote"),
    lang: options.lang,
    dir: options.dir,
    footerCopy: options.footerCopy,
    blocks: [
      heading(t("heading")),
      paragraph(t("body")),
      details([
        { label: t("usernameLabel"), value: COGNITO_USERNAME_PLACEHOLDER, copyable: true },
        { label: t("passwordLabel"), value: COGNITO_CODE_PLACEHOLDER, copyable: true },
      ]),
      button(t("button"), brand.url),
      finePrint(t("ignore")),
    ],
  });

  const templates: CognitoTemplates = {
    verification,
    invite: { subject: invite.subject, html: encodeWideSpaces(invite.html) },
  };
  assertCognitoTemplates(templates);
  return templates;
}
