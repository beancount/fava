import { sort } from "d3-array";

import { stratify_accounts } from "../lib/tree.ts";
import type { QueryResultTable } from "../reports/query/query_table.ts";
import type { ChartContext } from "./context.ts";
import { HierarchyChart } from "./hierarchy.ts";
import type { LineChart, ParsedLineChartData } from "./line.ts";
import { ParsedLineChart } from "./line.ts";

/** Get the date for a date, year, quarter ("2020-Q1") or half-year ("2020-H1"). */
function parse_date(value: Date | number | string | null): Date | null {
  if (value == null || value instanceof Date) {
    return value;
  }
  if (typeof value === "number") {
    return value >= 1000 && value <= 9999 ? new Date(Date.UTC(value, 0)) : null;
  }
  const match = /^(\d{4})-(Q[1-4]|H[12])$/.exec(value);
  if (!match) {
    return null;
  }
  const period = match[2] ?? "";
  const month = (Number(period[1]) - 1) * (period.startsWith("H") ? 6 : 3);
  const date = new Date(0);
  date.setUTCFullYear(Number(match[1]), month, 1);
  return date;
}

/** Get the query chart, if possible, from a query result */
export function get_query_chart(
  table: QueryResultTable,
  $chart_context: ChartContext,
): HierarchyChart | LineChart | null {
  const { columns, rows } = table;
  if (columns.length > 2) {
    return null;
  }
  const [first, second] = columns;
  if (!first || second?.dtype !== "Inventory") {
    return null;
  }
  if (
    first.dtype !== "date" &&
    first.dtype !== "int" &&
    first.dtype !== "str"
  ) {
    return null;
  }
  const non_null_rows = rows.filter((row) => first.get(row) != null);
  if (non_null_rows.length === 0) {
    return null;
  }
  const bals: ParsedLineChartData = [];
  for (const row of non_null_rows) {
    const date = parse_date(first.get(row));
    if (date) {
      bals.push({ date, balance: second.get(row).value });
    }
  }
  if (bals.length === non_null_rows.length) {
    const sorted = sort(bals, (d) => d.date);
    return new ParsedLineChart(null, sorted).with_context();
  }
  if (first.dtype === "str") {
    const grouped = rows.map((row) => ({
      group: first.get(row),
      balance: second.get(row).value,
    }));
    const root = stratify_accounts(
      grouped,
      (d) => d.group,
      (account, d) => ({ account, balance: d?.balance ?? {} }),
    );
    root.account = "(root)";
    // There is no tree table to expand toggled accounts on the query page.
    return new HierarchyChart(null, root, $chart_context.currencies, false);
  }
  return null;
}
