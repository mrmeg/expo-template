/**
 * AuthScreen flow tests.
 *
 * The screen is a small state machine over five forms: which view is
 * mounted, plus the pending email/password it has to carry across a
 * view switch. Every handler updates several of those fields at once
 * (`pendingEmail` + `pendingPassword` + `postVerifyDestination` + `view`),
 * so the tests below drive the transitions end to end — they fail if a
 * state update drops a sibling field instead of merging it, which is the
 * regression the reducer-to-`useState` refactor could introduce.
 *
 * `useAuth` is mocked: the real hook reaches `getAuthClient()`, which
 * dynamic-imports a provider SDK Jest can't resolve (see
 * ../../__tests__/provider.test.ts).
 */

import "@/test/mockTheme";

import fs from "fs";
import path from "path";
import React from "react";
import { Platform, StyleSheet, type ViewStyle } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockAuth = {
  checkAuthState: jest.fn(),
  signIn: jest.fn(),
  signInWithEmailCode: jest.fn(),
  confirmSignInCode: jest.fn(),
  signInWithProvider: jest.fn(),
  signUp: jest.fn(),
  confirmSignUp: jest.fn(),
  resendCode: jest.fn(),
  forgotPassword: jest.fn(),
  resetPassword: jest.fn(),
  signOut: jest.fn(),
};

jest.mock("../../hooks/useAuth", () => ({
  useAuth: () => mockAuth,
}));

import { AuthScreen } from "../AuthScreen";
import { VerifyEmailForm } from "../VerifyEmailForm";
import { NativeHeaderScrollProvider } from "@/client/lib/navigation/nativeHeaderScroll";
import { AuthError } from "../../provider";
import { useAuthStore } from "../../stores/authStore";

const EMAIL = "ada@example.com";
const PASSWORD = "password1";

function resetAuthMocks() {
  mockAuth.signIn.mockReset();
  mockAuth.signInWithEmailCode.mockReset();
  mockAuth.confirmSignInCode.mockReset();
  mockAuth.signInWithProvider.mockReset().mockResolvedValue(undefined);
  mockAuth.signUp.mockReset();
  mockAuth.confirmSignUp.mockReset();
  mockAuth.resendCode.mockReset().mockResolvedValue(undefined);
  mockAuth.forgotPassword.mockReset();
  mockAuth.resetPassword.mockReset().mockResolvedValue(undefined);
}

/**
 * The sign-in view leads with the email-code path now, so the password field
 * only exists after the "use password instead" toggle.
 */
async function submitSignIn(email = EMAIL, password = PASSWORD) {
  await fireEvent.press(screen.getByTestId("sign-in-use-password-button"));
  await fireEvent.changeText(screen.getByTestId("sign-in-email-input"), email);
  await fireEvent.changeText(screen.getByTestId("sign-in-password-input"), password);
  await fireEvent.press(screen.getByTestId("sign-in-submit-button"));
}

/**
 * Continue on the sign-in view tries sign-up first; a known address answers
 * with `userExists`, which is what sends a sign-in code.
 */
function mockExistingAccount() {
  mockAuth.signUp.mockRejectedValue(new AuthError("userExists", "exists"));
}

async function requestEmailCode(email = EMAIL) {
  await fireEvent.changeText(screen.getByTestId("sign-in-email-input"), email);
  await fireEvent.press(screen.getByTestId("sign-in-email-code-button"));
}

/**
 * Sign-up leads with the passwordless path too, so the password + confirm fields
 * only exist after the "Add a password" toggle.
 */
async function submitPasswordSignUp(email = EMAIL, password = PASSWORD) {
  await fireEvent.press(screen.getByTestId("sign-up-add-password-button"));
  await fireEvent.changeText(screen.getByTestId("sign-up-email-input"), email);
  await fireEvent.changeText(screen.getByTestId("sign-up-password-input"), password);
  await fireEvent.changeText(screen.getByTestId("sign-up-confirm-password-input"), password);
  await fireEvent.press(screen.getByTestId("sign-up-submit-button"));
}

async function submitPasswordlessSignUp(email = EMAIL) {
  await fireEvent.changeText(screen.getByTestId("sign-up-email-input"), email);
  await fireEvent.press(screen.getByTestId("sign-up-passwordless-button"));
}

