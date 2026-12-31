/**
 * Playgrounds for the components people fill in or move between: fields,
 * pickers, toggles, tabs and disclosure.
 *
 * Same pattern as `actions.tsx`: controls in the order a reader reaches for
 * them (the preset before the size, states last), a `render` that draws the
 * real component, and a `code` that prints it with the component's defaults
 * left out. Controlled components keep their state in a small wrapper so the
 * stage instance works when pressed; the snippet declares that state above
 * the element. Compound components print the root through `jsx()` with a
 * short, real child structure.
 */

import React from "react";
import { View } from "react-native";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@mrmeg/expo-ui/components/Accordion";
import { Checkbox } from "@mrmeg/expo-ui/components/Checkbox";
import { InputOTP } from "@mrmeg/expo-ui/components/InputOTP";
import { RadioGroup, RadioGroupItem } from "@mrmeg/expo-ui/components/RadioGroup";
import { SegmentedControl } from "@mrmeg/expo-ui/components/SegmentedControl";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@mrmeg/expo-ui/components/Select";
import { Slider } from "@mrmeg/expo-ui/components/Slider";
import { SansSerifText, StyledText } from "@mrmeg/expo-ui/components/StyledText";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@mrmeg/expo-ui/components/Tabs";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { ThemeSelector } from "@mrmeg/expo-ui/components/ThemeSelector";
import { Toggle, ToggleIcon } from "@mrmeg/expo-ui/components/Toggle";
import { ToggleGroup, ToggleGroupItem } from "@mrmeg/expo-ui/components/ToggleGroup";

import { choice, definePlayground, jsx, number, raw, text, toggle, type AnyPlayground } from "../playground";

// ---------------------------------------------------------------------------
// State wrappers
// ---------------------------------------------------------------------------

type Size3 = "sm" | "md" | "lg";

function CheckboxDemo(props: { size: Size3; label: string; required: boolean; error: boolean; disabled: boolean }) {
  const [checked, setChecked] = React.useState(true);
  return <Checkbox checked={checked} onCheckedChange={setChecked} {...props} />;
}

function InputOTPDemo({ length, ...props }: { length: number; fullWidth: boolean; secureTextEntry: boolean; error: boolean; disabled: boolean }) {
  const [code, setCode] = React.useState("");
  return (
    // The stage shrinks to what it holds, and full-width cells need a width to fill.
    <View style={props.fullWidth ? { width: 280, maxWidth: "100%" } : undefined}>
      <InputOTP
        value={code.slice(0, length)}
        onChangeText={setCode}
        length={length}
        fullWidth={props.fullWidth}
        secureTextEntry={props.secureTextEntry}
        error={props.error}
        errorText={props.error ? "That code has expired" : undefined}
        disabled={props.disabled}
      />
    </View>
  );
}

function RadioGroupDemo(props: { size: Size3; error: boolean; disabled: boolean }) {
  const [plan, setPlan] = React.useState("monthly");
  return (
    <RadioGroup value={plan} onValueChange={setPlan} {...props}>
      <RadioGroupItem value="monthly" label="Monthly" />
      <RadioGroupItem value="yearly" label="Yearly" />
    </RadioGroup>
  );
}

type SelectOption = { value: string; label: string } | undefined;

function SelectDemo({ size, error, disabled }: { size: Size3; error: boolean; disabled: boolean }) {
  const [plan, setPlan] = React.useState<SelectOption>();
  return (
    <Select value={plan} onValueChange={setPlan} disabled={disabled}>
      <SelectTrigger size={size} error={error} accessibilityLabel="Plan">
        <SelectValue size={size} placeholder="Pick a plan" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="starter" label="Starter" />
        <SelectItem value="pro" label="Pro" />
      </SelectContent>
    </Select>
  );
}

function SliderDemo(props: { step: number; showValue: boolean; disabled: boolean }) {
  const [volume, setVolume] = React.useState(60);
  return <Slider value={volume} onValueChange={setVolume} accessibilityLabel="Volume" {...props} />;
}

