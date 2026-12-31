/**
 * @jest-environment node
 *
 * `bun run auth:emails` against a stand-in `aws` on PATH, which keeps a pool in two
 * files and refuses what Cognito refused on a real one (mrmeg/expo-template#416).
 * What matters: a run that fails halfway says what the pool holds now, how to finish
 * and how to go back, and both of those work. No real AWS is contacted.
 */

import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { UPDATABLE_POOL_FIELDS } from "../apply-cognito-email-templates";

const script = path.resolve(__dirname, "../apply-cognito-email-templates.ts");
const bun = execFileSync("which", ["bun"], { encoding: "utf8" }).trim();

type Json = Record<string, any>;

/** The settings of a live pool that signs people in by email code, before its emails are stored. */
const POOL: Json = {
  Id: "us-east-1_test",
  Name: "Test pool",
  UserPoolTier: "ESSENTIALS",
  MfaConfiguration: "OFF",
  Policies: { SignInPolicy: { AllowedFirstAuthFactors: ["PASSWORD", "EMAIL_OTP"] }, PasswordPolicy: { MinimumLength: 8 } },
  EmailConfiguration: { EmailSendingAccount: "DEVELOPER", SourceArn: "arn:test", From: "Old Name <no-reply@acme.test>" },
  VerificationMessageTemplate: { DefaultEmailOption: "CONFIRM_WITH_CODE" },
  AdminCreateUserConfig: { AllowAdminCreateUserOnly: false, UnusedAccountValidityDays: 7 },
  AccountRecoverySetting: { RecoveryMechanisms: [{ Priority: 1, Name: "verified_email" }] },
};
const MFA: Json = { MfaConfiguration: "OFF", WebAuthnConfiguration: { RelyingPartyId: "acme.test" } };

const FAKE_AWS = `#!${process.execPath}
const fs = require("node:fs");
const path = require("node:path");
const dir = process.env.COGNITO_TEST_DIR;
const args = process.argv.slice(2);
const operation = args[1];
const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, name + ".json"), "utf8"));
const write = (name, value) => fs.writeFileSync(path.join(dir, name + ".json"), JSON.stringify(value));
const refuse = (why) => {
  process.stderr.write("An error occurred (InvalidParameterException) when calling the " + operation + " operation: " + why + "\\n");
  process.exit(254);
};
if (args.includes("--generate-cli-skeleton")) {
  const known = operation === "update-user-pool" ? process.env.COGNITO_TEST_POOL_FIELDS : "SmsMfaConfiguration,SoftwareTokenMfaConfiguration,EmailMfaConfiguration,WebAuthnConfiguration";
  const skeleton = Object.fromEntries(known.split(",").map((name) => [name, ""]));
  if (skeleton.SmsConfiguration !== undefined) skeleton.SmsConfiguration = { EumsSms: {} };
  console.log(JSON.stringify(skeleton));
  process.exit(0);
}
fs.appendFileSync(path.join(dir, "calls.txt"), operation + "\\n");
const fails = (process.env.COGNITO_TEST_FAIL || "").split(":");
if (fails[0] === operation && fails[1] === "refuse") refuse("not today");
if (fails[0] === operation && fails[1] === "offline") { process.stderr.write("Could not connect to the endpoint URL\\n"); process.exit(255); }
if (operation === "describe-user-pool") console.log(JSON.stringify({ UserPool: read("pool") }));
else if (operation === "get-user-pool-mfa-config") console.log(JSON.stringify(read("mfa")));
else {
  const input = JSON.parse(fs.readFileSync(args[args.indexOf("--cli-input-json") + 1].slice(7), "utf8"));
  const pool = read("pool");
  const { UserPoolId, ...settings } = input;
  if (UserPoolId !== pool.Id) refuse("no such pool");
  if (operation === "update-user-pool") {
    if (settings.AdminCreateUserConfig && settings.AdminCreateUserConfig.UnusedAccountValidityDays !== undefined) refuse("use TemporaryPasswordValidityDays");
    // What is not sent goes back to the default, as on the real one.
    const { PoolName, ...rest } = settings;
    write("pool", { Id: pool.Id, Name: PoolName, ...rest });
  } else if (operation === "set-user-pool-mfa-config") {
    const email = settings.EmailMfaConfiguration;
    if (settings.MfaConfiguration === "OFF" && email) refuse("Invalid MFA configuration given, can't turn off MFA and configure an MFA together.");
    const routes = pool.AccountRecoverySetting.RecoveryMechanisms.map((route) => route.Name);
    if (email && routes.every((name) => name === "verified_email")) refuse("At least one recovery mechanism other than verified_email should be present.");
    if (process.env.COGNITO_TEST_LOSES) delete settings[process.env.COGNITO_TEST_LOSES];
    if (email && process.env.COGNITO_TEST_STALE) email.Message = "stale";
    write("mfa", settings);
    write("pool", { ...pool, MfaConfiguration: settings.MfaConfiguration });
  } else process.exit(3);
}
if (fails[0] === operation && fails[1] === "internal") {
  process.stderr.write("An error occurred (InternalErrorException) when calling the " + operation + " operation (reached max retries: 2)\\n");
  process.exit(254);
}
if (fails[0] === operation && fails[1] === "timeout") { process.stderr.write("Read timeout on endpoint URL\\n"); process.exit(255); }
`;

