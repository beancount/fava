/**
 * Metadata and custom values that are not native to JSON are tagged so that
 * e.g. the number 10.00 can be told apart from the string "10.00".
 */

import { ok } from "../lib/result.ts";
import type { Validator } from "../lib/validation.ts";
import { constant, object, string, tagged_union } from "../lib/validation.ts";

/** A Decimal value, with the number as a string. */
export interface TaggedDecimal {
  readonly t: "Decimal";
  readonly value: string;
}
/** A date value, as an ISO date string. */
export interface TaggedDate {
  readonly t: "date";
  readonly value: string;
}
/** An Amount value, with the number as a string. */
export interface TaggedAmount {
  readonly t: "Amount";
  readonly number: string;
  readonly currency: string;
}
/** An account value (only in custom entries). */
export interface TaggedAccount {
  readonly t: "Account";
  readonly value: string;
}

const tagged_decimal = object({ t: constant("Decimal"), value: string });
const tagged_date = object({ t: constant("date"), value: string });
const tagged_amount = object({
  t: constant("Amount"),
  number: string,
  currency: string,
});

/** Validator for the tagged values that can occur in metadata. */
export const tagged_meta_value = tagged_union<{
  Decimal: TaggedDecimal;
  date: TaggedDate;
  Amount: TaggedAmount;
}>("t", {
  Decimal: tagged_decimal,
  date: tagged_date,
  Amount: tagged_amount,
});

/** A value of a custom entry. */
export type CustomValue =
  | string
  | boolean
  | TaggedDecimal
  | TaggedDate
  | TaggedAmount
  | TaggedAccount;

const tagged_custom_value = tagged_union<{
  Decimal: TaggedDecimal;
  date: TaggedDate;
  Amount: TaggedAmount;
  Account: TaggedAccount;
}>("t", {
  Decimal: tagged_decimal,
  date: tagged_date,
  Amount: tagged_amount,
  Account: object({ t: constant("Account"), value: string }),
});

/** Validator for a value of a custom entry. */
export const custom_value: Validator<CustomValue> = (json) =>
  typeof json === "string" || typeof json === "boolean"
    ? ok(json)
    : tagged_custom_value(json);
