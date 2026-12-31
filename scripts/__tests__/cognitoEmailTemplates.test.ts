/**
 * @jest-environment node
 *
 * Guards the Cognito emails `bun run auth:emails` stores on a user pool against
 * the rules Cognito enforces at update time, so a change to `@mrmeg/email` or the
 * starter's brand (`server/email/brand.ts`) fails here rather than in a rejected
 * update-user-pool call. The hand-written path (`--templates-dir`) is checked
 * against a set written to a temporary folder.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  COGNITO_CODE_PLACEHOLDER as CODE_PLACEHOLDER,
  COGNITO_MAX_BODY_LENGTH as MAX_BODY_LENGTH,
  COGNITO_MAX_SUBJECT_LENGTH as MAX_SUBJECT_LENGTH,
  COGNITO_USERNAME_PLACEHOLDER as USERNAME_PLACEHOLDER,
} from "@mrmeg/email";
import {
  buildUserPoolUpdate,
  FALLBACK_APP_URL,
  parseArgs,
  readEnvFile,
  regionFromPoolId,
  renderBrandTemplates,
  renderTemplatesDir,
  resolveEmailAppUrl,
  validateHandWritten,
  type RenderedEmailTemplates,
} from "../apply-cognito-email-templates";

/** No `.env`: the brand falls back to https://example.com, as on a fresh clone. */
const NO_ENV = {};

