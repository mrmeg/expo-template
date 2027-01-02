#!/usr/bin/env bun
/**
 * Render this app's Cognito emails and store them on a user pool.
 *
 * Usage:
 *   bun run auth:emails [--dry-run] [--pool <userPoolId>] [--app-name "<name>"]
 *                       [--app-url <https origin>] [--region <region>] [--templates-dir <dir>]
 *                       [--allow-old-cli]
 *
 * By default the two templates (every code email, and the admin invite) come from
 * `cognitoTemplates()` in `@mrmeg/email`, rendered with the starter's brand
 * (`server/email/brand.ts`, read from `.env`); `--app-name` replaces the brand's
 * name and `--app-url` its origin (EXPO_PUBLIC_APP_URL), so the stored links can
 * go to the public address while `.env` keeps localhost for development. With no
 * public origin (unset, the https://example.com fallback, or a localhost address)
 * the script refuses, dry run included: Cognito would send those links to every
 * user. `--templates-dir` reads hand-written `verification-code.html`,
 * `verification-code.subject.txt`, `invite.html` and `invite.subject.txt`
 * instead, with `{{APP_NAME}}` replaced (`mrmeg-email cognito --out <dir>` writes
 * a starting set) and the same refusal of localhost and placeholder links. The pool defaults to `EXPO_PUBLIC_USER_POOL_ID`; the region is
 * derived from the pool id (`us-east-1_…`) unless given.
 *
 * Cognito keeps the emails in two places, so there are two writes:
 *
 * 1. `update-user-pool`: the verification and reset codes, and the invite.
 * 2. `set-user-pool-mfa-config`: the sign-in code, on a pool that signs people in by
 *    email code. Cognito files it under MFA and refuses it while MFA is `OFF` or
 *    `verified_email` is the only way to recover an account, so this sends `OPTIONAL`
 *    (nobody is asked for a second step who has not set one up) and adds a second recovery route. A pool
 *    that is `ON` stays `ON`. It also needs the Essentials or Plus tier and the pool's
 *    own SES sender: without them the sign-in code keeps Cognito's email, and the
 *    script says so.
 *
 * Both calls reset what they are not given, so the script reads the pool first and
 * sends every other setting back unchanged. Everything is read and built before the
 * first write. The old settings are kept in a temporary folder until both writes have
 * been read back; if one fails, the script says what was changed, how to finish and
 * how to go back. An `aws` too old to know a setting leaves it out of what it reads,
 * and Cognito would then reset it, so the script refuses such a one unless told
 * `--allow-old-cli`. AWS credentials come from the ambient CLI configuration (profile or
 * env vars).
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";

import { ensureSourceCondition } from "./lib/sourceCondition";

export interface RenderedTemplate {
  subject: string;
  html: string;
}

export interface RenderedEmailTemplates {
  verification: RenderedTemplate;
  invite: RenderedTemplate;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function substitute(template: string, appName: string): string {
  return template.replace(/\{\{APP_NAME\}\}/g, escapeHtml(appName));
}

function readTemplate(dir: string, base: string): RenderedTemplate {
  const html = fs.readFileSync(path.join(dir, `${base}.html`), "utf8");
  const subject = fs.readFileSync(path.join(dir, `${base}.subject.txt`), "utf8").trim();
  return { subject, html };
}

/** Every address in `html` that no reader can open, or that stands in for one. */
function unopenableUrls(html: string): string[] {
  const urls = html.match(/https?:\/\/[^\s"'<>)]+/gi) ?? [];
  return [...new Set(urls)].filter((url) => isLocalHost(url) || /^(?:.+\.)?example\.com$/.test(hostOf(url)));
}

/**
 * The rules hand-written templates can break and rendered ones cannot: Cognito's
 * (`assertCognitoTemplates`: each placeholder once, the character pattern, the
 * lengths), no `{{APP_NAME}}` left, and no link to localhost or `example.com`,
 * which the starting set from `mrmeg-email cognito` holds.
 */
export function validateHandWritten(rendered: RenderedEmailTemplates): void {
  const { assertCognitoTemplates } = require("@mrmeg/email") as typeof import("@mrmeg/email");
  assertCognitoTemplates(rendered);
  const problems: string[] = [];
  for (const name of ["verification", "invite"] as const) {
    const { subject, html } = rendered[name];
    if (`${subject}${html}`.includes("{{APP_NAME}}")) problems.push(`${name}: unreplaced {{APP_NAME}} placeholder`);
    for (const url of unopenableUrls(html)) problems.push(`${name}: ${url} is a local or placeholder address; write the public https origin`);
  }
  if (problems.length > 0) throw new Error(problems.join("\n"));
}

/** Hand-written templates from `dir`, with `{{APP_NAME}}` replaced (HTML-escaped). */
export function renderTemplatesDir(appName: string, templatesDir: string): RenderedEmailTemplates {
  const name = appName.trim();
  if (!name) throw new Error("App name is empty; pass --app-name or set EXPO_PUBLIC_APP_NAME in .env");
  const verification = readTemplate(templatesDir, "verification-code");
  const invite = readTemplate(templatesDir, "invite");
  const rendered: RenderedEmailTemplates = {
    verification: { subject: substitute(verification.subject, name), html: substitute(verification.html, name) },
    invite: { subject: substitute(invite.subject, name), html: substitute(invite.html, name) },
  };
  validateHandWritten(rendered);
  return rendered;
}

/**
 * The origin `server/email/brand.ts` uses while EXPO_PUBLIC_APP_URL is unset
 * (`FALLBACK_EMAIL_URL`). Copied, not imported: that module loads `@mrmeg/email`,
 * which a script here can do only once `ensureSourceCondition` has run.
 */
export const FALLBACK_APP_URL = "https://example.com";

function hostOf(url: string): string {
  return /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#]*@)?(\[[^\]]*\]|[^:/?#]*)/i.exec(url)?.[1]?.toLowerCase() ?? "";
}

/** True for an address only this machine can open. */
export function isLocalHost(url: string): boolean {
  const host = hostOf(url);
  return host === "localhost" || host.endsWith(".localhost") || host === "[::1]" || /^127(\.\d{1,3}){3}$/.test(host);
}

/**
 * The public origin the templates' links and logo use: `--app-url`, else
 * EXPO_PUBLIC_APP_URL, without a trailing slash. Throws, naming both, when there
 * is none: unset, the https://example.com fallback, or a localhost address.
 */
export function resolveEmailAppUrl(appUrl: string | undefined, env: Record<string, string | undefined>): string {
  const source = appUrl !== undefined ? "--app-url" : "EXPO_PUBLIC_APP_URL";
  const url = (appUrl ?? env.EXPO_PUBLIC_APP_URL ?? "").trim().replace(/\/+$/, "");
  let problem: string | undefined;
  if (url === "") problem = appUrl === undefined && env.EXPO_PUBLIC_APP_URL === undefined ? "EXPO_PUBLIC_APP_URL is unset" : `${source} is empty`;
  else if (url.toLowerCase() === FALLBACK_APP_URL) problem = `${source} is ${FALLBACK_APP_URL}, the placeholder for an unset origin`;
  else if (isLocalHost(url)) problem = `${source} is ${url}, a local address no reader can open`;
  if (problem === undefined) return url;
  throw new Error(
    `No public origin for the email links and logo: ${problem}. Pass --app-url https://<your public origin> ` +
      "(it wins over EXPO_PUBLIC_APP_URL, so .env can keep localhost) or set EXPO_PUBLIC_APP_URL to the public https origin. " +
      "Nothing was stored.",
  );
}

/**
 * The package's templates for the starter's brand, read from `env`; `appName`
 * replaces the brand's name and `appUrl` its origin (`main` passes the one
 * `resolveEmailAppUrl` returns).
 */
export function renderBrandTemplates(
  options: { appName?: string; appUrl?: string; env?: Record<string, string | undefined> } = {},
): RenderedEmailTemplates & { brandName: string; brandUrl: string } {
  if (options.appName !== undefined && options.appName.trim() === "") {
    throw new Error("App name is empty; pass --app-name or set EXPO_PUBLIC_APP_NAME in .env");
  }
  // Loaded on use, not at the top: in this repo `@mrmeg/email` resolves to `src`
  // only under the `@mrmeg/source` condition, which `main` turns on first.
  const { cognitoTemplates, defineEmailBrand } = require("@mrmeg/email") as typeof import("@mrmeg/email");
  const { emailBrandInput } = require("../server/email/brand") as typeof import("../server/email/brand");
  const env = options.appUrl === undefined ? (options.env ?? process.env) : { ...(options.env ?? process.env), EXPO_PUBLIC_APP_URL: options.appUrl };
  const input = emailBrandInput(env);
  const brand = defineEmailBrand(options.appName === undefined ? input : { ...input, name: options.appName.trim() });
  const templates = cognitoTemplates(brand);
  return { ...templates, brandName: brand.name, brandUrl: brand.url };
}

/**
 * Fields `update-user-pool` accepts. Anything present on the described pool and listed
 * here is sent back verbatim so the update does not reset it.
 */
export const UPDATABLE_POOL_FIELDS = [
  "AcrConfiguration",
  "IssuerConfiguration",
  "KeyConfiguration",
  "Policies",
  "DeletionProtection",
  "LambdaConfig",
  "AutoVerifiedAttributes",
  "SmsVerificationMessage",
  "VerificationMessageTemplate",
  "SmsAuthenticationMessage",
  "UserAttributeUpdateSettings",
  "MfaConfiguration",
  "DeviceConfiguration",
  "EmailConfiguration",
  "SmsConfiguration",
  "UserPoolTags",
  "AdminCreateUserConfig",
  "UserPoolAddOns",
  "AccountRecoverySetting",
  "UserPoolTier",
] as const;

type Json = Record<string, unknown>;

function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value as Json).length === 0;
  return false;
}

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Pure: describe-user-pool output → the update-user-pool input that changes nothing. */
export function buildUserPoolRestore(pool: Json): Json {
  const update: Json = { UserPoolId: pool.Id };
  if (pool.Name) update.PoolName = pool.Name;
  for (const key of UPDATABLE_POOL_FIELDS) {
    // The Lite tier reports the default names but cannot set them.
    if (key === "AcrConfiguration" && pool.UserPoolTier === "LITE") continue;
    if (!isEmpty(pool[key])) update[key] = copy(pool[key]);
  }
  const adminCreate = update.AdminCreateUserConfig as Json | undefined;
  if (adminCreate?.UnusedAccountValidityDays !== undefined) {
    // Deprecated twin of Policies.PasswordPolicy.TemporaryPasswordValidityDays; the API
    // rejects requests that carry both, so its value moves there if nothing is there.
    const policies = (update.Policies ?? {}) as Json;
    policies.PasswordPolicy = {
      TemporaryPasswordValidityDays: adminCreate.UnusedAccountValidityDays,
      ...((policies.PasswordPolicy as Json | undefined) ?? {}),
    };
    update.Policies = policies;
    delete adminCreate.UnusedAccountValidityDays;
  }
  return update;
}

