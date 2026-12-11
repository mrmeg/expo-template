import { useCallback, useReducer } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { router, useLoaderData } from "expo-router";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { spacing } from "@mrmeg/expo-ui/constants";
import { Button, ButtonIcon, ButtonText } from "@mrmeg/expo-ui/components/Button";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@mrmeg/expo-ui/components/Item";
import {
  SansSerifBoldText,
  SansSerifText,
} from "@mrmeg/expo-ui/components/StyledText";
import { Seo } from "@/client/components/Seo";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import type { serverAlphaLoader } from "@/client/features/server-alpha/loader";
import type { TemplateServerCatalog } from "@/server/api/template/examples";
import type { TemplateServerStatus } from "@/server/api/template/status";

type TemplateEchoResponse = {
  body: unknown;
  echoedAt: string;
  status: TemplateServerStatus;
};

/** The three client requests the demo makes, named for the failure state. */
type ApiRequest = "status" | "catalog" | "echo";

type ApiDemoState = {
  apiStatus: TemplateServerStatus | null;
  apiCatalog: TemplateServerCatalog | null;
  echoResult: TemplateEchoResponse | null;
  apiLoading: boolean;
  catalogLoading: boolean;
  echoLoading: boolean;
  /** The last request that failed, until it or another request succeeds. */
  failure: { request: ApiRequest; message: string } | null;
};

type ApiDemoAction =
  | { type: "apiStatusLoading"; loading: boolean }
  | { type: "apiStatusLoaded"; apiStatus: TemplateServerStatus }
  | { type: "apiCatalogLoading"; loading: boolean }
  | { type: "apiCatalogLoaded"; apiCatalog: TemplateServerCatalog }
  | { type: "echoLoading"; loading: boolean }
  | { type: "echoLoaded"; echoResult: TemplateEchoResponse }
  | { type: "failed"; request: ApiRequest; message: string };

const INITIAL_API_DEMO_STATE: ApiDemoState = {
  apiStatus: null,
  apiCatalog: null,
  echoResult: null,
  apiLoading: false,
  catalogLoading: false,
  echoLoading: false,
  failure: null,
};

function apiDemoReducer(state: ApiDemoState, action: ApiDemoAction): ApiDemoState {
  switch (action.type) {
  case "apiStatusLoading":
    return { ...state, apiLoading: action.loading };
  case "apiStatusLoaded":
    return { ...state, apiStatus: action.apiStatus, apiLoading: false, failure: null };
  case "apiCatalogLoading":
    return { ...state, catalogLoading: action.loading };
  case "apiCatalogLoaded":
    return { ...state, apiCatalog: action.apiCatalog, catalogLoading: false, failure: null };
  case "echoLoading":
    return { ...state, echoLoading: action.loading };
  case "echoLoaded":
    return { ...state, echoResult: action.echoResult, echoLoading: false, failure: null };
  case "failed":
    return { ...state, failure: { request: action.request, message: action.message } };
  }
}

const REQUEST_LABELS: Record<ApiRequest, string> = {
  status: "Refresh status",
  catalog: "Load catalog",
  echo: "POST echo",
};

/** Fetch JSON, treating a non-2xx answer as a failure like a network error. */
async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init);
  if (!response.ok) {
    throw new Error(`${input} responded ${response.status}`);
  }
  return (await response.json()) as T;
}

function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The overview loader only has a source on web, where the server renders the
 * route and serves `/_expo/loaders/server-alpha`. Native has no server origin
 * (`origin: ""` in app.config.ts), so `useLoaderData` there would fetch a
 * relative URL and throw during render. Native gets a notice instead and never
 * calls the hook; `Platform.OS` is constant, so the branch is stable.
 */
export default function ServerAlphaDemo() {
  return Platform.OS === "web" ? <ServerAlphaWebDemo /> : <ServerAlphaNativeNotice />;
}

