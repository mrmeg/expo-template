/**
 * Seeded detail content for the component detail screen.
 *
 * Mockup 05 frame 3 shows a variant row plus a copyable snippet. Writing that
 * by hand for every component would be a lot of prose to keep true, so this
 * seeds the highest-traffic components and everything else falls back to its
 * live preview plus its import path (see `client/showcase/ComponentDetailScreen.tsx`).
 * A component with no entry here still gets a working detail screen — the
 * fallback is the design, not a gap.
 *
 * `variants` are live instances, same as `previews.tsx`: the labelled row is
 * what tells an adopter which preset to reach for. `usage` is copied verbatim,
 * so it has to be code that compiles against the shipped API.
 */

import React from "react";
import { View } from "react-native";

import { Badge } from "@mrmeg/expo-ui/components/Badge";
import { BottomSheet } from "@mrmeg/expo-ui/components/BottomSheet";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@mrmeg/expo-ui/components/Card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@mrmeg/expo-ui/components/Collapsible";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@mrmeg/expo-ui/components/Dialog";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@mrmeg/expo-ui/components/Item";
import { SegmentedControl } from "@mrmeg/expo-ui/components/SegmentedControl";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@mrmeg/expo-ui/components/Select";
import { StatCard } from "@mrmeg/expo-ui/components/StatCard";
import { CaptionText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { Switch } from "@mrmeg/expo-ui/components/Switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@mrmeg/expo-ui/components/Tabs";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { ToggleGroup, ToggleGroupItem } from "@mrmeg/expo-ui/components/ToggleGroup";
import { rawThemeColors, spacing } from "@mrmeg/expo-ui/constants";
import { notify } from "@mrmeg/expo-ui/state";
import { GlassSample, MaterialLabButton, NotifyPromiseButton, pressed, SampleButton } from "@/client/showcase/samples";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ComponentVariant {
  /** Name of the variant, e.g. a preset or size value. */
  label: string;
  /**
   * Heading the variant is shown under, e.g. "Presets" or "States". Variants
   * with no group share one unnamed stage. "Checks" holds the fixtures kept
   * for device checks (tight rows, bundled fonts), after the examples a reader
   * came for.
   */
  group?: string;
  /** A live instance configured for that variant. */
  render: () => React.ReactElement;
}

export interface ComponentDetail {
  /** One line on what the component is for, shown under the title. */
  summary: string;
  /** Labelled variants, rendered as a wrapping row of live instances. */
  variants: ComponentVariant[];
  /** Optional caption shown once under the variants stage (e.g. sample-data notice). */
  variantsNote?: string;
  /** Copyable usage snippet. Must compile against the shipped API. */
  usage: string;
}

// ---------------------------------------------------------------------------
// Controlled-preview wrappers
// ---------------------------------------------------------------------------

/**
 * `aria-disabled` keeps the button focusable and pressable while it is
 * announced and drawn as disabled; the press explains itself instead of
 * silently doing nothing.
 */
function AriaDisabledButton() {
  const [reason, setReason] = React.useState<string | null>(null);
  return (
    <View style={{ alignItems: "flex-start", gap: spacing.xs }}>
      <Button preset="default" size="sm" text="Publish" aria-disabled onPress={() => setReason("Add a title first")} />
      {reason ? <CaptionText>{reason}</CaptionText> : null}
    </View>
  );
}

/**
 * Three compact buttons in a row with no vertical padding or minHeight: the
 * row is exactly as tall as its buttons' roots (28 pt by default, 44 pt with
 * `minTouchTarget`). Used on phones to compare tight-row Fabric touch targets
 * and confirm vertical-only hitSlop does not cross the 8 pt gap sideways.
 */
function TightRowButtonsVariant({ minTouchTarget }: { minTouchTarget?: boolean }) {
  const [last, setLast] = React.useState<{ label: string; count: number } | null>(null);
  const record = (label: string) =>
    setLast((prev) => ({ label, count: prev && prev.label === label ? prev.count + 1 : 1 }));

  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Button preset="outline" size="sm" minTouchTarget={minTouchTarget} text="One" onPress={() => record("One")} />
        <Button preset="outline" size="sm" minTouchTarget={minTouchTarget} text="Two" onPress={() => record("Two")} />
        <Button preset="outline" size="sm" minTouchTarget={minTouchTarget} text="Three" onPress={() => record("Three")} />
      </View>
      <CaptionText>{last ? `Tapped ${last.label} (${last.count})` : "Tap a button or its edge"}</CaptionText>
    </View>
  );
}