function ToggleDemo({ iconOnly, ...props }: {
  variant: "default" | "outline";
  size: "sm" | "default" | "lg";
  shape: "default" | "square" | "circle";
  iconOnly: boolean;
  disabled: boolean;
}) {
  const [pressed, setPressed] = React.useState(false);
  return (
    <Toggle
      pressed={pressed}
      onPressedChange={setPressed}
      iconOnly={iconOnly}
      accessibilityLabel={iconOnly ? "Bold" : undefined}
      {...props}
    >
      {iconOnly ? <ToggleIcon name="letter-b" /> : <StyledText>Bold</StyledText>}
    </Toggle>
  );
}

const FILTERS = [
  { value: "ready", label: "Ready" },
  { value: "waiting", label: "Waiting" },
  { value: "done", label: "Done" },
] as const;

function ToggleGroupItems() {
  return FILTERS.map((filter) => (
    <ToggleGroupItem key={filter.value} value={filter.value}>
      <StyledText>{filter.label}</StyledText>
    </ToggleGroupItem>
  ));
}

type ToggleGroupLook = { variant: "default" | "outline" | "chip"; size: "sm" | "default" | "lg"; disabled: boolean };

function SingleToggleGroupDemo(props: ToggleGroupLook) {
  const [filter, setFilter] = React.useState<string | undefined>("ready");
  return (
    <ToggleGroup type="single" value={filter} onValueChange={setFilter} {...props}>
      {ToggleGroupItems()}
    </ToggleGroup>
  );
}

function MultipleToggleGroupDemo(props: ToggleGroupLook) {
  const [filters, setFilters] = React.useState<string[]>(["ready"]);
  return (
    <ToggleGroup type="multiple" value={filters} onValueChange={setFilters} {...props}>
      {ToggleGroupItems()}
    </ToggleGroup>
  );
}

function SegmentedControlDemo(props: { size: "md" | "lg"; disabled: boolean }) {
  const [view, setView] = React.useState("List");
  return <SegmentedControl values={["List", "Grid", "Map"]} value={view} onValueChange={setView} {...props} />;
}

function TabsDemo(props: { variant: "underline" | "pill"; size: "sm" | "md" }) {
  const [tab, setTab] = React.useState("day");
  return (
    <Tabs value={tab} onValueChange={setTab} {...props}>
      <TabsList>
        <TabsTrigger value="day"><TabsTrigger.Text>Day</TabsTrigger.Text></TabsTrigger>
        <TabsTrigger value="week"><TabsTrigger.Text>Week</TabsTrigger.Text></TabsTrigger>
        <TabsTrigger value="month"><TabsTrigger.Text>Month</TabsTrigger.Text></TabsTrigger>
      </TabsList>
      <TabsContent value="day"><SansSerifText>Today&apos;s events</SansSerifText></TabsContent>
      <TabsContent value="week"><SansSerifText>This week&apos;s events</SansSerifText></TabsContent>
      <TabsContent value="month"><SansSerifText>This month&apos;s events</SansSerifText></TabsContent>
    </Tabs>
  );
}

const ACCORDION_ITEMS = (
  <>
    <AccordionItem value="billing">
      <AccordionTrigger>
        <SansSerifText>How does billing work?</SansSerifText>
      </AccordionTrigger>
      <AccordionContent>
        <SansSerifText>Monthly or yearly, cancel anytime.</SansSerifText>
      </AccordionContent>
    </AccordionItem>
    <AccordionItem value="cancel">
      <AccordionTrigger>
        <SansSerifText>Can I cancel anytime?</SansSerifText>
      </AccordionTrigger>
      <AccordionContent>
        <SansSerifText>Yes, from settings.</SansSerifText>
      </AccordionContent>
    </AccordionItem>
  </>
);

// ---------------------------------------------------------------------------
// Snippet children
// ---------------------------------------------------------------------------

const RADIO_CHILDREN = `<RadioGroupItem value="monthly" label="Monthly" />
<RadioGroupItem value="yearly" label="Yearly" />`;

