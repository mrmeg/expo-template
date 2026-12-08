import React, { useMemo, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenChromeContext, type ScreenScrollMetrics } from "@mrmeg/expo-ui/state";
import { useTheme, useDimensions } from "@mrmeg/expo-ui/hooks";
import { MAIN_STACK_SCREENS } from "@/client/features/navigation/mainStackScreens";
import {
  NativeAutoHideHeader,
  nativeHeaderHeightFor,
} from "@/client/features/navigation/NativeAutoHideHeader";
import {
  createNativeHeaderRegistry,
  type NativeHeaderRegistry,
} from "@/client/features/navigation/nativeHeaderStore";

function NativeScreenChromeProvider({
  routeKey,
  headerShown,
  registry,
  children,
}: {
  routeKey: string;
  headerShown: boolean;
  registry: NativeHeaderRegistry;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const headerInset = headerShown ? nativeHeaderHeightFor(insets.top) : 0;

  const value = useMemo(
    () =>
      headerShown
        ? {
          headerInset,
          onScroll: (metrics: ScreenScrollMetrics) => registry.reportScroll(routeKey, metrics, headerInset),
          revealHeader: () => registry.reveal(routeKey),
        }
        : { headerInset: 0 },
    [headerShown, headerInset, registry, routeKey],
  );

  return <ScreenChromeContext.Provider value={value}>{children}</ScreenChromeContext.Provider>;
}

export default function MainLayout() {
  const { theme } = useTheme();
  const [registry] = useState(createNativeHeaderRegistry);
  // The stack Header sizes its title container as `layout.width - <buttons>`,
  // and `layout` defaults to expo-router's frame — a MODULE-SCOPE constant
  // pinned to {width: 0, height: 0} on web (SafeAreaProviderCompat), which
  // ships a `max-width:-68px` title container. Passing `layout` explicitly
  // keeps it render-scoped: useDimensions starts from the default viewport and
  // tracks the real one after mount, so resize keeps working.
  const { width, height } = useDimensions();
  const isNative = Platform.OS !== "web";

  return (
    <Stack
      screenOptions={{
        // Painted underneath each stack screen. Without this the screen
        // container defaults to white and flashes through on push/pop and
        // during the first frame of a freshly-mounted screen.
        contentStyle: { backgroundColor: theme.colors.background },
        headerStyle: { backgroundColor: isNative ? "transparent" : theme.colors.background },
        headerTintColor: theme.colors.foreground,
        headerTitleStyle: { fontWeight: "600" },
        headerShadowVisible: false,
        headerBackTitle: "",
        ...(isNative
          ? {
            headerTransparent: true,
            header: (props) => <NativeAutoHideHeader {...props} registry={registry} />,
          }
          : null),
        // `layout` is a real Header prop (see the `layout?: Layout` field in
        // expo-router's elements/Header.d.ts) that NativeStackView forwards
        // from `options` via its `...rest` spread, but it isn't declared on
        // NativeStackNavigationOptions — hence the cast. On web it only feeds
        // the title max-width math: getDefaultHeaderHeight ignores width off
        // iOS, so header height is unchanged.
        ...({ layout: { width, height } } as object),
      }}
      screenLayout={
        isNative
          ? ({ children, route, options }) => (
            <NativeScreenChromeProvider
              routeKey={route.key}
              headerShown={options.headerShown !== false}
              registry={registry}
            >
              {children}
            </NativeScreenChromeProvider>
          )
          : undefined
      }
    >
      {MAIN_STACK_SCREENS.map(({ name, options }) => (
        <Stack.Screen key={name} name={name} options={options} />
      ))}
    </Stack>
  );
}