/**
 * Field in the bundled Allo font beside plain text in the same font and size
 * (14 pt regular) so a phone check can compare glyphs side by side on iOS and
 * Android.
 */
function BundledFontFieldVariant() {
  const [value, setValue] = React.useState("Allo Sharp a g Q 0123");
  return (
    <View style={{ minWidth: 220, gap: spacing.xs }}>
      <SansSerifText size="base">Allo Sharp a g Q 0123</SansSerifText>
      <TextInput
        size="md"
        label="Bundled font"
        placeholder="Allo Sharp a g Q 0123"
        value={value}
        onChangeText={setValue}
      />
    </View>
  );
}

/** `Switch` has no uncontrolled mode; a dead switch would read as broken. */
function SwitchVariant({ initial, disabled, label }: { initial: boolean; disabled?: boolean; label?: string }) {
  const [checked, setChecked] = React.useState(initial);
  // Inside an Item row the title names the switch; a bare variant needs its own.
  return <Switch checked={checked} onCheckedChange={setChecked} disabled={disabled} accessibilityLabel={label} />;
}

/**
 * `Dialog` with fields. Regression harness for `@expo/ui`-hosted controls
 * inside `DialogContent` on iOS: under react-native-screens' `FullWindowOverlay`
 * the SwiftUI field never mounted, so the odometer could not take focus.
 */