describe("AuthScreen", () => {
  beforeEach(() => {
    resetAuthMocks();
    useAuthStore.setState({ state: "unauthenticated", user: null, error: null } as never);
  });

  it("renders the code-first sign-in view by default", async () => {
    await render(<AuthScreen />);

    expect(screen.getByTestId("sign-in-email-code-button")).toBeTruthy();
    expect(screen.queryByTestId("sign-in-password-input")).toBeNull();
    expect(screen.queryByTestId("sign-up-passwordless-button")).toBeNull();
  });

  describe("bottom safe area", () => {
    const INSETS = { top: 59, bottom: 34, left: 0, right: 0 };
    const styles = () =>
      screen.root!
        .queryAll(() => true)
        .map((node) => StyleSheet.flatten([node.props.contentContainerStyle, node.props.style]) as ViewStyle | undefined);
    const scrollContentPaddedBy = (bottom: number) =>
      styles().filter((style) => style?.flexGrow === 1 && style?.paddingBottom === bottom);

    it("pads the scroll content so a form taller than the screen scrolls under the home indicator", async () => {
      await render(
        <SafeAreaInsetsContext.Provider value={INSETS}>
          <AuthScreen />
        </SafeAreaInsetsContext.Provider>,
      );

      expect(scrollContentPaddedBy(INSETS.bottom)).toHaveLength(1);
    });

    it("scrolls under the tab bar on a tab, and its last row clears it", async () => {
      await render(
        <SafeAreaInsetsContext.Provider value={INSETS}>
          <NativeHeaderScrollProvider motion={null} isTabRoute>
            <AuthScreen />
          </NativeHeaderScrollProvider>
        </SafeAreaInsetsContext.Provider>,
      );

      // The native tab bar is 49 pt on iOS.
      expect(scrollContentPaddedBy(INSETS.bottom + 49)).toHaveLength(1);
    });
  });

  it("honors initialView", async () => {
    await render(<AuthScreen initialView="sign-up" />);

    // Sign-up leads with the passwordless action; the password fields sit behind
    // the "Add a password" toggle.
    expect(screen.getByTestId("sign-up-passwordless-button")).toBeTruthy();
    expect(screen.queryByTestId("sign-up-password-input")).toBeNull();
    expect(screen.queryByTestId("sign-in-email-code-button")).toBeNull();
  });

  it("has the code field ready to type in after a step, and never on arrival", async () => {
    await render(<AuthScreen initialView="verify-email" />);
    expect(screen.getByTestId("verify-email-code-input").props.autoFocus).toBe(false);
    await screen.unmount();

    mockExistingAccount();
    mockAuth.signInWithEmailCode.mockResolvedValue({ status: "needsConfirmation" });
    await render(<AuthScreen />);
    await requestEmailCode();
    expect(screen.getByTestId("verify-email-code-input").props.autoFocus).toBe(true);
  });

  it("calls onAuthenticated when sign-in completes", async () => {
    mockAuth.signIn.mockResolvedValue({ status: "complete" });
    const onAuthenticated = jest.fn();

    await render(<AuthScreen onAuthenticated={onAuthenticated} />);
    await submitSignIn();

    expect(mockAuth.signIn).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD });
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
  });

  it("carries the pending email and password from an unconfirmed sign-in through verification", async () => {
    mockAuth.signIn
      .mockResolvedValueOnce({ status: "needsConfirmation" })
      .mockResolvedValueOnce({ status: "complete" });
    mockAuth.confirmSignUp.mockResolvedValue({ status: "complete", autoSignedIn: false });
    const onAuthenticated = jest.fn();

    await render(<AuthScreen onAuthenticated={onAuthenticated} />);
    await submitSignIn();

    // Verification view, and the code was resent for the pending email.
    expect(mockAuth.resendCode).toHaveBeenCalledWith(EMAIL);
    expect(screen.getByTestId("verify-email-code-input")).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("verify-email-code-input"), "123456");

    // Both pending fields survived the view switch: the code goes out with the
    // pending email, and the stored password drives the follow-up sign-in.
    expect(mockAuth.confirmSignUp).toHaveBeenCalledWith({ email: EMAIL, code: "123456" });
    expect(mockAuth.signIn).toHaveBeenNthCalledWith(2, { email: EMAIL, password: PASSWORD });
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
  });

  it("routes a userNotConfirmed error to the verification view", async () => {
    mockAuth.signIn.mockRejectedValue(new AuthError("userNotConfirmed", "not confirmed"));

    await render(<AuthScreen />);
    await submitSignIn();

    expect(mockAuth.resendCode).toHaveBeenCalledWith(EMAIL);
    expect(screen.getByTestId("verify-email-code-input")).toBeTruthy();
  });

  it("maps sign-in error codes to friendly copy", async () => {
    mockAuth.signIn.mockRejectedValue(new AuthError("incorrectCredentials", "raw message"));

    await render(<AuthScreen />);
    await submitSignIn();

    expect(screen.getByText("errors.incorrectCredentials")).toBeTruthy();
    expect(screen.queryByText("raw message")).toBeNull();
  });

  it("clears the error while switching views in one update", async () => {
    mockAuth.signIn.mockRejectedValue(new AuthError("userNotFound", "raw message"));

    await render(<AuthScreen />);
    await submitSignIn();
    expect(screen.getByText("errors.userNotFound")).toBeTruthy();

    await fireEvent.press(screen.getByText("auth.forgotPassword"));

    expect(screen.getByTestId("forgot-password-email-input")).toBeTruthy();
    expect(screen.queryByText("errors.userNotFound")).toBeNull();
  });

  it("navigates from sign-in to sign-up and back", async () => {
    await render(<AuthScreen />);

    // Code mode hides the sign-up footer: Continue creates accounts itself.
    expect(screen.queryByText("auth.signUp")).toBeNull();
    await fireEvent.press(screen.getByTestId("sign-in-use-password-button"));
    await fireEvent.press(screen.getByText("auth.signUp"));
    expect(screen.getByTestId("sign-up-passwordless-button")).toBeTruthy();

    await fireEvent.press(screen.getByText("auth.signIn"));
    expect(screen.getByTestId("sign-in-email-code-button")).toBeTruthy();
  });

  it("moves to the code view and signs in with the emailed code", async () => {
    mockExistingAccount();
    mockAuth.signInWithEmailCode.mockResolvedValue({ status: "needsConfirmation" });
    mockAuth.confirmSignInCode.mockResolvedValue({ status: "complete" });
    const onAuthenticated = jest.fn();

    await render(<AuthScreen onAuthenticated={onAuthenticated} />);
    await requestEmailCode();

    expect(mockAuth.signInWithEmailCode).toHaveBeenCalledWith({ email: EMAIL });
    expect(screen.getByTestId("verify-email-code-input")).toBeTruthy();
    // The code *is* the credential here, so the submit copy differs from the
    // sign-up confirmation reuse of the same form.
    expect(screen.getByText("auth.signInWithCodeButton")).toBeTruthy();
    // No sign-up code was resent: this flow issues its own.
    expect(mockAuth.resendCode).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId("verify-email-code-input"), "12345678");

    expect(mockAuth.confirmSignInCode).toHaveBeenCalledWith({ code: "12345678" });
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
  });

  it("skips the code view when the provider already has a session", async () => {
    mockExistingAccount();
    mockAuth.signInWithEmailCode.mockResolvedValue({ status: "complete" });
    const onAuthenticated = jest.fn();

    await render(<AuthScreen onAuthenticated={onAuthenticated} />);
    await requestEmailCode();

    expect(onAuthenticated).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("verify-email-code-input")).toBeNull();
  });

  it("resends a sign-in code by requesting a new one for the pending email", async () => {
    mockExistingAccount();
    mockAuth.signInWithEmailCode.mockResolvedValue({ status: "needsConfirmation" });

    await render(<AuthScreen />);
    await requestEmailCode();
    expect(mockAuth.signInWithEmailCode).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByText("auth.resendCodeLink"));

    // The pending email survived the view switch, and the sign-up resend path
    // stays untouched.
    expect(mockAuth.signInWithEmailCode).toHaveBeenNthCalledWith(2, { email: EMAIL });
    expect(mockAuth.resendCode).not.toHaveBeenCalled();
  });

  it("maps a rejected sign-in code to friendly copy", async () => {
    mockExistingAccount();
    mockAuth.signInWithEmailCode.mockResolvedValue({ status: "needsConfirmation" });
    mockAuth.confirmSignInCode.mockRejectedValue(new AuthError("codeMismatch", "raw message"));

    await render(<AuthScreen />);
    await requestEmailCode();
    await fireEvent.changeText(screen.getByTestId("verify-email-code-input"), "00000078");

    expect(screen.getByText("errors.codeMismatch")).toBeTruthy();
    expect(screen.queryByText("raw message")).toBeNull();
  });

  describe("a code that is no use any more", () => {
    const codeField = () => screen.getByTestId("verify-email-code-input");
    async function atTheCode() {
      mockExistingAccount();
      mockAuth.signInWithEmailCode.mockResolvedValue({ status: "codeSent" });
      await render(<AuthScreen />);
      await requestEmailCode();
    }

    it("leaves an empty field when it is refused, so the next one goes out whole", async () => {
      mockAuth.confirmSignInCode.mockRejectedValue(new AuthError("codeMismatch", "raw message"));
      await atTheCode();
      await fireEvent.changeText(codeField(), "11111111");

      expect(codeField().props.value).toBe("");
      expect(codeField().props.autoFocus).toBe(true);
      expect(screen.getByText("errors.codeMismatch")).toBeTruthy();

      await fireEvent.changeText(codeField(), "22222222");
      expect(mockAuth.confirmSignInCode).toHaveBeenLastCalledWith({ code: "22222222" });
    });

    it("leaves an empty field when another one is sent", async () => {
      await atTheCode();
      await fireEvent.changeText(codeField(), "1234");
      await fireEvent.press(screen.getByText("auth.resendCodeLink"));

      expect(codeField().props.value).toBe("");
    });

    it("keeps the digits when the request never got through", async () => {
      mockAuth.confirmSignInCode.mockRejectedValue(new AuthError("unknown", "Network error"));
      await atTheCode();
      await fireEvent.changeText(codeField(), "12345678");

      expect(codeField().props.value).toBe("12345678");
    });

    it("says the code ran out, not that a password is wrong", async () => {
      mockAuth.confirmSignInCode.mockRejectedValue(new AuthError("incorrectCredentials", "Invalid session for the user."));
      await atTheCode();
      await fireEvent.changeText(codeField(), "12345678");

      expect(screen.getByText("errors.codeExpired")).toBeTruthy();
      expect(screen.queryByText("errors.incorrectCredentials")).toBeNull();
    });
  });

  describe("on Clerk, which has no email codes", () => {
    const ENV = ["EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY", "EXPO_PUBLIC_AUTH_PROVIDER"] as const;
    const before = ENV.map((name) => process.env[name]);
    beforeEach(() => {
      process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_x";
      process.env.EXPO_PUBLIC_AUTH_PROVIDER = "clerk";
    });
    afterEach(() => {
      ENV.forEach((name, index) => {
        if (before[index] === undefined) delete process.env[name];
        else process.env[name] = before[index];
      });
    });

    it("asks for a password and promises no code", async () => {
      mockAuth.signIn.mockRejectedValue(new AuthError("incorrectCredentials", "raw message"));
      await render(<AuthScreen />);

      expect(screen.queryByTestId("sign-in-email-code-button")).toBeNull();
      expect(screen.queryByTestId("sign-in-use-code-button")).toBeNull();
      await fireEvent.changeText(screen.getByTestId("sign-in-email-input"), EMAIL);
      await fireEvent.changeText(screen.getByTestId("sign-in-password-input"), PASSWORD);
      await fireEvent.press(screen.getByTestId("sign-in-submit-button"));
      expect(screen.getByText("errors.incorrectCredentialsNoCode")).toBeTruthy();

      await fireEvent.press(screen.getByText("auth.signUp"));
      expect(screen.queryByTestId("sign-up-passwordless-button")).toBeNull();
      expect(screen.getByTestId("sign-up-password-input")).toBeTruthy();
    });
  });

  it("returns to sign-in from the code view", async () => {
    mockExistingAccount();
    mockAuth.signInWithEmailCode.mockResolvedValue({ status: "needsConfirmation" });

    await render(<AuthScreen />);
    await requestEmailCode();

    await fireEvent.press(screen.getByText("auth.useDifferentEmail"));

    expect(screen.getByTestId("sign-in-email-code-button")).toBeTruthy();
  });

  describe("Continue with email", () => {
    it("starts no sign-up for someone whose session turns out to exist", async () => {
      const initialize = useAuthStore.getState().initialize;
      useAuthStore.setState({
        state: "loading",
        initialize: async () => useAuthStore.setState({ state: "authenticated" }),
      });
      const onAuthenticated = jest.fn();
      await render(<AuthScreen onAuthenticated={onAuthenticated} />);

      await requestEmailCode();

      expect(onAuthenticated).toHaveBeenCalledTimes(1);
      expect(mockAuth.signUp).not.toHaveBeenCalled();
      useAuthStore.setState({ initialize });
    });

    it("creates an account for an unknown email and confirms it before any sign-in code", async () => {
      mockAuth.signUp.mockResolvedValue({ status: "needsConfirmation" });
      mockAuth.confirmSignUp.mockResolvedValue({ status: "complete", autoSignedIn: false });
      mockAuth.signInWithEmailCode.mockResolvedValue({ status: "needsConfirmation" });

      await render(<AuthScreen />);
      await requestEmailCode();

      // Existence hiding makes a sign-in code request for an unknown address a
      // silent no-op, so the sign-up is what sends the first email.
      expect(mockAuth.signUp).toHaveBeenCalledWith({ email: EMAIL });
      expect(screen.getByText("auth.verifyEmailButton")).toBeTruthy();
      expect(mockAuth.signInWithEmailCode).not.toHaveBeenCalled();

      await fireEvent.changeText(screen.getByTestId("verify-email-code-input"), "654321");

      expect(mockAuth.confirmSignUp).toHaveBeenCalledWith({ email: EMAIL, code: "654321" });
      expect(mockAuth.signInWithEmailCode).toHaveBeenCalledWith({ email: EMAIL });
      expect(screen.getByText("auth.signInWithCodeButton")).toBeTruthy();
    });

    it("sends a sign-in code to a known address", async () => {
      mockExistingAccount();
      mockAuth.signInWithEmailCode.mockResolvedValue({ status: "needsConfirmation" });

      await render(<AuthScreen />);
      await requestEmailCode();

      expect(mockAuth.signInWithEmailCode).toHaveBeenCalledWith({ email: EMAIL });
      expect(screen.getByText("auth.signInWithCodeButton")).toBeTruthy();
      expect(screen.queryByText("exists")).toBeNull();
    });

    it("resends the confirmation code for a known but unconfirmed address", async () => {
      mockExistingAccount();
      mockAuth.signInWithEmailCode
        .mockRejectedValueOnce(new AuthError("userNotConfirmed", "not confirmed"))
        .mockResolvedValueOnce({ status: "needsConfirmation" });
      mockAuth.confirmSignUp.mockResolvedValue({ status: "complete", autoSignedIn: false });

      await render(<AuthScreen />);
      await requestEmailCode();

      expect(mockAuth.resendCode).toHaveBeenCalledWith(EMAIL);
      expect(screen.getByText("auth.verifyEmailButton")).toBeTruthy();

      await fireEvent.changeText(screen.getByTestId("verify-email-code-input"), "654321");

      // Confirmation leads to a sign-in code, not the password view.
      expect(mockAuth.signIn).not.toHaveBeenCalled();
      expect(mockAuth.signInWithEmailCode).toHaveBeenNthCalledWith(2, { email: EMAIL });
      expect(screen.getByText("auth.signInWithCodeButton")).toBeTruthy();
    });

    it("requests a sign-in code directly when passwordless sign-up is unsupported", async () => {
      mockAuth.signUp.mockRejectedValue(new AuthError("unsupported", "no passwordless"));
      mockAuth.signInWithEmailCode.mockRejectedValue(
        new AuthError("unsupported", "Email codes need Cognito."),
      );

      await render(<AuthScreen />);
      await requestEmailCode();

      expect(mockAuth.signInWithEmailCode).toHaveBeenCalledWith({ email: EMAIL });
      // The same message the code request surfaced before Continue existed.
      expect(screen.getByText("Email codes need Cognito.")).toBeTruthy();
      expect(screen.queryByText("no passwordless")).toBeNull();
    });

    it("maps a rate-limited sign-up to friendly copy", async () => {
      mockAuth.signUp.mockRejectedValue(new AuthError("limitExceeded", "raw message"));

      await render(<AuthScreen />);
      await requestEmailCode();

      expect(screen.getByText("errors.tooManyAttempts")).toBeTruthy();
      expect(mockAuth.signInWithEmailCode).not.toHaveBeenCalled();
    });

    it("returns to sign-in when the email is changed during confirmation", async () => {
      mockAuth.signUp.mockResolvedValue({ status: "needsConfirmation" });

      await render(<AuthScreen />);
      await requestEmailCode();
      await fireEvent.press(screen.getByText("auth.useDifferentEmail"));

      expect(screen.getByTestId("sign-in-email-code-button")).toBeTruthy();
      expect(screen.queryByTestId("sign-up-passwordless-button")).toBeNull();
    });
  });

  describe("social sign-in", () => {
    const SOCIAL_ENV = {
      EXPO_PUBLIC_AUTH_PROVIDER: "cognito",
      EXPO_PUBLIC_USER_POOL_ID: "us-east-1_abc",
      EXPO_PUBLIC_USER_POOL_CLIENT_ID: "client123",
      EXPO_PUBLIC_COGNITO_DOMAIN: "auth.example.com",
      EXPO_PUBLIC_AUTH_SOCIAL_PROVIDERS: "google,apple",
    } as const;
    const original: Record<string, string | undefined> = {};

    beforeEach(() => {
      for (const [key, value] of Object.entries(SOCIAL_ENV)) {
        original[key] = process.env[key];
        process.env[key] = value;
      }
    });

    afterEach(() => {
      for (const key of Object.keys(SOCIAL_ENV)) {
        if (original[key] === undefined) delete process.env[key];
        else process.env[key] = original[key];
      }
    });

    it("hides the buttons when the env lists no providers", async () => {
      delete process.env.EXPO_PUBLIC_AUTH_SOCIAL_PROVIDERS;

      await render(<AuthScreen />);

      expect(screen.queryByTestId("sign-in-social-google-button")).toBeNull();
    });

    it("starts the redirect and shows a pending state", async () => {
      // The redirect leaves the app; the session comes back through the store,
      // so the promise resolving is not the same thing as being signed in.
      await render(<AuthScreen />);

      await fireEvent.press(screen.getByTestId("sign-in-social-google-button"));

      expect(mockAuth.signInWithProvider).toHaveBeenCalledWith("google");
      expect(screen.getByText("auth.socialSignInPending")).toBeTruthy();
    });

    it("surfaces a redirect that fails after leaving the app", async () => {
      await render(<AuthScreen />);
      await fireEvent.press(screen.getByTestId("sign-in-social-apple-button"));
      expect(mockAuth.signInWithProvider).toHaveBeenCalledWith("apple");

      // What a `signInWithRedirect_failure` Hub event turns into. Twice: the second says the same.
      const fail = () => act(async () => useAuthStore.getState().setError("errors.signInUnfinished"));
      await fail();
      expect(screen.getByText("errors.signInUnfinished")).toBeTruthy();
      expect(screen.queryByText("auth.socialSignInPending")).toBeNull();

      await fireEvent.press(screen.getByTestId("sign-in-social-apple-button"));
      expect(screen.queryByText("errors.signInUnfinished")).toBeNull();
      await fail();
      expect(screen.getByText("errors.signInUnfinished")).toBeTruthy();
      expect(screen.queryByText("auth.socialSignInPending")).toBeNull();
    });

    it("reports a redirect that never launched", async () => {
      mockAuth.signInWithProvider.mockRejectedValue(
        new AuthError("unsupported", "Set EXPO_PUBLIC_COGNITO_DOMAIN first."),
      );

      await render(<AuthScreen />);
      await fireEvent.press(screen.getByTestId("sign-in-social-google-button"));

      expect(screen.getByText("Set EXPO_PUBLIC_COGNITO_DOMAIN first.")).toBeTruthy();
      expect(screen.queryByText("auth.socialSignInPending")).toBeNull();
    });
  });

  it("sends a new sign-up to verification when confirmation is required", async () => {
    mockAuth.signUp.mockResolvedValue({ status: "needsConfirmation" });
    mockAuth.confirmSignUp.mockResolvedValue({ status: "complete", autoSignedIn: true });
    const onAuthenticated = jest.fn();

    await render(<AuthScreen initialView="sign-up" onAuthenticated={onAuthenticated} />);
    await submitPasswordSignUp();

    expect(mockAuth.signUp).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD });
    expect(screen.getByTestId("verify-email-code-input")).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("verify-email-code-input"), "654321");

    expect(mockAuth.confirmSignUp).toHaveBeenCalledWith({ email: EMAIL, code: "654321" });
    // No stored password on this path — auto sign-in is what authenticates.
    expect(mockAuth.signIn).not.toHaveBeenCalled();
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
  });

  it("returns a completed sign-up without a session to the sign-in view", async () => {
    mockAuth.signUp.mockResolvedValue({ status: "complete" });
    const onAuthenticated = jest.fn();

    await render(<AuthScreen initialView="sign-up" onAuthenticated={onAuthenticated} />);
    await submitPasswordSignUp();

    expect(onAuthenticated).not.toHaveBeenCalled();
    expect(screen.getByTestId("sign-in-email-code-button")).toBeTruthy();
  });

  it("returns to sign-up when the email is changed during sign-up confirmation", async () => {
    mockAuth.signUp.mockResolvedValue({ status: "needsConfirmation" });

    await render(<AuthScreen initialView="sign-up" />);
    await submitPasswordlessSignUp();
    await fireEvent.press(screen.getByText("auth.useDifferentEmail"));

    expect(screen.getByTestId("sign-up-passwordless-button")).toBeTruthy();
  });

  it("maps sign-up error codes to friendly copy", async () => {
    mockAuth.signUp.mockRejectedValue(new AuthError("userExists", "raw message"));

    await render(<AuthScreen initialView="sign-up" />);
    await submitPasswordSignUp();

    expect(screen.getByText("errors.userExists")).toBeTruthy();
  });

  describe("passwordless sign-up", () => {
    it("creates the account with no password and verifies it by email code", async () => {
      mockAuth.signUp.mockResolvedValue({ status: "needsConfirmation" });
      mockAuth.confirmSignUp.mockResolvedValue({ status: "complete", autoSignedIn: true });
      const onAuthenticated = jest.fn();

      await render(<AuthScreen initialView="sign-up" onAuthenticated={onAuthenticated} />);
      await submitPasswordlessSignUp();

      // No password field was ever rendered, so none is sent.
      expect(mockAuth.signUp).toHaveBeenCalledWith({ email: EMAIL });
      expect(screen.getByTestId("verify-email-code-input")).toBeTruthy();

      await fireEvent.changeText(screen.getByTestId("verify-email-code-input"), "654321");

      expect(mockAuth.confirmSignUp).toHaveBeenCalledWith({ email: EMAIL, code: "654321" });
      expect(onAuthenticated).toHaveBeenCalledTimes(1);
      expect(mockAuth.signInWithEmailCode).not.toHaveBeenCalled();
    });

    it("falls back to email-code sign-in when auto sign-in did not happen", async () => {
      mockAuth.signUp.mockResolvedValue({ status: "needsConfirmation" });
      mockAuth.confirmSignUp.mockResolvedValue({ status: "complete", autoSignedIn: false });
      mockAuth.signInWithEmailCode.mockResolvedValue({ status: "needsConfirmation" });
      mockAuth.confirmSignInCode.mockResolvedValue({ status: "complete" });
      const onAuthenticated = jest.fn();

      await render(<AuthScreen initialView="sign-up" onAuthenticated={onAuthenticated} />);
      await submitPasswordlessSignUp();
      await fireEvent.changeText(screen.getByTestId("verify-email-code-input"), "654321");

      // The account has no password, so the password sign-in view would be a dead
      // end: a sign-in code goes out for the same address instead.
      expect(mockAuth.signIn).not.toHaveBeenCalled();
      expect(mockAuth.signInWithEmailCode).toHaveBeenCalledWith({ email: EMAIL });
      expect(screen.getByText("auth.signInWithCodeButton")).toBeTruthy();

      await fireEvent.changeText(screen.getByTestId("verify-email-code-input"), "12345678");

      expect(mockAuth.confirmSignInCode).toHaveBeenCalledWith({ code: "12345678" });
      expect(onAuthenticated).toHaveBeenCalledTimes(1);
    });

    it("keeps a failed code request visible on the sign-in code view", async () => {
      mockAuth.signUp.mockResolvedValue({ status: "needsConfirmation" });
      mockAuth.confirmSignUp.mockResolvedValue({ status: "complete", autoSignedIn: false });
      mockAuth.signInWithEmailCode.mockRejectedValue(
        new AuthError("limitExceeded", "raw message"),
      );

      await render(<AuthScreen initialView="sign-up" />);
      await submitPasswordlessSignUp();
      await fireEvent.changeText(screen.getByTestId("verify-email-code-input"), "654321");

      expect(screen.getByText("errors.tooManyAttempts")).toBeTruthy();
    });

    it("requests a sign-in code when an auto-confirmed pool leaves no session", async () => {
      mockAuth.signUp.mockResolvedValue({ status: "complete" });
      mockAuth.signInWithEmailCode.mockResolvedValue({ status: "needsConfirmation" });

      await render(<AuthScreen initialView="sign-up" />);
      await submitPasswordlessSignUp();

      expect(mockAuth.signInWithEmailCode).toHaveBeenCalledWith({ email: EMAIL });
      expect(screen.getByText("auth.signInWithCodeButton")).toBeTruthy();
    });

    it("surfaces a pool that does not allow passwordless sign-up", async () => {
      mockAuth.signUp.mockRejectedValue(
        new AuthError("unsupported", "This pool needs EMAIL_OTP as a first auth factor."),
      );

      await render(<AuthScreen initialView="sign-up" />);
      await submitPasswordlessSignUp();

      expect(
        screen.getByText("This pool needs EMAIL_OTP as a first auth factor."),
      ).toBeTruthy();
      // Still on the sign-up view, so the user can add a password instead.
      expect(screen.getByTestId("sign-up-add-password-button")).toBeTruthy();
    });
  });

  it("moves to the reset view with the pending email when a code is sent", async () => {
    mockAuth.forgotPassword.mockResolvedValue({ status: "codeSent" });

    await render(<AuthScreen initialView="forgot-password" />);
    await fireEvent.changeText(screen.getByTestId("forgot-password-email-input"), EMAIL);
    await fireEvent.press(screen.getByTestId("forgot-password-submit-button"));

    expect(mockAuth.forgotPassword).toHaveBeenCalledWith(EMAIL);
    expect(
      screen.getByText("auth.resetCodeSentTo"),
    ).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("reset-password-code-input"), "123456");
    await fireEvent.changeText(screen.getByTestId("reset-password-password-input"), PASSWORD);
    await fireEvent.changeText(
      screen.getByTestId("reset-password-confirm-password-input"),
      PASSWORD,
    );
    await fireEvent.press(screen.getByTestId("reset-password-submit-button"));

    expect(mockAuth.resetPassword).toHaveBeenCalledWith({
      email: EMAIL,
      code: "123456",
      newPassword: PASSWORD,
    });
  });

  it("shows the check-your-email state when no reset code is expected", async () => {
    mockAuth.forgotPassword.mockResolvedValue({ status: "done" });

    await render(<AuthScreen initialView="forgot-password" />);
    await fireEvent.changeText(screen.getByTestId("forgot-password-email-input"), EMAIL);
    await fireEvent.press(screen.getByTestId("forgot-password-submit-button"));

    expect(screen.getByText("auth.checkYourEmail")).toBeTruthy();
  });

  it("does not reveal whether an account exists on forgot-password", async () => {
    mockAuth.forgotPassword.mockRejectedValue(new AuthError("userNotFound", "no such user"));

    await render(<AuthScreen initialView="forgot-password" />);
    await fireEvent.changeText(screen.getByTestId("forgot-password-email-input"), EMAIL);
    await fireEvent.press(screen.getByTestId("forgot-password-submit-button"));

    expect(screen.getByText("auth.checkYourEmail")).toBeTruthy();
    expect(screen.queryByText("no such user")).toBeNull();
  });

  it("maps reset-password error codes to friendly copy", async () => {
    mockAuth.forgotPassword.mockResolvedValue({ status: "codeSent" });
    mockAuth.resetPassword.mockRejectedValue(new AuthError("codeMismatch", "raw message"));

    await render(<AuthScreen initialView="forgot-password" />);
    await fireEvent.changeText(screen.getByTestId("forgot-password-email-input"), EMAIL);
    await fireEvent.press(screen.getByTestId("forgot-password-submit-button"));

    await fireEvent.changeText(screen.getByTestId("reset-password-code-input"), "123456");
    await fireEvent.changeText(screen.getByTestId("reset-password-password-input"), PASSWORD);
    await fireEvent.changeText(
      screen.getByTestId("reset-password-confirm-password-input"),
      PASSWORD,
    );
    await fireEvent.press(screen.getByTestId("reset-password-submit-button"));

    expect(screen.getByText("errors.codeMismatch")).toBeTruthy();
  });

  it("resends the verification code from the verify view", async () => {
    mockAuth.signIn.mockResolvedValue({ status: "needsConfirmation" });

    await render(<AuthScreen />);
    await submitSignIn();
    expect(mockAuth.resendCode).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByText("auth.resendCodeLink"));

    expect(mockAuth.resendCode).toHaveBeenNthCalledWith(2, EMAIL);
  });

  describe("one request at a time", () => {
    /** A request that stays out until `done`. */
    const pending = () => {
      let done: (value: unknown) => void = () => {};
      return { promise: new Promise((resolve) => (done = resolve)), done: (value?: unknown) => done(value) };
    };
    const codeField = () => screen.getByTestId("verify-email-code-input");

    it("the last digit, the return key and the button send a code once", async () => {
      mockExistingAccount();
      mockAuth.signInWithEmailCode.mockResolvedValue({ status: "needsConfirmation" });
      const confirming = pending();
      mockAuth.confirmSignInCode.mockReturnValue(confirming.promise);
      await render(<AuthScreen />);
      await requestEmailCode();

      const { onSubmitEditing } = codeField().props;
      const { onPress, onClick } = screen.getByTestId("verify-email-submit-button").props;
      await fireEvent.changeText(codeField(), "12345678");
      // Handlers of the render before the tap, as two events in one frame reach them.
      await act(async () => {
        onSubmitEditing?.({ nativeEvent: { text: "12345678" } });
        (onPress ?? onClick)?.({ nativeEvent: {}, stopPropagation: () => {} });
      });
      expect(mockAuth.confirmSignInCode).toHaveBeenCalledTimes(1);
      await act(async () => confirming.done({ status: "complete" }));
    });

    it("no code goes out while a new one is on its way", async () => {
      mockExistingAccount();
      mockAuth.signInWithEmailCode.mockResolvedValueOnce({ status: "needsConfirmation" });
      mockAuth.confirmSignInCode.mockResolvedValue({ status: "complete" });
      await render(<AuthScreen />);
      await requestEmailCode();

      const { onChangeText } = codeField().props;
      mockAuth.signInWithEmailCode.mockImplementationOnce(async () => {
        onChangeText("12345678");
        return { status: "needsConfirmation" };
      });
      await fireEvent.press(screen.getByText("auth.resendCodeLink"));
      expect(mockAuth.confirmSignInCode).not.toHaveBeenCalled();

      await fireEvent.changeText(codeField(), "87654321");
      expect(mockAuth.confirmSignInCode).toHaveBeenCalledWith({ code: "87654321" });
    });

    it("a resend that was left out starts no wait", async () => {
      await render(<VerifyEmailForm email={EMAIL} onResendCode={async () => false} />);
      await fireEvent.press(screen.getByText("auth.resendCodeLink"));
      expect(screen.getByText("auth.resendCodeLink")).toBeTruthy();
    });

    it("a resend that failed can be tried again at once; one that worked waits", async () => {
      mockExistingAccount();
      mockAuth.signInWithEmailCode.mockResolvedValue({ status: "needsConfirmation" });
      await render(<AuthScreen />);
      await requestEmailCode();
      mockAuth.signInWithEmailCode.mockRejectedValueOnce(new AuthError("limitExceeded", "raw"));
      await fireEvent.press(screen.getByText("auth.resendCodeLink"));
      expect(screen.getByText("errors.tooManyAttempts")).toBeTruthy();
      await fireEvent.press(screen.getByText("auth.resendCodeLink"));
      expect(mockAuth.signInWithEmailCode).toHaveBeenCalledTimes(3);
      expect(screen.queryByText("auth.resendCodeLink")).toBeNull();
    });

    it("the code field and its button rest while a new code is on its way", async () => {
      await render(<VerifyEmailForm email={EMAIL} resending />);
      expect(codeField().props.editable).toBe(false);
      expect(screen.getByTestId("verify-email-submit-button")).toBeDisabled();
    });
  });

  it("says why the person is back at sign-in, in words of our own only", async () => {
    useAuthStore.setState({ error: "errors.sessionExpired" });
    const { unmount } = await render(<AuthScreen />);
    expect(screen.getByText("errors.sessionExpired")).toBeTruthy();
    await unmount();
    useAuthStore.setState({ error: "raw provider words" });
    await render(<AuthScreen />);
    expect(screen.queryByText("raw provider words")).toBeNull();
  });

  it("signed in but unread after a verified email stays put and says so", async () => {
    mockAuth.signIn.mockResolvedValueOnce({ status: "needsConfirmation" });
    mockAuth.confirmSignUp.mockResolvedValue({ status: "complete", autoSignedIn: false });
    mockAuth.signIn.mockRejectedValueOnce(new AuthError("sessionUnread", "raw message"));
    const onAuthenticated = jest.fn();
    await render(<AuthScreen onAuthenticated={onAuthenticated} />);
    await submitSignIn();
    await fireEvent.changeText(screen.getByTestId("verify-email-code-input"), "123456");
    expect(screen.getByText("errors.sessionUnread")).toBeTruthy();
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  it("keeps development logging behind logDev", () => {
    const source = fs.readFileSync(path.join(__dirname, "../AuthScreen.tsx"), "utf-8");

    expect(source).not.toMatch(/\bconsole\.log\(/);
  });
});

describe("the form title on web", () => {
  const realOS = Platform.OS;
  beforeEach(() => {
    Platform.OS = "web";
  });
  afterEach(() => {
    Platform.OS = realOS;
  });

  it.each([
    ["the page's h1 by default", undefined, 1],
    ["an h2 under a page with its own title", 2 as const, 2],
  ])("is %s", async (_name, titleLevel, level) => {
    await render(<AuthScreen titleLevel={titleLevel} />);
    // The panel's own heading comes after it, always one a page may have more of.
    expect(screen.getAllByRole("header").map((node) => node.props["aria-level"])).toEqual([level, 2]);
  });
});
