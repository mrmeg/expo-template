/**
 * `useOverlayEdge`: one edge per floating surface. Light draws the shadow and
 * a transparent border; dark and more contrast keep the border.
 */
import { renderHook } from "@testing-library/react-native";
import { useOverlayEdge, overlayKeepsBorder } from "../useOverlayEdge";
import { useTheme } from "../useTheme";
import { colors } from "../../constants/colors";
import { useThemeStore } from "../../state/themeStore";

beforeEach(() => {
  useThemeStore.setState({
    userTheme: "light",
    systemTheme: "light",
    userContrast: "standard",
    systemContrast: "standard",
    hasLoadedTheme: true,
    colorOverrides: {},
    treatmentOverrides: {},
  });
});

const render = () => renderHook(() => ({ edge: useOverlayEdge(), theme: useTheme() }));

describe("overlayKeepsBorder", () => {
  it("drops the border only in standard light", () => {
    expect(overlayKeepsBorder(false, "standard")).toBe(false);
    expect(overlayKeepsBorder(false, undefined)).toBe(false);
    expect(overlayKeepsBorder(true, "standard")).toBe(true);
    expect(overlayKeepsBorder(false, "more")).toBe(true);
    expect(overlayKeepsBorder(true, "more")).toBe(true);
  });
});

describe("useOverlayEdge", () => {
  it("light: the shadow is the edge, the border is transparent", async () => {
    const { result } = await render();
    const style = result.current.edge("soft");
    expect(style.borderColor).toBe("transparent");
    expect(style.boxShadow).toBe(result.current.theme.getShadowStyle("soft").boxShadow);
  });

  it("dark: keeps the border and the dark preset (top highlight included)", async () => {
    useThemeStore.setState({ userTheme: "dark" });
    const { result } = await render();
    const style = result.current.edge("elevated");
    expect(style.borderColor).toBe(colors.dark.colors.border);
    expect(String(style.boxShadow)).toContain("inset 0px 1px 0px");
  });

  it("more contrast: keeps the border in light too", async () => {
    useThemeStore.setState({ userContrast: "more" });
    const { result } = await render();
    expect(result.current.edge("soft").borderColor).toBe(colors.light.colors.border);
  });

  it("uses a caller's border color where the border shows, and never in standard light", async () => {
    const { result: light } = await render();
    expect(light.current.edge("soft", "#E4E4E7").borderColor).toBe("transparent");

    useThemeStore.setState({ userTheme: "dark" });
    const { result: dark } = await render();
    expect(dark.current.edge("soft", "#27272A").borderColor).toBe("#27272A");
  });

  it("follows an app's border color in dark", async () => {
    useThemeStore.setState({ userTheme: "dark", colorOverrides: { dark: { border: "#333333" } } });
    const { result } = await render();
    expect(result.current.edge("soft").borderColor).toBe("#333333");
  });
});
