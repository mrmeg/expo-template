import { useEffect, useLayoutEffect, useState, type ErrorInfo, type ReactNode } from "react";
import { useUnstableGlobalHref } from "expo-router";
import { ErrorBoundary } from "@mrmeg/expo-ui/components/ErrorBoundary";
import { ErrorScreen, type ErrorScreenProps } from "@/client/components/ErrorScreen";
import Config from "@/client/config";
import { reloadPageAt } from "@/client/lib/reloadPage";
import { captureException } from "@/client/lib/sentry";
import {
  allowRetryReload,
  claimReloadFor,
  isChunkFailure,
  isReloadingFor,
} from "@/client/lib/staleChunkReload";

/** How long the page may take to go away before the error screen shows after all. */
const RELOAD_GRACE_MS = 5_000;

/**
 * The app's root error boundary: reports what it catches and shows
 * `ErrorScreen`. On web a lazy chunk that failed to load is handled apart, since
 * only a new document can fix it (`docs/error-tracking.md`, "Stale Chunks After
 * a Deploy").
 */
export function RootErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary
      catchErrors={Config.catchErrors}
      FallbackComponent={RootErrorScreen}
      onError={reportBoundaryError}
    >
      {children}
    </ErrorBoundary>
  );
}

function reportBoundaryError(error: Error, errorInfo: ErrorInfo) {
  // A stale chunk the page is reloading for is handled. One that comes back
  // after the reload, or that may not reload, is reported.
  if (isReloadingFor(error)) return;
  captureException(error, {
    contexts: {
      react: {
        componentStack: errorInfo.componentStack ?? undefined,
      },
    },
  });
}

function RootErrorScreen(props: ErrorScreenProps) {
  return isChunkFailure(props.error) ? <ChunkFailure {...props} /> : <ErrorScreen {...props} />;
}

/**
 * Reloads the page once for a stale chunk, drawing nothing meanwhile. When that
 * is not allowed (offline, already tried, storage blocked), the error screen,
 * whose "Try again" reloads: `resetError` cannot help, because `React.lazy`
 * keeps a failed load and throws it again on every render.
 *
 * Reloading here costs the user nothing more. The boundary has already taken
 * down the whole navigator, with anything typed into it.
 */
function ChunkFailure(props: ErrorScreenProps) {
  const { error, resetError } = props;
  const href = useUnstableGlobalHref();
  // The page that failed, in the router's words, from the first render: the
  // address bar may not show it yet, and the router can write another address
  // over it once its navigator is gone.
  const [address] = useState(() =>
    href.startsWith("/") ? href : `${location.pathname}${location.search}${location.hash}`
  );
  const [reloading, setReloading] = useState(true);

  // A layout effect, so the error screen never flashes before a reload, and so
  // the claim is made before the boundary's `onError` asks about it.
  useLayoutEffect(() => {
    if (!claimReloadFor(error)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the claim writes to storage, so it cannot run in render; a layout effect settles it before the first paint
      setReloading(false);
      return;
    }
    // After the router's own write to the address bar, queued by this commit.
    const reload = setTimeout(() => reloadPageAt(address), 0);
    const giveUp = setTimeout(() => setReloading(false), RELOAD_GRACE_MS);
    return () => {
      clearTimeout(reload);
      clearTimeout(giveUp);
    };
  }, [error, address]);

  // The browser's Back or Forward leaves the page that failed. The navigator has
  // to come up again to follow it, and offline this is the only way out.
  useEffect(() => {
    if (reloading) return;
    window.addEventListener("popstate", resetError);
    return () => window.removeEventListener("popstate", resetError);
  }, [reloading, resetError]);

  if (reloading) return null;
  return (
    <ErrorScreen
      {...props}
      description="This page couldn't load. Check your connection, then try again."
      resetError={() => {
        if (allowRetryReload(error)) reloadPageAt(address);
      }}
    />
  );
}
