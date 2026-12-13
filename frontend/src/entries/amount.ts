import type { FormatterContext } from "../format.ts";
import type { Validator } from "../lib/validation.ts";
import { object, string } from "../lib/validation.ts";

/** An amount is a pair of number (as a string) and currency. */
export class Amount {
  readonly number: string;
  readonly currency: string;

  constructor(number: string, currency: string) {
    this.number = number;
    this.currency = currency;
  }

  /** The number (parsed to a float). */
  get num(): number {
    return Number(this.number);
  }

  /**
   * Render to a string like `10.00 USD`.
   * @param raw - Show the number as is instead of formatting with the precision of the currency.
   */
  str($ctx: FormatterContext, raw = false): string {
    return raw
      ? `${$ctx.raw(this.number)} ${this.currency}`
      : $ctx.amount(this.num, this.currency);
  }

  toString(): string {
    return `${this.number} ${this.currency}`;
  }

  /** Set the currency return an updated copy. */
  set_currency(currency: string): Amount {
    return new Amount(this.number, currency);
  }

  /** Set the number and return an updated copy. */
  set_number(number: string): Amount {
    return new Amount(number, this.currency);
  }

  static empty(): Amount {
    return new Amount("", "");
  }

  private static raw_validator = object({ number: string, currency: string });

  static validator: Validator<Amount> = (json) =>
    Amount.raw_validator(json).map(
      ({ number, currency }) => new Amount(number, currency),
    );
}
