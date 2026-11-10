import {
  get_direction,
  NumberColumn,
  type SortOrder,
  StringColumn,
} from "../../sort/index.ts";
import type { JournalSort } from "../../stores/journal.ts";
import { description_text, type JournalRow } from "./entry.ts";

export type JournalSortColumn = "date" | "flag" | "narration" | "change";

/** The first number in the change column. */
function change_value({ entry, change }: JournalRow): number {
  if (entry.t === "Balance") {
    return entry.diff_amount ? entry.diff_amount.num : 0;
  }
  return (change && Object.values(change)[0]) ?? 0;
}

const columns = {
  flag: new StringColumn<JournalRow>("flag", ({ entry }) =>
    entry.t === "Transaction" ? entry.flag : entry.t,
  ),
  narration: new StringColumn<JournalRow>("narration", (row) =>
    description_text(row.entry),
  ),
  change: new NumberColumn<JournalRow>("change", change_value),
};

/**
 * The date-wise order to fetch journal rows in, so that the first page holds
 * the rows shown at the top.
 */
export function fetch_order([column, order]: JournalSort): SortOrder {
  return column === "date" && order === "asc" ? "asc" : "desc";
}

/**
 * Sort the journal rows.
 *
 * The rows are already sorted by date (in the order they were fetched in), so
 * they are returned as-is for the date column. Reversing them is done in CSS
 * since reversing a keyed each block is slow in Svelte.
 *
 * @param rows - The rows, in the (date-wise) order they were fetched in.
 * @param sort - The column and order to sort by.
 */
export function sort_journal(
  rows: readonly JournalRow[],
  [column, order]: JournalSort,
): readonly JournalRow[] {
  return column === "date"
    ? rows
    : columns[column].sort(rows, get_direction(order));
}
