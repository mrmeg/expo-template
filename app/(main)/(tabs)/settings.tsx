import { StyleSheet, View } from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText, MonoText } from "@mrmeg/expo-ui/components/StyledText";
import {
  Item,
  ItemGroup,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@mrmeg/expo-ui/components/Item";
import { Switch } from "@mrmeg/expo-ui/components/Switch";
import { SegmentedControl } from "@mrmeg/expo-ui/components/SegmentedControl";
import { APP_STYLES, useAppStyleStore } from "@/client/features/app/appStyleStore";
import { ThemeSelector } from "@mrmeg/expo-ui/components/ThemeSelector";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@mrmeg/expo-ui/components/Select";
import { Hydrated } from "@mrmeg/expo-ui/components/Hydrated";
import { useThemeStore } from "@mrmeg/expo-ui/state";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { useTranslation } from "react-i18next";
import { setLanguage } from "@/client/features/i18n";
import Config from "@/client/config";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { NotificationSettings } from "@/client/features/notifications/NotificationSettings";
import { PageHeading } from "@/client/features/navigation/PageHeading";
import { IS_GALLERY_APP, stackScreenOf } from "@/client/features/navigation/navDestinations";
import { tabScreenEdges, tabTitleFor, useTabHeaderTitle, useTabScrollProps } from "@/client/features/navigation/tabTitle";
import { routeMetadata } from "@/client/lib/pageSeo";

// Each language is labelled in its own language, so it stays findable whatever
// the app is currently set to.
const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "es", label: "Español" },
] as const;

/** The environment and the API address are for the developer, so an app's own release leaves them out. */
const SHOW_DEVELOPER_ROWS = IS_GALLERY_APP || __DEV__;

export const generateMetadata = routeMetadata;

/**
 * Settings screen - app preferences and configuration.
 */
