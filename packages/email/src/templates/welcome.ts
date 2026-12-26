import { button, finePrint, heading, link, list, paragraph, type Block, type Inline } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type RenderedEmail } from "../render";
import { baseValues, breakPlaceholders, copyReader, optionalText, type TemplateOptions } from "./shared";

/** A next step: plain words, or words that link somewhere. */
export type WelcomeStep = string | { label: string; url: string };

export interface WelcomeData {
  /** Their first name, for the heading. */
  name?: string;
  /** Up to three next steps, shown as numbered steps. */
  steps?: readonly WelcomeStep[];
  /** Where the button goes; default the brand URL. */
  url?: string;
}

export const welcomeCopy = {
  subject: "Welcome to {product}",
  heading: "Welcome to {product}",
  headingNamed: "Welcome, {name}",
  body: "Your {product} account is ready.",
  stepsLead: "A few good first steps:",
  button: "Open {product}",
  ignore: "There's nothing else you need to do. Your account is ready whenever you are.",
  preheader: "Your {product} account is ready.",
  footerNote: "You're getting this because you signed up for {product}.",
};

export type WelcomeCopy = typeof welcomeCopy;

export const MAX_WELCOME_STEPS = 3;

export const welcomeSample: WelcomeData = {
  name: "Jordan",
  steps: [
    { label: "Finish your profile", url: "https://acme.example.com/settings/profile" },
    "Invite someone to share with",
    "Turn on reminders so nothing slips",
  ],
};

/** The first email after sign-up. */
export function welcome(brand: EmailBrand, data: WelcomeData = {}, options: TemplateOptions<WelcomeCopy> = {}): RenderedEmail {
  // Their own words: a "{{" in a name is kept as text.
  const typedName = optionalText("welcome", data?.name, "name");
  const name = typedName === undefined ? undefined : breakPlaceholders(typedName);
  const steps = data?.steps ?? [];
  if (!Array.isArray(steps)) throw new Error("welcome: data.steps must be an array");
  if (steps.length > MAX_WELCOME_STEPS) throw new Error(`welcome: data.steps has ${steps.length} steps; one email holds at most ${MAX_WELCOME_STEPS}`);
  const url = optionalText("welcome", data?.url, "url") ?? brand.url;
  const t = copyReader("welcome", welcomeCopy, options.copy, { ...baseValues(brand), name });

  const blocks: Block[] = [heading(name ? t("headingNamed") : t("heading")), paragraph(t("body"))];
  if (steps.length > 0) {
    const items: Inline[] = steps.map((step, index) => {
      if (typeof step === "string") return step;
      if (step && typeof step.label === "string" && typeof step.url === "string") return link(step.label, step.url);
      throw new Error(`welcome: data.steps[${index}] must be a string or { label, url }`);
    });
    blocks.push(paragraph(t("stepsLead")), list(items, { ordered: true }));
  }
  blocks.push(button(t("button"), url), finePrint(t("ignore")));

  return renderEmail({
    brand,
    mode: "product",
    kind: "transactional",
    subject: t("subject"),
    preheader: t("preheader"),
    footerNote: t("footerNote"),
    lang: options.lang,
    dir: options.dir,
    footerCopy: options.footerCopy,
    sender: options.sender,
    allowInsecureUrls: options.allowInsecureUrls,
    blocks,
  });
}
