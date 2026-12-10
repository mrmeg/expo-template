import React, { useRef, useEffect, useCallback, useMemo } from "react";
import {
  View,
  FlatList,
  Pressable,
  Animated,
  StyleSheet,
  StyleProp,
  ViewStyle,
  Platform,
} from "react-native";
import { useReducedMotion, useTheme } from "@mrmeg/expo-ui/hooks";
import { useScreenChrome } from "@mrmeg/expo-ui/state";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { IconButton } from "@mrmeg/expo-ui/components/IconButton";
import { KeyboardAvoidingView } from "@mrmeg/expo-ui/components/KeyboardAvoidingView";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { Skeleton } from "@mrmeg/expo-ui/components/Skeleton";
import { createThemedStyles, shouldUseNativeDriver } from "@mrmeg/expo-ui/lib";
import { useNativeHeaderPinnedBackdrop } from "@/client/lib/navigation/nativeHeaderScroll";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type MessageStatus = "sending" | "sent" | "delivered" | "read";

export interface ChatMessage {
  id: string;
  text: string;
  timestamp: Date;
  isMine: boolean;
  status?: MessageStatus;
  data?: Record<string, unknown>;
}

export interface ChatScreenProps {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  onMessagePress?: (message: ChatMessage) => void;
  placeholder?: string;
  maxInputLength?: number;
  isTyping?: boolean;
  loading?: boolean;
  /**
   * Safe-area edges this screen owns (see `Screen`); default bottom only, under
   * a Stack header. The composer sits on the bottom inset, and the keyboard
   * pushes it up from there.
   */
  edges?: ScreenEdges;
  style?: StyleProp<ViewStyle>;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const GROUP_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes
const BUBBLE_RADIUS = spacing.radiusLg;
const BUBBLE_TAIL_RADIUS = 4;
const MAX_BUBBLE_WIDTH = "80%";
const TYPING_DOT_SIZE = 6;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isYesterday(date: Date): boolean {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return isSameDay(date, yesterday);
}

function formatDayLabel(date: Date): string {
  if (isSameDay(date, new Date())) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

/**
 * Determine whether to show the timestamp between two consecutive messages.
 * A timestamp is shown when the sender changes or the gap exceeds 5 minutes.
 */
function shouldShowTimestamp(
  current: ChatMessage,
  previous: ChatMessage | undefined
): boolean {
  if (!previous) return true;
  if (current.isMine !== previous.isMine) return true;
  return (
    current.timestamp.getTime() - previous.timestamp.getTime() >=
    GROUP_THRESHOLD_MS
  );
}

/**
 * Determine whether to show a day separator before this message.
 * Because the FlatList is inverted, "previous" is the message below
 * (i.e. the one that comes later chronologically).
 */
function shouldShowDaySeparator(
  current: ChatMessage,
  previous: ChatMessage | undefined
): boolean {
  if (!previous) return true;
  return !isSameDay(current.timestamp, previous.timestamp);
}

// ---------------------------------------------------------------------------
// Typing Indicator
// ---------------------------------------------------------------------------

function TypingDot({ delay, theme }: { delay: number; theme: Theme }) {
  // The pulse is a live state, but Reduce Motion still holds it: the dots
  // stay put at full strength and the bubble alone says someone is typing.
  const reduceMotion = useReducedMotion();
  // Lazy ref init: allocate the Animated.Value once, not on every render.
  const opacityRef = useRef<Animated.Value | null>(null);
  if (opacityRef.current === null) opacityRef.current = new Animated.Value(0.3);
  const opacity = opacityRef.current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      return;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1.0,
          duration: 400,
          delay,
          useNativeDriver: shouldUseNativeDriver,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 400,
          useNativeDriver: shouldUseNativeDriver,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [opacity, delay, reduceMotion]);

  return (
    <Animated.View
      style={{
        width: TYPING_DOT_SIZE,
        height: TYPING_DOT_SIZE,
        borderRadius: TYPING_DOT_SIZE / 2,
        backgroundColor: theme.colors.mutedForeground,
        opacity,
      }}
    />
  );
}

function TypingIndicator({ theme }: { theme: Theme }) {
  const styles = themedStyles(theme);
  return (
    <View style={styles.receivedRow} accessibilityLabel="Typing" accessible>
      <View style={[styles.bubble, styles.receivedBubble, styles.typingBubble]}>
        <TypingDot delay={0} theme={theme} />
        <TypingDot delay={150} theme={theme} />
        <TypingDot delay={300} theme={theme} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Status Indicator
// ---------------------------------------------------------------------------

function StatusText({ status, theme }: { status?: MessageStatus; theme: Theme }) {
  const styles = themedStyles(theme);
  if (!status) return null;

  switch (status) {
  case "sending":
    return <SansSerifText size="xs" style={styles.statusText}>Sending…</SansSerifText>;
  case "sent":
    return (
      <View style={styles.statusRow}>
        <Icon name="check" size={11} color={theme.colors.mutedForeground} decorative />
      </View>
    );
  case "delivered":
    return (
      <View style={styles.statusRow}>
        <Icon name="check" size={11} color={theme.colors.mutedForeground} decorative />
        <Icon
          name="check"
          size={11}
          color={theme.colors.mutedForeground}
          style={{ marginLeft: -spacing.xs }}
          decorative
        />
      </View>
    );
  case "read":
    return (
      <View style={styles.statusRow}>
        <Icon name="check" size={11} color={theme.colors.link} decorative />
        <Icon
          name="check"
          size={11}
          color={theme.colors.link}
          style={{ marginLeft: -spacing.xs }}
          decorative
        />
      </View>
    );
  default:
    return null;
  }
}

// ---------------------------------------------------------------------------
// Loading Skeleton
// ---------------------------------------------------------------------------

const loadingSkeletonRows = [
  { id: "received-wide", isMine: false, width: "65%" },
  { id: "sent-medium", isMine: true, width: "55%" },
  { id: "received-wider", isMine: false, width: "70%" },
  { id: "sent-short", isMine: true, width: "45%" },
  { id: "received-medium", isMine: false, width: "60%" },
  { id: "sent-compact", isMine: true, width: "50%" },
] as const;

function LoadingSkeleton({ theme }: { theme: Theme }) {
  const styles = themedStyles(theme);

  return (
    <View style={styles.skeletonContainer}>
      {loadingSkeletonRows.map((row) => (
        <View
          key={row.id}
          style={[
            styles.skeletonRow,
            row.isMine ? styles.sentRow : styles.receivedRow,
          ]}
        >
          <Skeleton
            width={row.width as `${number}%`}
            height={40}
            borderRadius={BUBBLE_RADIUS}
          />
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ChatScreen({
  messages,
  onSend,
  onMessagePress,
  placeholder = "Message",
  maxInputLength,
  isTyping = false,
  loading = false,
  edges = ["bottom"],
  style: styleOverride,
}: ChatScreenProps) {
  const { theme } = useTheme();
  const { headerInset } = useScreenChrome();
  useNativeHeaderPinnedBackdrop();
  const styles = themedStyles(theme);
  const [inputText, setInputText] = React.useState("");
  const canSend = inputText.trim().length > 0;

  const handleSend = useCallback(() => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setInputText("");
  }, [inputText, onSend]);

  // Sorted newest-first for inverted FlatList
  const sortedMessages = useMemo(
    () => [...messages].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()),
    [messages]
  );

  const renderItem = useCallback(
    ({ item, index }: { item: ChatMessage; index: number }) => {
      // In an inverted list index 0 is the newest message.
      // "previous" means the message that appeared before this one in
      // chronological order, which is the next index in the inverted array.
      const prevMessage = sortedMessages[index + 1];
      const showTimestamp = shouldShowTimestamp(item, prevMessage);
      const showDay = shouldShowDaySeparator(item, prevMessage);

      return (
        <View>
          {/* Day separator — rendered above the first message of a new day */}
          {showDay && (
            <View style={styles.daySeparatorRow}>
              <View style={styles.daySeparatorPill}>
                <SansSerifText size="sm" style={styles.daySeparatorText}>
                  {formatDayLabel(item.timestamp)}
                </SansSerifText>
              </View>
            </View>
          )}

          {/* Timestamp label */}
          {showTimestamp && !showDay && (
            <SansSerifText size="xs" style={styles.timestampLabel}>
              {formatTime(item.timestamp)}
            </SansSerifText>
          )}

          {/* Bubble */}
          <Pressable
            onPress={onMessagePress ? () => onMessagePress(item) : undefined}
            disabled={!onMessagePress}
            style={item.isMine ? styles.sentRow : styles.receivedRow}
            accessibilityRole={onMessagePress ? "button" : "text"}
            accessibilityLabel={`${item.isMine ? "You" : "Received"}: ${item.text}`}
          >
            <View
              style={[
                styles.bubble,
                item.isMine ? styles.sentBubble : styles.receivedBubble,
              ]}
            >
              <SansSerifText
                size="base"
                style={item.isMine ? styles.sentText : styles.receivedText}
              >
                {item.text}
              </SansSerifText>
            </View>
          </Pressable>

          {/* Status indicator for sent messages */}
          {item.isMine && item.status && (
            <View style={styles.statusContainer}>
              <StatusText status={item.status} theme={theme} />
            </View>
          )}
        </View>
      );
    },
    [sortedMessages, onMessagePress, theme, styles]
  );

  const keyExtractor = useCallback((item: ChatMessage) => item.id, []);

  // Loading state
  if (loading) {
    return (
      <Screen edges={edges} padded={false} style={styleOverride}>
        <LoadingSkeleton theme={theme} />
      </Screen>
    );
  }

  // Screen owns the safe-area edges and the backdrop; the inverted list pads
  // its own end for the transparent header (`headerInset="none"`), so rows
  // scroll under it. The keyboard-avoiding view sits inside the bottom inset:
  // the kit measures how far its frame ends above the window bottom, so the
  // composer lands right on the keyboard rather than an inset's height above.
  return (
    <Screen edges={edges} padded={false} headerInset="none" style={styleOverride}>
      <KeyboardAvoidingView style={styles.keyboardAvoider}>
      {/* Message list */}
      <FlatList
        data={sortedMessages}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        inverted
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: headerInset + spacing.sm },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        ListHeaderComponent={isTyping ? <TypingIndicator theme={theme} /> : undefined}
      />

      {/* Input bar */}
      <View style={styles.inputBar}>
        <View style={styles.inputWrapper}>
          <TextInput
            placeholder={placeholder}
            value={inputText}
            onChangeText={setInputText}
            maxLength={maxInputLength}
            multiline
            variant="filled"
            size="lg"
            style={styles.input}
            wrapperStyle={styles.inputFlex}
            onSubmitEditing={Platform.OS === "web" ? handleSend : undefined}
            blurOnSubmit={false}
            accessibilityLabel={placeholder}
          />
          {/* A real 44 pt target: the composer row is no taller than the
              field, so the kit's hit slop alone would be clipped on native. */}
          <IconButton
            icon="arrow-up"
            preset="default"
            shape="circle"
            size="lg"
            minTouchTarget
            onPress={handleSend}
            disabled={!canSend}
            accessibilityLabel="Send message"
          />
        </View>
      </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    keyboardAvoider: {
      flex: 1,
    },

    // Message list
    listContent: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
    },

    // Rows
    sentRow: {
      flexDirection: "row",
      justifyContent: "flex-end",
      marginBottom: spacing.xxs,
    },
    receivedRow: {
      flexDirection: "row",
      justifyContent: "flex-start",
      marginBottom: spacing.xxs,
    },

    // Bubbles
    bubble: {
      maxWidth: MAX_BUBBLE_WIDTH as any,
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.sm,
    },
    sentBubble: {
      backgroundColor: theme.colors.primary,
      borderRadius: BUBBLE_RADIUS,
      borderBottomRightRadius: BUBBLE_TAIL_RADIUS,
    },
    receivedBubble: {
      backgroundColor: theme.colors.card,
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: BUBBLE_RADIUS,
      borderBottomLeftRadius: BUBBLE_TAIL_RADIUS,
    },

    // Bubble text — the bubbles render at the `base` size, whose 21px
    // lineHeight is the dense leading chat message text wants (the `body`
    // token's 24.75 is too airy for stacked bubbles).
    sentText: {
      color: theme.colors.primaryForeground,
    },
    receivedText: {
      color: theme.colors.foreground,
    },

    // Timestamp
    timestampLabel: {
      color: theme.colors.mutedForeground,
      textAlign: "center",
      marginVertical: spacing.sm,
    },

    // Day separator
    daySeparatorRow: {
      alignItems: "center",
      marginVertical: spacing.md,
    },
    daySeparatorPill: {
      backgroundColor: theme.colors.muted,
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.xs,
      borderRadius: spacing.radiusFull,
    },
    daySeparatorText: {
      color: theme.colors.mutedForeground,
    },

    // Status
    statusContainer: {
      alignItems: "flex-end",
      marginBottom: spacing.xxs,
      paddingRight: spacing.xs,
    },
    statusText: {
      color: theme.colors.mutedForeground,
    },
    statusRow: {
      flexDirection: "row",
      alignItems: "center",
    },

    // Typing indicator
    typingBubble: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.sm + 2,
    },

    // Input bar
    inputBar: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
      backgroundColor: theme.colors.background,
    },
    inputWrapper: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: spacing.xs,
    },
    inputFlex: {
      flex: 1,
    },
    input: {
      // eslint-disable-next-line expo-ui/no-restyle -- multiline growth cap for the composer; TextInput has no maxHeight/growth prop
      maxHeight: 100,
      // eslint-disable-next-line expo-ui/no-restyle -- composer pill radius; TextInput has no radius variant
      borderRadius: spacing.radiusXl,
    },
    // Skeleton loading
    skeletonContainer: {
      flex: 1,
      justifyContent: "flex-end",
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.xl,
      gap: spacing.sm,
    },
    skeletonRow: {
      flexDirection: "row",
    },
  });

const themedStyles = createThemedStyles(createStyles);
