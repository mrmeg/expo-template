/**
 * The Explore tab's previews: its component rail and block spotlight, and nothing
 * else.
 *
 * The rail shows eight small components. Reached through `gallery.tsx`, they cost
 * `/` the whole showcase cluster on every visit: every previewed component, the
 * gallery screens, the media lab and the seeded details. This module holds what
 * Explore draws, and `lazyGallery.tsx` loads it through its own `import()`, so the
 * rest waits for a gallery route. `previews.tsx` spreads `EXPLORE_PREVIEWS`, so
 * each preview still has one definition and the galleries show the same ones.
 *
 * Keep it small: importing `previews.tsx`, `gallery.tsx` or a heavy component here
 * puts that cost back on `/`, and `bun run wire-budget` fails when it does.
 */

import React from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { Badge } from "@mrmeg/expo-ui/components/Badge";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { InputOTP } from "@mrmeg/expo-ui/components/InputOTP";
import { Progress } from "@mrmeg/expo-ui/components/Progress";
import { Skeleton, SkeletonText } from "@mrmeg/expo-ui/components/Skeleton";
import { Slider } from "@mrmeg/expo-ui/components/Slider";
import { Switch } from "@mrmeg/expo-ui/components/Switch";
import { Tabs, TabsList, TabsTrigger } from "@mrmeg/expo-ui/components/Tabs";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SignInFormBlock } from "@/client/blocks/sign-in-form/Block";
import { LanesToday } from "@/client/showcase/samplePool";

/** A row of previews that should wrap rather than overflow a narrow card. */
export function Row({ children, gap = spacing.sm }: { children: React.ReactNode; gap?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap, justifyContent: "center" }}>
      {children}
    </View>
  );
}

/** A stack of previews, used where a component reads better vertically. */
export function Stack({ children, gap = spacing.xs }: { children: React.ReactNode; gap?: number }) {
  return <View style={{ gap, alignSelf: "stretch" }}>{children}</View>;
}

export function SwitchPreview({ label, initial }: { label: string; initial: boolean }) {
  const [checked, setChecked] = React.useState(initial);
  // A bare switch has no visible text; outside an Item row it must be named.
  return <Switch checked={checked} onCheckedChange={setChecked} accessibilityLabel={label} />;
}

export const EXPLORE_PREVIEWS: Record<string, () => React.ReactElement> = {
  Button: () => (
    <Row>
      <Button preset="default" size="sm" text="Continue" />
      <Button preset="outline" size="sm" text="Cancel" />
    </Row>
  ),

  Switch: () => (
    <Row>
      <SwitchPreview label="Notifications" initial />
      <SwitchPreview label="Dark mode" initial={false} />
    </Row>
  ),

  InputOTP: () => <InputOTP value="42" onChangeText={() => {}} length={4} />,

  Slider: () => <View style={{ alignSelf: "stretch" }}><Slider value={62} accessibilityLabel="Volume" /></View>,

  Badge: () => (
    <Row gap={spacing.xs}>
      <Badge text="Active" />
      <Badge variant="secondary" text="Draft" />
      <Badge variant="destructive" text="Failed" />
      <Badge variant="tinted" tone="success" text="Paid" />
    </Row>
  ),

  Tabs: () => (
    <Tabs value="day" onValueChange={() => {}} variant="pill" style={{ alignSelf: "stretch" }}>
      <TabsList>
        <TabsTrigger value="day"><TabsTrigger.Text>Day</TabsTrigger.Text></TabsTrigger>
        <TabsTrigger value="week"><TabsTrigger.Text>Week</TabsTrigger.Text></TabsTrigger>
        <TabsTrigger value="month"><TabsTrigger.Text>Month</TabsTrigger.Text></TabsTrigger>
      </TabsList>
    </Tabs>
  ),

  Progress: () => (
    <Stack gap={spacing.sm}>
      <Progress value={64} />
      <Progress value={32} variant="accent" size="sm" />
    </Stack>
  ),

  Skeleton: () => (
    <Row>
      <Skeleton width={36} height={36} circle />
      <View style={{ flex: 1, minWidth: 80 }}><SkeletonText lines={2} /></View>
    </Row>
  ),
};

export interface ExplorePreviewProps {
  /** Registry id, e.g. `"Button"`. */
  id: string;
  /** Rendered when the id has no preview; defaults to nothing. */
  missing?: React.ReactNode;
}

/** Component form of a rail preview, so it can sit behind `React.lazy`. */
export function ExplorePreview({ id, missing = null }: ExplorePreviewProps) {
  const factory = EXPLORE_PREVIEWS[id];
  return factory ? factory() : <>{missing}</>;
}

/** The block Explore spotlights (`EXPLORE_BLOCK_SPOTLIGHT_ID`). */
export function ExploreSpotlight({ style }: { style?: StyleProp<ViewStyle> }) {
  return <SignInFormBlock visual={<LanesToday sessions={2} />} title="Sign in to book a lane" style={style} />;
}
