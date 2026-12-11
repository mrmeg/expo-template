/**
 * Collapsible on native, through the real `@rn-primitives/collapsible` and the
 * native `useCollapse`. Reanimated is the test/setup.ts stub, whose shared
 * values settle at once, so a close finishes in the same act as the press.
 */
import "@/test/mockTheme";

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../Collapsible";

function Example(props: React.ComponentProps<typeof Collapsible> & { forceMount?: boolean }) {
  const { forceMount, ...root } = props;
  return (
    <Collapsible {...root}>
      <CollapsibleTrigger>
        <Text>Toggle</Text>
      </CollapsibleTrigger>
      <CollapsibleContent forceMount={forceMount}>
        <Text>Hidden details</Text>
      </CollapsibleContent>
    </Collapsible>
  );
}

describe("Collapsible (native)", () => {
  it("renders no content while closed", async () => {
    await render(<Example />);

    expect(screen.queryByText("Hidden details")).toBeNull();
  });

  it("renders content open on the first render, in flow and not hidden", async () => {
    await render(<Example defaultOpen />);

    expect(screen.getByText("Hidden details")).toBeTruthy();
    expect(screen.getByText("Hidden details", { includeHiddenElements: false })).toBeTruthy();
  });

  it("mounts content on open and removes it right after close (uncontrolled)", async () => {
    await render(<Example />);

    await fireEvent.press(screen.getByText("Toggle"));
    expect(screen.getByText("Hidden details")).toBeTruthy();

    await fireEvent.press(screen.getByText("Toggle"));
    expect(screen.queryByText("Hidden details")).toBeNull();
  });

  it("follows a controlled `open` and reports presses through onOpenChange", async () => {
    const onOpenChange = jest.fn();
    const { rerender } = await render(<Example open={false} onOpenChange={onOpenChange} />);

    await fireEvent.press(screen.getByText("Toggle"));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    // Controlled: nothing opens until the owner passes `open`.
    expect(screen.queryByText("Hidden details")).toBeNull();

    await rerender(<Example open onOpenChange={onOpenChange} />);
    expect(screen.getByText("Hidden details")).toBeTruthy();

    await rerender(<Example open={false} onOpenChange={onOpenChange} />);
    expect(screen.queryByText("Hidden details")).toBeNull();
  });

  it("keeps force-mounted content while closed, hidden from assistive tech", async () => {
    await render(<Example forceMount />);

    expect(screen.getByText("Hidden details", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("Hidden details", { includeHiddenElements: false })).toBeNull();

    await fireEvent.press(screen.getByText("Toggle"));
    expect(screen.getByText("Hidden details", { includeHiddenElements: false })).toBeTruthy();

    await fireEvent.press(screen.getByText("Toggle"));
    expect(screen.getByText("Hidden details", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("Hidden details", { includeHiddenElements: false })).toBeNull();
  });

  it("updates the clip height when a defaultOpen section's content grows a frame after its first layout", async () => {
    const queued: FrameRequestCallback[] = [];
    const originalRaf = global.requestAnimationFrame;
    const originalCancelRaf = global.cancelAnimationFrame;
    global.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      queued.push(cb);
      return queued.length;
    }) as typeof global.requestAnimationFrame;
    global.cancelAnimationFrame = (() => {}) as typeof global.cancelAnimationFrame;

    try {
      await render(
        <Collapsible defaultOpen>
          <CollapsibleTrigger>
            <Text>Toggle</Text>
          </CollapsibleTrigger>
          <CollapsibleContent testID="collapsible-content">
            <View testID="collapsible-body">
              <Text>Field content</Text>
            </View>
          </CollapsibleContent>
        </Collapsible>,
      );

      const contentWrapper = screen.getByTestId("collapsible-body").parent!;
      const clipView = contentWrapper.parent!;

      // Frame 1: measured before a nested native field reports its full height.
      await fireEvent(contentWrapper, "layout", { nativeEvent: { layout: { width: 320, height: 84 } } });
      // Frame 2 (still in flow): nested field finishes sizing and content grows.
      await fireEvent(contentWrapper, "layout", { nativeEvent: { layout: { width: 320, height: 172 } } });

      // Flush the 2 rAFs that commit out-of-flow positioning and re-evaluate clipStyle.
      await act(() => {
        while (queued.length > 0) {
          const batch = queued.splice(0, queued.length);
          for (const cb of batch) cb(16);
        }
      });

      expect(StyleSheet.flatten(clipView.props.style)).toMatchObject({ height: 172 });
    } finally {
      global.requestAnimationFrame = originalRaf;
      global.cancelAnimationFrame = originalCancelRaf;
    }
  });

  it("throws a clear error when the content is outside the kit's root", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      render(
        <CollapsibleContent>
          <Text>Orphan</Text>
        </CollapsibleContent>,
      ),
    ).rejects.toThrow("CollapsibleContent must be rendered inside the kit's Collapsible");
  });
});
