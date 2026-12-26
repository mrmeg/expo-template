import { button, code, finePrint, heading, paragraph, quote, type Block } from "../blocks";
import type { EmailBrand } from "../brand";
import { renderEmail, type RenderedEmail } from "../render";
import { baseValues, copyReader, optionalText, outsideLine, requireText, type TemplateOptions } from "./shared";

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
  subject: "{inviter} invited you to {group} on {product}",
  heading: "Join {group}",
  body: "{inviter} invited you to join {group} on {product}.",
  button: "Accept invite",
  codeLead: "Or enter this join code in {product}:",
  codeLeadOnly: "To join, enter this code in {product}:",
  ignore: "If you'd rather not join, ignore this email. You won't be added to the {kind}.",
  kindHousehold: "household",
  kindTeam: "team",
  kindWorkspace: "workspace",
  preheader: "{inviter} invited you to join {group} on {product}.",
  footerNote: "You're getting this because {inviter} invited this address to {product}.",
};

export type InviteCopy = typeof inviteCopy;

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
  const inviter = outsideLine(requireText("invite", data?.inviterName, "inviterName"));
  const group = outsideLine(requireText("invite", data.groupName, "groupName"));
  const url = optionalText("invite", data.url, "url");
  const joinCode = optionalText("invite", data.joinCode, "joinCode");
  if (!url && !joinCode) throw new Error("invite: data needs url, joinCode, or both");
  const kind = data.groupKind ?? "team";
  if (!Object.hasOwn(KIND_KEYS, kind)) throw new Error(`invite: data.groupKind must be one of ${Object.keys(KIND_KEYS).join(", ")}`);
  const note = optionalText("invite", data.note, "note");

  const kindWord = copyReader("invite", inviteCopy, options.copy, {})(KIND_KEYS[kind]);
  const t = copyReader("invite", inviteCopy, options.copy, { ...baseValues(brand), inviter, group, kind: kindWord });

  const blocks: Block[] = [heading(t("heading")), paragraph(t("body"))];
  if (note) blocks.push(quote(note, inviter));
  if (url) blocks.push(button(t("button"), url));
  if (joinCode) blocks.push(paragraph(url ? t("codeLead") : t("codeLeadOnly")), code(joinCode));
  blocks.push(finePrint(t("ignore")));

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
