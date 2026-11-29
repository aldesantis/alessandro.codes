import type { ZendoCollectionEntry } from "src/garden";
import type { FilterConfig } from "zendo";
import { isFinished } from "src/lib/books";

/**
 * Leaves unfinished books out of a list, keeping every other collection. Has no
 * UI: pages that should only ever list finished books pass `finishedBooks: true`.
 */
export default async function finishedBooksFilter(): Promise<FilterConfig<ZendoCollectionEntry>> {
  return {
    id: "finishedBooks",
    entryFilterFn: async (entries: ZendoCollectionEntry[], value: unknown): Promise<ZendoCollectionEntry[]> => {
      if (value !== true) {
        return entries;
      }

      return entries.filter((entry) => entry.collection !== "books" || isFinished(entry.data.status));
    },
  };
}