let directory: string;
const file = (name: string) => path.join(directory, name);
const stored = (name: "pool" | "mfa"): Json => JSON.parse(fs.readFileSync(file(`${name}.json`), "utf8"));
const calls = () => (fs.existsSync(file("calls.txt")) ? fs.readFileSync(file("calls.txt"), "utf8").trim().split("\n") : []);
const writes = () => calls().filter((name) => name === "update-user-pool" || name === "set-user-pool-mfa-config");

function givenPool(pool: Json = {}, mfa: Json = {}) {
  fs.writeFileSync(file("pool.json"), JSON.stringify({ ...POOL, ...pool }));
  fs.writeFileSync(file("mfa.json"), JSON.stringify({ ...MFA, ...mfa }));
}

const environment = (extra: Record<string, string> = {}) => ({
  ...process.env,
  PATH: `${directory}${path.delimiter}${process.env.PATH}`,
  TMPDIR: directory,
  COGNITO_TEST_DIR: directory,
  COGNITO_TEST_POOL_FIELDS: UPDATABLE_POOL_FIELDS.join(","),
  AWS_REGION: "us-east-1",
  EXPO_PUBLIC_USER_POOL_ID: "us-east-1_test",
  EXPO_PUBLIC_APP_NAME: "Acme",
  EXPO_PUBLIC_APP_URL: "https://acme.test",
  ...extra,
});

function run(extra: Record<string, string> = {}, args: string[] = []) {
  const result = spawnSync(bun, [script, ...args], { encoding: "utf8", env: environment(extra) });
  return { status: result.status, out: result.stdout, err: result.stderr };
}

/** The `aws` lines the failure printed, run as they stand. */
function goBack(err: string) {
  const lines = err.split("\n").filter((line) => line.startsWith("  aws ")).map((line) => line.trim());
  for (const line of lines) execFileSync("bash", ["-c", line], { env: environment(), stdio: "pipe" });
  return lines;
}

/** The old pool as `update-user-pool` can say it: the deprecated field under its new name. */
const RESTORED_POOL = {
  ...POOL,
  Policies: { ...POOL.Policies, PasswordPolicy: { MinimumLength: 8, TemporaryPasswordValidityDays: 7 } },
  AdminCreateUserConfig: { AllowAdminCreateUserOnly: false },
};
const leftovers = () => fs.readdirSync(directory).filter((name) => name.startsWith("cognito-email-"));

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "cognito-cli-test-"));
  fs.writeFileSync(file("aws"), FAKE_AWS, { mode: 0o755 });
  givenPool();
});
afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