const TOGGLE_GROUP_CHILDREN = `<ToggleGroupItem value="ready"><StyledText>Ready</StyledText></ToggleGroupItem>
<ToggleGroupItem value="waiting"><StyledText>Waiting</StyledText></ToggleGroupItem>
<ToggleGroupItem value="done"><StyledText>Done</StyledText></ToggleGroupItem>`;

const TABS_CHILDREN = `<TabsList>
  <TabsTrigger value="day"><TabsTrigger.Text>Day</TabsTrigger.Text></TabsTrigger>
  <TabsTrigger value="week"><TabsTrigger.Text>Week</TabsTrigger.Text></TabsTrigger>
  <TabsTrigger value="month"><TabsTrigger.Text>Month</TabsTrigger.Text></TabsTrigger>
</TabsList>
<TabsContent value="day"><SansSerifText>Today's events</SansSerifText></TabsContent>
<TabsContent value="week"><SansSerifText>This week's events</SansSerifText></TabsContent>
<TabsContent value="month"><SansSerifText>This month's events</SansSerifText></TabsContent>`;

const ACCORDION_CHILDREN = `<AccordionItem value="billing">
  <AccordionTrigger><SansSerifText>How does billing work?</SansSerifText></AccordionTrigger>
  <AccordionContent><SansSerifText>Monthly or yearly, cancel anytime.</SansSerifText></AccordionContent>
</AccordionItem>
<AccordionItem value="cancel">
  <AccordionTrigger><SansSerifText>Can I cancel anytime?</SansSerifText></AccordionTrigger>
  <AccordionContent><SansSerifText>Yes, from settings.</SansSerifText></AccordionContent>
</AccordionItem>`;

// ---------------------------------------------------------------------------
// Playgrounds
// ---------------------------------------------------------------------------