/** Visible text only, as a mail client shows it: no head, tags or comments, entities decoded. */
function visibleText(html: string): string {
  return html
    .replace(/^[\s\S]*?<body[^>]*>/, "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&zwnj;|&nbsp;/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

describe("renderBrandTemplates", () => {
  const rendered = renderBrandTemplates({ appName: "Acme Camera", env: NO_ENV });

  it("renders with the app name and leaves no placeholder behind", () => {
    expect(rendered.verification.subject).toBe("Your Acme Camera verification code");
    expect(rendered.invite.subject).toBe("Your Acme Camera account");
    expect(rendered.verification.html).toContain("Acme Camera");
    expect(rendered.verification.html).not.toContain("{{");
    expect(rendered.invite.html).not.toContain("{{");
  });

  it("keeps Cognito's own placeholders intact", () => {
    expect(rendered.verification.html).toContain(CODE_PLACEHOLDER);
    expect(rendered.invite.html).toContain(CODE_PLACEHOLDER);
    expect(rendered.invite.html).toContain(USERNAME_PLACEHOLDER);
  });

  it("stays within Cognito's size limits with room to grow", () => {
    expect(rendered.verification.html.length).toBeLessThan(MAX_BODY_LENGTH / 2);
    expect(rendered.invite.html.length).toBeLessThan(MAX_BODY_LENGTH / 2);
    expect(rendered.verification.subject.length).toBeLessThanOrEqual(MAX_SUBJECT_LENGTH);
    expect(rendered.invite.subject.length).toBeLessThanOrEqual(MAX_SUBJECT_LENGTH);
  });

  it("HTML-escapes the app name", () => {
    const escaped = renderBrandTemplates({ appName: 'Tom & "Jerry"', env: NO_ENV });
    expect(escaped.verification.html).toContain("Tom &amp; &quot;Jerry&quot;");
    expect(escaped.verification.subject).toBe('Your Tom & "Jerry" verification code');
  });

  it("refuses a name Cognito would refuse in a subject", () => {
    expect(() => renderBrandTemplates({ appName: "Tom <Co>", env: NO_ENV })).toThrow(/subject must be plain text/);
  });

  it("rejects an empty app name", () => {
    expect(() => renderBrandTemplates({ appName: "   ", env: NO_ENV })).toThrow(/App name is empty/);
  });

  it("takes the name, origin and footer from the environment", () => {
    const fromEnv = renderBrandTemplates({
      env: {
        EXPO_PUBLIC_APP_NAME: "Birch",
        EXPO_PUBLIC_APP_URL: "https://birch.example.com/",
        SUPPORT_EMAIL: "help@birch.example.com",
        EMAIL_LEGAL_NAME: "Birch Labs",
      },
    });
    expect(fromEnv.brandName).toBe("Birch");
    expect(fromEnv.verification.html).toContain('src="https://birch.example.com/email/logo.png"');
    expect(fromEnv.invite.html).toContain('href="https://birch.example.com"');
    expect(visibleText(fromEnv.verification.html)).toContain("Birch Labs");
    expect(fromEnv.verification.html).toContain("help@birch.example.com");
  });

  it("refuses an origin no reader can open", () => {
    expect(() => renderBrandTemplates({ env: { EXPO_PUBLIC_APP_URL: "http://localhost:8081" } })).toThrow(/points at localhost/);
  });

  it("keeps the verification code detectable by mail clients", () => {
    const visible = visibleText(rendered.verification.html);
    // "verification code is" immediately precedes the code in the body copy, which
    // is what iOS Mail keys its AutoFill / Copy Code on. The preheader leaves the code
    // out: Cognito fills one {####}, so the template holds exactly one.
    expect(visible).toMatch(/verification code is:? \{####\}/);
    // The code is the only run of digits, so a detector cannot pick up anything else.
    expect(visible.replace(/\{####\}/g, "")).not.toMatch(/\d/);
    // One unbroken text node: no whitespace or markup between the cell and the code.
    expect(rendered.verification.html).toMatch(/>\{####\}<\/td>/);
    expect(rendered.verification.subject).toMatch(/verification code/);
  });

  it("keeps both templates on the same card shell and dark-mode layer", () => {
    const shell = (html: string) => ({
      page: /class="em-bg" width="100%" style="background-color:#FAFAFA;"/.test(html),
      card: /class="em-card em-pad" style="padding:32px;background-color:#FFFFFF;border:1px solid #E5E5E5;border-radius:14px;"/.test(html),
      dark: /@media \(prefers-color-scheme: dark\)/.test(html) && /\.em-card\{background-color:#171717!important/.test(html),
    });
    expect(shell(rendered.verification.html)).toEqual({ page: true, card: true, dark: true });
    expect(shell(rendered.invite.html)).toEqual({ page: true, card: true, dark: true });
  });
});

describe("renderTemplatesDir", () => {
  let dir: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "cognito-templates-"));
    fs.writeFileSync(path.join(dir, "verification-code.html"), "<p>Your {{APP_NAME}} verification code is {####}</p>");
    fs.writeFileSync(path.join(dir, "verification-code.subject.txt"), "Your {{APP_NAME}} verification code\n");
    fs.writeFileSync(path.join(dir, "invite.html"), "<p>{{APP_NAME}}: {username} / {####}</p>");
    fs.writeFileSync(path.join(dir, "invite.subject.txt"), "Your {{APP_NAME}} account\n");
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("replaces {{APP_NAME}} in hand-written files, escaped in the HTML", () => {
    expect(renderTemplatesDir("Acme", dir).verification.subject).toBe("Your Acme verification code");
    expect(renderTemplatesDir('Tom & "Jerry"', dir).invite.html).toBe("<p>Tom &amp; &quot;Jerry&quot;: {username} / {####}</p>");
  });

  it("rejects an empty app name", () => {
    expect(() => renderTemplatesDir("   ", dir)).toThrow(/App name is empty/);
  });
});

describe("validateHandWritten", () => {
  const good = renderBrandTemplates({ appName: "Acme", env: NO_ENV });

  it("names every broken rule", () => {
    expect(() =>
      validateHandWritten({
        verification: { subject: "x".repeat(MAX_SUBJECT_LENGTH + 1), html: "<p>no code</p>" },
        invite: { subject: "<b>html</b>", html: "{####} but no username" },
      }),
    ).toThrow(/verification: body must contain \{####\}[\s\S]*subject is 141 characters[\s\S]*invite: body must contain \{username\}[\s\S]*subject must be plain text/);
  });

  it("rejects an oversized body", () => {
    expect(() =>
      validateHandWritten({
        ...good,
        verification: { ...good.verification, html: good.verification.html + "x".repeat(MAX_BODY_LENGTH) },
      }),
    ).toThrow(/Cognito allows 20000/);
  });

  it("rejects a placeholder written twice, and a character outside Cognito's pattern", () => {
    const body = (html: string) => ({ ...good, verification: { subject: "Your code", html } });
    expect(() => validateHandWritten(body("{####} or {####}"))).toThrow(/verification: body contains \{####\} 2 times/);
    expect(() => validateHandWritten(body("Votre code\u00A0: {####}"))).toThrow(/verification: body contains U\+00A0/);
    expect(() => validateHandWritten(body("{{APP_NAME}}: {####}"))).toThrow(/verification: unreplaced \{\{APP_NAME\}\}/);
  });

  it.each(["http://localhost:8081/x", "https://app.localhost", "http://127.0.0.1:3000", "https://acme.example.com", "https://EXAMPLE.com/logo.png"])(
    "rejects a link to %s, which no reader can open",
    (url) => {
      expect(() => validateHandWritten({ ...good, invite: { subject: "Your account", html: `<a href="${url}">{username} {####}</a>` } })).toThrow(
        `invite: ${url} is a local or placeholder address`,
      );
    },
  );

  it("takes a public link", () => {
    const html = '<a href="https://acme.test/start">{username} {####}</a>';
    expect(() => validateHandWritten({ verification: { subject: "Code", html: "{####}" }, invite: { subject: "Your account", html } })).not.toThrow();
  });
});

describe("buildUserPoolUpdate", () => {
  const pool = {
    Id: "us-east-1_abc",
    Name: "acme",
    Policies: { PasswordPolicy: { MinimumLength: 8 }, SignInPolicy: { AllowedFirstAuthFactors: ["PASSWORD", "EMAIL_OTP"] } },
    DeletionProtection: "ACTIVE",
    LambdaConfig: {},
    AutoVerifiedAttributes: ["email"],
    VerificationMessageTemplate: { DefaultEmailOption: "CONFIRM_WITH_CODE" },
    MfaConfiguration: "OFF",
    EmailConfiguration: { EmailSendingAccount: "DEVELOPER", From: "Acme <no-reply@accounts.example.com>", SourceArn: "arn:aws:ses:us-east-1:1:identity/accounts.example.com" },
    AdminCreateUserConfig: { AllowAdminCreateUserOnly: false, UnusedAccountValidityDays: 7 },
    AccountRecoverySetting: { RecoveryMechanisms: [{ Priority: 1, Name: "verified_email" }] },
    UserPoolTier: "ESSENTIALS",
    // Not updatable; must not leak into the request.
    UsernameAttributes: ["email"],
    EstimatedNumberOfUsers: 3,
    Arn: "arn:aws:cognito-idp:us-east-1:1:userpool/us-east-1_abc",
  };

  const update = buildUserPoolUpdate(pool, renderBrandTemplates({ appName: "Acme", env: NO_ENV }));

  it("carries every updatable field through unchanged", () => {
    expect(update.UserPoolId).toBe("us-east-1_abc");
    expect(update.Policies).toEqual({
      ...pool.Policies,
      // The deprecated UnusedAccountValidityDays, under the name update-user-pool accepts.
      PasswordPolicy: { ...pool.Policies.PasswordPolicy, TemporaryPasswordValidityDays: 7 },
    });
    expect(update.EmailConfiguration).toEqual(pool.EmailConfiguration);
    expect(update.UserPoolTier).toBe("ESSENTIALS");
    expect(update.AccountRecoverySetting).toEqual(pool.AccountRecoverySetting);
  });

  it("omits empty and non-updatable fields", () => {
    expect(update).not.toHaveProperty("LambdaConfig");
    expect(update).not.toHaveProperty("UsernameAttributes");
    expect(update).not.toHaveProperty("EstimatedNumberOfUsers");
    expect(update).not.toHaveProperty("Arn");
  });

  it("installs both templates and drops the deprecated validity field", () => {
    const verification = update.VerificationMessageTemplate as Record<string, unknown>;
    expect(verification.DefaultEmailOption).toBe("CONFIRM_WITH_CODE");
    expect(verification.EmailSubject).toBe("Your Acme verification code");
    expect(verification.EmailMessage).toContain(CODE_PLACEHOLDER);

    const admin = update.AdminCreateUserConfig as Record<string, unknown>;
    expect(admin).not.toHaveProperty("UnusedAccountValidityDays");
    expect(admin.AllowAdminCreateUserOnly).toBe(false);
    const invite = admin.InviteMessageTemplate as Record<string, unknown>;
    expect(invite.EmailSubject).toBe("Your Acme account");
    expect(invite.EmailMessage).toContain(USERNAME_PLACEHOLDER);
  });

  it("does not mutate the described pool", () => {
    expect(pool.AdminCreateUserConfig).toHaveProperty("UnusedAccountValidityDays");
    expect(pool.VerificationMessageTemplate).not.toHaveProperty("EmailSubject");
  });
});

describe("the app URL in the email links", () => {
  const refusal = /--app-url[\s\S]*EXPO_PUBLIC_APP_URL|EXPO_PUBLIC_APP_URL[\s\S]*--app-url/;

  it.each([
    ["unset", undefined, {}],
    ["empty", undefined, { EXPO_PUBLIC_APP_URL: "  " }],
    ["the https://example.com fallback", undefined, { EXPO_PUBLIC_APP_URL: "https://example.com/" }],
    ["localhost", undefined, { EXPO_PUBLIC_APP_URL: "http://localhost:8081" }],
    ["a *.localhost name", undefined, { EXPO_PUBLIC_APP_URL: "https://app.localhost" }],
    ["127.0.0.1", undefined, { EXPO_PUBLIC_APP_URL: "http://127.0.0.1:8081" }],
    ["[::1]", undefined, { EXPO_PUBLIC_APP_URL: "http://[::1]:8081" }],
    ["a localhost --app-url over a public env", "http://localhost:8081", { EXPO_PUBLIC_APP_URL: "https://app.example.org" }],
  ] as const)("refuses %s, naming --app-url and EXPO_PUBLIC_APP_URL", (_label, flag, env) => {
    expect(() => resolveEmailAppUrl(flag, env)).toThrow(refusal);
  });

  it("takes --app-url over EXPO_PUBLIC_APP_URL, and drops a trailing slash", () => {
    expect(resolveEmailAppUrl("https://app.example.org/", { EXPO_PUBLIC_APP_URL: "http://localhost:8081" })).toBe("https://app.example.org");
    expect(resolveEmailAppUrl(undefined, { EXPO_PUBLIC_APP_URL: "https://birch.example.com" })).toBe("https://birch.example.com");
  });

  it("knows the brand's fallback origin", () => {
    jest.isolateModules(() => {
      const { FALLBACK_EMAIL_URL } = require("../../server/email/brand") as typeof import("../../server/email/brand");
      expect(FALLBACK_APP_URL).toBe(FALLBACK_EMAIL_URL);
    });
  });

  it("builds the brand on use: importing it with a localhost origin does not throw, rendering does", () => {
    const saved = process.env.EXPO_PUBLIC_APP_URL;
    process.env.EXPO_PUBLIC_APP_URL = "http://localhost:8081";
    try {
      jest.isolateModules(() => {
        const { getEmailBrand } = require("../../server/email/brand") as typeof import("../../server/email/brand");
        expect(getEmailBrand).toThrow(/url points at localhost/);
        process.env.EXPO_PUBLIC_APP_URL = "https://app.example.org";
        expect(getEmailBrand().url).toBe("https://app.example.org");
        expect(getEmailBrand()).toBe(getEmailBrand());
      });
    } finally {
      if (saved === undefined) delete process.env.EXPO_PUBLIC_APP_URL;
      else process.env.EXPO_PUBLIC_APP_URL = saved;
    }
  });

  it("shows no logo for the fallback origin, set or not", () => {
    const { emailBrandInput } = require("../../server/email/brand") as typeof import("../../server/email/brand");
    expect(emailBrandInput({}).logo).toBeUndefined();
    expect(emailBrandInput({ EXPO_PUBLIC_APP_URL: "https://example.com/" }).logo).toBeUndefined();
  });

  it("renders with --app-url while the environment (and so .env) holds localhost", () => {
    const saved = process.env.EXPO_PUBLIC_APP_URL;
    process.env.EXPO_PUBLIC_APP_URL = "http://localhost:8081";
    try {
      jest.isolateModules(() => {
        const script = require("../apply-cognito-email-templates") as typeof import("../apply-cognito-email-templates");
        const rendered = script.renderBrandTemplates({ appName: "Acme", appUrl: "https://app.example.org", env: { EXPO_PUBLIC_APP_URL: "http://localhost:8081" } });
        expect(rendered.brandUrl).toBe("https://app.example.org");
        expect(rendered.invite.html).toContain('href="https://app.example.org"');
        expect(rendered.verification.html).toContain('src="https://app.example.org/email/logo.png"');
        expect(`${rendered.verification.html}${rendered.invite.html}`).not.toMatch(/localhost|https:\/\/example\.com/);
      });
    } finally {
      if (saved === undefined) delete process.env.EXPO_PUBLIC_APP_URL;
      else process.env.EXPO_PUBLIC_APP_URL = saved;
    }
  });
});

describe("CLI helpers", () => {
  it("parses flags", () => {
    expect(parseArgs(["--dry-run", "--pool", "us-east-1_x", "--app-name", "Acme"])).toEqual({
      dryRun: true,
      pool: "us-east-1_x",
      appName: "Acme",
    });
    expect(parseArgs(["--app-url", "https://app.example.org"])).toEqual({ dryRun: false, appUrl: "https://app.example.org" });
    expect(() => parseArgs(["--bogus"])).toThrow(/Unknown argument/);
    expect(() => parseArgs(["--pool"])).toThrow(/Missing value/);
  });

  it("derives the region from the pool id", () => {
    expect(regionFromPoolId("us-east-1_TestPool1")).toBe("us-east-1");
    expect(regionFromPoolId("eu-west-2_abc")).toBe("eu-west-2");
    expect(regionFromPoolId("nonsense")).toBeUndefined();
  });

  it("reads quoted and unquoted .env values and ignores comments", () => {
    const file = path.join(require("node:os").tmpdir(), `env-${process.pid}.test`);
    require("node:fs").writeFileSync(file, "# c\nA=\"x y\"\nB=z\nC='q'\nBROKEN\n");
    expect(readEnvFile(file)).toEqual({ A: "x y", B: "z", C: "q" });
    require("node:fs").rmSync(file);
    expect(readEnvFile(file)).toEqual({});
  });
});