function ServerAlphaNativeNotice() {
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  // Centred under the header when it fits; scrolls when it does not (a
  // large text size), instead of overflowing up under the header.
  return (
    <Screen
      edges={["bottom"]}
      scroll
      scrollComponent={NativeHeaderScrollView}
      contentContainerStyle={styles.nativeContent}
    >
      <EmptyState
        icon="server"
        title="Server features run on web"
        description="Data loaders, API routes, and middleware need the template's web server. Open this demo in the web build to see them."
      />
    </Screen>
  );
}

function ServerAlphaWebDemo() {
  const catalog = useLoaderData<typeof serverAlphaLoader>();
  const { status, examples } = catalog;
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const [apiDemo, dispatchApiDemo] = useReducer(
    apiDemoReducer,
    INITIAL_API_DEMO_STATE
  );
  const {
    apiStatus,
    apiCatalog,
    echoResult,
    apiLoading,
    catalogLoading,
    echoLoading,
    failure,
  } = apiDemo;

  const refreshApiStatus = useCallback(async () => {
    dispatchApiDemo({ type: "apiStatusLoading", loading: true });
    try {
      dispatchApiDemo({
        type: "apiStatusLoaded",
        apiStatus: await fetchJson<TemplateServerStatus>("/api/template/status"),
      });
    } catch (error) {
      dispatchApiDemo({ type: "failed", request: "status", message: failureMessage(error) });
    } finally {
      dispatchApiDemo({ type: "apiStatusLoading", loading: false });
    }
  }, []);

  const refreshApiCatalog = useCallback(async () => {
    dispatchApiDemo({ type: "apiCatalogLoading", loading: true });
    try {
      dispatchApiDemo({
        type: "apiCatalogLoaded",
        apiCatalog: await fetchJson<TemplateServerCatalog>("/api/template/examples"),
      });
    } catch (error) {
      dispatchApiDemo({ type: "failed", request: "catalog", message: failureMessage(error) });
    } finally {
      dispatchApiDemo({ type: "apiCatalogLoading", loading: false });
    }
  }, []);

  const postEchoSample = useCallback(async () => {
    dispatchApiDemo({ type: "echoLoading", loading: true });
    try {
      dispatchApiDemo({
        type: "echoLoaded",
        echoResult: await fetchJson<TemplateEchoResponse>("/api/template/echo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "ui-demo",
            exampleCount: examples.length,
            source: "server-alpha-screen",
          }),
        }),
      });
    } catch (error) {
      dispatchApiDemo({ type: "failed", request: "echo", message: failureMessage(error) });
    } finally {
      dispatchApiDemo({ type: "echoLoading", loading: false });
    }
  }, [examples.length]);

  const retryFailed = () => {
    if (!failure) return;
    if (failure.request === "status") void refreshApiStatus();
    else if (failure.request === "catalog") void refreshApiCatalog();
    else void postEchoSample();
  };

  return (
    <Screen
      edges={[]}
      padded={false}
      scroll
      scrollComponent={NativeHeaderScrollView}
      contentContainerStyle={styles.content}
    >
      <Seo
        title="Expo Router server alpha - Expo Template"
        description="A template baseline for Expo Router API routes, middleware, and data loaders."
      />

      <View style={styles.header}>
        <SansSerifBoldText semantic="heading" style={styles.title}>
          Expo Router server alpha
        </SansSerifBoldText>
        <SansSerifText size="base" style={styles.subtitle}>
          API routes, data loaders, and middleware are enabled for new projects.
        </SansSerifText>
      </View>

      <ItemGroup title="Overview loader">
        <InfoRow label="Served at" value={status.servedAt} />
        <InfoRow label="Mode" value={status.runtime.mode} />
        <InfoRow label="Request path" value={status.request.path ?? "(static export)"} />
        <InfoRow label="Runtime origin" value={status.runtime.origin ?? "(not provided)"} />
        <InfoRow label="Environment" value={status.runtime.environment ?? "(default)"} />
      </ItemGroup>

      <ItemGroup title="Patterns">
        {examples.map((example) => (
          <Item key={example.id} onPress={() => router.push(example.route as never)}>
            <ItemContent>
              <ItemTitle>{example.label}</ItemTitle>
              <ItemDescription>{example.pattern}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Icon name="chevron-right" size={18} color="mutedForeground" />
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>

      <ItemGroup title="Matching API routes">
        <InfoRow label="Endpoint" value="/api/template/status" />
        <InfoRow label="Catalog endpoint" value="/api/template/examples" />
        <InfoRow label="POST endpoint" value="/api/template/echo" />
        <InfoRow label="Middleware header" value="X-Expo-Router-Middleware: 1" />
        <InfoRow label="Caching" value="Cache-Control: no-store" />
      </ItemGroup>

      <View style={styles.apiActions}>
        <Button
          preset="outline"
          size="sm"
          minTouchTarget
          onPress={refreshApiStatus}
          disabled={apiLoading}
          style={styles.actionButton}
        >
          <ButtonIcon name="refresh-cw" size={14} style={styles.actionIcon} />
          <ButtonText>{apiLoading ? "Refreshing…" : REQUEST_LABELS.status}</ButtonText>
        </Button>
        <Button
          preset="outline"
          size="sm"
          minTouchTarget
          onPress={refreshApiCatalog}
          disabled={catalogLoading}
          style={styles.actionButton}
        >
          <ButtonIcon name="list" size={14} style={styles.actionIcon} />
          <ButtonText>{catalogLoading ? "Loading…" : REQUEST_LABELS.catalog}</ButtonText>
        </Button>
        <Button
          preset="outline"
          size="sm"
          minTouchTarget
          onPress={postEchoSample}
          disabled={echoLoading}
          style={styles.actionButton}
        >
          <ButtonIcon name="send" size={14} style={styles.actionIcon} />
          <ButtonText>{echoLoading ? "Posting…" : REQUEST_LABELS.echo}</ButtonText>
        </Button>
      </View>

      {failure ? (
        <View style={styles.failure} testID="server-alpha-request-error">
          <EmptyState
            icon="triangle-exclamation-point"
            title={`${REQUEST_LABELS[failure.request]} failed`}
            description={`${failure.message}. Check that the web server is running, then try again.`}
            actionLabel="Try again"
            onAction={retryFailed}
          />
        </View>
      ) : null}

      {apiStatus || apiCatalog || echoResult ? (
        <ItemGroup title="Responses">
          {apiStatus ? <InfoRow label="Client fetched" value={apiStatus.servedAt} /> : null}
          {apiCatalog ? (
            <InfoRow
              label="Catalog fetched"
              value={`${apiCatalog.examples.length} patterns at ${apiCatalog.generatedAt}`}
            />
          ) : null}
          {echoResult ? (
            <InfoRow
              label="Echo response"
              value={`${echoResult.echoedAt}: ${JSON.stringify(echoResult.body)}`}
            />
          ) : null}
        </ItemGroup>
      ) : null}
    </Screen>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <Item>
      <ItemContent>
        <ItemTitle>{label}</ItemTitle>
        <ItemDescription>{value}</ItemDescription>
      </ItemContent>
    </Item>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    nativeContent: {
      flexGrow: 1,
      justifyContent: "center",
    },
    // No horizontal padding: the `ItemGroup` rows carry the screen's 16 pt
    // inset, so the header and the action row pad themselves.
    content: {
      gap: spacing.sectionSpacing,
      paddingVertical: spacing.md,
      paddingBottom: spacing.xxl,
    },
    header: {
      gap: spacing.xxs,
      paddingHorizontal: spacing.screenPadding,
    },
    title: {
      color: theme.colors.foreground,
    },
    subtitle: {
      color: theme.colors.mutedForeground,
    },
    apiActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.xs,
      paddingHorizontal: spacing.screenPadding,
    },
    actionButton: {
      alignSelf: "flex-start",
    },
    actionIcon: {
      marginRight: spacing.xs,
    },
    failure: {
      paddingHorizontal: spacing.screenPadding,
    },
  });

const themedStyles = createThemedStyles(createStyles);
