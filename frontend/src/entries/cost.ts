import type { FormatterContext } from "../format.ts";
import {
  object,
  optional,
  optional_string,
  string,
  type Validator,
} from "../lib/validation.ts";

/**
 * A cost is a pair of number and currency with date and an optional label.
 * The number and date are kept as strings, as in the input.
 */
export class Cost {
  readonly number: string;
  readonly currency: string;
  readonly date: string | null;
  readonly label: string | null;

  constructor(
    number: string,
    currency: string,
    date: string | null,
    label: string | null,
  ) {
    this.number = number;
    this.currency = currency;
    this.date = date;
    this.label = label;
  }

  /** The number (parsed to a float). */
  get num(): number {
    return Number(this.number);
  }

  /**
   * Render to a string like `10.00 USD, 2022-01-01, "label"`.
   * @param raw - Show the number as in the input file instead of formatting it
   *              with the precision of the currency.
   */
  str($ctx: FormatterContext, raw = false): string {
    const strs = [
      raw
        ? `${$ctx.raw(this.number)} ${this.currency}`
        : $ctx.amount(this.num, this.currency),
    ];
    if (this.date != null) {
      strs.push(this.date);
    }
    if (this.label != null && this.label) {
      strs.push(`"${this.label}"`);
    }
    return strs.join(", ");
  }

  private static raw_validator = object({
    number: string,
    currency: string,
    date: optional(string),
    label: optional_string,
  });

  static validator: Validator<Cost> = (json) =>
    Cost.raw_validator(json).map(
      ({ number, currency, date, label }) =>
        new Cost(number, currency, date, label),
    );
}
