import { sort } from "d3-array";

import type { FormatterContext } from "../format.ts";
import { day } from "../format.ts";
import type { Validator } from "../lib/validation.ts";
import {
  array,
  date,
  decimal,
  object,
  optional,
  record,
  string,
} from "../lib/validation.ts";
import type { ParsedFavaChart } from "./index.ts";
import type { TooltipContent } from "./tooltip.ts";
import { domHelpers } from "./tooltip.ts";

/**
 * A single data point on a line or area chart.
 */
export interface LineChartDatum {
  readonly name: string;
  readonly date: Date;
  readonly value: number;
}

/**
 * A series of values for a line chart, e.g., for a single currency.
 */
interface LineChartSeries {
  readonly name: string;
  readonly values: readonly LineChartDatum[];
}

/**
 * A line or area chart.
 *
 * This consists of several series of points, e.g., a line for each currency
 * in the balances of an account.
 */
export class LineChart {
  readonly type = "linechart";
  readonly series_names: readonly string[];
  readonly label: string | null;
  private readonly data: readonly LineChartSeries[];
  readonly tooltip_text: (
    $ctx: FormatterContext,
    d: LineChartDatum,
  ) => TooltipContent;

  constructor(
    label: string | null,
    data: readonly LineChartSeries[],
    tooltip_text: ($ctx: FormatterContext, d: LineChartDatum) => TooltipContent,
  ) {
    this.label = label;
    this.data = sort(data, (d) => -d.values.length);
    this.tooltip_text = tooltip_text;
    this.series_names = this.data.map((series) => series.name);
  }

  /** Filter the data of this chart, excluding some series. */
  filter(hidden_names: ReadonlySet<string>): LineChartSeries[] {
    return this.data.filter((series) => !hidden_names.has(series.name));
  }

  with_context(): this {
    return this;
  }
}

const balances_validator = object({
  label: string,
  key: optional(string),
  data: array(object({ date, balance: record(decimal) })),
});

export type ParsedLineChartData = {
  date: Date;
  balance: Record<string, number>;
}[];

export class ParsedLineChart implements ParsedFavaChart {
  readonly label: string | null;
  readonly data: ParsedLineChartData;
  readonly key: string | null;

  constructor(
    label: string | null,
    data: ParsedLineChartData,
    key: string | null = null,
  ) {
    this.label = label;
    this.data = data;
    this.key = key;
  }

  static validator: Validator<ParsedLineChart> = (json) =>
    balances_validator(json).map(
      ({ label, data, key }) => new ParsedLineChart(label, data, key),
    );

  with_context(): LineChart {
    const groups = new Map<string, LineChartDatum[]>();
    let last_balance: Record<string, number> = {};
    for (const { date: date_val, balance } of this.data) {
      Object.entries(balance).forEach(([currency, value]) => {
        const group = groups.get(currency);
        const datum = { date: date_val, value, name: currency };
        if (group) {
          group.push(datum);
        } else {
          groups.set(currency, [datum]);
        }
      });
      for (const name of Object.keys(last_balance)) {
        if (!(name in balance)) {
          groups.get(name)?.push({ date: date_val, value: 0, name });
        }
      }
      last_balance = balance;
    }
    const data = [...groups.entries()].map(([name, values]) => ({
      name,
      values,
    }));

    return new LineChart(this.label, data, (c, d) => [
      c.amount(d.value, d.name),
      domHelpers.em(day(d.date)),
    ]);
  }
}
