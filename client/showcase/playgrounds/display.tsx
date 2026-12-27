/**
 * Playgrounds for the components people read: display, layout, typography
 * and the overlays that open from a trigger.
 *
 * Same pattern as `actions.tsx`: the props worth changing in `controls` (the
 * variant first, states last), the real component in `render`, and `code`
 * printing exactly that through `jsx()` with the component's own defaults.
 * Compound components print their root with a short, real child structure;
 * where the props that change live on a child (`TooltipContent`,
 * `PopoverContent`, `ItemMedia`), that child is printed with its own defaults.
 */

import React from "react";
import { View } from "react-native";
import { AnimatedView } from "@mrmeg/expo-ui/components/AnimatedView";
import { Avatar } from "@mrmeg/expo-ui/components/Avatar";
import { Badge } from "@mrmeg/expo-ui/components/Badge";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@mrmeg/expo-ui/components/Card";
import { Carousel } from "@mrmeg/expo-ui/components/Carousel";
import { Checkbox } from "@mrmeg/expo-ui/components/Checkbox";
import { Drawer } from "@mrmeg/expo-ui/components/Drawer";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { Image } from "@mrmeg/expo-ui/components/Image";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { Label } from "@mrmeg/expo-ui/components/Label";
import { Popover, PopoverBody, PopoverContent, PopoverTrigger } from "@mrmeg/expo-ui/components/Popover";
import { Progress } from "@mrmeg/expo-ui/components/Progress";
import { SectionHeader } from "@mrmeg/expo-ui/components/SectionHeader";
import { Separator } from "@mrmeg/expo-ui/components/Separator";
import { Skeleton } from "@mrmeg/expo-ui/components/Skeleton";
import { StatCard } from "@mrmeg/expo-ui/components/StatCard";
import { BodyText, SansSerifText, StyledText } from "@mrmeg/expo-ui/components/StyledText";
import { Tooltip, TooltipContent, TooltipTrigger } from "@mrmeg/expo-ui/components/Tooltip";
import { spacing } from "@mrmeg/expo-ui/constants";
import { notify } from "@mrmeg/expo-ui/state";

import { PICTURES, type SamplePicture } from "../pictures";
import {
  CopyLinkButton,
  ErrorBoundarySample,
  MediaControlSample,
  PictureStage,
  pressed,
  SCRUBBER_BUFFERED,
  SCRUBBER_DURATION,
  ScrubberSample,
} from "../samples";
import { choice, definePlayground, jsx, number, raw, text, toggle, type AnyPlayground } from "../playground";

/** The `require()` an app would write for a picture, for the snippets. */
const requirePicture = ({ path }: SamplePicture) => raw(`require("${path}")`);

/** A slider value without float noise, so the snippet prints `0.7`, not `0.7000000000000001`. */
const round2 = (value: number) => Math.round(value * 100) / 100;

/** Indents every line of `code` by `levels` steps of two spaces, for a child nested in a `children` string. */
const indent = (code: string, levels = 1) =>
  code.split("\n").map((line) => (line ? `${"  ".repeat(levels)}${line}` : line)).join("\n");

function PopoverCheckbox() {
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  return <Checkbox checked={unreadOnly} onCheckedChange={setUnreadOnly} label="Only unread" />;
}

const NOTIFICATION_DETAIL = "Your new name shows on every device.";

const CAROUSEL_SLIDES = ["First slide", "Second slide", "Third slide"];

