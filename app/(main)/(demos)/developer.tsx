import { useReducer, useCallback, useState } from "react";
import {
  View,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";
import { router } from "expo-router";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import {
  SansSerifText,
  SansSerifBoldText,
  MonoText,
} from "@mrmeg/expo-ui/components/StyledText";
import { Button, ButtonIcon, ButtonText } from "@mrmeg/expo-ui/components/Button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@mrmeg/expo-ui/components/Dialog";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import {
  Item,
  ItemGroup,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@mrmeg/expo-ui/components/Item";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import Config from "@/client/config";
import { getAuthProvider } from "@/client/features/auth/provider";
import { getAllKeys, load, clear } from "@/client/lib/storage";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import Constants from "expo-constants";
import { routeMetadata } from "@/client/lib/pageSeo";

const PROVIDER_LABELS = { clerk: "Clerk", cognito: "Cognito" } as const;

type StorageState = {
  keys: string[];
  data: Record<string, unknown>;
  loading: boolean;
  expandedKey: string | null;
};

type StorageAction =
  | { type: "loading"; loading: boolean }
  | { type: "loaded"; keys: string[]; data: Record<string, unknown> }
  | { type: "cleared" }
  | { type: "toggleExpanded"; key: string };

const INITIAL_STORAGE_STATE: StorageState = {
  keys: [],
  data: {},
  loading: false,
  expandedKey: null,
};

function storageReducer(state: StorageState, action: StorageAction): StorageState {
  switch (action.type) {
  case "loading":
    return { ...state, loading: action.loading };
  case "loaded":
    return {
      ...state,
      keys: action.keys,
      data: action.data,
      loading: false,
    };
  case "cleared":
    return INITIAL_STORAGE_STATE;
  case "toggleExpanded":
    return {
      ...state,
      expandedKey: state.expandedKey === action.key ? null : action.key,
    };
  }
}

export const generateMetadata = routeMetadata;

/**
 * Developer tools screen - shows config, environment, storage, and debugging tools.
 * Only visible in development mode in a real app.
 */
export default function DeveloperScreen() {
  const { theme, scheme } = useTheme();
  const styles = themedStyles(theme);
  const authProvider = getAuthProvider();
  // Clearing storage can't be undone, so it asks first.
  const [confirmClear, setConfirmClear] = useState(false);

  // Storage state
  const [storage, dispatchStorage] = useReducer(
    storageReducer,
    INITIAL_STORAGE_STATE
  );
  const {
    keys: storageKeys,
    data: storageData,
    loading: storageLoading,
    expandedKey,
  } = storage;

  // Error trigger state
  const [errorTriggerCount, triggerError] = useReducer((count: number) => count + 1, 0);

  // Refresh storage keys
  const refreshStorage = useCallback(async () => {
    dispatchStorage({ type: "loading", loading: true });
    try {
      const keys = await getAllKeys();

      // Load all values
      const entries = await Promise.all(
        keys.map(async (key) => [key, await load(key)] as const)
      );
      const data = Object.fromEntries(entries);
      dispatchStorage({ type: "loaded", keys: [...keys], data });
    } catch (error) {
      console.error("Failed to load storage:", error);
      dispatchStorage({ type: "loading", loading: false });
    }
  }, []);

  // Clear all storage
  const clearStorage = useCallback(async () => {
    dispatchStorage({ type: "loading", loading: true });
    await clear();
    dispatchStorage({ type: "cleared" });
  }, []);

  // Trigger an error to test ErrorBoundary
  if (errorTriggerCount > 0) {
    throw new Error("Test error triggered from Developer screen");
  }

  // Under the Stack header: the header owns the top edge, the screen the
  // bottom (`paddingBottom` adds to the home-indicator inset).
  return (
    <Screen
      edges={["bottom"]}
      padded={false}
      scroll
      scrollComponent={NativeHeaderScrollView}
      contentContainerStyle={styles.content}
      scrollProps={{ contentInsetAdjustmentBehavior: "automatic", showsVerticalScrollIndicator: false }}
    >
      {/* Flat grouped lists: the rows carry the screen's 16pt inset, so the
          scroll view adds none and only free-form blocks pad themselves. */}
      <ItemGroup title="Environment">
        <InfoRow label="Mode" value={__DEV__ ? "Development" : "Production"} />
        <InfoRow label="Platform" value={Platform.OS} />
        <InfoRow label="Version" value={Platform.Version?.toString() ?? "N/A"} />
        <InfoRow label="Theme" value={scheme ?? "system"} />
        <InfoRow
          label="Expo SDK"
          value={Constants.expoConfig?.sdkVersion ?? "N/A"}
        />
        <InfoRow
          label="App version"
          value={Constants.expoConfig?.version ?? "N/A"}
        />
      </ItemGroup>

      <ItemGroup title="Configuration">
        <InfoRow label="API URL" value={Config.apiUrl || "(not set)"} />
        <InfoRow label="Catch errors" value={Config.catchErrors} />
      </ItemGroup>

      {/* The button row sits in the group's first row slot; it is not an Item,
          so no hairline is drawn under it. */}
      <ItemGroup
        title="Storage inspector"
        footer={
          storageKeys.length === 0
            ? storageLoading
              ? "Loading…"
              : "No data in storage. Tap Refresh to scan."
            : undefined
        }
      >
        <View style={styles.buttonRow}>
          <Button
            preset="outline"
            size="sm"
            onPress={refreshStorage}
            disabled={storageLoading}
          >
            <ButtonIcon name="refresh-cw" size={14} style={styles.buttonIcon} />
            <ButtonText>Refresh</ButtonText>
          </Button>
          <Button
            preset="destructive"
            size="sm"
            onPress={() => setConfirmClear(true)}
            disabled={storageLoading || storageKeys.length === 0}
            testID="developer-clear-storage"
          >
            <ButtonIcon name="trash" size={14} style={styles.buttonIcon} />
            <ButtonText>Clear all</ButtonText>
          </Button>
        </View>
        {storageKeys.map((key) => (
          <Item
            key={key}
            onPress={() => dispatchStorage({ type: "toggleExpanded", key })}
          >
            <ItemContent>
              <View style={styles.storageKeyRow}>
                <Icon
                  name={expandedKey === key ? "chevron-down" : "chevron-right"}
                  color={theme.colors.mutedForeground}
                  size={16}
                />
                <MonoText size="sm" style={styles.storageKey}>
                  {key}
                </MonoText>
              </View>
              {expandedKey === key && (
                <MonoText size="xs" style={styles.storageValueText}>
                  {JSON.stringify(storageData[key], null, 2)}
                </MonoText>
              )}
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>

      <ItemGroup title="Auth demo">
        <Item onPress={() => router.push("/(main)/(demos)/auth-demo")}>
          <ItemContent>
            <ItemTitle>Open auth demo</ItemTitle>
            <ItemDescription>
              {authProvider
                ? `Sign in, sign out and watch the auth state with ${PROVIDER_LABELS[authProvider]}.`
                : "Auth is off. Add Clerk or Cognito keys to .env to try it."}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Icon name="chevron-right" size={18} color={theme.colors.mutedForeground} />
          </ItemActions>
        </Item>
      </ItemGroup>

      <ItemGroup
        title="Debug tools"
        footer={"The ErrorBoundary will catch this and show the error screen. Use the \"Try again\" button to reset."}
      >
        <Item onPress={triggerError}>
          <ItemContent>
            <ItemTitle style={styles.destructiveLabel}>Trigger test error</ItemTitle>
            <ItemDescription>
              Test the ErrorBoundary by triggering a controlled error.
            </ItemDescription>
          </ItemContent>
        </Item>
      </ItemGroup>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialog.Header>
            <AlertDialogTitle>Clear all storage?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes every key this app has saved on this device. It can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialog.Header>
          <AlertDialog.Footer>
            <AlertDialogCancel asChild>
              <Button preset="ghost" size="sm" text="Cancel" />
            </AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button
                preset="destructive"
                size="sm"
                text="Clear storage"
                onPress={() => void clearStorage()}
                testID="developer-confirm-clear"
              />
            </AlertDialogAction>
          </AlertDialog.Footer>
        </AlertDialogContent>
      </AlertDialog>

      {__DEV__ && (
        <View style={styles.reactotronNote}>
          <SansSerifBoldText size="base" style={styles.reactotronTitle}>
            Reactotron
          </SansSerifBoldText>
          <SansSerifText size="sm" style={styles.reactotronText}>
            Reactotron is enabled in development. Open the Reactotron app to see logs,
            network requests, and AsyncStorage data.
          </SansSerifText>
        </View>
      )}
    </Screen>
  );
}

// Helper component for label/value rows
// iOS's largest standard text size; past it the kit's `Item` moves a value
// that does not fit beside its label onto the line under it.
const LARGE_TEXT_SCALE = 1.35;

function InfoRow({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  // At an accessibility text size the value may sit under its label, where it
  // gets the full width instead of the 180 pt column beside it.
  const largeText = useWindowDimensions().fontScale > LARGE_TEXT_SCALE;
  return (
    <Item>
      <ItemContent>
        <ItemTitle>{label}</ItemTitle>
      </ItemContent>
      <ItemActions>
        <SansSerifText size="base" style={[styles.infoValue, largeText && styles.infoValueLarge]}>
          {value}
        </SansSerifText>
      </ItemActions>
    </Item>
  );
}

// Wide screens cap and centre the column instead of boxing it.
const MAX_CONTENT_WIDTH = 640;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      flexGrow: 1,
      width: "100%",
      maxWidth: MAX_CONTENT_WIDTH,
      alignSelf: "center",
      paddingTop: spacing.md,
      paddingBottom: spacing.lg,
      gap: spacing.sectionSpacing,
    },
    // Values wrap rather than truncate: a URL cut at 180 pt is no use.
    infoValue: {
      color: theme.colors.mutedForeground,
      maxWidth: 180,
      textAlign: "right",
    },
    infoValueLarge: {
      maxWidth: "100%",
      flexShrink: 1,
      textAlign: "left",
    },
    // Wraps, so at a large text size the second button moves under the first.
    // (A Button's `style` lands on its surface, not its slot in this row, so
    // `flex: 1` there pinned its height and cut the label off.)
    buttonRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      paddingHorizontal: spacing.screenPadding,
      paddingVertical: spacing.xs,
    },
    buttonIcon: {
      marginRight: spacing.xs,
    },
    storageKeyRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
    },
    storageKey: {
      color: theme.colors.foreground,
      flex: 1,
    },
    storageValueText: {
      color: theme.colors.mutedForeground,
    },
    destructiveLabel: {
      color: theme.colors.destructive,
    },
    reactotronNote: {
      paddingHorizontal: spacing.screenPadding,
    },
    reactotronTitle: {
      color: theme.colors.foreground,
      marginBottom: spacing.xs,
    },
    reactotronText: {
      color: theme.colors.mutedForeground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
