import { Platform } from "react-native";

/**
 * Marks an item so that Radix keeps its group in screen order on web.
 *
 * Radix sorts the items of a radio group, tab list, toggle group or menu by
 * where the elements with `data-radix-collection-item` sit in the document,
 * and moves focus through that list on the arrow keys. It sets the attribute
 * itself, but react-native-web drops every `data-*` prop, so the items the kit
 * draws came out unmarked and Radix kept them in the order they last rendered.
 * An item that rendered by itself, for a focus ring or a highlight, went to the
 * end, and so did one that mounted later. `dataSet` is the way through
 * react-native-web.
 *
 * Spread it after the caller's props, on every item the kit draws with a
 * `Pressable`. (`Select`'s items are plain elements and keep the attribute.)
 */
export function webCollectionItem(props: object): object | null {
  if (Platform.OS !== "web") return null;
  return { dataSet: { ...(props as { dataSet?: object }).dataSet, radixCollectionItem: "" } };
}
