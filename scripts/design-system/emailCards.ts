/**
 * What the design system says about each default template of `@mrmeg/email`:
 * the words `design-system:email` cannot read from the package. A new template
 * needs an entry here before the cards build.
 */
export interface EmailCard {
  /** The card's folder and title in the design system. */
  component: string;
  summary: string;
  /** The data an app passes, as Markdown. */
  supplies: string;
  notes: readonly string[];
}

export const EMAIL_CARDS: Readonly<Record<string, EmailCard>> = {
  verificationCode: {
    component: "EmailVerificationCode",
    summary: "A one-time code for sign-up, sign-in, an email change or a password reset.",
    supplies: "`code`, `purpose?` (`signUp`, `signIn`, `emailChange`, `passwordReset`)",
    notes: [
      "\"verification code is\" sits directly before the code, in the body and the preheader, and the code is the only run of digits in the email, so phones offer to fill it in.",
      "It says \"expires shortly\", never a number of minutes, and leaves the postal address out of the footer, for the same reason.",
      "Cognito sends its own: `bun run auth:emails` installs the same layout as the pool's verification template, which covers sign-up, reset and email changes but not email-OTP sign-in.",
    ],
  },
  magicLink: {
    component: "EmailMagicLink",
    summary: "A one-tap sign-in link.",
    supplies: "`url`",
    notes: [
      "One button. The words say the link works once and what to do if the reader did not ask for it.",
    ],
  },
  passwordReset: {
    component: "EmailPasswordReset",
    summary: "A password reset by link.",
    supplies: "`url`",
    notes: [
      "Apps that reset by code (everything on Cognito) send the verification code email instead.",
    ],
  },
  invite: {
    component: "EmailInvite",
    summary: "Someone invited the reader to a household, team or workspace.",
    supplies: "`inviterName`, `groupName`, `groupKind?`, `url?` and/or `joinCode?`, `note?`",
    notes: [
      "The inviter's name, the group and the note are escaped, capped and cannot carry a link.",
      "Works with a link, a join code, or both.",
    ],
  },
  welcome: {
    component: "EmailWelcome",
    summary: "The first email after sign-up.",
    supplies: "`name?`, `steps?` (up to three), `url?`",
    notes: [
      "At most three first steps and one button.",
      "It ends by saying nothing else is needed.",
    ],
  },
  receipt: {
    component: "EmailReceipt",
    summary: "A purchase, ticket order or invoice.",
    supplies: "`items` (`label`, `amount`, `quantity?`), `rows?`, `total`, `url`, `reference?`, `date?`, `paymentMethod?`",
    notes: [
      "Amounts and dates arrive already formatted for the reader's locale and currency.",
      "The total row is the only bold row.",
    ],
  },
  subscriptionNotice: {
    component: "EmailSubscriptionNotice",
    summary: "A subscription event: trial ending, renewed, payment failed or canceled.",
    supplies: "`kind`, `plan`, `url`, `date?`, `amount?`",
    notes: [
      "Shown here: payment failed. The other three kinds use the same layout with their own words and callout tint.",
      "Each says what happens if the reader does nothing.",
    ],
  },
  accountDeletion: {
    component: "EmailAccountDeletion",
    summary: "An account deletion that is scheduled, or one that is finished.",
    supplies: "`stage` (`scheduled`, `finalized`), `date?`, `cancelUrl?`",
    notes: [
      "Scheduled needs the date and a way to cancel. Finalized has no button.",
      "It only says what the system really did: \"scheduled for deletion on\" a date, or \"deleted\".",
    ],
  },
  notification: {
    component: "EmailNotification",
    summary: "The general-purpose email: a title, a few paragraphs and an optional button.",
    supplies: "`title`, `body`, `action?`, `subject?`, `preheader?`, `footerNote?`, `kind?`, `unsubscribe?`",
    notes: [
      "Use it when no other template fits.",
      "Bulk mail (`kind: \"bulk\"`) will not render without an unsubscribe link and the brand's postal address.",
    ],
  },
  contactFormRelay: {
    component: "EmailContactFormRelay",
    summary: "A site visitor's message, sent to the site's owner.",
    supplies: "`name`, `email`, `message`, `topic?`, `page?`, `fields?`",
    notes: [
      "Everything the visitor typed is escaped and their line breaks are kept.",
      "Reply-To is the visitor, so a reply goes straight to them.",
      "The visitor's page is shown as plain text, never a link.",
    ],
  },
  contactFormReceipt: {
    component: "EmailContactFormReceipt",
    summary: "The note to a site visitor saying their message arrived.",
    supplies: "none",
    notes: [
      "It repeats nothing the visitor typed. A form that mails the sender a copy of their own message lets anyone send spam from your domain.",
    ],
  },
  opsAlert: {
    component: "EmailOpsAlert",
    summary: "An internal alert that something failed.",
    supplies: "`service`, `summary`, `details?`, `url?`, `at?`, `environment?`",
    notes: [
      "For the operator, not for customers.",
      "Detail values are fixed-width, select whole on tap, and escaped.",
    ],
  },
  letter: {
    component: "EmailLetter",
    summary: "A personal note, signed by a person.",
    supplies: "`subject`, `body`, `signature`, `greetingName?`, `action?`, `preheader?`, `footerNote?`, `kind?`, `unsubscribe?`",
    notes: [
      "Letter mode: no card, a text link in place of a button, and a left-aligned footer.",
      "For a founder's note or a reply-to-me check-in, not for receipts or codes.",
    ],
  },
};
