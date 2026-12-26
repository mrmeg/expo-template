import { useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { spacing } from "@mrmeg/expo-ui/constants";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import {
  Item,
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
import { SITE_NAME } from "@/client/lib/pageSeo";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import type { TemplateServerCatalog } from "@/server/api/template/examples";

const CATALOG_ENDPOINT = "/api/template/examples";

/**
 * This route has no loader on purpose. `expo export` runs loaders once at build
 * time and keys the payload by file path, so a param'd route's snapshot lands at
 * `_expo/loaders/.../[example]` while the browser asks for the substituted path
 * and gets a 404. Route params therefore drive a client fetch of the API route
 * that exposes the same catalog.
 */
type CatalogState =
  | { phase: "native" }
  | { phase: "loading" }
  | { phase: "ready"; catalog: TemplateServerCatalog }
  | { phase: "failed"; message: string };

export default function ServerAlphaExampleScreen() {
  const params = useLocalSearchParams<{ example?: string | string[] }>();
  const requestedExample = Array.isArray(params.example)
    ? params.example[0]
    : params.example ?? null;
  const [state, setState] = useState<CatalogState>(() =>
    Platform.OS === "web" ? { phase: "loading" } : { phase: "native" },
  );
  // Bumped by "Try again" to run the fetch once more.
  const [attempt, setAttempt] = useState(0);
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  const retry = () => {
    setState({ phase: "loading" });
    setAttempt((n) => n + 1);
  };

  useEffect(() => {
    if (Platform.OS !== "web") {
      return;
    }

    // No `setState({ phase: "loading" })` here: the lazy initial state starts
    // web in "loading", and `retry` sets it before bumping `attempt`.
    let cancelled = false;

    void (async () => {
      try {
        const response = await fetch(CATALOG_ENDPOINT);
        if (!response.ok) {
          throw new Error(`${CATALOG_ENDPOINT} responded ${response.status}`);
        }
        const catalog = (await response.json()) as TemplateServerCatalog;
        if (!cancelled) {
          setState({ phase: "ready", catalog });
        }
      } catch (error) {
        if (!cancelled) {
          setState({
            phase: "failed",
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const example =
    state.phase === "ready"
      ? state.catalog.examples.find((entry) => entry.id === requestedExample) ?? null
      : null;
  const title =
    example?.label ?? (state.phase === "ready" ? "Unknown server pattern" : "Server pattern");

  return (
    <Screen
      edges={[]}
      padded={false}
      scroll
      scrollComponent={NativeHeaderScrollView}
      contentContainerStyle={styles.content}
    >
      <Seo
        title={`${title} - ${SITE_NAME}`}
        description="Dynamic Expo Router route param example for the server-alpha template demo."
      />

      <View style={styles.header}>
        <SansSerifBoldText semantic="heading" style={styles.title}>{title}</SansSerifBoldText>
        <SansSerifText size="base" style={styles.subtitle}>
          Route params, a client fetch of the matching API route, and copyable code pointers.
        </SansSerifText>
      </View>

      {state.phase === "failed" ? (
        <View style={styles.error} testID="server-alpha-example-error">
          <EmptyState
            icon="triangle-exclamation-point"
            title="Couldn't load the catalog"
            description={`${state.message}. Check that the web server is running, then try again.`}
            actionLabel="Try again"
            onAction={retry}
          />
        </View>
      ) : null}

      {example ? (
        <>
          <ItemGroup title="Pattern">
            <InfoRow label="Route" value={example.route} />
            <InfoRow label="Loader endpoint" value={example.loaderPath ?? "(none)"} />
            <InfoRow label="API endpoint" value={example.apiPath ?? "(none)"} />
            <InfoRow label="Pattern" value={example.pattern} />
            <InfoRow label="Use case" value={example.useCase} />
          </ItemGroup>

          <ItemGroup title="Code pointers">
            {example.codePointers.map((pointer) => (
              <InfoRow key={pointer} label="File" value={pointer} />
            ))}
          </ItemGroup>
        </>
      ) : state.phase === "ready" ? (
        <ItemGroup title="Not found">
          <InfoRow label="Requested" value={String(requestedExample ?? "(missing)")} />
        </ItemGroup>
      ) : null}

      <ItemGroup title="Where this data comes from">
        <InfoRow label="Route param" value={String(requestedExample ?? "(missing)")} />
        <InfoRow label="Fetched from" value={CATALOG_ENDPOINT} />
        <InfoRow
          label="Why not a loader"
          value="A loader payload is a build-time snapshot keyed by the route file, so a param'd route would 404. Params read an API route instead."
        />
        {state.phase === "ready" ? (
          <>
            <InfoRow label="Served at" value={state.catalog.status.servedAt} />
            <InfoRow
              label="Request path"
              value={state.catalog.status.request.path ?? "(no request)"}
            />
            <InfoRow label="Mode" value={state.catalog.status.runtime.mode} />
          </>
        ) : null}
        {state.phase === "loading" ? (
          <InfoRow label="Status" value="Fetching the catalog…" />
        ) : null}
        {state.phase === "native" ? (
          <InfoRow
            label="Status"
            value="The catalog endpoint is relative, so this section only fills in on the web build."
          />
        ) : null}
      </ItemGroup>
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
    // No horizontal padding: the `ItemGroup` rows carry the screen's 16 pt
    // inset, so the header pads itself.
    content: {
      width: "100%",
      maxWidth: 640,
      alignSelf: "center",
      gap: spacing.sectionSpacing,
      paddingVertical: spacing.md,
      paddingBottom: spacing.xxl,
    },
    header: {
      gap: spacing.xxs,
      paddingHorizontal: spacing.screenPadding,
    },
    error: {
      paddingHorizontal: spacing.screenPadding,
    },
    title: {
      color: theme.colors.foreground,
    },
    subtitle: {
      color: theme.colors.mutedForeground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
