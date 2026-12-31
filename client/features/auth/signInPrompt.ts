/**
 * Sign-in over the page that asked for it. A signed-out screen calls
 * `openSignIn`; the forms open in a dialog on a wide web window and in a sheet
 * everywhere else, and the person is still on that screen once they are in.
 *
 * `SignInPromptHost` (in `client/features/app`) draws it. This module holds only
 * the request, so a screen can ask without loading the forms.
 */
import { create } from "zustand";

interface SignInPromptState {
  open: boolean;
  /** Counts openings, so each starts at the first step. 0: never asked. */
  opening: number;
  /** The first step's heading, in the words of the screen that asked. */
  title?: string;
}

export const useSignInPrompt = create<SignInPromptState>(() => ({ open: false, opening: 0 }));

/** `title` says what signing in is for here ("Sign in to see your tasks"). */
export function openSignIn(title?: string): void {
  useSignInPrompt.setState((current) => ({ open: true, opening: current.opening + 1, title }));
}

export function closeSignIn(): void {
  useSignInPrompt.setState({ open: false });
}
