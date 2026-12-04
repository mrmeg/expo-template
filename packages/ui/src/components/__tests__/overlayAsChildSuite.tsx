/**
 * `asChild` on the kit's overlay contents, through the real primitives and
 * `@rn-primitives/slot` (only the portals render in place). Shared by
 * `overlays.asChild.test.tsx` (native, document scrolling off) and
 * `overlays.asChild.web.test.tsx` (web, document scrolling on); not a test
 * file itself.
 *
 * With `asChild` the primitive's Content clones its direct child and merges
 * its own props into it, so that child has to be the consumer's element: the
 * consumer's view receives the role, the merged style, the ref and the
 * primitive's handlers. `WebDocumentScrollOff` sits outside the Content, so a
 * `Screen scroll` inside still keeps its own ScrollView.
 */
import React from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { AlertDialog, AlertDialogContent, Dialog, DialogContent } from "../Dialog";
import { Popover } from "../Popover";
import { Screen } from "../Screen";

interface ContentProps {
  asChild: true;
  ref: React.RefObject<View | null>;
  style: { opacity: number };
  onLayout: (event: LayoutChangeEvent) => void;
  children: React.ReactElement;
}

interface Case {
  name: string;
  role: string;
  /** Renders the overlay open, with `content` as its Content's props. */
  element(content: ContentProps): React.ReactElement;
}

const cases: Case[] = [
  {
    name: "Popover.Content",
    role: "dialog",
    // Uncontrolled: the test presses the real trigger to open it.
    element: (content) => (
      <Popover>
        <Popover.Trigger>
          <Text>open</Text>
        </Popover.Trigger>
        <Popover.Content {...content} />
      </Popover>
    ),
  },
  {
    name: "Dialog.Content",
    role: "dialog",
    element: (content) => (
      <Dialog open onOpenChange={() => {}}>
        <DialogContent {...content} />
      </Dialog>
    ),
  },
  {
    name: "AlertDialog.Content",
    role: "alertdialog",
    element: (content) => (
      <AlertDialog open onOpenChange={() => {}}>
        <AlertDialogContent {...content} />
      </AlertDialog>
    ),
  },
];

/** True when the Screen rendered a ScrollView (its own scroller), not the document's page. */
function ownsScrollView(testID: string): boolean {
  const node = screen.getByTestId(testID);
  return node.props.dataSet === undefined && node.props.contentContainerStyle !== undefined;
}

export function describeOverlayAsChild(wrap: (element: React.ReactElement) => React.ReactElement) {
  describe.each(cases)("$name asChild", ({ element, role }) => {
    it("hands the role, style, ref and handlers to the consumer's child, and a Screen scroll inside keeps its ScrollView", async () => {
      const ref = React.createRef<View>();
      const layouts: number[] = [];
      await render(
        wrap(
          element({
            asChild: true,
            ref,
            style: { opacity: 0.5 },
            onLayout: (event) => layouts.push(event.nativeEvent.layout.height),
            children: (
              <View testID="consumer" style={{ marginTop: 3 }}>
                <Screen scroll edges={[]} testID="inner">
                  <Text>inside</Text>
                </Screen>
              </View>
            ),
          }),
        ),
      );
      const trigger = screen.queryByText("open");
      if (trigger) await fireEvent.press(trigger);

      const consumer = screen.getByTestId("consumer");
      expect(consumer.props.role).toBe(role);
      expect(consumer.props["aria-modal"]).toBe(true);
      expect(typeof consumer.props.onAccessibilityEscape).toBe("function");
      // The kit's surface, the caller's style and the child's own, merged.
      expect(StyleSheet.flatten(consumer.props.style)).toMatchObject({ borderWidth: 1, opacity: 0.5, marginTop: 3 });
      expect(ref.current).not.toBeNull();
      // The primitive's own onLayout (the native Popover measures the card
      // with it) reaches the child and calls the caller's after it.
      // Called directly: RNTL's fireEvent asks onStartShouldSetResponder first,
      // which the native Popover and Dialog answer for touches only.
      await act(() => consumer.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 120 } } }));
      expect(layouts).toEqual([120]);
      expect(ownsScrollView("inner")).toBe(true);
    });
  });
}
