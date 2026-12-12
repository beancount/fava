import { get as store_get } from "svelte/store";

import { get_journal_page } from "../../api/index.ts";
import type { Entry } from "../../entries/index.ts";
import { _ } from "../../i18n.ts";
import { shallow_equal } from "../../lib/equals.ts";
import type { SortOrder } from "../../sort/index.ts";
import { get_url_filters } from "../../stores/filters.ts";
import { journal_sort } from "../../stores/journal.ts";
import { Route } from "../route.ts";
import type { JournalRow } from "./entry.ts";
import JournalTable from "./JournalTable.svelte";
import { fetch_more_pages } from "./pages.ts";

export interface JournalReportProps {
  rows: readonly JournalRow[];
  more_rows: Promise<readonly JournalRow[]> | null;
  fetched_order: SortOrder;
}

const to_rows = (entries: readonly Entry[]): JournalRow[] =>
  entries.map((entry) => ({ entry, change: null, balance: null }));

export const journal = new Route<JournalReportProps>(
  "journal",
  JournalTable,
  async (url, signal) => {
    const filters = get_url_filters(url);
    const $journal_sort = store_get(journal_sort);
    const order = shallow_equal($journal_sort, ["date", "asc"])
      ? "asc"
      : "desc";
    const { entries, total_pages } = await get_journal_page(
      { ...filters, page: 1, order },
      signal,
    );

    const more_rows = fetch_more_pages(
      total_pages,
      async (page) =>
        get_journal_page({ ...filters, page, order }, signal).then((res) =>
          to_rows(res.entries),
        ),
      signal,
    );

    return { rows: to_rows(entries), more_rows, fetched_order: order };
  },
  () => _("Journal"),
);
