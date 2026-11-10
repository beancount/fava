import { get as store_get } from "svelte/store";

import { get_journal_page } from "../../api/index.ts";
import { _ } from "../../i18n.ts";
import type { SortOrder } from "../../sort/index.ts";
import { get_url_filters } from "../../stores/filters.ts";
import { journal_sort } from "../../stores/journal.ts";
import { Route } from "../route.ts";
import type { JournalRow } from "./entry.ts";
import JournalTable from "./JournalTable.svelte";
import { fetch_more_pages } from "./pages.ts";
import { fetch_order } from "./sort.ts";

export interface JournalReportProps {
  rows: readonly JournalRow[];
  more_rows: Promise<readonly JournalRow[]> | null;
  fetched_order: SortOrder;
}

export const journal = new Route<JournalReportProps>(
  "journal",
  JournalTable,
  async (url, signal) => {
    const filters = get_url_filters(url);
    const order = fetch_order(store_get(journal_sort));
    const { entries, total_pages } = await get_journal_page(
      { ...filters, page: 1, order },
      signal,
    );

    const more_rows = fetch_more_pages(
      total_pages,
      async (page) =>
        get_journal_page({ ...filters, page, order }, signal).then(
          (res) => res.entries,
        ),
      signal,
    );

    return { rows: entries, more_rows, fetched_order: order };
  },
  () => _("Journal"),
);
