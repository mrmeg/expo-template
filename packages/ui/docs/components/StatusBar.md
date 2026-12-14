---
components: [StatusBar]
use-for: "Theme-aware native status bar"
instead-of: "Per-screen status-bar duplication"
---

# StatusBar

`UIProvider` mounts one by default (its `statusBar` prop), so a screen rarely needs its own. On Android that is all it takes: the icons follow the theme.

## iOS inside a native stack

On iOS a native stack (Expo Router's `Stack`) decides the clock and icons itself, and neither this component nor `barStyle` reaches it. A screen without a `statusBarStyle` option gets the **phone's** light or dark setting, so a Dark choice on a light phone leaves black icons on a dark page. Give the root stack the ink of the app's theme once; every screen below it follows:

```tsx
const { scheme } = useTheme();

<Stack
  screenOptions={
    Platform.OS === "ios"
      ? { statusBarStyle: scheme === "dark" ? "light" : "dark" }
      : undefined
  }
/>
```

Keep it to iOS: on Android it would compete with this component. Screens drawn outside a native stack follow this component on iOS too.

## A screen with a photo or brand block at its top

There the theme's ink may not read. Change it only while that surface is under the status bar:

- **Android:** pass `barStyle`; the theme's ink returns when it unmounts. A React Native `Modal` copies the ink once, as it opens, so for a full-screen modal mount the override on the page about 50 ms before you open it. Inside the modal it comes too late.
- **iOS:** set the screen's option, and `undefined` afterwards to return to the stack's.

```tsx
// Android
{!pastHero && <StatusBar barStyle="light-content" />}

// iOS
useEffect(() => {
  if (Platform.OS !== "ios") return;
  navigation.setOptions({ statusBarStyle: pastHero ? undefined : "light" });
}, [navigation, pastHero]);
```