/** Pure: describe-user-pool output → update-user-pool input with the templates applied. */
export function buildUserPoolUpdate(pool: Json, rendered: RenderedEmailTemplates): Json {
  const update = buildUserPoolRestore(pool);

  const verification = { ...((update.VerificationMessageTemplate as Json | undefined) ?? {}) };
  verification.DefaultEmailOption = verification.DefaultEmailOption ?? "CONFIRM_WITH_CODE";
  verification.EmailSubject = rendered.verification.subject;
  verification.EmailMessage = rendered.verification.html;
  update.VerificationMessageTemplate = verification;

  const adminCreate = { ...((update.AdminCreateUserConfig as Json | undefined) ?? {}) };
  adminCreate.AllowAdminCreateUserOnly = adminCreate.AllowAdminCreateUserOnly ?? false;
  adminCreate.InviteMessageTemplate = {
    ...((adminCreate.InviteMessageTemplate as Json | undefined) ?? {}),
    EmailSubject: rendered.invite.subject,
    EmailMessage: rendered.invite.html,
  };
  update.AdminCreateUserConfig = adminCreate;

  return update;
}

const MFA_FIELDS = ["SmsMfaConfiguration", "SoftwareTokenMfaConfiguration", "EmailMfaConfiguration", "WebAuthnConfiguration"] as const;

