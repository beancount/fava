import { get as store_get } from "svelte/store";

import {
  get_account_charts,
  get_account_journal_page,
  get_account_report,
} from "../../api/index.ts";
import type { AccountReportData } from "../../api/validators.ts";
import type { ParsedFavaChart } from "../../charts/index.ts";
import type { NonRelativeUrlPathError } from "../../helpers.ts";
import { get_url_path } from "../../helpers.ts";
import { err, ok, type Result } from "../../lib/result.ts";
import {
  type FiltersConversionInterval,
  get_url_filters,
} from "../../stores/filters.ts";
import { journal_sort } from "../../stores/journal.ts";
import type { JournalReportProps } from "../journal/index.ts";
import { fetch_more_pages } from "../journal/pages.ts";
import { fetch_order } from "../journal/sort.ts";
import { Route } from "../route.ts";
import AccountReport from "./AccountReport.svelte";

export type AccountReportType = "journal" | "balances" | "changes";

const to_report_type = (s: string | null): AccountReportType =>
  s === "balances" || s === "changes" ? s : "journal";

export interface AccountReportProps {
  account: string;
  report_type: AccountReportType;
  charts: readonly ParsedFavaChart[];
  /** The journal (for the "journal" report type). */
  journal: JournalReportProps | null;
  /** The interval balances or changes (for the other report types). */
  report: AccountReportData | null;
}

class NotAnAccountUrlError extends Error {
  constructor(pathname: string) {
    super(`Path '${pathname}' is not a path for the account report.`);
  }
}

/**
 * Get the account from the given URL.
 */
export function get_account_from_url(
  url: URL,
): Result<string, NonRelativeUrlPathError | NotAnAccountUrlError> {
  return get_url_path(url).and_then((relative_path) => {
    const [base, account] = relative_path.split("/");
    if (base === "account" && account != null) {
      return ok(account);
    }
    return err(new NotAnAccountUrlError(relative_path));
  });
}

/** Load the account journal, starting to fetch all further pages. */
async function load_journal(
  params: FiltersConversionInterval & { account_name: string },
  signal: AbortSignal,
): Promise<JournalReportProps> {
  const order = fetch_order(store_get(journal_sort));
  const fetch_page = async (page: number) =>
    get_account_journal_page({ ...params, page, order }, signal).then(
      (res) => res.journal,
    );
  const { journal, total_pages } = await get_account_journal_page(
    { ...params, page: 1, order },
    signal,
  );
  return {
    rows: journal,
    more_rows: fetch_more_pages(total_pages, fetch_page, signal),
    fetched_order: order,
  };
}

export const account_report = new Route<AccountReportProps>(
  "account",
  AccountReport,
  async (url, signal) => {
    const account = get_account_from_url(url).unwrap();
    const report_type = to_report_type(url.searchParams.get("r"));
    const params = { ...get_url_filters(url), account_name: account };
    const [charts, journal, report] = await Promise.all([
      get_account_charts(params, signal),
      report_type === "journal" ? load_journal(params, signal) : null,
      report_type !== "journal"
        ? get_account_report(
            { ...params, accumulate: report_type === "balances" },
            signal,
          )
        : null,
    ]);
    return { account, report_type, charts, journal, report };
  },
  ({ account }) => `account:${account}`,
);
