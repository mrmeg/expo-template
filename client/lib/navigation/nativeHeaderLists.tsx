import { FlatList, SectionList, type FlatListProps, type SectionListProps } from "react-native";

/**
 * Web: the plain lists. Out of `nativeHeaderScroll.tsx`, which most screens import,
 * so `VirtualizedList` ships only with the screens that draw a list. Native adds the
 * header's scroll wiring: see `nativeHeaderLists.native.tsx`.
 */
export function NativeHeaderFlatList<ItemT>(props: FlatListProps<ItemT>) {
  return <FlatList<ItemT> {...props} />;
}

export function NativeHeaderSectionList<ItemT, SectionT = Record<string, unknown>>(
  props: SectionListProps<ItemT, SectionT>,
) {
  return <SectionList<ItemT, SectionT> {...props} />;
}