export default function SettingsRoute() {
  useTabHeaderTitle("settings", { scrollsUnderHeader: true });
  const tabScrollProps = useTabScrollProps("settings");
  const { theme, scheme, contrast, setContrast } = useTheme();
  const userTheme = useThemeStore((state) => state.userTheme);
  const userContrast = useThemeStore((state) => state.userContrast);
  const systemContrast = useThemeStore((state) => state.systemContrast);
  const { t, i18n } = useTranslation();
  const appStyle = useAppStyleStore((state) => state.style);
  const setAppStyle = useAppStyleStore((state) => state.setStyle);
  const appStyleName = APP_STYLES.find((option) => option.value === appStyle)?.look.name;
  const styles = themedStyles(theme);

  const language =
    LANGUAGES.find((lang) => i18n.language === lang.value || i18n.language?.startsWith(lang.value + "-")) ??
    LANGUAGES[0];

  // The switch shows the resolved level. Landing back on the device's own level
  // returns to following the device, so a later OS change still applies.
  const onContrastChange = (checked: boolean) => {
    const desired = checked ? "more" : "standard";
    setContrast(desired === systemContrast ? "system" : desired);
  };

  return (
    <>
      {/* Keep the ScrollView as the screen's first native child — the native
          tab bar finds it via first-subview traversal to drive
          minimizeBehavior and scroll edge effects on iOS 26. `Screen scroll`
          renders its ScrollView as its root; on web the document scrolls. */}
      <Screen
        edges={tabScreenEdges("settings")}
        padded={false}
        scroll
        scrollComponent={NativeHeaderScrollView}
        testID="settings-screen"
        contentContainerStyle={styles.content}
        scrollProps={{ showsVerticalScrollIndicator: false, ...tabScrollProps }}
      >
        {/* Flat grouped lists: the rows carry the screen's 16pt inset, so
            neither the scroll view nor the groups add horizontal padding.
            Each preference is one row with its control trailing. */}
        <View style={styles.column}>
          <PageHeading screen={stackScreenOf("settings")} title={tabTitleFor("settings")} style={styles.pageHeading} />
          <ItemGroup title={t("settings.preferences")}>
            <Item>
              <ItemContent>
                <ItemTitle>{t("settings.themeTitle")}</ItemTitle>
                {userTheme === "system" && (
                  <ItemDescription>
                    {t("settings.matchesDevice", { scheme: t(`settings.theme.${scheme}`) })}
                  </ItemDescription>
                )}
              </ItemContent>
              <ItemActions>
                <ThemeSelector
                  labels={{
                    system: t("settings.theme.system"),
                    light: t("settings.theme.light"),
                    dark: t("settings.theme.dark"),
                  }}
                />
              </ItemActions>
            </Item>
            <Item>
              <ItemContent>
                <ItemTitle>{t("settings.contrastTitle")}</ItemTitle>
                {userContrast === "system" && (
                  <ItemDescription>{t("settings.contrastMatchesDevice")}</ItemDescription>
                )}
              </ItemContent>
              <ItemActions>
                <Switch
                  testID="settings-contrast-switch"
                  checked={contrast === "more"}
                  onCheckedChange={onContrastChange}
                />
              </ItemActions>
            </Item>
            {/* The template's looks to compare: not a choice an app's own user gets. */}
            {IS_GALLERY_APP ? (
              <Item>
                <ItemContent>
                  <ItemTitle>{t("settings.styleTitle")}</ItemTitle>
                  {appStyle === "lumen" && <ItemDescription>{t("settings.styleLumen")}</ItemDescription>}
                  {appStyle === "lumen-lit" && <ItemDescription>{t("settings.styleLumenLit")}</ItemDescription>}
                  {/* Look names, not translated: Refined, Lumen and Lumen lit are names.
                      Three of them need the row's full width, so the control sits
                      under the title rather than beside it. */}
                  <SegmentedControl
                    style={styles.styleControl}
                    values={APP_STYLES.map((option) => option.look.name)}
                    value={appStyleName}
                    onValueChange={(name) => {
                      const next = APP_STYLES.find((option) => option.look.name === name);
                      if (next) setAppStyle(next.value);
                    }}
                  />
                </ItemContent>
              </Item>
            ) : null}
            <Item>
              <ItemContent>
                <ItemTitle>{t("settings.language")}</ItemTitle>
              </ItemContent>
              <ItemActions>
                {/* The Radix-backed Select mints useId()s the server can't
                  reproduce; render it after hydration. */}
                <Hydrated fallback={<SansSerifText size="base" style={styles.settingValue}>{language.label}</SansSerifText>}>
                  <Select value={language} onValueChange={(option) => option && setLanguage(option.value)}>
                    <SelectTrigger size="sm" accessibilityLabel={t("settings.language")}>
                      <SelectValue placeholder={language.label} />
                    </SelectTrigger>
                    <SelectContent>
                      {LANGUAGES.map((lang) => (
                        <SelectItem key={lang.value} value={lang.value} label={lang.label} />
                      ))}
                    </SelectContent>
                  </Select>
                </Hydrated>
              </ItemActions>
            </Item>
          </ItemGroup>

          <NotificationSettings />

          <ItemGroup title={t("settings.about")}>
            <Item>
              <ItemContent>
                <ItemTitle>{t("settings.version")}</ItemTitle>
              </ItemContent>
              <ItemActions>
                <SansSerifText size="base" style={styles.settingValue}>1.0.0</SansSerifText>
              </ItemActions>
            </Item>
            {SHOW_DEVELOPER_ROWS ? (
              <Item>
                <ItemContent>
                  <ItemTitle>{t("settings.environment")}</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <SansSerifText size="base" style={styles.settingValue}>
                    {__DEV__ ? "Development" : "Production"}
                  </SansSerifText>
                </ItemActions>
              </Item>
            ) : null}
            {SHOW_DEVELOPER_ROWS ? (
              <Item>
                <ItemContent>
                  <ItemTitle>{t("settings.apiUrl")}</ItemTitle>
                </ItemContent>
                <ItemActions style={styles.urlActions}>
                  <MonoText size="sm" style={styles.url}>
                    {/* "" means a native release build without EXPO_PUBLIC_API_URL. */}
                    {Config.apiUrl || "—"}
                  </MonoText>
                </ItemActions>
              </Item>
            ) : null}
          </ItemGroup>
        </View>
      </Screen>
    </>
  );
}

// Wide screens cap and centre the column instead of boxing it.
const MAX_CONTENT_WIDTH = 640;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl,
    },
    column: {
      width: "100%",
      maxWidth: MAX_CONTENT_WIDTH,
      alignSelf: "center",
      gap: spacing.sectionSpacing,
    },
    pageHeading: {
      marginHorizontal: spacing.screenPadding,
    },
    // The native control takes no intrinsic width: it stretches across the column.
    styleControl: {
      alignSelf: "stretch",
      marginTop: spacing.sm,
    },
    settingValue: {
      color: theme.colors.mutedForeground,
      maxWidth: 180,
    },
    // Any length: the URL wraps and leaves the row's title its room.
    urlActions: {
      flexShrink: 1,
      maxWidth: "70%",
    },
    url: {
      flexShrink: 1,
      textAlign: "right",
      color: theme.colors.mutedForeground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
