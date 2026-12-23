/**
 * The component playground: one live instance on a stage, a row per prop that
 * changes it, and the code for exactly what is on the stage.
 *
 * A component page used to show a row of fixed variants. That answers "what
 * presets exist" and nothing about how they combine: an outline button that is
 * loading, a small filled field with an error. Here the reader sets the props
 * and copies the result.
 *
 * A playground is data (`definePlayground`): the controls, a `render` that
 * takes their values, and a `code` that prints them. `render` is typed against
 * the control values, so a renamed prop or a preset that leaves the kit fails
 * `tsc` here instead of drawing nothing.
 */

import React, { useState } from "react";
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Slider } from "@mrmeg/expo-ui/components/Slider";
import { MonoText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { Switch } from "@mrmeg/expo-ui/components/Switch";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useDimensions, useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

import { blurActiveElementOnWeb } from "@/client/features/navigation/blurActiveElementOnWeb";
import {
  choice,
  definePlayground as defineGenericPlayground,
  initialValues,
  jsx,
  number,
  raw,
  text,
  toggle,
  type AnyPlayground as GenericAnyPlayground,
  type ChoiceControl,
  type Control,
  type ControlValues,
  type JsxOptions,
  type NumberControl,
  type PlaygroundSpec as GenericPlaygroundSpec,
  type RawCode,
  type TextControl,
  type ToggleControl,
} from "@/client/logic/showcase/playground";
import { CodeSnippet } from "./CodeSnippet";
import { GalleryChips } from "./GalleryChips";
import { LARGE_TEXT_SCALE } from "./layout";
import { Stage } from "./Stage";

export {
  choice,
  initialValues,
  jsx,
  number,
  raw,
  text,
  toggle,
  type ChoiceControl,
  type Control,
  type ControlValues,
  type JsxOptions,
  type NumberControl,
  type RawCode,
  type TextControl,
  type ToggleControl,
};

export type PlaygroundSpec<C extends Record<string, Control> = Record<string, Control>> =
  GenericPlaygroundSpec<C, React.ReactElement>;

export type AnyPlayground = GenericAnyPlayground<React.ReactElement>;

export function definePlayground<const C extends Record<string, Control>>(
  spec: PlaygroundSpec<C>,
): AnyPlayground {
  return defineGenericPlayground(spec);
}

// ---------------------------------------------------------------------------
// The playground
// ---------------------------------------------------------------------------

interface PlaygroundProps {
  spec: AnyPlayground;
  /** Component name, for the controls' accessible labels. */
  name: string;
  testID?: string;
}

/** At this window width and up, the controls sit beside the stage. */
const SIDE_BY_SIDE_MIN_WIDTH = 1100;

export function Playground({ spec, name, testID }: PlaygroundProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const { width } = useDimensions();
  const sideBySide = width >= SIDE_BY_SIDE_MIN_WIDTH;
  // At the largest text sizes a prop's name no longer fits the label column,
  // so it goes on its own line above its control. (Always 1 on web.)
  const largeText = useWindowDimensions().fontScale > LARGE_TEXT_SCALE;

  const [values, setValues] = useState(() => initialValues(spec.controls));
  const changed = Object.entries(spec.controls).some(([key, control]) => values[key] !== control.initial);
  const setValue = (key: string, value: string | number | boolean) =>
    setValues((current) => ({ ...current, [key]: value }));

  const entries = Object.entries(spec.controls);

  return (
    <View testID={testID}>
      <View style={sideBySide ? styles.rowLayout : undefined}>
        <Stage
          layout={spec.layout}
          style={sideBySide ? styles.stageBeside : undefined}
          testID={testID ? `${testID}-stage` : undefined}
        >
          {spec.layout === "fill" ? (
            spec.render(values)
          ) : (
            // Many kit components align themselves to the start (a button, a
            // badge), which overrides the stage's centering. This column is
            // only as wide as the instance, and the row puts it in the middle.
            <View style={styles.centerRow}>
              <View style={styles.centerColumn}>{spec.render(values)}</View>
            </View>
          )}
        </Stage>

        <View style={sideBySide ? styles.controlsBeside : styles.controls} testID={testID ? `${testID}-controls` : undefined}>
          {entries.map(([key, control], index) => (
            <View
              key={key}
              style={[styles.control, largeText && styles.controlStacked, index > 0 && styles.controlDivider]}
            >
              <View style={largeText ? styles.controlLabelStacked : styles.controlLabel}>
                <SansSerifText size="base" style={styles.controlLabelText} numberOfLines={2}>
                  {control.label}
                </SansSerifText>
              </View>
              <View style={[styles.controlInput, largeText && styles.controlInputStacked]}>
                <ControlInput
                  name={name}
                  control={control}
                  value={values[key]}
                  onChange={(value) => setValue(key, value)}
                  testID={testID ? `${testID}-${key}` : undefined}
                />
              </View>
            </View>
          ))}
          {changed && (
            <Pressable
              onPress={() => setValues(initialValues(spec.controls))}
              onPressIn={blurActiveElementOnWeb}
              accessibilityRole="button"
              testID={testID ? `${testID}-reset` : undefined}
              style={[styles.reset, Platform.OS === "web" ? { cursor: "pointer" as never } : null]}
            >
              <SansSerifText size="sm" style={styles.resetText}>Reset</SansSerifText>
            </Pressable>
          )}
        </View>
      </View>

      <View style={styles.code}>
        <CodeSnippet label="Code" code={spec.code(values)} testID={testID ? `${testID}-code` : undefined} />
      </View>
    </View>
  );
}

function ControlInput({
  name,
  control,
  value,
  onChange,
  testID,
}: {
  name: string;
  control: Control;
  value: string | number | boolean;
  onChange: (value: string | number | boolean) => void;
  testID?: string;
}) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const label = `${name} ${control.label.toLowerCase()}`;

  if (control.kind === "choice") {
    return (
      <GalleryChips
        chips={control.options.map((option) => ({ value: option, label: option }))}
        selected={String(value)}
        onSelect={onChange}
        label={label}
        wrap
        testID={testID}
      />
    );
  }

  if (control.kind === "toggle") {
    return (
      <Switch
        checked={value === true}
        onCheckedChange={onChange}
        accessibilityLabel={label}
        testID={testID}
      />
    );
  }

  if (control.kind === "text") {
    return (
      <TextInput
        size="sm"
        wrapperStyle={styles.textField}
        value={String(value)}
        onChangeText={onChange}
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        testID={testID}
      />
    );
  }

  return (
    <View style={styles.numberRow}>
      <View style={styles.numberSlider} testID={testID}>
        <Slider
          accessibilityLabel={label}
          value={Number(value)}
          onValueChange={onChange}
          min={control.min}
          max={control.max}
          step={control.step}
        />
      </View>
      <MonoText size="sm" style={styles.numberValue}>{String(value)}</MonoText>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // The stage takes the controls' height, so the two read as one unit
    // however many props the component has.
    rowLayout: {
      flexDirection: "row",
      alignItems: "stretch",
      gap: spacing.lg,
    },
    stageBeside: {
      flex: 3,
    },
    centerRow: {
      alignSelf: "stretch",
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
    },
    centerColumn: {
      flexShrink: 1,
      minWidth: 0,
    },
    controls: {
      marginTop: spacing.sm,
    },
    controlsBeside: {
      flex: 2,
      minWidth: 0,
    },

    // One prop per row: the name, then its control. Both cells are at least
    // one touch target tall and centre their content, so the name lines up
    // with the first line of a control that wraps onto several.
    control: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: spacing.rowGap,
      paddingVertical: spacing.xs,
    },
    controlDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    controlLabel: {
      width: 100,
      minHeight: spacing.touchTarget,
      justifyContent: "center",
    },
    controlLabelText: {
      color: theme.colors.textDim,
    },
    controlStacked: {
      flexDirection: "column",
      alignItems: "stretch",
      gap: 0,
      paddingVertical: spacing.sm,
    },
    controlLabelStacked: {
      alignSelf: "flex-start",
    },
    controlInputStacked: {
      flex: 0,
    },
    controlInput: {
      flex: 1,
      minWidth: 0,
      minHeight: spacing.touchTarget,
      justifyContent: "center",
      alignItems: "flex-start",
    },
    textField: {
      alignSelf: "stretch",
    },
    numberRow: {
      alignSelf: "stretch",
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
    },
    numberSlider: {
      flex: 1,
      minWidth: 0,
    },
    numberValue: {
      minWidth: 32,
      textAlign: "right",
      color: theme.colors.mutedForeground,
    },

    reset: {
      alignSelf: "flex-start",
      justifyContent: "center",
      minHeight: spacing.touchTarget,
    },
    resetText: {
      color: theme.colors.link,
    },

    code: {
      marginTop: spacing.md,
    },
  });

const themedStyles = createThemedStyles(createStyles);
