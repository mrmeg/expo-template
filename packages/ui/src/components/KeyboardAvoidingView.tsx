import React, { createContext, useContext } from "react";
import {
  Platform,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import { NativeKeyboardAvoidingView } from "./keyboardController";

type KeyboardAvoidingBehavior = "height" | "padding" | "position" | "translate-with-padding";

export interface KeyboardAvoidingViewProps extends ViewProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /**
   * How the view makes room for the keyboard. `"padding"` sets `paddingBottom`,
   * so put a bottom padding of your own on a child. Avoid `"height"` on Android:
   * with the keyboard closed it sets no style at all, so if the last frames of
   * the closing animation are lost the view keeps its short height, and a blank
   * strip stays at the foot until the app restarts.
   *
   * @default "padding"
   */
  behavior?: KeyboardAvoidingBehavior;
  contentContainerStyle?: ViewProps["style"];
  keyboardVerticalOffset?: number;
  automaticOffset?: boolean;
}

const KeyboardAvoidanceContext = createContext(false);

export function useKeyboardAvoidance() {
  return useContext(KeyboardAvoidanceContext);
}

/**
 * Package-level keyboard avoiding wrapper.
 *
 * Native uses `react-native-keyboard-controller` (through the platform-split
 * `./keyboardController` module, which keeps the package out of the web bundle)
 * so screens can avoid the soft keyboard with `automaticOffset`; web renders a
 * plain `View`.
 */
export function KeyboardAvoidingView({
  children,
  style,
  behavior = "padding",
  automaticOffset = true,
  contentContainerStyle,
  keyboardVerticalOffset,
  ...props
}: KeyboardAvoidingViewProps) {
  if (Platform.OS === "web") {
    return (
      <KeyboardAvoidanceContext.Provider value>
        <View style={style} {...props}>
          {children}
        </View>
      </KeyboardAvoidanceContext.Provider>
    );
  }

  return (
    <KeyboardAvoidanceContext.Provider value>
      <NativeKeyboardAvoidingView
        style={style}
        behavior={behavior}
        automaticOffset={automaticOffset}
        contentContainerStyle={contentContainerStyle}
        keyboardVerticalOffset={keyboardVerticalOffset}
        {...props}
      >
        {children}
      </NativeKeyboardAvoidingView>
    </KeyboardAvoidanceContext.Provider>
  );
}
