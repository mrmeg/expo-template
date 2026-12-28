import { button, code, finePrint, heading, link, paragraph, quote, type Block } from "../blocks";
import type { EmailBrand } from "../brand";
import type { RenderedEmail } from "../render";
import { copyCodeUrl } from "../copy";
import { renderTemplate } from "../renderTemplate";
import { unlinked } from "../text";
import { baseValues, copyReader, MAX_NAME_LENGTH, optionalText, outsideLine, requireText, type TemplateOptions } from "./shared";

export type InviteGroupKind = "household" | "team" | "workspace";

export interface InviteData {
  /** Who sent the invite. */
  inviterName: string;
  /** The household, team or workspace they were invited to. */
  groupName: string;
  /** Default `team`. */
  groupKind?: InviteGroupKind;
  /** The accept link. Give this, `joinCode`, or both. */
  url?: string;
  /** A code to type into the app instead of following a link. */
  joinCode?: string;
  /** A note from the inviter, shown as their words. */
  note?: string;
}

export const inviteCopy = {
  subject: "Invitation to {product} from {inviter}",
  heading: "Join {group}",
  body: "{inviter} invited you to join {group} on {product}.",
  button: "Accept invite",
  codeLead: "Or enter this join code in {product}:",
  codeLeadOnly: "To join, enter this code in {product}:",
  ignore: "If you'd rather not join, ignore this email. You won't be added to the {kind}.",
  copyCode: "Copy code",
  someone: "Someone",
  unnamedGroup: "a {kind}",
  kindHousehold: "household",
  kindTeam: "team",
  kindWorkspace: "workspace",
  preheader: "{inviter} invited you to join {group} on {product}.",
  footerNote: "You're getting this because {inviter} invited this address to {product}.",
};

export type InviteCopy = typeof inviteCopy;

const JOIN_CODE = /^(?!(?:\P{Nd}*\p{Nd}){9})[\p{L}\p{N}_-]{1,32}$/u;
const MAX_GROUP_LENGTH = 60;
const MAX_NOTE_LENGTH = 500;

const KIND_KEYS: Record<InviteGroupKind, "kindHousehold" | "kindTeam" | "kindWorkspace"> = {
  household: "kindHousehold",
  team: "kindTeam",
  workspace: "kindWorkspace",
};

export const inviteSample: InviteData = {
  inviterName: "Sam Rivera",
  groupName: "The Rivera household",
  groupKind: "household",
  url: "https://acme.example.com/join/rivera-household",
  note: "We're keeping groceries and chores in here now. Join us when you have a minute.",
};

/** Someone invited you to a household, team or workspace, by link, join code, or both. */
export function invite(brand: EmailBrand, data: InviteData, options: TemplateOptions<InviteCopy> = {}): RenderedEmail {
  // A user picks these words and the address they go to, and the brand signs them.
  const inviterName = outsideLine(unlinked(requireText("invite", data?.inviterName, "inviterName"), MAX_NAME_LENGTH));
  const groupName = outsideLine(unlinked(requireText("invite", data.groupName, "groupName"), MAX_GROUP_LENGTH));
  const url = optionalText("invite", data.url, "url");
  const joinCode = optionalText("invite", data.joinCode, "joinCode");
  // In the biggest type in the email: a code, never words to follow or a link.
  if (joinCode !== undefined && !JOIN_CODE.test(joinCode)) {
    throw new Error("invite: data.joinCode must be up to 32 letters, digits, hyphens or underscores, with at most 8 digits and no spaces");
  }
  if (!url && !joinCode) throw new Error("invite: data needs url, joinCode, or both");
  const kind = data.groupKind ?? "team";
  if (!Object.hasOwn(KIND_KEYS, kind)) throw new Error(`invite: data.groupKind must be one of ${Object.keys(KIND_KEYS).join(", ")}`);
  const typedNote = optionalText("invite", data.note, "note");
  const note = typedNote === undefined ? "" : unlinked(typedNote, MAX_NOTE_LENGTH);

  const kindWord = copyReader("invite", inviteCopy, options.copy, baseValues(brand))(KIND_KEYS[kind]);
  const fallback = copyReader("invite", inviteCopy, options.copy, { ...baseValues(brand), kind: kindWord });
  const inviter = inviterName || fallback("someone");
  const group = groupName || fallback("unnamedGroup");
  const t = copyReader("invite", inviteCopy, options.copy, { ...baseValues(brand), inviter, group, kind: kindWord });

  const blocks: Block[] = [heading(t("heading")), paragraph(t("body"))];
  if (note) blocks.push(quote(note, inviter));
  if (url) blocks.push(button(t("button"), url));
  if (joinCode) {
    blocks.push(paragraph(url ? t("codeLead") : t("codeLeadOnly")), code(joinCode));
    const copyUrl = copyCodeUrl(brand, joinCode);
    if (copyUrl) blocks.push(paragraph(link(t("copyCode"), copyUrl)));
  }
  blocks.push(finePrint(t("ignore")));

  return renderTemplate(brand, options, {
    // Its links carry tokens or codes.
    noTracking: true,
    subject: t("subject"),
    preheader: t("preheader"),
    footerNote: t("footerNote"),
    blocks,
  });
}
