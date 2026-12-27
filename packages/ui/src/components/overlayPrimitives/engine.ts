/**
 * Every web overlay engine, as one module, reached through the one `import()` in
 * `lazyPart.tsx`. Radix, floating-ui and react-remove-scroll are shared between
 * these primitives, so separate `import()`s would leave them reachable from several
 * chunks and Metro would hoist them into `__common`, which every route downloads.
 *
 * Nothing but `lazyPart.tsx` may import this file. Native never does.
 */
import * as React from "react";
import * as dialogPrimitive from "@rn-primitives/dialog";
import * as dropdownMenuPrimitive from "@rn-primitives/dropdown-menu";
import { useBottomSheetPortalContainer } from "../bottomSheetPortal";

export * as alertDialog from "@rn-primitives/alert-dialog";
export * as popover from "@rn-primitives/popover";
export * as select from "@rn-primitives/select";
export * as tooltip from "@rn-primitives/tooltip";

let cachedRadixDropdownPortal: unknown;

function isRadixDropdownPortal(type: unknown): boolean {
  if (
    cachedRadixDropdownPortal === undefined &&
    typeof dropdownMenuPrimitive.Portal === "function"
  ) {
    const sample = dropdownMenuPrimitive.Portal({ children: null });
    cachedRadixDropdownPortal = React.isValidElement(sample) ? sample.type : null;
  }
  return cachedRadixDropdownPortal != null && type === cachedRadixDropdownPortal;
}

const RawDropdownMenuSubContent = dropdownMenuPrimitive.SubContent;

// `@rn-primitives/dropdown-menu`'s web `SubContent` wraps Radix's `SubContent`
// in an internal `<DropdownMenu.Portal>` without forwarding `container`, so a
// sub-menu opened inside a `BottomSheet` would portal into `document.body`
// behind the sheet. Inject the sheet's layer container onto that portal when
// rendered inside a sheet.
const DropdownMenuSubContent: typeof dropdownMenuPrimitive.SubContent = (props) => {
  const sheetContainer = useBottomSheetPortalContainer();
  if (typeof RawDropdownMenuSubContent !== "function") {
    return React.createElement(RawDropdownMenuSubContent, props);
  }
  const element = (
    RawDropdownMenuSubContent as unknown as (
      subProps: typeof props,
    ) => React.ReactElement | null
  )(props);
  if (sheetContainer && React.isValidElement(element) && isRadixDropdownPortal(element.type)) {
    return React.cloneElement(
      element as React.ReactElement<{ container?: HTMLElement | null }>,
      { container: sheetContainer },
    );
  }
  return element;
};

export const dropdownMenu: typeof dropdownMenuPrimitive = {
  ...dropdownMenuPrimitive,
  SubContent: DropdownMenuSubContent,
};

const RawDialogContent = dialogPrimitive.Content;

// `@rn-primitives/dialog`'s web `Content` puts its props on a view inside Radix's
// `Content`, and Radix's element is the one with `role="dialog"`. There,
// `aria-describedby={undefined}` is how an app says the dialog has no description
// (Radix warns without it), and an id names the app's own. So it goes on that one.
const DialogContent = (props: React.ComponentProps<typeof dialogPrimitive.Content>) => {
  if (!("aria-describedby" in props) || typeof RawDialogContent !== "function") {
    return React.createElement(RawDialogContent, props);
  }
  const { "aria-describedby": describedBy, ...rest } = props;
  const element = (RawDialogContent as unknown as (contentProps: typeof rest) => React.ReactElement | null)(rest);
  return React.isValidElement(element)
    ? React.cloneElement(element as React.ReactElement<{ "aria-describedby"?: unknown }>, {
        "aria-describedby": describedBy,
      })
    : element;
};
DialogContent.displayName = "DialogContent";

export const dialog: typeof dialogPrimitive = { ...dialogPrimitive, Content: DialogContent };
