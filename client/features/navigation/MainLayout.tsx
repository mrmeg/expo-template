import React, { useMemo, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { Stack } from "expo-router";
import { ScreenChromeContext, type ScreenScrollMetrics } from "@mrmeg/expo-ui/state";
import { useTheme, useDimensions, useWindowInsets } from "@mrmeg/expo-ui/hooks";
import {
  MAIN_STACK_SCREENS,
  NATIVE_HEADER_PINNED_BACKDROP_ROUTES,
} from "@/client/features/navigation/mainStackScreens";
import {
  NativeAutoHideHeader,
  nativeHeaderHeightFor,
} from "@/client/features/navigation/NativeAutoHideHeader";
import {
  createNativeHeaderRegistry,
  type NativeHeaderRegistry,
} from "@/client/features/navigation/nativeHeaderStore";
import { NativeHeaderScrollProvider } from "@/client/lib/navigation/nativeHeaderScroll";

function NativeScreenChromeProvider({
  routeKey,
  routeName,
  headerShown,
  registry,
  children,
}: {
  routeKey: string;
  routeName: string;
  headerShown: boolean;
  registry: NativeHeaderRegistry;
  children: ReactNode;
}) {
  const insets = useWindowInsets();
  const headerInset = headerShown ? nativeHeaderHeightFor(insets.top) : 0;
  const pinnedBackdrop = NATIVE_HEADER_PINNED_BACKDROP_ROUTES.has(routeName);
  const isTabRoute = routeName === "(tabs)";
  const motion = useMemo(
    () => registry.getMotion(routeKey, { pinnedBackdrop }),
    [registry, routeKey, pinnedBackdrop],
  );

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

  return (
    <NativeHeaderScrollProvider motion={motion} isTabRoute={isTabRoute}>
      <ScreenChromeContext.Provider value={value}>{children}</ScreenChromeContext.Provider>
    </NativeHeaderScrollProvider>
  );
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
            header: (props) => (
              <NativeAutoHideHeader
                {...props}
                registry={registry}
                pinnedBackdrop={NATIVE_HEADER_PINNED_BACKDROP_ROUTES.has(props.route.name)}
              />
            ),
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
              routeName={route.name}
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