describe("bun run auth:emails", () => {
  it("stores all three emails on a pool with today's settings, and says what else it changed", () => {
    const { status, out, err } = run();

    expect(err).toBe("");
    expect(status).toBe(0);
    expect(writes()).toEqual(["update-user-pool", "set-user-pool-mfa-config"]);
    expect(stored("mfa")).toMatchObject({
      MfaConfiguration: "OPTIONAL",
      WebAuthnConfiguration: MFA.WebAuthnConfiguration,
      EmailMfaConfiguration: { Subject: "Your Acme verification code" },
    });
    expect(stored("pool")).toMatchObject({
      Name: "Test pool",
      EmailConfiguration: POOL.EmailConfiguration,
      Policies: RESTORED_POOL.Policies,
      AccountRecoverySetting: {
        RecoveryMechanisms: [{ Priority: 1, Name: "verified_email" }, { Priority: 2, Name: "verified_phone_number" }],
      },
    });
    expect(out).toContain("MFA: OFF -> OPTIONAL");
    expect(out).toContain("verified_phone_number added");
    expect(out).toContain("The sender stays Old Name <no-reply@acme.test>");
    expect(leftovers()).toEqual([]);
  });

  it("changes nothing more when it runs again", () => {
    run();
    const before = [stored("pool"), stored("mfa")];
    const { status, out } = run();

    expect(status).toBe(0);
    expect([stored("pool"), stored("mfa")]).toEqual(before);
    expect(out).not.toContain("OPTIONAL");
    expect(out).not.toContain("verified_phone_number");
  });

  it("leaves a pool that asks everyone for a second step as it is", () => {
    // Cognito allows no email code as the first step on such a pool; here it is the second.
    const email = { Subject: "Old", Message: "{####}" };
    givenPool(
      { MfaConfiguration: "ON", Policies: { SignInPolicy: { AllowedFirstAuthFactors: ["PASSWORD"] } }, AccountRecoverySetting: { RecoveryMechanisms: [{ Priority: 1, Name: "admin_only" }] } },
      { MfaConfiguration: "ON", SoftwareTokenMfaConfiguration: { Enabled: true }, EmailMfaConfiguration: email },
    );
    const { status, out } = run();

    expect(status).toBe(0);
    expect(stored("mfa")).toMatchObject({
      MfaConfiguration: "ON",
      SoftwareTokenMfaConfiguration: { Enabled: true },
      EmailMfaConfiguration: { Subject: "Your Acme verification code" },
    });
    expect(out).not.toContain("OPTIONAL");
    expect(out).not.toContain("Second step");
  });

  describe("a pool with an optional second step by text message and app", () => {
    const sms = { SnsCallerArn: "arn:sns", ExternalId: "acme", SnsRegion: "us-east-1" };
    const mfa = {
      MfaConfiguration: "OPTIONAL",
      SmsMfaConfiguration: { SmsAuthenticationMessage: "{####}", SmsConfiguration: sms },
      SoftwareTokenMfaConfiguration: { Enabled: true },
    };
    beforeEach(() => givenPool({ MfaConfiguration: "OPTIONAL", SmsConfiguration: sms }, mfa));

    it("keeps both, and says that email joins them", () => {
      const { status, out } = run();
      expect(status).toBe(0);
      expect(stored("mfa")).toMatchObject(mfa);
      expect(stored("pool").SmsConfiguration).toEqual(sms);
      expect(out).toContain("Second step: a code by email is now one of the methods");
    });

    it("goes back to exactly those", () => {
      goBack(run({ COGNITO_TEST_FAIL: "set-user-pool-mfa-config:timeout" }).err);
      expect(stored("mfa")).toEqual({ ...MFA, ...mfa });
      expect(stored("pool")).toEqual({ ...RESTORED_POOL, MfaConfiguration: "OPTIONAL", SmsConfiguration: sms });
    });

    it("says so when a setting it sent back is lost, and keeps the old ones", () => {
      const { status, err } = run({ COGNITO_TEST_LOSES: "SmsMfaConfiguration" });
      expect(status).toBe(0);
      expect(err).toContain("read back differently from what was sent: SmsMfaConfiguration.");
      expect(leftovers()).toHaveLength(1);
    });
  });

  it("refuses an aws that cannot see every setting, unless told the pool uses none of them", () => {
    const old = { COGNITO_TEST_POOL_FIELDS: UPDATABLE_POOL_FIELDS.filter((name) => name !== "AcrConfiguration").join(",") };
    const { status, err } = run(old);
    expect(status).toBe(1);
    expect(err).toContain("too old to see AcrConfiguration");
    expect(calls()).toEqual([]);
    expect(run(old, ["--allow-old-cli"]).status).toBe(0);
  });

  it.each([
    ["is on the Lite tier", { UserPoolTier: "LITE" }, "Essentials or Plus"],
    ["sends through Cognito", { EmailConfiguration: { EmailSendingAccount: "COGNITO_DEFAULT" } }, "SES sender"],
  ])("stores the other emails and says what the sign-in code needs when the pool %s", (_name, pool, words) => {
    givenPool(pool);
    const { status, out } = run();

    expect(status).toBe(0);
    expect(writes()).toEqual(["update-user-pool"]);
    expect(out).toContain("Sign-in code email: stays Cognito's own");
    expect(out).toContain(words);
    expect(stored("pool").AccountRecoverySetting).toEqual(POOL.AccountRecoverySetting);
  });

  it("does not touch MFA on a pool without sign-in by email code", () => {
    givenPool({ Policies: { SignInPolicy: { AllowedFirstAuthFactors: ["PASSWORD"] } } });
    expect(run().status).toBe(0);
    expect(writes()).toEqual(["update-user-pool"]);
  });

  describe("when a step fails", () => {
    it("changes nothing if the pool cannot be read", () => {
      const { status, err } = run({ COGNITO_TEST_FAIL: "get-user-pool-mfa-config:refuse" });

      expect(status).toBe(1);
      expect(err).toContain("Nothing on the pool was changed");
      expect(writes()).toEqual([]);
    });

    it("says nothing was changed when the first write is refused", () => {
      const { status, err } = run({ COGNITO_TEST_FAIL: "update-user-pool:refuse" }, ["--app-name", "Acme Tools"]);

      expect(status).toBe(1);
      expect(err).toContain("not today");
      expect(err).toContain("Nothing on the pool was changed");
      expect(err).toContain("bun run auth:emails --app-name 'Acme Tools'");
      expect(stored("pool")).toEqual(POOL);
      expect(leftovers()).toEqual([]);
    });

    it("says which half is stored when the second write is refused, and the way back works", () => {
      const { status, out, err } = run({ COGNITO_TEST_FAIL: "set-user-pool-mfa-config:refuse" });

      expect(status).toBe(1);
      expect(out).not.toContain("Updated Test pool");
      expect(err).toContain("update-user-pool (verification, reset and invite emails): changed");
      expect(err).toContain("set-user-pool-mfa-config (sign-in code email): not changed");
      expect(stored("pool").VerificationMessageTemplate.EmailSubject).toBe("Your Acme verification code");

      expect(goBack(err)).toHaveLength(1);
      expect(stored("pool")).toEqual(RESTORED_POOL);
      expect(stored("mfa")).toEqual(MFA);
    });

    it("finishes when it is run again", () => {
      run({ COGNITO_TEST_FAIL: "set-user-pool-mfa-config:refuse" });
      expect(run().status).toBe(0);
      expect(stored("mfa").EmailMfaConfiguration.Subject).toBe("Your Acme verification code");
    });

    it.each([
      ["the answer never came, though the write went through", { COGNITO_TEST_FAIL: "set-user-pool-mfa-config:timeout" }, "Read timeout"],
      ["the pool holds another body than was sent", { COGNITO_TEST_STALE: "1" }, "does not hold what was sent"],
    ])("does not guess when %s, and goes back over both", (_name, env, words) => {
      const { status, err } = run(env);

      expect(status).toBe(1);
      expect(err).toContain(words);
      expect(err).toContain("set-user-pool-mfa-config (sign-in code email): not known, check it");

      // MFA first: with the sign-in code email in place Cognito refuses the old recovery routes.
      const lines = goBack(err);
      expect(lines.map((line) => line.split(" ")[2])).toEqual(["set-user-pool-mfa-config", "update-user-pool"]);
      expect(stored("pool")).toEqual(RESTORED_POOL);
      expect(stored("mfa")).toEqual(MFA);
    });

    it.each(["update-user-pool", "set-user-pool-mfa-config"])("does not take a server error on %s for a refusal", (operation) => {
      const { status, err } = run({ COGNITO_TEST_FAIL: `${operation}:internal` });

      expect(status).toBe(1);
      expect(err).toMatch(new RegExp(`${operation} \\(.*\\): not known, check it`));
      goBack(err);
      expect(stored("pool")).toEqual(RESTORED_POOL);
      expect(stored("mfa")).toEqual(MFA);
    });

    it("offers the way back when the connection drops on the first write", () => {
      const { status, err } = run({ COGNITO_TEST_FAIL: "update-user-pool:offline" });

      expect(status).toBe(1);
      expect(err).toContain("update-user-pool (verification, reset and invite emails): not known, check it");
      expect(err).toContain("set-user-pool-mfa-config (sign-in code email): not changed");
      expect(err).toContain("restore-update-user-pool.json");
    });
  });

  it("makes no AWS call on a dry run", () => {
    expect(run({}, ["--dry-run"]).status).toBe(0);
    expect(calls()).toEqual([]);
  });
});
