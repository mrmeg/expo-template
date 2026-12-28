/**
 * `@mrmeg/email`: branded, client-safe email from one brand object.
 *
 * Pure functions over strings. No Node built-ins, no DOM, no React: the same
 * import runs in Node, Bun, Convex, Cloudflare Workers and Lambda. The package
 * sends nothing; `toSesV2Input` shapes the input for whichever client does.
 */
export {
  CALLOUT_TONES,
  DEFAULT_EMAIL_COLORS,
  DEFAULT_EMAIL_FONT_SIZES,
  DEFAULT_EMAIL_SPACING,
  MIN_CONTRAST,
  contrastRatio,
  defineEmailBrand,
  readableInk,
  relativeLuminance,
  type CalloutColors,
  type CalloutTone,
  type EmailBrand,
  type EmailBrandInput,
  type EmailCodeLook,
  type EmailColors,
  type EmailFontInput,
  type EmailFontSizes,
  type EmailLayout,
  type EmailLogoInput,
  type EmailRadius,
  type EmailSpacing,
  type EmailTones,
  type EmailScheme,
} from "./brand";
export {
  bold,
  button,
  callout,
  code,
  details,
  divider,
  finePrint,
  heading,
  image,
  link,
  list,
  paragraph,
  quote,
  ruled,
  signature,
  trustedHtml,
  type Block,
  type BoldInline,
  type ButtonBlock,
  type CalloutBlock,
  type CodeBlock,
  type DetailRow,
  type DetailsBlock,
  type DividerBlock,
  type FinePrintBlock,
  type HeadingBlock,
  type ImageBlock,
  type Inline,
  type LinkInline,
  type ListBlock,
  type ParagraphBlock,
  type QuoteBlock,
  type RuledBlock,
  type RuledCell,
  type SignatureBlock,
  type TrustedHtmlBlock,
} from "./blocks";
export {
  MAX_HTML_BYTES,
  MAX_SUBJECT_LENGTH,
  footerCopy,
  renderEmail,
  type EmailKind,
  type EmailMode,
  type EmailSender,
  type EmailUnsubscribe,
  type FooterCopy,
  type RenderEmailInput,
  type RenderedEmail,
} from "./render";
export * from "./templates/index";
export {
  COGNITO_CODE_PLACEHOLDER,
  COGNITO_MAX_BODY_LENGTH,
  COGNITO_MAX_SUBJECT_LENGTH,
  COGNITO_USERNAME_PLACEHOLDER,
  assertCognitoTemplates,
  cognitoInviteCopy,
  cognitoMessage,
  cognitoTemplates,
  type CognitoInviteCopy,
  type CognitoMessageOptions,
  type CognitoTemplate,
  type CognitoTemplates,
  type CognitoTemplatesOptions,
} from "./cognito";
export { KIT_COLOR_TOKENS, emailThemeFromKit, type KitTokens } from "./kitTheme";
export { codeDetectionWarnings } from "./codeDetection";
export { unlinked as unlinkUserText } from "./text";
export { copyCodeUrl } from "./copy";
export { toSesV2Input, type SesV2SendEmailInput, type ToSesV2Options } from "./ses";
export { sampleBrand } from "./sample";
