import { usePathname } from "expo-router";

import { Seo } from "@/client/components/Seo";
import { seoForPath } from "@/client/lib/pageSeo";

/**
 * Keeps the browser tab's title and description on the current page (web only).
 * Childless, so a navigation re-renders this and not the layout around it.
 */
export function RouteSeo() {
  return <Seo {...seoForPath(usePathname())} />;
}
