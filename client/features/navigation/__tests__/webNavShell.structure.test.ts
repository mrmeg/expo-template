/**
 * The web stack structure WebNavShell's sticky-header rule relies on.
 *
 * `getWebNavShellCss()` finds a stack header as the element just before its
 * screen's content, whose first box holds the marker `webStackScreenLayout`
 * renders: `header + content > container > marker`. That shape comes from
 * expo-router's web native stack, which Jest never renders (it resolves the
 * `.native` views), so this suite reads the built web files instead. It fails
 * when an expo-router upgrade changes them.
 *
 * If it fails: open a pushed screen with a header (`/screen-settings`) in a
 * browser at phone width against `bun run build && bun run start`, scroll
 * down and up, and check the header sticks under the top bar and slides with
 * it. Then fix the selector in `getWebNavShellCss()` (or the marker in
 * `webStackScreenLayout`) and update the patterns below.
 */
import fs from "fs";
import path from "path";

const routerRoot = path.dirname(require.resolve("expo-router/package.json"));
const read = (file: string) => fs.readFileSync(path.join(routerRoot, "build", file), "utf8");
/** The patterns ignore whitespace; compiled output is compared token for token. */
const squash = (source: string) => source.replace(/\s+/g, "");
/** `squash` without whole-line `//` comments, which compiled output keeps between props. */
const code = (source: string) => squash(source.replace(/^\s*\/\/.*$/gm, ""));
const jsx = "/*#__PURE__*/(0,_jsxruntime().jsx)";

describe("expo-router's web stack, as WebNavShell's sticky header expects it", () => {
  it("renders the web NativeStackView for `Stack` on web", () => {
    expect(squash(read("layouts/StackClient.js"))).toContain('require("../fork/native-stack/createNativeStackNavigator")');
    const navigator = squash(read("fork/native-stack/createNativeStackNavigator.js"));
    expect(navigator).toContain('require("../../react-navigation/native-stack")');
    expect(navigator).toContain(`${jsx}(_nativestack.NativeStackView,{`);
    expect(squash(read("react-navigation/native-stack/index.js"))).toContain('require("./views/NativeStackView")');
    // The web view is the file without a platform suffix; native has its own.
    expect(fs.existsSync(path.join(routerRoot, "build/react-navigation/native-stack/views/NativeStackView.js"))).toBe(true);
  });

  it("draws each screen as its header, then its content", () => {
    const screen = squash(read("react-navigation/elements/Screen.js"));
    // The header box comes first; `headerTransparent` takes it out of flow.
    const header = screen.indexOf("style:[styles.header,headerTransparent?styles.absolute:null],children:header");
    const content = screen.indexOf(`${jsx}(_reactnative().View,{style:styles.content,`);
    expect(header).toBeGreaterThan(-1);
    expect(content).toBeGreaterThan(header);
    // Between the two, only the closing of the header branch: no other box.
    expect(screen.slice(header, content)).toMatch(/^style:\[styles\.header,headerTransparent\?styles\.absolute:null\],children:header\}\)\}\):null,$/);
  });

  it("puts the screen in one container box inside the content", () => {
    const view = squash(read("react-navigation/native-stack/views/NativeStackView.js"));
    // content > (context providers, no boxes) > container > the screen (with its layout).
    expect(view).toContain(
      `children:${jsx}(_elements.HeaderBackContext.Provider,{value:headerBack,children:${jsx}(AnimatedHeaderHeightProvider,{children:${jsx}(_reactnative().View,{style:[styles.contentContainer,contentStyle],children:render()})})})`,
    );
    expect(view).toContain(`return${jsx}(_useAnimatedHeaderHeight.AnimatedHeaderHeightContext.Provider,{value:animatedHeaderHeight,children:children});`);
    const screen = squash(read("react-navigation/elements/Screen.js"));
    expect(screen).toContain(
      `style:styles.content,children:${jsx}(_HeaderShownContext.HeaderShownContext.Provider,{value:isParentHeaderShown||headerShown!==false,children:${jsx}(_HeaderHeightContext.HeaderHeightContext.Provider,{value:headerShown?headerHeight:parentHeaderHeight??0,children:children})})`,
    );
  });

  it("hands `screenLayout` the screen's options and wraps the screen with it", () => {
    // `<Stack screenLayout>` reaches the navigation builder...
    expect(squash(read("standard-navigation/index.js"))).toContain("ref,screenLayout,screenListeners,screenOptions,UNSTABLE_router,...extraProps}=props;");
    // ...which wraps each screen's element with it.
    const descriptors = squash(read("react-navigation/core/useDescriptors.js"));
    expect(descriptors).toContain("element=layout({route,navigation,options:customOptions,");
  });

  it("wraps the laid-out screen only in context providers, which add no box", () => {
    // useDescriptors: activity provider > builder context > navigation provider > the layout's element.
    expect(code(read("react-navigation/core/useDescriptors.js"))).toContain(
      `return${jsx}(_NavigationActivityContext.NavigationActivityProvider,{activityThreshold:activityThreshold,activityDisabled:screenActivityEnabled===false,children:${jsx}(_NavigationBuilderContext.NavigationBuilderContext.Provider,{value:context,children:${jsx}(_NavigationProvider.NavigationProvider,{route:route,navigation:navigation,children:element})})},route.key);`,
    );
    // NavigationActivityProvider renders two contexts around its children.
    const activity = squash(read("views/NavigationActivityContext.js"));
    expect(activity).toContain("constActivityThresholdContext=/*#__PURE__*/(0,_react().createContext)(undefined);");
    expect(activity).toContain("constAncestorHiddenContext=/*#__PURE__*/(0,_react().createContext)(undefined);");
    expect(activity).toContain(
      `return${jsx}(AncestorHiddenContext,{value:activityDisabled?undefined:ancestorHidden,children:${jsx}(ActivityThresholdContext,{value:activityThreshold,children:children})});}`,
    );
    // NavigationProvider renders three context providers around its children.
    expect(squash(read("react-navigation/core/NavigationProvider.js"))).toContain(
      `return${jsx}(NavigationRouteContext.Provider,{value:route,children:${jsx}(_NavigationContext.NavigationContext.Provider,{value:navigation,children:${jsx}(_useIsFocused.IsFocusedContext.Provider,{value:isFocused,children:children})})});}`,
    );
  });
});
