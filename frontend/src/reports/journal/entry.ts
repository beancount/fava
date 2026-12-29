import type { Entry } from "../../entries/index.ts";

/** An inventory, a mapping of currencies to numbers. */
export type Inventory = Record<string, number>;

/**
 * A row of the journal: an entry and the change and balance of the account.
 * The change and balance are only set for account journals and their columns
 * are only shown if they are.
 */
export type JournalRow<T = Entry> =
  | {
      readonly entry: T;
      readonly change: Inventory;
      readonly balance: Inventory;
    }
  | {
      readonly entry: T;
      readonly change?: never;
      readonly balance?: never;
    };

/** The type of an entry flag (which is used as a CSS class for filtering). */
export function flag_to_type(flag: string): "cleared" | "pending" | "other" {
  return flag === "*" ? "cleared" : flag === "!" ? "pending" : "other";
}

/**
 * Whether the entry should be shown in the journal.
 * @param entry - The entry.
 * @param show - The toggled entry types (see the `journal_show` store).
 */
export function is_shown(entry: Entry, show: ReadonlySet<string>): boolean {
  switch (entry.t) {
    case "Transaction":
      return show.has("transaction") && show.has(flag_to_type(entry.flag));
    case "Document": {
      // Documents tagged with #discovered or #linked can be toggled separately.
      const discovered = entry.tags?.includes("discovered") === true;
      const linked = entry.tags?.includes("linked") === true;
      return (
        show.has("document") &&
        ((!discovered && !linked) ||
          (discovered && show.has("discovered")) ||
          (linked && show.has("linked")))
      );
    }
    case "Custom":
      return (
        show.has("custom") && (entry.type !== "budget" || show.has("budget"))
      );
    case "Balance":
      return show.has("balance");
    case "Close":
      return show.has("close");
    case "Note":
      return show.has("note");
    case "Open":
      return show.has("open");
    case "Pad":
      return show.has("pad");
    case "Query":
      return show.has("query");
    default:
      // Not part of journals (the backend does not send them)
      entry.t satisfies "Commodity" | "Event" | "Price";
      return false;
  }
}

/** The text shown in the description column (used for sorting). */
export function description_text(entry: Entry): string {
  switch (entry.t) {
    case "Transaction":
      return entry.payee + entry.narration;
    case "Note":
      return entry.comment;
    case "Query":
      return entry.name;
    case "Custom":
      return entry.type;
    case "Balance":
    case "Close":
    case "Document":
    case "Open":
    case "Pad":
      return entry.account;
    default:
      entry.t satisfies "Commodity" | "Event" | "Price";
      return "";
  }
}
