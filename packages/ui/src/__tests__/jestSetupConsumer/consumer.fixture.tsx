/**
 * What an app's test does with the kit, run by `../jestSetup.test.ts` in a Jest
 * of its own: the jest-expo preset and `@mrmeg/expo-ui/jest-setup` in
 * `setupFiles`, and nothing else (no `test/setup.ts`). It imports every entry
 * and renders the components that reach a native module or Reanimated.
 */
import React from "react";
import { Text, View } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";

import * as root from "@mrmeg/expo-ui";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogTitle,
  Icon,
  SegmentedControl,
  Switch,
  TextInput,
  UIProvider,
} from "@mrmeg/expo-ui/components";
import { useCollapse, useTheme } from "@mrmeg/expo-ui/hooks";
import { MotionView } from "@mrmeg/expo-ui/lib";
import { useThemeStore } from "@mrmeg/expo-ui/state";

function Collapse({ open }: { open: boolean }) {
  const collapse = useCollapse(open, 200);
  const { theme } = useTheme();
  if (!collapse.mounted) return null;
  return (
    <MotionView style={collapse.clipStyle}>
      <View style={collapse.contentStyle} onLayout={collapse.onContentLayout}>
        <Text style={{ color: theme.colors.text }}>Collapsed content</Text>
      </View>
    </MotionView>
  );
}

function Screen() {
  const [on, setOn] = React.useState(false);
  const [segment, setSegment] = React.useState("Day");
  return (
    <UIProvider>
      <Card testID="card">
        <CardContent>
          <Button text="Save" onPress={() => setOn(true)} />
          <Icon name="check" />
          <TextInput label="Name" value="" onChangeText={() => {}} />
          <Switch checked={on} onCheckedChange={setOn} accessibilityLabel="Notify" />
          <SegmentedControl values={["Day", "Week"]} value={segment} onValueChange={setSegment} />
          <Accordion type="single" defaultValue="a">
            <AccordionItem value="a">
              <AccordionTrigger><Text>Section</Text></AccordionTrigger>
              <AccordionContent><Text>Section body</Text></AccordionContent>
            </AccordionItem>
          </Accordion>
          <Collapse open={on} />
          <Dialog open={false}>
            <DialogContent>
              <DialogTitle>Never shown</DialogTitle>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>
    </UIProvider>
  );
}

describe("an app's test on jest-expo with only the kit's Jest setup", () => {
  it("imports the root entry", () => {
    expect(typeof root.Button).toBe("function");
    expect(typeof useThemeStore.getState().setTheme).toBe("function");
  });

  it("renders components that reach native modules and Reanimated", async () => {
    await render(<Screen />);
    expect(screen.getByTestId("card")).toBeTruthy();
    expect(screen.getByText("Section body")).toBeTruthy();

    await fireEvent.press(screen.getByText("Save"));
    expect(screen.getByText("Collapsed content")).toBeTruthy();
  });
});
