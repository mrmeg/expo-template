import { lazy, Suspense } from "react";
import { useSignInPrompt } from "@/client/features/auth/signInPrompt";

// The forms' one split point; see `@/client/features/auth/components`.
const SignInPrompt = lazy(async () => ({
  default: (await import("@/client/features/auth/components")).SignInPrompt,
}));

/** Draws what `openSignIn` asks for. Nothing, and no download, until the first call. */
export function SignInPromptHost() {
  const opening = useSignInPrompt((state) => state.opening);
  if (opening === 0) return null;
  return (
    <Suspense fallback={null}>
      <SignInPrompt key={opening} />
    </Suspense>
  );
}
