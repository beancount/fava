import { derived } from "svelte/store";

import { local_storage_synced_store } from "../lib/store.ts";
import { array, constants, string, tuple } from "../lib/validation.ts";
import type { JournalSortColumn } from "../reports/journal/sort.ts";

const default_journal_show = [
  "balance",
  "budget",
  "cleared",
  "custom",
  "discovered",
  "document",
  "note",
  "pending",
  "query",
  "transaction",
];

/** The types of entries to show in the journal. */
export const journal_show = local_storage_synced_store(
  "journal-show",
  array(string),
  () => default_journal_show,
);

/** The types of entries to show in the journal (as a set). */
export const journal_show_set = derived(
  journal_show,
  ($show) => new Set($show),
);

/** Whether the metadata of all entries is shown. */
export const journal_show_metadata = derived(journal_show_set, ($show) =>
  $show.has("metadata"),
);

/** Whether the postings of all entries are shown. */
export const journal_show_postings = derived(journal_show_set, ($show) =>
  $show.has("postings"),
);

/** Whether the journal is grouped by the interval of the page (if sorted by date). */
export const journal_show_grouped = derived(journal_show_set, ($show) =>
  $show.has("group"),
);

export type JournalSort = readonly [JournalSortColumn, "asc" | "desc"];
const default_journal_sort = ["date", "desc"] as const;

/** The column and order that the journal should be sorted in. */
export const journal_sort = local_storage_synced_store<JournalSort>(
  "journal-sort-order",
  tuple(
    constants("date", "flag", "narration", "change"),
    constants("asc", "desc"),
  ),
  () => default_journal_sort,
);
