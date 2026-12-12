import {
  get_account_journal_page,
  get_account_report,
} from "../../api/index.ts";
import type {
  AccountJournalRowData,
  AccountReportData,
} from "../../api/validators.ts";
import type { NonRelativeUrlPathError } from "../../helpers.ts";
import { get_url_path } from "../../helpers.ts";
import { err, ok, type Result } from "../../lib/result.ts";
import { get_url_filters } from "../../stores/filters.ts";
import type { JournalRow } from "../journal/entry.ts";
import { fetch_more_pages } from "../journal/pages.ts";
import { Route } from "../route.ts";
import AccountReport from "./AccountReport.svelte";

export type AccountReportType = "journal" | "balances" | "changes";

const to_report_type = (s: string | null): AccountReportType =>
  s === "balances" || s === "changes" ? s : "journal";

export interface AccountReportProps {
  account: string;
  report_type: AccountReportType;
  report: AccountReportData;
  more_rows: Promise<readonly JournalRow[]> | null;
}

export const to_journal_rows = (
  rows: readonly AccountJournalRowData[],
): JournalRow[] =>
  rows.map(([entry, change, balance]) => ({ entry, change, balance }));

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

export const account_report = new Route<AccountReportProps>(
  "account",
  AccountReport,
  async (url, signal) => {
    const account = get_account_from_url(url).unwrap();
    const report_type = to_report_type(url.searchParams.get("r"));
    const params = { ...get_url_filters(url), a: account };
    const report = await get_account_report(
      { ...params, r: report_type },
      signal,
    );
    const more_rows =
      report.type === "journal"
        ? fetch_more_pages(
            report.total_pages,
            async (page) =>
              get_account_journal_page({ ...params, page }, signal).then(
                (res) => to_journal_rows(res.journal),
              ),
            signal,
          )
        : null;

    return { account, report_type, report, more_rows };
  },
  ({ account }) => `account:${account}`,
);
