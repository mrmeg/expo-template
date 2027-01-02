import type { QueryClient } from "@tanstack/react-query";

/** Web saves no reads: a page cannot open without its server, and a shared browser would keep a person's data. */
export function useSavedReads(_queryClient: QueryClient): void {}
