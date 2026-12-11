import React, { forwardRef } from "react";
import {
  KeyboardAwareScrollView as BaseKeyboardAwareScrollView,
  type KeyboardAwareScrollViewProps,
  type KeyboardAwareScrollViewRef,
} from "react-native-keyboard-controller";
import {
  ScrollingBackdropContext,
  useNativeHeaderScrollHandler,
} from "@/client/lib/navigation/nativeHeaderScroll";

/**
 * Native `KeyboardAwareScrollView` wired to the enclosing stack route's
 * UI-thread header scroll handler (`NativeHeaderScrollContext`). Keeps the
 * underlying `UIScrollView` as the screen's first native child (Context
 * providers add no native views) so iOS 26 `NativeTabs` scroll-edge effects
 * and `minimizeBehavior="onScrollDown"` stay intact.
 */
export const KeyboardAwareScrollView = forwardRef<
  KeyboardAwareScrollViewRef,
  KeyboardAwareScrollViewProps
>(function KeyboardAwareScrollView({ children, onScroll, ...rest }, ref) {
  const automaticInsets = rest.contentInsetAdjustmentBehavior === "automatic";
  const animatedOnScroll = useNativeHeaderScrollHandler({ automaticInsets });

  return (
    <BaseKeyboardAwareScrollView
      ref={ref}
      {...rest}
      onScroll={(animatedOnScroll ?? onScroll) as KeyboardAwareScrollViewProps["onScroll"]}
    >
      <ScrollingBackdropContext.Provider value={true}>
        {children}
      </ScrollingBackdropContext.Provider>
    </BaseKeyboardAwareScrollView>
  );
});