/** Pure: get-user-pool-mfa-config output → the set-user-pool-mfa-config input that puts it back. */
export function buildMfaRestore(poolId: unknown, mfa: Json): Json {
  const mode = mfa.MfaConfiguration ?? "OFF";
  const restore: Json = { UserPoolId: poolId, MfaConfiguration: mode };
  for (const key of MFA_FIELDS) {
    // "can't turn off MFA and configure an MFA together": with OFF, passkeys only.
    if (mode === "OFF" && key !== "WebAuthnConfiguration") continue;
    if (!isEmpty(mfa[key])) restore[key] = copy(mfa[key]);
  }
  return restore;
}

export interface EmailPlan {
  /** Input of `update-user-pool`. */
  pool: Json;
  /** Input of `set-user-pool-mfa-config`; null when the sign-in code email stays as it is. */
  mfa: Json | null;
  /** The settings besides the emails that change, or why the sign-in code email does not. */
  notes: string[];
}

/** Pure: both writes, decided before either is sent. */
export function planEmailUpdate(pool: Json, mfa: Json, rendered: RenderedEmailTemplates): EmailPlan {
  const plan: EmailPlan = { pool: buildUserPoolUpdate(pool, rendered), mfa: null, notes: [] };

  const signInPolicy = (pool.Policies as Json | undefined)?.SignInPolicy as Json | undefined;
  const factors = signInPolicy?.AllowedFirstAuthFactors;
  const signsInByEmail = Array.isArray(factors) && factors.includes("EMAIL_OTP");
  if (!signsInByEmail && isEmpty(mfa.EmailMfaConfiguration)) {
    plan.notes.push("Sign-in code email: not used, this pool does not sign people in by email code.");
    return plan;
  }
  const missing: string[] = [];
  if (pool.UserPoolTier === "LITE") missing.push("the Essentials or Plus tier (this pool is on Lite)");
  if ((pool.EmailConfiguration as Json | undefined)?.EmailSendingAccount !== "DEVELOPER") {
    missing.push("the pool's own SES sender (EmailConfiguration.EmailSendingAccount: DEVELOPER)");
  }
  if (missing.length > 0) {
    plan.notes.push(`Sign-in code email: stays Cognito's own. Storing ours needs ${missing.join(" and ")}. Set that up, then run this again.`);
    return plan;
  }

  plan.mfa = { ...buildMfaRestore(pool.Id, { ...mfa, MfaConfiguration: mfa.MfaConfiguration === "ON" ? "ON" : "OPTIONAL" }) };
  plan.mfa.EmailMfaConfiguration = { Subject: rendered.verification.subject, Message: rendered.verification.html };
  if (plan.mfa.MfaConfiguration !== mfa.MfaConfiguration) {
    plan.notes.push("MFA: OFF -> OPTIONAL, which Cognito needs for the sign-in code email. Only people who set up a second step earlier can be asked for one.");
  }
  if (isEmpty(mfa.EmailMfaConfiguration)) {
    plan.notes.push("Second step: a code by email is now one of the methods people can use for it.");
  }

  const recovery = (pool.AccountRecoverySetting as Json | undefined)?.RecoveryMechanisms;
  if (Array.isArray(recovery) && recovery.length > 0 && recovery.every((route: Json) => route.Name === "verified_email")) {
    plan.pool.AccountRecoverySetting = {
      RecoveryMechanisms: [...copy(recovery), { Priority: recovery.length + 1, Name: "verified_phone_number" }],
    };
    plan.notes.push("Account recovery: verified_phone_number added as the second route, which Cognito needs for the sign-in code email. Reset codes still go by email first.");
  }
  return plan;
}

