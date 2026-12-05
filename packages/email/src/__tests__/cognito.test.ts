/**
 * @jest-environment node
 *
 * The Cognito templates: the placeholders Cognito fills, and its size limits.
 */
import {
  assertCognitoTemplates,
  COGNITO_CODE_PLACEHOLDER,
  COGNITO_MAX_BODY_LENGTH,
  COGNITO_MAX_SUBJECT_LENGTH,
  COGNITO_USERNAME_PLACEHOLDER,
  cognitoTemplates,
  defineEmailBrand,
  sampleBrand,
} from "../index";
import { visibleText } from "./helpers";

const logoBrand = defineEmailBrand({
  name: "Acme",
  url: "https://acme.example.com",
  logo: { url: "https://acme.example.com/email/logo.png", darkUrl: "https://acme.example.com/email/logo-dark.png", width: 48, height: 48 },
  support: { email: "support@acme.example.com", url: "https://acme.example.com/help" },
  legalName: "Acme Inc.",
  address: "1 Example Street, Springfield",
});

describe.each([
  ["the sample brand", sampleBrand],
  ["a brand with a logo and full footer", logoBrand],
])("cognitoTemplates with %s", (_label, brand) => {
  const templates = cognitoTemplates(brand);

  test("bodies stay within Cognito's 20,000 characters and subjects within 140", () => {
    for (const template of [templates.verification, templates.invite]) {
      expect(template.html.length).toBeLessThanOrEqual(COGNITO_MAX_BODY_LENGTH);
      expect(template.subject.length).toBeGreaterThan(0);
      expect(template.subject.length).toBeLessThanOrEqual(COGNITO_MAX_SUBJECT_LENGTH);
    }
  });

  test("the verification body carries {####}, after 'verification code is'", () => {
    expect(templates.verification.html).toContain(COGNITO_CODE_PLACEHOLDER);
    expect(visibleText(templates.verification.html)).toMatch(/verification code is:? \{####\}/);
    expect(visibleText(templates.verification.html)).not.toMatch(/\d/);
  });

  test("the invite body carries {username} and {####}", () => {
    expect(templates.invite.html).toContain(COGNITO_USERNAME_PLACEHOLDER);
    expect(templates.invite.html).toContain(COGNITO_CODE_PLACEHOLDER);
  });

  test("the copy is generic: one template serves every kind of code", () => {
    expect(templates.verification.subject).toBe("Your Acme verification code");
    expect(templates.invite.subject).toBe("Your Acme account");
  });
});

test("copy overrides reach both templates", () => {
  const templates = cognitoTemplates(sampleBrand, { copy: { verification: { subject: "Your {product} code" }, invite: { subject: "Welcome to {product}" } } });
  expect(templates.verification.subject).toBe("Your Acme code");
  expect(templates.invite.subject).toBe("Welcome to Acme");
});

test("assertCognitoTemplates names each broken rule", () => {
  const ok = cognitoTemplates(sampleBrand);
  expect(() => assertCognitoTemplates(ok)).not.toThrow();
  expect(() => assertCognitoTemplates({ ...ok, verification: { subject: ok.verification.subject, html: "<p>No code</p>" } })).toThrow(
    "cognitoTemplates: verification: body must contain {####}",
  );
  expect(() => assertCognitoTemplates({ ...ok, invite: { subject: ok.invite.subject, html: "{####}" } })).toThrow("invite: body must contain {username}");
  expect(() => assertCognitoTemplates({ ...ok, invite: { subject: ok.invite.subject, html: `{####}{username}${"x".repeat(20_000)}` } })).toThrow(
    /invite: body is 20016 characters; Cognito allows 20000/,
  );
  expect(() => assertCognitoTemplates({ ...ok, invite: { subject: "x".repeat(141), html: ok.invite.html } })).toThrow(/subject is 141 characters/);
});
