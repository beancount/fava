import { createContext } from "svelte";

import type { Entry } from "../../entries/index.ts";
import { get_date_format } from "../../format.ts";
import type { FiscalYearEnd, Interval } from "../../lib/interval.ts";
import type { SortOrder } from "../../sort/index.ts";
import type { Inventory, JournalRow } from "./entry.ts";

interface JournalCollapsedGroups {
  /** The labels of the collapsed groups. */
  collapsed: ReadonlySet<string>;
  /** Toggle whether the group with the given label is collapsed. */
  toggle: (label: string) => void;
}

export const [get_collapsed_journal_groups, set_collapsed_journal_groups] =
  createContext<JournalCollapsedGroups>();

export const [get_journal_selectable, set_journal_selectable] =
  createContext<() => boolean>();

/** A group heading with its label. */
export class JournalHeading {
  readonly t: "group";
  readonly label: string;

  constructor(label: string) {
    this.t = "group";
    this.label = label;
  }
}

export type JournalItem = JournalRow<Entry | JournalHeading>;

export interface JournalGroup {
  readonly heading: JournalRow<JournalHeading>;
  readonly rows: readonly JournalRow[];
}

/** Sum the changes of the rows (undefined if no row has a change). */
export function sum_changes(
  rows: readonly JournalRow[],
): Inventory | undefined {
  let sum: Record<string, number> | undefined;
  for (const { change } of rows) {
    if (change) {
      sum ??= {};
      for (const [currency, number] of Object.entries(change)) {
        sum[currency] = (sum[currency] ?? 0) + number;
      }
    }
  }
  return sum;
}

/**
 * Group the journal rows (sorted by date) by interval.
 */
export function group_journal(
  rows: readonly JournalRow[],
  interval: Interval,
  fye: FiscalYearEnd,
  order: SortOrder,
): JournalGroup[] {
  const format = get_date_format(interval, fye);
  const groups: [label: string, rows: JournalRow[]][] = [];

  let current_group: JournalRow[] = [];
  let current_label: string | null = null;
  let current_date: string | null = null;
  let label = "";

  for (const row of rows) {
    if (row.entry.date !== current_date) {
      current_date = row.entry.date;
      label = format(new Date(current_date));
    }
    if (label !== current_label) {
      current_label = label;
      current_group = [];
      groups.push([label, current_group]);
    }
    current_group.push(row);
  }

  return groups.map(([label, rows]) => {
    const entry = new JournalHeading(label);
    const change = sum_changes(rows);
    const balance = rows.at(order === "asc" ? -1 : 0)?.balance;
    const heading =
      change != null && balance != null
        ? { entry, change, balance }
        : { entry };
    return { heading, rows };
  });
}
