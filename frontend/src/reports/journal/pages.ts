import { range } from "d3-array";

import { log_error } from "../../log.ts";
import { notify_err } from "../../notifications.ts";
import type { JournalRow } from "./entry.ts";

/**
 * Start fetching all pages after the first one of a paginated journal.
 *
 * Returns the rows of all these pages (in order), or `null` if there are none.
 * Failures are logged (with one notification for all pages) and give no rows.
 */
export function fetch_more_pages(
  total_pages: number,
  fetch_page: (page: number) => Promise<readonly JournalRow[]>,
  signal: AbortSignal,
): Promise<readonly JournalRow[]> | null {
  if (total_pages <= 1) {
    return null;
  }
  let error_shown = false;
  const pages = range(2, total_pages + 1).map(async (page) =>
    fetch_page(page).catch((error: unknown) => {
      if (signal.aborted) {
        return [];
      }
      log_error(`Failed to fetch page ${page.toString()}`, error);
      if (!error_shown) {
        notify_err(new Error("Failed to fetch some journal pages"));
        error_shown = true;
      }
      return [];
    }),
  );
  return Promise.all(pages).then((rows) => rows.flat());
}