export const INPUT_PLAYGROUNDS: Record<string, AnyPlayground> = {
  Checkbox: definePlayground({
    controls: {
      size: choice("Size", ["sm", "md", "lg"], "md"),
      label: text("Label", "Remember me"),
      required: toggle("Required"),
      error: toggle("Error"),
      disabled: toggle("Disabled"),
    },
    render: (values) => <CheckboxDemo {...values} />,
    code: ({ size, label, required, error, disabled }) =>
      `const [checked, setChecked] = useState(true);\n\n${jsx(
        "Checkbox",
        { checked: raw("checked"), onCheckedChange: raw("setChecked"), label, size, required, error, disabled },
        { defaults: { size: "md", required: false, error: false, disabled: false } },
      )}`,
  }),

  InputOTP: definePlayground({
    controls: {
      length: number("Length", { min: 4, max: 8 }, 6),
      fullWidth: toggle("Full width"),
      secureTextEntry: toggle("Masked"),
      error: toggle("Error"),
      disabled: toggle("Disabled"),
    },
    render: ({ length, fullWidth, secureTextEntry, error, disabled }) => (
      <InputOTPDemo length={length} fullWidth={fullWidth} secureTextEntry={secureTextEntry} error={error} disabled={disabled} />
    ),
    code: ({ length, fullWidth, secureTextEntry, error, disabled }) =>
      `const [code, setCode] = useState("");\n\n${jsx(
        "InputOTP",
        {
          value: raw("code"),
          onChangeText: raw("setCode"),
          onComplete: raw("verify"),
          length,
          fullWidth,
          secureTextEntry,
          error,
          errorText: error ? "That code has expired" : undefined,
          disabled,
        },
        { defaults: { length: 6, secureTextEntry: false, error: false, disabled: false } },
      )}`,
  }),

  RadioGroup: definePlayground({
    controls: {
      size: choice("Size", ["sm", "md", "lg"], "md"),
      error: toggle("Error"),
      disabled: toggle("Disabled"),
    },
    render: (values) => <RadioGroupDemo {...values} />,
    code: ({ size, error, disabled }) =>
      `const [plan, setPlan] = useState("monthly");\n\n${jsx(
        "RadioGroup",
        { value: raw("plan"), onValueChange: raw("setPlan"), size, error, disabled },
        { defaults: { size: "md", error: false, disabled: false }, children: RADIO_CHILDREN },
      )}`,
  }),

  Select: definePlayground({
    controls: {
      size: choice("Size", ["sm", "md", "lg"], "md"),
      error: toggle("Error"),
      disabled: toggle("Disabled"),
    },
    render: (values) => <SelectDemo {...values} />,
    code: ({ size, error, disabled }) => {
      const trigger = jsx("SelectTrigger", { size, error, accessibilityLabel: "Plan" }, {
        defaults: { size: "md", error: false },
        children: jsx("SelectValue", { size, placeholder: "Pick a plan" }, { defaults: { size: "md" } }),
      });
      const content = jsx("SelectContent", {}, {
        children: "<SelectItem value=\"starter\" label=\"Starter\" />\n<SelectItem value=\"pro\" label=\"Pro\" />",
      });
      return `const [plan, setPlan] = useState<{ value: string; label: string }>();\n\n${jsx(
        "Select",
        { value: raw("plan"), onValueChange: raw("setPlan"), disabled },
        { defaults: { disabled: false }, children: `${trigger}\n${content}` },
      )}`;
    },
  }),

  Slider: definePlayground({
    layout: "fill",
    controls: {
      step: number("Step", { min: 1, max: 25 }, 1),
      showValue: toggle("Show value"),
      disabled: toggle("Disabled"),
    },
    render: (values) => <SliderDemo {...values} />,
    code: ({ step, showValue, disabled }) =>
      `const [volume, setVolume] = useState(60);\n\n${jsx(
        "Slider",
        { value: raw("volume"), onValueChange: raw("setVolume"), step, showValue, disabled, accessibilityLabel: "Volume" },
        { defaults: { step: 1, showValue: false, disabled: false } },
      )}`,
  }),

  TextInput: definePlayground({
    layout: "fill",
    controls: {
      variant: choice("Variant", ["outline", "filled", "underlined"]),
      size: choice("Size", ["sm", "md", "lg"], "md"),
      label: text("Label", "Email"),
      error: toggle("Error"),
      disabled: toggle("Disabled"),
    },
    render: ({ variant, size, label, error, disabled }) => (
      <TextInput
        variant={variant}
        size={size}
        label={label}
        placeholder="you@example.com"
        autoCapitalize="none"
        keyboardType="email-address"
        errorText={error ? "Enter a valid email address" : undefined}
        editable={!disabled}
      />
    ),
    code: ({ variant, size, label, error, disabled }) =>
      jsx(
        "TextInput",
        {
          variant,
          size,
          label,
          placeholder: "you@example.com",
          autoCapitalize: "none",
          keyboardType: "email-address",
          errorText: error ? "Enter a valid email address" : undefined,
          editable: !disabled,
        },
        { defaults: { variant: "outline", size: "md", editable: true } },
      ),
  }),

  Toggle: definePlayground({
    controls: {
      variant: choice("Variant", ["default", "outline"]),
      size: choice("Size", ["sm", "default", "lg"], "default"),
      shape: choice("Shape", ["default", "square", "circle"]),
      iconOnly: toggle("Icon only"),
      disabled: toggle("Disabled"),
    },
    render: (values) => <ToggleDemo {...values} />,
    code: ({ variant, size, shape, iconOnly, disabled }) =>
      `const [bold, setBold] = useState(false);\n\n${jsx(
        "Toggle",
        {
          pressed: raw("bold"),
          onPressedChange: raw("setBold"),
          variant,
          size,
          shape,
          iconOnly,
          accessibilityLabel: iconOnly ? "Bold" : undefined,
          disabled,
        },
        {
          defaults: { variant: "default", size: "default", shape: "default", iconOnly: false, disabled: false },
          children: iconOnly ? "<ToggleIcon name=\"letter-b\" />" : "<StyledText>Bold</StyledText>",
        },
      )}`,
  }),

  ToggleGroup: definePlayground({
    controls: {
      variant: choice("Variant", ["default", "outline", "chip"]),
      type: choice("Type", ["single", "multiple"]),
      size: choice("Size", ["sm", "default", "lg"], "default"),
      disabled: toggle("Disabled"),
    },
    render: ({ type, ...look }) =>
      type === "single" ? <SingleToggleGroupDemo {...look} /> : <MultipleToggleGroupDemo {...look} />,
    code: ({ variant, type, size, disabled }) => {
      const state =
        type === "single"
          ? "const [filter, setFilter] = useState<string | undefined>(\"ready\");"
          : "const [filters, setFilters] = useState<string[]>([\"ready\"]);";
      const [value, setter] = type === "single" ? ["filter", "setFilter"] : ["filters", "setFilters"];
      return `${state}\n\n${jsx(
        "ToggleGroup",
        { type, variant, size, value: raw(value), onValueChange: raw(setter), disabled },
        { defaults: { variant: "default", size: "default", disabled: false }, children: TOGGLE_GROUP_CHILDREN },
      )}`;
    },
  }),

  SegmentedControl: definePlayground({
    layout: "fill",
    controls: {
      size: choice("Size", ["md", "lg"]),
      disabled: toggle("Disabled"),
    },
    render: (values) => <SegmentedControlDemo {...values} />,
    code: ({ size, disabled }) =>
      `const [view, setView] = useState("List");\n\n${jsx(
        "SegmentedControl",
        { values: raw("[\"List\", \"Grid\", \"Map\"]"), value: raw("view"), onValueChange: raw("setView"), size, disabled },
        { defaults: { size: "md", disabled: false } },
      )}`,
  }),

  Tabs: definePlayground({
    layout: "fill",
    controls: {
      variant: choice("Variant", ["underline", "pill"]),
      size: choice("Size", ["sm", "md"], "md"),
    },
    render: (values) => <TabsDemo {...values} />,
    code: ({ variant, size }) =>
      `const [tab, setTab] = useState("day");\n\n${jsx(
        "Tabs",
        { value: raw("tab"), onValueChange: raw("setTab"), variant, size },
        { defaults: { variant: "underline", size: "md" }, children: TABS_CHILDREN },
      )}`,
  }),

  Accordion: definePlayground({
    layout: "fill",
    controls: {
      type: choice("Type", ["single", "multiple"]),
      collapsible: toggle("Collapsible", true),
      disabled: toggle("Disabled"),
    },
    // Keyed by type: the two roots hold different value shapes, so a switch
    // starts a fresh one rather than handing a string to a list.
    render: ({ type, collapsible, disabled }) =>
      type === "single" ? (
        <Accordion key="single" type="single" collapsible={collapsible} defaultValue="billing" disabled={disabled}>
          {ACCORDION_ITEMS}
        </Accordion>
      ) : (
        <Accordion key="multiple" type="multiple" defaultValue={["billing"]} disabled={disabled}>
          {ACCORDION_ITEMS}
        </Accordion>
      ),
    code: ({ type, collapsible, disabled }) =>
      jsx(
        "Accordion",
        {
          type,
          // `collapsible` only applies to a single accordion.
          collapsible: type === "single" ? collapsible : undefined,
          defaultValue: type === "single" ? "billing" : raw("[\"billing\"]"),
          disabled,
        },
        { defaults: { collapsible: false, disabled: false }, children: ACCORDION_CHILDREN },
      ),
  }),

  ThemeSelector: definePlayground({
    layout: "fill",
    controls: {
      showLabels: toggle("Show labels"),
      disabled: toggle("Disabled"),
    },
    // Wired to the theme store, as in an app: a press here changes the
    // gallery's theme. With labels it stretches to the stage's width.
    render: ({ showLabels, disabled }) => (
      <View style={showLabels ? undefined : { flexDirection: "row", justifyContent: "center" }}>
        <ThemeSelector showLabels={showLabels} disabled={disabled} />
      </View>
    ),
    code: ({ showLabels, disabled }) =>
      jsx("ThemeSelector", { showLabels, disabled }, { defaults: { showLabels: false, disabled: false } }),
  }),
};
