/**
 * The media tab's non-grid states: what a signed-out person is told and where
 * its action goes, the fallback when auth is off, and the empty library's way
 * forward. Lives outside `app/` because Expo Router treats files there as
 * routes.
 */
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { MediaError } from "@mrmeg/expo-media/client";

import "@/test/mockTheme";

const mockNavigate = jest.fn();
const mockRefetch = jest.fn();
let mockListError: unknown = null;
let mockAuthEnabled = true;

// test/setup.ts mocks expo-router without the imperative `router`; this adds
// it on top of the same hooks so the sign-in action can be observed.
jest.mock("expo-router", () => ({
  router: { navigate: (href: unknown) => mockNavigate(href), push: jest.fn(), back: jest.fn() },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true, setParams: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => ({}),
  useSegments: () => [],
  usePathname: () => "/",
  useRootNavigationState: () => undefined,
  useNavigation: () => ({ getParent: () => ({ setOptions: jest.fn() }), setOptions: jest.fn() }),
  useFocusEffect: () => {},
  Link: "Link",
  Stack: { Screen: "Screen" },
  Redirect: "Redirect",
}));

jest.mock("@/client/features/app/isAuthEnabled", () => ({
  isAuthEnabled: () => mockAuthEnabled,
}));

jest.mock("expo-image", () => ({ Image: () => null }));

jest.mock("@/client/features/media/mediaClient", () => {
  const idle = { mutateAsync: jest.fn(), isPending: false };
  const list = () => ({
    data: mockListError ? undefined : { items: [], totalCount: 0 },
    isLoading: false,
    isRefetching: false,
    error: mockListError,
    refetch: mockRefetch,
  });
  return {
    isMediaOriginUnconfigured: false,
    mediaQueryHooks: {
      useMediaList: list,
      useSignedUrls: () => ({ data: { urls: {} } }),
      usePairedVideoList: () => ({
        data: mockListError ? undefined : { videos: [], orphanThumbnails: [] },
        isLoading: false,
        isRefetching: false,
        error: mockListError,
        refetch: mockRefetch,
      }),
      useMediaDelete: () => idle,
      useMediaDeleteBatch: () => idle,
      useMediaUpload: () => idle,
    },
  };
});

jest.mock("@mrmeg/expo-media/picker", () => ({
  useMediaPicker: () => ({ pick: jest.fn(), picking: false, permission: null }),
}));

jest.mock("@mrmeg/expo-media/upload-queue", () => ({
  useVideoThumbnailBackfill: () => ({ run: jest.fn(), running: false, progress: { done: 0, failed: 0, total: 0 }, results: [] }),
  useUploadQueue: () => ({
    items: [],
    add: jest.fn(),
    retry: jest.fn(),
    remove: jest.fn(),
    clearFinished: jest.fn(),
    clear: jest.fn(),
    isActive: false,
    counts: { queued: 0, processing: 0, uploading: 0, done: 0, failed: 0 },
  }),
}));

jest.mock("@/client/components/LazyMediaViewer", () => ({ LazyMediaViewer: () => null }));

import MediaScreen from "@/app/(main)/(tabs)/media";

beforeEach(() => {
  jest.clearAllMocks();
  mockListError = null;
  mockAuthEnabled = true;
});

describe("media tab states", () => {
  it("tells a signed-out person what signing in gives and sends them to sign in", async () => {
    mockListError = new MediaError({ kind: "unauthorized" });
    await render(<MediaScreen />);

    const state = within(screen.getByTestId("media-auth-required"));
    expect(state.getByText("Sign in to see your media")).toBeTruthy();
    expect(state.getByText(/Sign in to upload, view, and delete them/)).toBeTruthy();

    await fireEvent.press(state.getByRole("button", { name: "Sign in" }));
    expect(mockNavigate).toHaveBeenCalledWith("/(main)/(tabs)/profile");
  });

  it("offers a retry, not sign-in, when auth is off", async () => {
    mockAuthEnabled = false;
    mockListError = new MediaError({ kind: "unauthorized" });
    await render(<MediaScreen />);

    const state = within(screen.getByTestId("media-auth-required"));
    expect(state.queryByRole("button", { name: "Sign in" })).toBeNull();

    await fireEvent.press(state.getByRole("button", { name: "Try again" }));
    expect(mockRefetch).toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("gives an empty library an upload action", async () => {
    await render(<MediaScreen />);

    const state = within(screen.getByTestId("media-empty"));
    expect(state.getByText("No files yet")).toBeTruthy();
    expect(state.getByRole("button", { name: "Upload media" })).toBeTruthy();
  });
});
