import type { Entry } from "../../entries/index.ts";
import { get_el } from "../../lib/dom.ts";
import { is_supported_datatransfer } from "../../modals/document-upload.ts";
import type { JournalRow } from "./entry.ts";

/**
 * The account of the entry to add documents to for a drop on the description.
 *
 * For transactions, this is the account of the posting that the description
 * belongs to (the first posting's for the entry description), for custom
 * entries the first account value.
 */
function entry_account(entry: Entry, description: Element): string | undefined {
  switch (entry.t) {
    case "Transaction": {
      const posting = description.closest(".postings > li");
      const index = posting?.parentElement
        ? [...posting.parentElement.children].indexOf(posting)
        : 0;
      return entry.postings[index]?.account;
    }
    case "Custom":
      return entry.values.find(
        (value) => typeof value === "object" && value.t === "Account",
      )?.value;
    default:
      return "account" in entry ? entry.account : undefined;
  }
}

/**
 * Make the description of an entry or posting a drop target for documents
 * (see DocumentUpload) on dragenter.
 *
 * Documents are added to the account of the entry or posting (see
 * `entry_account`), or otherwise to the account of an account journal.
 */
export function journal_ondragenter(
  event: DragEvent,
  account: string | null,
  rows: readonly JournalRow[],
): void {
  const description = get_el(event.target)?.closest(".description");
  const date_link = description
    ?.closest(".journal > li")
    ?.querySelector<HTMLAnchorElement>(".datecell");
  if (
    description == null ||
    date_link == null ||
    !is_supported_datatransfer(event.dataTransfer)
  ) {
    return;
  }
  const entry_hash = date_link.hash.slice("#context-".length);
  const entry = rows.find((row) => row.entry.entry_hash === entry_hash)?.entry;
  const target_account =
    (entry && entry_account(entry, description)) ?? account;
  if (target_account != null) {
    description.setAttribute("data-account-name", target_account);
    description.setAttribute("data-entry-date", date_link.textContent);
    description.setAttribute("data-entry-hash", entry_hash);
    description.classList.add("dragover");
    event.preventDefault();
  }
}