function DialogFormVariant() {
  const [odometer, setOdometer] = React.useState("");
  const [purpose, setPurpose] = React.useState("");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button preset="outline" size="sm" text="Start trip" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start trip</DialogTitle>
          <DialogDescription>Enter the starting odometer and an optional purpose.</DialogDescription>
        </DialogHeader>
        <TextInput
          label="Starting odometer"
          required
          inputMode="numeric"
          placeholder="0"
          value={odometer}
          onChangeText={setOdometer}
        />
        <TextInput
          label="Trip purpose"
          placeholder="Client visit"
          value={purpose}
          onChangeText={setPurpose}
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button preset="ghost" size="sm" text="Cancel" />
          </DialogClose>
          <DialogClose asChild>
            <Button preset="default" size="sm" text="Start" />
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const CHIP_FILTERS = [
  { value: "all", label: "All", count: 24 },
  { value: "waiting", label: "Waiting", count: 3 },
  { value: "ready", label: "Ready", count: 12 },
  { value: "picked-up", label: "Picked up", count: 9 },
] as const;

/** Filter chips, one selected (radio semantics). */
function SingleChipsVariant() {
  const [value, setValue] = React.useState<string | undefined>("ready");
  return (
    <ToggleGroup type="single" variant="chip" size="sm" value={value} onValueChange={setValue}>
      {CHIP_FILTERS.map((filter) => (
        <ToggleGroupItem key={filter.value} value={filter.value} count={filter.count}>
          <SansSerifText>{filter.label}</SansSerifText>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** Filter chips, any number selected (toggle semantics). */
function MultipleChipsVariant() {
  const [value, setValue] = React.useState<string[]>(["waiting", "ready"]);
  return (
    <ToggleGroup type="multiple" variant="chip" size="sm" value={value} onValueChange={setValue}>
      {CHIP_FILTERS.slice(1).map((filter) => (
        <ToggleGroupItem key={filter.value} value={filter.value}>
          <SansSerifText>{filter.label}</SansSerifText>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** The joined segmented row, for comparison with the chips. */
function SegmentedVariant() {
  const [value, setValue] = React.useState<string | undefined>("left");
  return (
    <ToggleGroup type="single" size="sm" value={value} onValueChange={setValue}>
      {(["Left", "Center", "Right"] as const).map((label) => (
        <ToggleGroupItem key={label} value={label.toLowerCase()}>
          <SansSerifText>{label}</SansSerifText>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** Underline tabs, with a panel per tab. */
function UnderlineTabsVariant() {
  const [value, setValue] = React.useState("day");
  return (
    <View style={{ minWidth: 220 }}>
      <Tabs value={value} onValueChange={setValue} variant="underline">
        <TabsList>
          <TabsTrigger value="day"><TabsTrigger.Text>Day</TabsTrigger.Text></TabsTrigger>
          <TabsTrigger value="week"><TabsTrigger.Text>Week</TabsTrigger.Text></TabsTrigger>
        </TabsList>
        <TabsContent value="day">
          <SansSerifText>Today&apos;s activity.</SansSerifText>
        </TabsContent>
        <TabsContent value="week">
          <SansSerifText>This week&apos;s activity.</SansSerifText>
        </TabsContent>
      </Tabs>
    </View>
  );
}

/** Pill tabs on their own, with no panels. */
function PillTabsVariant() {
  const [value, setValue] = React.useState("week");
  return (
    <View style={{ minWidth: 220 }}>
      <Tabs value={value} onValueChange={setValue} variant="pill">
        <TabsList>
          <TabsTrigger value="day"><TabsTrigger.Text>Day</TabsTrigger.Text></TabsTrigger>
          <TabsTrigger value="week"><TabsTrigger.Text>Week</TabsTrigger.Text></TabsTrigger>
        </TabsList>
      </Tabs>
    </View>
  );
}

/** Open section ending with a native TextInput so late Compose height measurement is visible. */
function CollapsibleWithFieldVariant() {
  const [open, setOpen] = React.useState(true);
  const [gateCode, setGateCode] = React.useState("");
  return (
    <View style={{ minWidth: 240 }}>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger>
          <SansSerifText>Delivery details</SansSerifText>
          <Icon name={open ? "chevron-up" : "chevron-down"} size={spacing.iconSm} color="mutedForeground" decorative />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
            <CaptionText>Leave instructions for the courier.</CaptionText>
            <TextInput
              size="sm"
              label="Gate code"
              placeholder="Optional"
              value={gateCode}
              onChangeText={setGateCode}
            />
          </View>
        </CollapsibleContent>
      </Collapsible>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Seeded details
// ---------------------------------------------------------------------------

export const COMPONENT_DETAILS: Record<string, ComponentDetail> = {
  Button: {
    summary: "Six presets and three sizes, with loading, disabled and announced-disabled (aria-disabled) states.",
    variants: [
      { label: "default", group: "Presets", render: () => <SampleButton preset="default" size="sm" text="Save" /> },
      { label: "outline", group: "Presets", render: () => <SampleButton preset="outline" size="sm" text="Cancel" /> },
      { label: "ghost", group: "Presets", render: () => <SampleButton preset="ghost" size="sm" text="Skip" /> },
      { label: "secondary", group: "Presets", render: () => <SampleButton preset="secondary" size="sm" text="Later" /> },
      { label: "destructive", group: "Presets", render: () => <SampleButton preset="destructive" size="sm" text="Delete" /> },
      { label: "link", group: "Presets", render: () => <SampleButton preset="link" size="sm" text="See all" /> },
      { label: "loading", group: "States", render: () => <Button preset="default" size="sm" text="Saving" loading /> },
      { label: "disabled", group: "States", render: () => <Button preset="default" size="sm" text="Save" disabled /> },
      { label: "aria-disabled", group: "States", render: () => <AriaDisabledButton /> },
      { label: "tight row", group: "Checks", render: () => <TightRowButtonsVariant /> },
      { label: "tight row (minTouchTarget)", group: "Checks", render: () => <TightRowButtonsVariant minTouchTarget /> },
    ],
    usage: `<Button
  preset="default"
  text="Save changes"
  onPress={handleSave}
/>

// Announced and dimmed but still pressable, so the press can say why:
<Button text="Publish" aria-disabled={!title} onPress={() => (title ? publish() : notify.info("Add a title first"))} />`,
  },

  TextInput: {
    summary: "Labelled field with helper and error text, three variants, three sizes.",
    variants: [
      {
        label: "outline",
        render: () => (
          <View style={{ minWidth: 200 }}>
            <TextInput size="sm" variant="outline" placeholder="Outline" />
          </View>
        ),
      },
      {
        label: "filled",
        render: () => (
          <View style={{ minWidth: 200 }}>
            <TextInput size="sm" variant="filled" placeholder="Filled" />
          </View>
        ),
      },
      {
        label: "underlined",
        render: () => (
          <View style={{ minWidth: 200 }}>
            <TextInput size="sm" variant="underlined" label="Underlined" placeholder="Type here" />
          </View>
        ),
      },
      { label: "bundled font", group: "Checks", render: () => <BundledFontFieldVariant /> },
      {
        label: "with label",
        render: () => (
          <View style={{ minWidth: 200 }}>
            <TextInput size="sm" label="Email" placeholder="you@example.com" />
          </View>
        ),
      },
      {
        label: "leading icon",
        render: () => (
          <View style={{ minWidth: 220 }}>
            <TextInput
              size="sm"
              placeholder="Search orders"
              leftElement={<Icon name="search" size={spacing.iconSm} color="mutedForeground" decorative />}
            />
          </View>
        ),
      },
      {
        label: "multiline",
        render: () => (
          <View style={{ minWidth: 220 }}>
            {/* eslint-disable-next-line expo-ui/no-restyle -- gallery demo for multiline height via style.minHeight instead of rows */}
            <TextInput size="sm" multiline placeholder="Notes for the team" style={{ minHeight: 88 }} />
          </View>
        ),
      },
      {
        label: "centered",
        render: () => (
          <View style={{ minWidth: 180 }}>
            <TextInput size="sm" placeholder="000000" style={{ textAlign: "center" }} />
          </View>
        ),
      },
      {
        label: "error",
        render: () => <TextInput size="sm" defaultValue="not-an-email" errorText="Enter a valid email" error />,
      },
      {
        label: "dictation",
        render: () => (
          <View style={{ minWidth: 220 }}>
            <TextInput size="sm" multiline dictation placeholder="Type or speak" />
          </View>
        ),
      },
      { label: "disabled", render: () => <TextInput size="sm" defaultValue="Locked" editable={false} /> },
    ],
    usage: `<TextInput
  label="Email"
  value={email}
  onChangeText={setEmail}
  keyboardType="email-address"
  errorText={errors.email}
/>`,
  },

  Switch: {
    summary: "Controlled toggle with an optional iOS-styled variant.",
    variants: [
      { label: "on", render: () => <SwitchVariant initial label="On" /> },
      { label: "off", render: () => <SwitchVariant initial={false} label="Off" /> },
      { label: "disabled", render: () => <SwitchVariant initial disabled label="Disabled" /> },
    ],
    usage: `const [enabled, setEnabled] = useState(false);

<Switch checked={enabled} onCheckedChange={setEnabled} />`,
  },

  Select: {
    summary: "Portal-rendered picker with grouped items and three trigger sizes.",
    variants: [
      {
        label: "sm",
        render: () => (
          <Select>
            <SelectTrigger size="sm" accessibilityLabel="Small sample"><SelectValue placeholder="Small" /></SelectTrigger>
            <SelectContent><SelectItem value="a" label="Option A" /></SelectContent>
          </Select>
        ),
      },
      {
        label: "md",
        render: () => (
          <Select>
            <SelectTrigger size="md" accessibilityLabel="Medium sample"><SelectValue placeholder="Medium" /></SelectTrigger>
            <SelectContent><SelectItem value="a" label="Option A" /></SelectContent>
          </Select>
        ),
      },
      {
        label: "lg",
        render: () => (
          <Select>
            <SelectTrigger size="lg" accessibilityLabel="Large sample"><SelectValue placeholder="Large" /></SelectTrigger>
            <SelectContent><SelectItem value="a" label="Option A" /></SelectContent>
          </Select>
        ),
      },
    ],
    usage: `const [plan, setPlan] = useState<{ value: string; label: string }>();

<Select value={plan} onValueChange={setPlan}>
  <SelectTrigger accessibilityLabel="Plan">
    <SelectValue placeholder="Pick a plan" />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="starter" label="Starter" />
    <SelectItem value="pro" label="Pro" />
  </SelectContent>
</Select>`,
  },

  Dialog: {
    summary: "Modal dialog, plus an AlertDialog variant for destructive confirms.",
    variants: [
      {
        label: "dialog",
        render: () => (
          <Dialog>
            <DialogTrigger asChild>
              <Button preset="outline" size="sm" text="Open dialog" />
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete project?</DialogTitle>
                <DialogDescription>This can&apos;t be undone.</DialogDescription>
              </DialogHeader>
            </DialogContent>
          </Dialog>
        ),
      },
      { label: "form", render: () => <DialogFormVariant /> },
      {
        label: "alert",
        render: () => (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button preset="destructive" size="sm" text="Delete project" />
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialog.Header>
                <AlertDialogTitle>Delete project?</AlertDialogTitle>
                <AlertDialogDescription>This can&apos;t be undone.</AlertDialogDescription>
              </AlertDialog.Header>
              <AlertDialog.Footer>
                <AlertDialogCancel asChild>
                  <Button preset="ghost" size="sm" text="Cancel" />
                </AlertDialogCancel>
                <AlertDialogAction asChild>
                  <Button preset="destructive" size="sm" text="Delete" />
                </AlertDialogAction>
              </AlertDialog.Footer>
            </AlertDialogContent>
          </AlertDialog>
        ),
      },
    ],
    usage: `<Dialog>
  <DialogTrigger asChild>
    <Button preset="outline" text="Delete" />
  </DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Delete project?</DialogTitle>
      <DialogDescription>This can't be undone.</DialogDescription>
    </DialogHeader>
    <DialogFooter>
      <DialogClose asChild>
        <Button preset="ghost" text="Cancel" />
      </DialogClose>
      <Button preset="destructive" text="Delete" onPress={remove} />
    </DialogFooter>
  </DialogContent>
</Dialog>`,
  },

  BottomSheet: {
    summary: "Native sheet on iOS and Android with snap points; a modal on web.",
    variants: [
      {
        label: "default",
        render: () => (
          <BottomSheet>
            <BottomSheet.Trigger asChild>
              <Button preset="outline" size="sm" text="Open sheet" />
            </BottomSheet.Trigger>
            <BottomSheet.Content>
              <BottomSheet.Handle />
              <BottomSheet.Body>
                <SansSerifText>Swipe down or tap the backdrop to close.</SansSerifText>
              </BottomSheet.Body>
            </BottomSheet.Content>
          </BottomSheet>
        ),
      },
      {
        label: "snap points",
        render: () => (
          <BottomSheet snapPoints={["30%", "70%"]}>
            <BottomSheet.Trigger asChild>
              <Button preset="outline" size="sm" text="30% / 70%" />
            </BottomSheet.Trigger>
            <BottomSheet.Content>
              <BottomSheet.Handle />
              <BottomSheet.Body>
                <SansSerifText>Two detents. Drag the handle to switch.</SansSerifText>
              </BottomSheet.Body>
            </BottomSheet.Content>
          </BottomSheet>
        ),
      },
    ],
    usage: `<BottomSheet snapPoints={["50%", "90%"]}>
  <BottomSheet.Trigger asChild>
    <Button text="Share" />
  </BottomSheet.Trigger>
  <BottomSheet.Content>
    <BottomSheet.Handle />
    <BottomSheet.Body>{children}</BottomSheet.Body>
  </BottomSheet.Content>
</BottomSheet>`,
  },

  Tabs: {
    summary: "Underline or pill tabs with matched content panels.",
    variants: [
      { label: "underline", render: () => <UnderlineTabsVariant /> },
      { label: "pill", render: () => <PillTabsVariant /> },
    ],
    usage: `const [tab, setTab] = useState("account");

<Tabs value={tab} onValueChange={setTab} variant="pill">
  <TabsList>
    <TabsTrigger value="account">
      <TabsTrigger.Text>Account</TabsTrigger.Text>
    </TabsTrigger>
    <TabsTrigger value="billing">
      <TabsTrigger.Text>Billing</TabsTrigger.Text>
    </TabsTrigger>
  </TabsList>
  <TabsContent value="account">{...}</TabsContent>
  <TabsContent value="billing">{...}</TabsContent>
</Tabs>`,
  },

  Badge: {
    summary: "Inline status pill. The tinted variant takes a tone for status that sits in content.",
    variants: [
      { label: "default", render: () => <Badge text="Active" /> },
      { label: "secondary", render: () => <Badge variant="secondary" text="Draft" /> },
      { label: "outline", render: () => <Badge variant="outline" text="Beta" /> },
      { label: "destructive", render: () => <Badge variant="destructive" text="Failed" /> },
      { label: "tinted success", render: () => <Badge variant="tinted" tone="success" text="Paid" /> },
      { label: "tinted warning", render: () => <Badge variant="tinted" tone="warning" text="Due soon" /> },
      { label: "tinted info", render: () => <Badge variant="tinted" tone="info" text="In transit" /> },
      { label: "tinted destructive", render: () => <Badge variant="tinted" tone="destructive" text="Overdue" /> },
      { label: "tinted neutral", render: () => <Badge variant="tinted" tone="neutral" text="Archived" /> },
    ],
    usage: `<Badge variant="tinted" tone="success" text="Paid" />`,
  },

  ToggleGroup: {
    summary: "Single or multi toggle groups: a joined segmented row, or filter chips that wrap.",
    variants: [
      { label: "chip, single", render: () => <SingleChipsVariant /> },
      { label: "chip, multiple", render: () => <MultipleChipsVariant /> },
      { label: "default", render: () => <SegmentedVariant /> },
    ],
    usage: `const [filter, setFilter] = useState<string | undefined>("ready");

<ToggleGroup type="single" variant="chip" value={filter} onValueChange={setFilter}>
  <ToggleGroupItem value="waiting" count={3}>
    <SansSerifText>Waiting</SansSerifText>
  </ToggleGroupItem>
  <ToggleGroupItem value="ready" count={12}>
    <SansSerifText>Ready</SansSerifText>
  </ToggleGroupItem>
</ToggleGroup>`,
  },

  Card: {
    summary:
      "One item in a collection (a feed entry, a grid tile) or a single tappable object, with header, content, and footer slots. Not a layout box: group rows with ItemGroup instead.",
    variants: [
      {
        label: "default",
        render: () => (
          <View style={{ minWidth: 200 }}>
            <Card>
              <CardHeader>
                <CardTitle>Weekly report</CardTitle>
                <CardDescription>Updated 2h ago</CardDescription>
              </CardHeader>
            </Card>
          </View>
        ),
      },
      {
        label: "outline",
        render: () => (
          <View style={{ minWidth: 200 }}>
            <Card variant="outline">
              <CardContent>
                <SansSerifText>No shadow, visible border.</SansSerifText>
              </CardContent>
            </Card>
          </View>
        ),
      },
      {
        label: "ghost",
        render: () => (
          <View style={{ minWidth: 200 }}>
            <Card variant="ghost">
              <CardContent>
                <SansSerifText>Transparent surface.</SansSerifText>
              </CardContent>
            </Card>
          </View>
        ),
      },
      {
        label: "pressable",
        render: () => (
          <View style={{ minWidth: 200 }}>
            <Card onPress={pressed("Open report")}>
              <CardHeader>
                <CardTitle>Open report</CardTitle>
                <CardDescription>Presses dim; keyboard focus shows the ring.</CardDescription>
              </CardHeader>
            </Card>
          </View>
        ),
      },
    ],
    usage: `<Card>
  <CardHeader>
    <CardTitle>Weekly report</CardTitle>
    <CardDescription>Updated 2h ago</CardDescription>
  </CardHeader>
  <CardContent>{children}</CardContent>
  <CardFooter>
    <Button text="Open" onPress={open} />
  </CardFooter>
</Card>`,
  },

  Item: {
    summary:
      "List and settings rows. Stack them in an ItemGroup: full-width rows, hairlines inset under the title, no box around the group.",
    variants: [
      {
        label: "ItemGroup",
        render: () => (
          <View style={{ minWidth: 260 }}>
            <ItemGroup title="Account" footer="Signed in as jane@example.com">
              <Item onPress={pressed("Edit profile")}>
                <ItemMedia icon="user" />
                <ItemContent>
                  <ItemTitle>Edit profile</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <Icon name="chevron-right" size={18} color="mutedForeground" />
                </ItemActions>
              </Item>
              <Item>
                <ItemMedia icon="bell" />
                <ItemContent>
                  <ItemTitle>Notifications</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <SwitchVariant initial />
                </ItemActions>
              </Item>
            </ItemGroup>
          </View>
        ),
      },
      {
        label: "without media",
        render: () => (
          <View style={{ minWidth: 260 }}>
            <ItemGroup title="About">
              <Item>
                <ItemContent>
                  <ItemTitle>Version</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <ItemDescription>2.1.0</ItemDescription>
                </ItemActions>
              </Item>
              <Item>
                <ItemContent>
                  <ItemTitle>Build</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <ItemDescription>2026.09.25</ItemDescription>
                </ItemActions>
              </Item>
            </ItemGroup>
          </View>
        ),
      },
    ],
    usage: `<ItemGroup title="Account" footer="Signed in as jane@example.com">
  <Item onPress={openProfile}>
    <ItemMedia icon="user" />
    <ItemContent>
      <ItemTitle>Edit profile</ItemTitle>
    </ItemContent>
    <ItemActions>
      <Icon name="chevron-right" size={18} color="mutedForeground" />
    </ItemActions>
  </Item>
  <Item>
    <ItemMedia icon="bell" />
    <ItemContent>
      <ItemTitle>Notifications</ItemTitle>
    </ItemContent>
    <ItemActions>
      <Switch checked={enabled} onCheckedChange={setEnabled} />
    </ItemActions>
  </Item>
</ItemGroup>`,
  },

  Collapsible: {
    summary: "One-off disclosure with animated height on every platform.",
    variants: [
      { label: "open with field", render: () => <CollapsibleWithFieldVariant /> },
    ],
    usage: `<Collapsible defaultOpen>
  <CollapsibleTrigger>
    <SansSerifText>Delivery details</SansSerifText>
  </CollapsibleTrigger>
  <CollapsibleContent>
    <TextInput label="Gate code" placeholder="Optional" />
  </CollapsibleContent>
</Collapsible>`,
  },

  SegmentedControl: {
    summary: "Platform segmented control at md; kit-drawn at lg, as tall as a touch target (44 pt, 48 dp on Android).",
    variants: [
      {
        label: "md (light)",
        render: () => (
          <View
            style={{
              minWidth: 220,
              padding: spacing.xs,
              borderRadius: spacing.radiusMd,
              backgroundColor: rawThemeColors.light.background,
            }}
          >
            <SegmentedControl values={["Day", "Week", "Month"]} defaultValue="Day" appearance="light" />
          </View>
        ),
      },
      {
        label: "md (dark)",
        render: () => (
          <View
            style={{
              minWidth: 220,
              padding: spacing.xs,
              borderRadius: spacing.radiusMd,
              backgroundColor: rawThemeColors.dark.background,
            }}
          >
            <SegmentedControl values={["Day", "Week", "Month"]} defaultValue="Day" appearance="dark" />
          </View>
        ),
      },
      {
        label: "lg (touch target)",
        render: () => (
          <View style={{ minWidth: 220 }}>
            <SegmentedControl size="lg" values={["Day", "Week", "Month"]} defaultValue="Day" />
          </View>
        ),
      },
    ],
    usage: `<SegmentedControl
  values={["Day", "Week", "Month"]}
  value={range}
  onValueChange={setRange}
/>`,
  },

  StatCard: {
    summary:
      "Metric tile: label, large value, optional unit and change line. A Card, so use it for tiles in a scrolling metrics rail or one tappable metric.",
    variants: [
      {
        label: "with unit",
        render: () => (
          <View style={{ minWidth: 150 }}>
            <StatCard label="Open orders" value="14" unit="to ship" />
          </View>
        ),
      },
      {
        label: "narrow wrap",
        render: () => (
          <View style={{ width: 108 }}>
            <StatCard label="Open orders" value="14" unit="to ship" />
          </View>
        ),
      },
      {
        label: "up",
        render: () => (
          <View style={{ minWidth: 150 }}>
            <StatCard label="Revenue" value="48.2" unit="k" change={{ value: "+12.5%", direction: "up" }} />
          </View>
        ),
      },
      {
        label: "down",
        render: () => (
          <View style={{ minWidth: 150 }}>
            <StatCard label="Churn" value="1.9" unit="%" change={{ value: "-0.3%", direction: "down" }} />
          </View>
        ),
      },
      {
        label: "with icon",
        render: () => (
          <View style={{ minWidth: 150 }}>
            <StatCard label="NPS" value={62} icon="face-slightly-smiling" change={{ value: "+4", direction: "neutral" }} />
          </View>
        ),
      },
    ],
    variantsNote: "Sample figures, not live data",
    usage: `<StatCard
  label="Revenue"
  value="48.2"
  unit="k"
  change={{ value: "+12.5%", direction: "up" }}
/>`,
  },

  Glass: {
    summary:
      "Three materials, from a thin chip over a picture to a thick panel, and a control variant that is Liquid Glass on iOS 26. Where blur is not available it draws a more opaque fill with the same edge.",
    variants: [
      { label: "thin", group: "Materials", render: () => <GlassSample material="thin" /> },
      { label: "regular", group: "Materials", render: () => <GlassSample material="regular" /> },
      { label: "thick", group: "Materials", render: () => <GlassSample material="thick" /> },
      { label: "blur off", group: "Materials", render: () => <GlassSample blur={false} /> },
      { label: "control", group: "Round button", render: () => <GlassSample control /> },
      { label: "over a page that scrolls", group: "On a whole screen", render: () => <MaterialLabButton /> },
    ],
    usage: `import { Glass, GlassBackdrop, GlassScene } from "@mrmeg/expo-ui/components/Glass";

<GlassScene style={{ flex: 1 }}>
  <GlassBackdrop style={{ flex: 1 }}>
    <ScrollView>{children}</ScrollView>
  </GlassBackdrop>
  <Glass material="thin" style={{ position: "absolute", left: 16, bottom: 16, padding: 12 }}>
    <SansSerifText size="sm">Lake view</SansSerifText>
  </Glass>
</GlassScene>`,
  },

  Notification: {
    summary:
      "One toast at a time, drawn by the root UIProvider. Call notify from anywhere; it needs no component on the screen.",
    variants: [
      { label: "loading, then the result", render: () => <NotifyPromiseButton /> },
      {
        label: "with an action",
        render: () => (
          <Button
            preset="outline"
            size="sm"
            text="Archive message"
            onPress={() =>
              notify({
                type: "success",
                title: "Message archived",
                action: { label: "Undo", onPress: () => notify.info("Message restored") },
              })
            }
          />
        ),
      },
    ],
    usage: `notify.success("Profile updated");
notify({ type: "error", title: "Upload failed", action: { label: "Try again", onPress: retryUpload } });

await notify.promise(saveProfile(), {
  loading: "Saving…",
  success: "Profile saved",
  error: "Couldn't save your profile",
});`,
  },
};

/** Detail content for a component id, or `null` when it isn't seeded yet. */
export function getComponentDetail(id: string): ComponentDetail | null {
  return COMPONENT_DETAILS[id] ?? null;
}

/** Components an app reaches through something other than their own name. */
const IMPORT_LINES: Record<string, string> = {
  // `UIProvider` draws `Notification`; an app calls `notify`.
  Notification: "import { notify } from \"@mrmeg/expo-ui/state\";",
};

/** The import line every detail screen shows, seeded or not. */
export function importSnippet(id: string, importPath: string): string {
  return IMPORT_LINES[id] ?? `import { ${id} } from "${importPath}";`;
}

/** Spacing between variant tiles — exported so the screen and tests agree. */
export const VARIANT_GAP = spacing.sm;
