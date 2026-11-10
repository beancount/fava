import { get_el } from "../../lib/dom.ts";
import { is_supported_datatransfer } from "../../modals/document-upload.ts";
import { get_account_from_url } from "../accounts/index.ts";
import type { JournalRow } from "./entry.ts";

/** The first account linked to in the element (skipping filter links). */
const first_account = (el: Element) =>
  [...el.querySelectorAll<HTMLAnchorElement>("a:not(.payee, .tag, .link)")]
    .map((a) => get_account_from_url(new URL(a.href)))
    .find((res) => res.is_ok)?.value;

/** The account of the entry (the first posting's for transactions). */
function entry_account(row: JournalRow | undefined): string | undefined {
  const entry = row?.entry;
  return entry?.t === "Transaction"
    ? entry.postings[0]?.account
    : entry && "account" in entry
      ? entry.account
      : undefined;
}

/**
 * Make the description of an entry or posting a drop target for documents
 * (see DocumentUpload) on dragenter.
 *
 * Documents are added to the first account linked in the description;
 * otherwise (like for transactions) to the account of the entry (the first
 * posting's for transactions), which is not necessarily linked (for notes or
 * collapsed postings), or to the account of an account journal.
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
  const target_account =
    first_account(description) ??
    entry_account(rows.find((row) => row.entry.entry_hash === entry_hash)) ??
    account;
  if (target_account != null) {
    description.setAttribute("data-account-name", target_account);
    description.setAttribute("data-entry-date", date_link.textContent);
    description.setAttribute("data-entry-hash", entry_hash);
    description.classList.add("dragover");
    event.preventDefault();
  }
}