/** Whether the pool holds the verification and invite emails. */
export function poolHoldsTemplates(pool: Json, rendered: RenderedEmailTemplates): boolean {
  const verification = pool.VerificationMessageTemplate as Json | undefined;
  const invite = (pool.AdminCreateUserConfig as Json | undefined)?.InviteMessageTemplate as Json | undefined;
  return (
    verification?.EmailSubject === rendered.verification.subject &&
    verification?.EmailMessage === rendered.verification.html &&
    invite?.EmailSubject === rendered.invite.subject &&
    invite?.EmailMessage === rendered.invite.html
  );
}

/** Whether the pool holds the sign-in code email. */
export function mfaHoldsTemplate(mfa: Json, rendered: RenderedEmailTemplates): boolean {
  const email = mfa.EmailMfaConfiguration as Json | undefined;
  return email?.Subject === rendered.verification.subject && email?.Message === rendered.verification.html;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

export interface CliOptions {
  pool?: string;
  appName?: string;
  appUrl?: string;
  region?: string;
  templatesDir?: string;
  allowOldCli?: boolean;
  dryRun: boolean;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (value === undefined) throw new Error(`Missing value for ${arg}`);
      i += 1;
      return value;
    };
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--pool") options.pool = next();
    else if (arg === "--app-name") options.appName = next();
    else if (arg === "--app-url") options.appUrl = next();
    else if (arg === "--region") options.region = next();
    else if (arg === "--templates-dir") options.templatesDir = next();
    else if (arg === "--allow-old-cli") options.allowOldCli = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: bun run auth:emails [--dry-run] [--pool <id>] [--app-name \"<name>\"] [--app-url <https origin>] [--region <region>] [--templates-dir <dir>] [--allow-old-cli]",
      );
      process.exit(0);
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

/** Minimal .env reader: KEY=value / KEY="value" lines, no interpolation. */
export function readEnvFile(file: string): Record<string, string> {
  if (!fs.existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

export function regionFromPoolId(poolId: string): string | undefined {
  const match = /^([a-z]{2}-[a-z]+-\d)_/.exec(poolId);
  return match?.[1];
}

/** What `aws` said, without the command line Node puts in front of it. */
function awsMessage(error: unknown): string {
  const stderr = (error as { stderr?: unknown } | null)?.stderr;
  const said = typeof stderr === "string" ? stderr.trim() : "";
  return said || (error instanceof Error ? error.message : String(error));
}

function awsReader(region: string, poolId: string) {
  const read = (operation: string): Json =>
    JSON.parse(
      execFileSync("aws", ["cognito-idp", operation, "--region", region, "--user-pool-id", poolId, "--output", "json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
    ) as Json;
  return {
    pool: () => read("describe-user-pool").UserPool as Json,
    mfa: () => read("get-user-pool-mfa-config"),
  };
}

/**
 * Settings Cognito has that this `aws` does not know. It drops them from what it
 * reads, so a write would reset them unseen. Asks the CLI itself; no AWS call.
 */
function unknownToCli(region: string): string[] {
  const skeleton = (operation: string): Json =>
    JSON.parse(
      execFileSync("aws", ["cognito-idp", operation, "--region", region, "--generate-cli-skeleton", "input"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
    ) as Json;
  const pool = skeleton("update-user-pool");
  const mfa = skeleton("set-user-pool-mfa-config");
  const missing: string[] = [...UPDATABLE_POOL_FIELDS.filter((key) => !(key in pool)), ...MFA_FIELDS.filter((key) => !(key in mfa))];
  if (!("EumsSms" in ((pool.SmsConfiguration as Json | undefined) ?? {}))) missing.push("SmsConfiguration.EumsSms");
  return missing;
}

/**
 * Answers that mean the service looked at the call and turned it down. Others, such as
 * InternalErrorException, or a refusal of the CLI's own retry, can follow a write that
 * went through.
 */
const TURNED_DOWN =
  /An error occurred \((Invalid\w*|NotAuthorized\w*|AccessDenied\w*|ResourceNotFound\w*|Validation\w*|ExpiredToken\w*|UnrecognizedClient\w*|\w*Tier\w*|UserPoolTagging\w*)\)/;

/** Words of a command as a shell reads them back. */
function shellWords(words: string[]): string {
  return words.map((word) => (/^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replace(/'/g, "'\\''")}'`)).join(" ");
}

interface Write {
  operation: "update-user-pool" | "set-user-pool-mfa-config";
  /** What a person gets from it. */
  emails: string;
  input: Json;
  restore: Json;
  /** The pool's settings now, in the shape of `restore`. */
  current: () => Json;
  /** Whether those hold the emails. */
  holds: (current: Json) => boolean;
}

/**
 * Sends the writes in order and reads each one back. A failure throws one message
 * with the whole state: which writes the pool holds now (read from the pool, since a
 * call that timed out may still have gone through), how to finish and how to go back.
 */
function applyWrites(writes: Write[], region: string, rerun: string): void {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "cognito-email-"));
  const save = (name: string, input: Json) => {
    const file = path.join(folder, name);
    fs.writeFileSync(file, JSON.stringify(input, null, 2), { mode: 0o600 });
    return file;
  };
  const command = (operation: string, file: string) => ["cognito-idp", operation, "--region", region, "--cli-input-json", `file://${file}`];
  // Written before the first call: this is the only copy of the old settings.
  const files = writes.map((write) => ({
    input: save(`${write.operation}.json`, write.input),
    restore: save(`restore-${write.operation}.json`, write.restore),
  }));
  // Said now, so that it is known even if this is stopped halfway.
  console.log(`The settings from before this run are in ${folder} until it is done.`);
  let keepFolder = false;

  for (const [at, write] of writes.entries()) {
    let failure: string | undefined;
    let turnedDown = false;
    try {
      execFileSync("aws", command(write.operation, files[at].input), { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    } catch (error) {
      failure = awsMessage(error);
      turnedDown = TURNED_DOWN.test(failure);
    }
    let now: Json | undefined;
    try {
      now = write.current();
    } catch (error) {
      failure ??= `the pool could not be read back: ${awsMessage(error)}`;
    }
    if (failure === undefined && now && write.holds(now)) {
      const read = now;
      const differs = Object.keys({ ...write.input, ...read }).filter((key) => !isDeepStrictEqual(write.input[key], read[key]));
      if (differs.length > 0) {
        keepFolder = true;
        console.warn(
          `Check these settings, which read back differently from what was sent: ${differs.join(", ")}. What they were before is in ${files[at].restore}.`,
        );
      }
      continue;
    }
    failure ??= "the pool does not hold what was sent";
    // Not changed only if the service turned it down and the pool reads as it did before.
    const refused = turnedDown && now !== undefined && isDeepStrictEqual(now, write.restore);
    const touched = writes.slice(0, refused ? at : at + 1);
    const lines = [`${write.operation} (${write.emails}) did not go through: ${failure}`, ""];
    if (touched.length === 0) {
      fs.rmSync(folder, { recursive: true, force: true });
      lines.push("Nothing on the pool was changed. Fix what it names, then run this again:", `  ${rerun}`);
      throw new Error(lines.join("\n"));
    }
    lines.push("The pool now:");
    for (const [index, each] of writes.entries()) {
      const state = index < at ? "changed" : index > at ? "not changed" : refused ? "not changed" : "not known, check it";
      lines.push(`  ${each.operation} (${each.emails}): ${state}`);
    }
    lines.push(
      "",
      "To finish: fix what it names, then run this again. It is safe to repeat:",
      `  ${rerun}`,
      "",
      "To go back to the settings from before this run, in this order:",
      // Backwards: Cognito refuses the old recovery routes while the sign-in code email is stored.
      ...touched.map((each) => `  aws ${shellWords(command(each.operation, files[writes.indexOf(each)].restore))}`).reverse(),
      "",
      `The old settings are only in ${folder}. Run this again only after you have decided: it then reads the pool as it is now.`,
    );
    throw new Error(lines.join("\n"));
  }
  if (!keepFolder) fs.rmSync(folder, { recursive: true, force: true });
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  // Both paths use @mrmeg/email, read from src in this repo.
  ensureSourceCondition();

  const repoRoot = path.resolve(__dirname, "..");
  // `.env` under whatever the shell already set, as Bun loads it from the repo root.
  const env: Record<string, string | undefined> = { ...readEnvFile(path.join(repoRoot, ".env")), ...process.env };

  const poolId = options.pool ?? env.EXPO_PUBLIC_USER_POOL_ID ?? "";
  const region = options.region ?? env.AWS_REGION ?? env.AWS_DEFAULT_REGION ?? regionFromPoolId(poolId);

  let rendered: RenderedEmailTemplates;
  if (options.templatesDir !== undefined) {
    const appName = options.appName ?? env.EXPO_PUBLIC_APP_NAME ?? "";
    rendered = renderTemplatesDir(appName, options.templatesDir);
    console.log(`Templates render for "${appName.trim()}" from ${options.templatesDir}:`);
  } else {
    // Before anything renders, dry run included: no public origin, no templates.
    const appUrl = resolveEmailAppUrl(options.appUrl, env);
    const branded = renderBrandTemplates({ appName: options.appName, appUrl, env });
    rendered = branded;
    console.log(`Templates render for "${branded.brandName}" from @mrmeg/email (brand: server/email/brand.ts, ${branded.brandUrl}):`);
  }
  console.log(`  verification subject: ${rendered.verification.subject} (${rendered.verification.html.length} chars)`);
  console.log(`  invite subject:       ${rendered.invite.subject} (${rendered.invite.html.length} chars)`);

  if (options.dryRun) {
    console.log(poolId ? `Dry run: would update pool ${poolId}${region ? ` in ${region}` : ""}.` : "Dry run: no pool configured.");
    return;
  }
  if (!poolId) throw new Error("No pool: pass --pool or set EXPO_PUBLIC_USER_POOL_ID in .env");
  if (!region) throw new Error("No region: pass --region (could not derive it from the pool id)");

  if (!options.allowOldCli) {
    let missing: string[];
    try {
      missing = unknownToCli(region);
    } catch (error) {
      throw new Error(`Could not ask \`aws\` which settings it knows: ${awsMessage(error)}\nNothing on the pool was changed.`, { cause: error });
    }
    if (missing.length > 0) {
      throw new Error(
        `This \`aws\` is too old to see ${missing.join(", ")}. If the pool has set any of these, storing the emails would reset them.\n` +
          "Nothing on the pool was changed. Update the AWS CLI and run this again, or add --allow-old-cli if the pool uses none of them.",
      );
    }
  }

  // Both reads and both payloads come before the first write.
  const read = awsReader(region, poolId);
  let pool: Json;
  let mfa: Json;
  try {
    pool = read.pool();
    mfa = read.mfa();
  } catch (error) {
    throw new Error(`Could not read pool ${poolId}: ${awsMessage(error)}\nNothing on the pool was changed.`, { cause: error });
  }
  const before = (pool.VerificationMessageTemplate as Json | undefined)?.EmailSubject ?? "(Cognito default)";
  const plan = planEmailUpdate(pool, mfa, rendered);
  for (const note of plan.notes) console.log(note);

  const writes: Write[] = [
    {
      operation: "update-user-pool",
      emails: "verification, reset and invite emails",
      input: plan.pool,
      restore: buildUserPoolRestore(pool),
      current: () => buildUserPoolRestore(read.pool()),
      holds: (current) => poolHoldsTemplates(current, rendered),
    },
  ];
  if (plan.mfa) {
    writes.push({
      operation: "set-user-pool-mfa-config",
      emails: "sign-in code email",
      input: plan.mfa,
      restore: buildMfaRestore(pool.Id, mfa),
      current: () => buildMfaRestore(pool.Id, read.mfa()),
      holds: (current) => mfaHoldsTemplate(current, rendered),
    });
  }
  applyWrites(writes, region, shellWords(["bun", "run", "auth:emails", ...process.argv.slice(2)]));

  console.log(`Updated ${String(pool.Name)} (${poolId}): subject "${String(before)}" -> "${rendered.verification.subject}"; invite subject "${rendered.invite.subject}".`);
  if (plan.mfa) console.log(`Sign-in code email stored: subject "${rendered.verification.subject}".`);
  const from = (pool.EmailConfiguration as Json | undefined)?.From;
  if (from) console.log(`The sender stays ${String(from)}: it is the pool's own setting (EmailConfiguration.From), not --app-name.`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
