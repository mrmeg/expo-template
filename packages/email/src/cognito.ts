/**
 * Cognito's two message templates, rendered through the same layout as every
 * other email. Cognito sends one verification template for every code (sign-up,
 * sign-in, reset, attribute change), so its copy stays generic; it fills `{####}`
 * and `{username}` at send time, so both stay literal here.
 */
import { button, details, finePrint, heading, paragraph } from "./blocks";
import type { EmailBrand } from "./brand";
import { renderEmail, type FooterCopy } from "./render";
import { copyReader } from "./templates/shared";
import { verificationCode, type VerificationCodeCopy } from "./templates/verificationCode";

/** Cognito replaces this with the code, or the temporary password in the invite. */
export const COGNITO_CODE_PLACEHOLDER = "{####}";
/** Cognito replaces this with the username, invite only. */
export const COGNITO_USERNAME_PLACEHOLDER = "{username}";
/** Cognito's limits on `EmailMessage` and `EmailSubject`. */
export const COGNITO_MAX_BODY_LENGTH = 20_000;
export const COGNITO_MAX_SUBJECT_LENGTH = 140;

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
  copy?: { verification?: Partial<VerificationCodeCopy>; invite?: Partial<CognitoInviteCopy> };
  footerCopy?: Partial<FooterCopy>;
  lang?: string;
}

/** Throws, naming the template and the rule, when a rendered template breaks one of Cognito's. */
export function assertCognitoTemplates(templates: CognitoTemplates): void {
  const problems: string[] = [];
  const check = (name: string, template: CognitoTemplate, needsUsername: boolean) => {
    if (!template.html.includes(COGNITO_CODE_PLACEHOLDER)) problems.push(`${name}: body must contain ${COGNITO_CODE_PLACEHOLDER}`);
    if (needsUsername && !template.html.includes(COGNITO_USERNAME_PLACEHOLDER)) {
      problems.push(`${name}: body must contain ${COGNITO_USERNAME_PLACEHOLDER}`);
    }
    if (template.html.length > COGNITO_MAX_BODY_LENGTH) {
      problems.push(`${name}: body is ${template.html.length} characters; Cognito allows ${COGNITO_MAX_BODY_LENGTH}`);
    }
    if (template.subject.length === 0) problems.push(`${name}: subject is empty`);
    if (template.subject.length > COGNITO_MAX_SUBJECT_LENGTH) {
      problems.push(`${name}: subject is ${template.subject.length} characters; Cognito allows ${COGNITO_MAX_SUBJECT_LENGTH}`);
    }
    if (/[<>]/.test(template.subject)) problems.push(`${name}: subject must be plain text`);
  };
  check("verification", templates.verification, false);
  check("invite", templates.invite, true);
  if (problems.length > 0) throw new Error(`cognitoTemplates: ${problems.join("; ")}`);
}

/** The verification and invite templates for a Cognito user pool. */
export function cognitoTemplates(brand: EmailBrand, options: CognitoTemplatesOptions = {}): CognitoTemplates {
  const verification = verificationCode(
    brand,
    { code: COGNITO_CODE_PLACEHOLDER },
    { copy: options.copy?.verification, footerCopy: options.footerCopy, lang: options.lang },
  );

  const t = copyReader("cognitoTemplates", cognitoInviteCopy, options.copy?.invite, { product: brand.name });
  const invite = renderEmail({
    brand,
    mode: "product",
    kind: "transactional",
    subject: t("subject"),
    preheader: t("preheader"),
    footerNote: t("footerNote"),
    lang: options.lang,
    footerCopy: options.footerCopy,
    blocks: [
      heading(t("heading")),
      paragraph(t("body")),
      details([
        { label: t("usernameLabel"), value: COGNITO_USERNAME_PLACEHOLDER },
        { label: t("passwordLabel"), value: COGNITO_CODE_PLACEHOLDER },
      ]),
      button(t("button"), brand.url),
      finePrint(t("ignore")),
    ],
  });

  const templates: CognitoTemplates = {
    verification: { subject: verification.subject, html: verification.html },
    invite: { subject: invite.subject, html: invite.html },
  };
  assertCognitoTemplates(templates);
  return templates;
}