export const DISPLAY_PLAYGROUNDS: Record<string, AnyPlayground> = {
  // ── Feedback ────────────────────────────────────────────────────────────
  Progress: definePlayground({
    layout: "fill",
    controls: {
      variant: choice("Variant", ["default", "accent", "destructive"]),
      size: choice("Size", ["sm", "md", "lg"], "md"),
      value: number("Value", { min: 0, max: 100, step: 5 }, 60),
      indeterminate: toggle("Indeterminate"),
    },
    render: ({ variant, size, value, indeterminate }) => (
      <Progress variant={variant} size={size} value={indeterminate ? undefined : value} />
    ),
    code: ({ variant, size, value, indeterminate }) =>
      jsx(
        "Progress",
        // Leaving `value` out is what makes the bar indeterminate.
        { value: indeterminate ? undefined : value, variant, size },
        { defaults: { variant: "default", size: "md" } },
      ),
  }),

  Skeleton: definePlayground({
    controls: {
      width: number("Width", { min: 24, max: 280, step: 8 }, 200),
      height: number("Height", { min: 8, max: 96, step: 4 }, 20),
      circle: toggle("Circle"),
    },
    // A circle takes its diameter from `height` and ignores `width`.
    render: ({ width, height, circle }) => <Skeleton width={width} height={height} circle={circle} />,
    code: ({ width, height, circle }) =>
      jsx(
        "Skeleton",
        { width: circle ? undefined : width, height, circle },
        { defaults: { height: 20, circle: false } },
      ),
  }),

  EmptyState: definePlayground({
    layout: "fill",
    controls: {
      align: choice("Align", ["leading", "center"]),
      icon: choice("Icon", ["none", "inbox", "search", "folder"]),
      title: text("Title", "No loans yet"),
      actionLabel: text("Action", "Browse tools"),
      tile: toggle("Tile"),
      bordered: toggle("Bordered"),
    },
    render: ({ align, icon, title, actionLabel, tile, bordered }) => (
      <EmptyState
        align={align}
        icon={icon === "none" ? undefined : icon}
        title={title}
        description="A tool you borrow shows here."
        actionLabel={actionLabel || undefined}
        onAction={actionLabel ? pressed(actionLabel) : undefined}
        tile={tile}
        bordered={bordered}
      />
    ),
    code: ({ align, icon, title, actionLabel, tile, bordered }) =>
      jsx(
        "EmptyState",
        {
          align,
          icon: icon === "none" ? undefined : icon,
          title,
          description: "A tool you borrow shows here.",
          actionLabel: actionLabel || undefined,
          onAction: actionLabel ? raw("openTools") : undefined,
          tile,
          bordered,
        },
        { defaults: { tile: false, bordered: false } },
      ),
  }),

  Notification: definePlayground({
    controls: {
      type: choice("Type", ["success", "error", "info", "warning"]),
      title: text("Title", "Profile updated"),
      detail: toggle("Detail line"),
      position: choice("Position", ["top", "bottom"]),
      stays: toggle("Stays until closed"),
    },
    render: ({ type, title, detail, position, stays }) => (
      <Button
        preset="outline"
        text="Show notification"
        onPress={() =>
          notify({
            type,
            title,
            messages: detail ? [NOTIFICATION_DETAIL] : undefined,
            position,
            duration: stays ? 0 : undefined,
          })
        }
      />
    ),
    code: ({ type, title, detail, position, stays }) => {
      const options = [
        detail ? `messages: [${JSON.stringify(NOTIFICATION_DETAIL)}],` : null,
        position === "top" ? null : `position: ${JSON.stringify(position)},`,
        stays ? "duration: 0," : null,
      ].filter(Boolean);
      const call =
        options.length === 0
          ? `notify.${type}(${JSON.stringify(title)})`
          : [`notify.${type}(${JSON.stringify(title)}, {`, ...options.map((line) => `  ${line}`), "})"].join("\n");
      return ["<Button", "  text=\"Show notification\"", "  onPress={() =>", indent(call, 2), "  }", "/>"].join("\n");
    },
  }),

  ErrorBoundary: definePlayground({
    layout: "fill",
    controls: {
      fallback: choice("Fallback", ["built in", "your own"]),
    },
    // Keyed, so a section broken under one fallback starts whole under the other.
    render: ({ fallback }) => <ErrorBoundarySample key={fallback} custom={fallback === "your own"} />,
    code: ({ fallback }) =>
      jsx(
        "ErrorBoundary",
        { catchErrors: "always", FallbackComponent: fallback === "your own" ? raw("OrdersFallback") : undefined },
        { children: "<RecentOrders />" },
      ),
  }),

  // ── Media ───────────────────────────────────────────────────────────────
  MediaControlButton: definePlayground({
    layout: "fill",
    controls: {
      control: choice("Control", ["play", "mute"]),
      size: choice("Size", ["sm", "md", "lg"], "md"),
      disabled: toggle("Disabled"),
    },
    render: ({ control, size, disabled }) => (
      <PictureStage>
        <MediaControlSample key={control} control={control} size={size} disabled={disabled} />
      </PictureStage>
    ),
    code: ({ control, size, disabled }) =>
      jsx(
        "MediaControlButton",
        control === "play"
          ? {
            icon: raw("playing ? \"pause\" : \"play\""),
            accessibilityLabel: raw("playing ? \"Pause\" : \"Play\""),
            size,
            disabled,
            onPress: raw("togglePlaying"),
          }
          : {
            icon: raw("muted ? \"volume-x\" : \"volume-2\""),
            accessibilityLabel: "Mute",
            selected: raw("muted"),
            size,
            disabled,
            onPress: raw("toggleMuted"),
          },
        { defaults: { size: "md", disabled: false } },
      ),
  }),

  MediaScrubber: definePlayground({
    layout: "fill",
    controls: {
      tone: choice("Tone", ["default", "overlay"]),
      buffered: toggle("Buffered", true),
      disabled: toggle("Disabled"),
    },
    render: ({ tone, buffered, disabled }) => <ScrubberSample tone={tone} buffered={buffered} disabled={disabled} />,
    code: ({ tone, buffered, disabled }) =>
      jsx(
        "MediaScrubber",
        {
          value: raw("position"),
          duration: SCRUBBER_DURATION,
          buffered: buffered ? SCRUBBER_BUFFERED : undefined,
          tone,
          disabled,
          onScrubChange: raw("setPosition"),
          onScrubEnd: raw("setPosition"),
        },
        { defaults: { tone: "default", disabled: false } },
      ),
  }),

  // ── Layout ──────────────────────────────────────────────────────────────
  Avatar: definePlayground({
    controls: {
      size: choice("Size", ["sm", "md", "lg"], "md"),
      shape: choice("Shape", ["circle", "square"]),
      name: text("Name", "Sample user"),
      image: toggle("Image"),
    },
    // Clear the name to see the last fallback, the `user` icon.
    render: ({ size, shape, name, image }) => (
      <Avatar size={size} shape={shape} name={name || undefined} source={image ? PICTURES.dunes.source : undefined} />
    ),
    code: ({ size, shape, name, image }) =>
      jsx(
        "Avatar",
        {
          source: image ? requirePicture(PICTURES.dunes) : undefined,
          name: name || undefined,
          size,
          shape,
        },
        { defaults: { size: "md", shape: "circle" } },
      ),
  }),

  Card: definePlayground({
    layout: "fill",
    controls: {
      variant: choice("Variant", ["default", "outline", "ghost"]),
      pressable: toggle("Pressable"),
      disabled: toggle("Disabled"),
    },
    render: ({ variant, pressable, disabled }) => (
      <Card variant={variant} onPress={pressable ? pressed("Weekly report") : undefined} disabled={disabled}>
        <CardHeader>
          <CardTitle>Weekly report</CardTitle>
          <CardDescription>Updated every Monday</CardDescription>
        </CardHeader>
        <CardContent>
          <BodyText>Sample text for the body of the card.</BodyText>
        </CardContent>
      </Card>
    ),
    code: ({ variant, pressable, disabled }) =>
      jsx(
        "Card",
        // `disabled` only matters on a pressable card.
        { variant, onPress: pressable ? raw("openReport") : undefined, disabled: pressable ? disabled : undefined },
        {
          defaults: { variant: "default", disabled: false },
          children: [
            "<CardHeader>",
            "  <CardTitle>Weekly report</CardTitle>",
            "  <CardDescription>Updated every Monday</CardDescription>",
            "</CardHeader>",
            "<CardContent>",
            "  <BodyText>Sample text for the body of the card.</BodyText>",
            "</CardContent>",
          ].join("\n"),
        },
      ),
  }),

  Item: definePlayground({
    layout: "fill",
    controls: {
      tile: toggle("Media tile"),
      pressable: toggle("Pressable", true),
      separator: toggle("Separator"),
      disabled: toggle("Disabled"),
    },
    render: ({ tile, pressable, separator, disabled }) => (
      <Item onPress={pressable ? pressed("Notifications") : undefined} separator={separator} disabled={disabled}>
        <ItemMedia icon="bell" tile={tile} />
        <ItemContent>
          <ItemTitle>Notifications</ItemTitle>
          <ItemDescription>Push and email alerts</ItemDescription>
        </ItemContent>
        {pressable && (
          <ItemActions>
            <Icon name="chevron-right" size={18} color="mutedForeground" />
          </ItemActions>
        )}
      </Item>
    ),
    code: ({ tile, pressable, separator, disabled }) => {
      const children = [
        jsx("ItemMedia", { icon: "bell", tile }, { defaults: { tile: false } }),
        "<ItemContent>",
        "  <ItemTitle>Notifications</ItemTitle>",
        "  <ItemDescription>Push and email alerts</ItemDescription>",
        "</ItemContent>",
        ...(pressable
          ? [
            "<ItemActions>",
            "  <Icon name=\"chevron-right\" size={18} color=\"mutedForeground\" />",
            "</ItemActions>",
          ]
          : []),
      ];
      return jsx(
        "Item",
        { onPress: pressable ? raw("openNotifications") : undefined, separator, disabled: pressable ? disabled : undefined },
        { defaults: { separator: false, disabled: false }, children: children.join("\n") },
      );
    },
  }),

  SectionHeader: definePlayground({
    layout: "fill",
    controls: {
      align: choice("Align", ["leading", "center"]),
      title: text("Title", "Due this week"),
      description: text("Description", ""),
    },
    render: ({ align, title, description }) => (
      <SectionHeader align={align} title={title} description={description || undefined} />
    ),
    code: ({ align, title, description }) =>
      jsx("SectionHeader", { title, description: description || undefined, align }, { defaults: { align: "leading" } }),
  }),

  Separator: definePlayground({
    layout: "fill",
    controls: {
      orientation: choice("Orientation", ["horizontal", "vertical"]),
      variant: choice("Variant", ["default", "muted", "primary"]),
      size: choice("Size", ["sm", "md", "lg"]),
    },
    // A vertical separator is as tall as its row, so the stage gives it one.
    render: ({ orientation, variant, size }) =>
      orientation === "vertical" ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", height: spacing.xl }}>
          <SansSerifText>Inbox</SansSerifText>
          <Separator orientation="vertical" variant={variant} size={size} />
          <SansSerifText>Archive</SansSerifText>
        </View>
      ) : (
        <View>
          <SansSerifText>Inbox</SansSerifText>
          <Separator variant={variant} size={size} />
          <SansSerifText>Archive</SansSerifText>
        </View>
      ),
    code: ({ orientation, variant, size }) =>
      jsx(
        "Separator",
        { orientation, variant, size },
        { defaults: { orientation: "horizontal", variant: "default", size: "sm" } },
      ),
  }),

  StatCard: definePlayground({
    layout: "fill",
    controls: {
      label: text("Label", "Sample figure"),
      value: text("Value", "1,240"),
      unit: text("Unit", "items"),
      change: toggle("Change"),
      direction: choice("Direction", ["up", "down", "neutral"]),
    },
    render: ({ label, value, unit, change, direction }) => (
      <StatCard
        label={label}
        value={value}
        unit={unit || undefined}
        change={change ? { value: "+12 (sample)", direction } : undefined}
      />
    ),
    code: ({ label, value, unit, change, direction }) =>
      jsx("StatCard", {
        label,
        value,
        unit: unit || undefined,
        change: change ? raw(`{ value: "+12 (sample)", direction: "${direction}" }`) : undefined,
      }),
  }),

  // ── Typography ──────────────────────────────────────────────────────────
  Icon: definePlayground({
    controls: {
      name: choice("Name", ["heart", "star", "clock", "mail", "bell", "calendar"]),
      size: number("Size", { min: 12, max: 48, step: 2 }, 24),
      color: choice("Color", ["text", "primary", "mutedForeground", "destructive", "success"]),
    },
    render: ({ name, size, color }) => <Icon name={name} size={size} color={color} />,
    code: ({ name, size, color }) =>
      // An icon with no `color` draws in the theme's `text` color.
      jsx("Icon", { name, size, color }, { defaults: { size: 24, color: "text" } }),
  }),

  StyledText: definePlayground({
    controls: {
      semantic: choice("Semantic", ["title", "heading", "subheading", "body", "caption", "label", "eyebrow"], "heading"),
      variant: choice("Font", ["sansSerif", "serif", "mono"]),
      text: text("Text", "Sample text"),
      italic: toggle("Italic"),
    },
    render: ({ semantic, variant, text: content, italic }) => (
      <StyledText semantic={semantic} variant={variant} italic={italic}>
        {content}
      </StyledText>
    ),
    code: ({ semantic, variant, text: content, italic }) =>
      jsx("StyledText", { semantic, variant, italic }, { defaults: { variant: "sansSerif", italic: false }, children: content }),
  }),

  Label: definePlayground({
    controls: {
      size: choice("Size", ["sm", "md", "lg"], "md"),
      text: text("Text", "Email"),
      required: toggle("Required"),
      error: toggle("Error"),
      disabled: toggle("Disabled"),
    },
    render: ({ size, text: content, required, error, disabled }) => (
      <Label size={size} required={required} error={error} disabled={disabled}>
        {content}
      </Label>
    ),
    code: ({ size, text: content, required, error, disabled }) =>
      jsx(
        "Label",
        { size, required, error, disabled },
        { defaults: { size: "md", required: false, error: false, disabled: false }, children: content },
      ),
  }),

  // ── Motion and media ────────────────────────────────────────────────────
  AnimatedView: definePlayground({
    controls: {
      type: choice("Type", ["fade", "fadeSlideUp", "fadeSlideDown", "scale"], "fadeSlideUp"),
      enterDuration: number("Duration", { min: 100, max: 1000, step: 50 }, 200),
    },
    // It animates on mount only, so the key remounts it and each change replays the entrance.
    render: ({ type, enterDuration }) => (
      <AnimatedView key={`${type}-${enterDuration}`} type={type} enterDuration={enterDuration}>
        <Badge variant="secondary" text="Saved" />
      </AnimatedView>
    ),
    code: ({ type, enterDuration }) =>
      jsx(
        "AnimatedView",
        { type, enterDuration },
        { defaults: { type: "fade", enterDuration: 200 }, children: "<Badge variant=\"secondary\" text=\"Saved\" />" },
      ),
  }),

  Image: definePlayground({
    layout: "fill",
    controls: {
      fit: choice("Fit", ["cover", "contain", "fill", "none", "scale-down"]),
      aspectRatio: choice("Ratio", ["1:1", "4:3", "16:9", "3:1"]),
      radius: choice("Radius", ["none", "sm", "md", "lg", "full"], "md"),
    },
    // A landscape picture in a frame of another ratio, so each fit looks different.
    render: ({ fit, aspectRatio, radius }) => (
      <Image source={PICTURES.lake.source} alt={PICTURES.lake.alt} fit={fit} aspectRatio={aspectRatio} radius={radius} />
    ),
    code: ({ fit, aspectRatio, radius }) =>
      jsx(
        "Image",
        { source: requirePicture(PICTURES.lake), alt: PICTURES.lake.alt, fit, aspectRatio, radius },
        { defaults: { fit: "cover", radius: "none" } },
      ),
  }),

  Carousel: definePlayground({
    layout: "fill",
    controls: {
      itemWidth: number("Slide width", { min: 0.5, max: 1, step: 0.05 }, 0.85),
      showDots: toggle("Dots", true),
      snap: toggle("Snap", true),
    },
    render: ({ itemWidth, showDots, snap }) => (
      <Carousel itemWidth={round2(itemWidth)} showDots={showDots} snap={snap} contentPadding={0} gap={spacing.sm}>
        {CAROUSEL_SLIDES.map((slide) => (
          <Card key={slide}>
            <CardContent style={{ paddingTop: spacing.cardPadding }}>
              <BodyText>{slide}</BodyText>
            </CardContent>
          </Card>
        ))}
      </Carousel>
    ),
    code: ({ itemWidth, showDots, snap }) =>
      jsx(
        "Carousel",
        { itemWidth: round2(itemWidth), showDots, snap, contentPadding: 0, gap: raw("spacing.sm") },
        {
          defaults: { itemWidth: 0.85, showDots: true, snap: true },
          children: [
            "{slides.map((slide) => (",
            "  <Card key={slide.id}>",
            "    <CardContent>",
            "      <BodyText>{slide.title}</BodyText>",
            "    </CardContent>",
            "  </Card>",
            "))}",
          ].join("\n"),
        },
      ),
  }),

  // ── Overlay ─────────────────────────────────────────────────────────────
  // Each one is the real trigger wired to the real overlay, so the stage opens it.
  Tooltip: definePlayground({
    controls: {
      variant: choice("Variant", ["default", "dark", "light"]),
      side: choice("Side", ["top", "bottom"]),
      align: choice("Align", ["center", "start", "end"]),
    },
    render: ({ variant, side, align }) => (
      <Tooltip>
        <TooltipTrigger asChild>
          <CopyLinkButton />
        </TooltipTrigger>
        <TooltipContent variant={variant} side={side} align={align}>
          <StyledText size="sm">Anyone with the link can view</StyledText>
        </TooltipContent>
      </Tooltip>
    ),
    code: ({ variant, side, align }) =>
      jsx("Tooltip", {}, {
        children: [
          "<TooltipTrigger asChild>",
          "  <Button preset=\"outline\" size=\"sm\" text=\"Copy link\" onPress={copyLink} />",
          "</TooltipTrigger>",
          jsx(
            "TooltipContent",
            { variant, side, align },
            {
              defaults: { variant: "default", side: "top", align: "center" },
              children: "<StyledText size=\"sm\">Anyone with the link can view</StyledText>",
            },
          ),
        ].join("\n"),
      }),
  }),

  Popover: definePlayground({
    controls: {
      side: choice("Side", ["bottom", "top"]),
      align: choice("Align", ["center", "start", "end"]),
    },
    render: ({ side, align }) => (
      <Popover>
        <PopoverTrigger asChild>
          <Button preset="outline" size="sm" text="Filters" />
        </PopoverTrigger>
        <PopoverContent side={side} align={align}>
          <PopoverBody>
            <PopoverCheckbox />
          </PopoverBody>
        </PopoverContent>
      </Popover>
    ),
    code: ({ side, align }) =>
      `const [unreadOnly, setUnreadOnly] = useState(false);\n\n${jsx("Popover", {}, {
        children: [
          "<PopoverTrigger asChild>",
          "  <Button preset=\"outline\" size=\"sm\" text=\"Filters\" />",
          "</PopoverTrigger>",
          jsx(
            "PopoverContent",
            { side, align },
            {
              defaults: { side: "bottom", align: "center" },
              children: [
                "<PopoverBody>",
                indent(jsx("Checkbox", { checked: raw("unreadOnly"), onCheckedChange: raw("setUnreadOnly"), label: "Only unread" })),
                "</PopoverBody>",
              ].join("\n"),
            },
          ),
        ].join("\n"),
      })}`,
  }),

  Drawer: definePlayground({
    controls: {
      side: choice("Side", ["left", "right"]),
      width: number("Width", { min: 200, max: 400, step: 20 }, 300),
      closeOnBackdropPress: toggle("Backdrop closes", true),
    },
    render: ({ side, width, closeOnBackdropPress }) => (
      <Drawer side={side} width={width} closeOnBackdropPress={closeOnBackdropPress}>
        <Drawer.Trigger asChild>
          <Button preset="outline" size="sm" text="Open drawer" />
        </Drawer.Trigger>
        <Drawer.Content>
          <Drawer.Header title="Menu" />
          <Drawer.Body>
            <BodyText>Sample content for the drawer.</BodyText>
          </Drawer.Body>
          <Drawer.Footer>
            <Drawer.Close asChild>
              <Button preset="outline" size="sm" text="Close" />
            </Drawer.Close>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    ),
    code: ({ side, width, closeOnBackdropPress }) =>
      jsx(
        "Drawer",
        { side, width, closeOnBackdropPress },
        {
          defaults: { side: "left", width: 300, closeOnBackdropPress: true },
          children: [
            "<Drawer.Trigger asChild>",
            "  <Button preset=\"outline\" size=\"sm\" text=\"Open drawer\" />",
            "</Drawer.Trigger>",
            "<Drawer.Content>",
            "  <Drawer.Header title=\"Menu\" />",
            "  <Drawer.Body>",
            "    <BodyText>Sample content for the drawer.</BodyText>",
            "  </Drawer.Body>",
            "  <Drawer.Footer>",
            "    <Drawer.Close asChild>",
            "      <Button preset=\"outline\" size=\"sm\" text=\"Close\" />",
            "    </Drawer.Close>",
            "  </Drawer.Footer>",
            "</Drawer.Content>",
          ].join("\n"),
        },
      ),
  }),
};
