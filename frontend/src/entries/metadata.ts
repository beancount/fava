import { is_empty } from "../lib/objects.ts";
import { ok } from "../lib/result.ts";
import type { SafeValidator, Validator } from "../lib/validation.ts";
import { date, record } from "../lib/validation.ts";
import type { TaggedAmount, TaggedDate, TaggedDecimal } from "./tagged.ts";
import { tagged_meta_value } from "./tagged.ts";

/** A metadata value - see tagged.ts for the tagged types. */
export type MetadataValue =
  | string
  | boolean
  | number
  | TaggedDecimal
  | TaggedDate
  | TaggedAmount
  | null;

/** All metadata types, in the order in which they are auto-detected. */
export const METADATA_TYPES = [
  "None",
  "bool",
  "Decimal",
  "date",
  "Amount",
  "str",
] as const;

/** The possible types of metadata values. */
export type MetadataType = (typeof METADATA_TYPES)[number];

const entry_meta_item: SafeValidator<MetadataValue> = (json) => {
  if (
    json === null ||
    typeof json === "boolean" ||
    typeof json === "number" ||
    typeof json === "string"
  ) {
    return ok(json);
  }
  const tagged = tagged_meta_value(json);
  if (tagged.is_ok) {
    return tagged;
  }
  return ok("Unsupported metadata value");
};

/** Get the type of a metadata value. */
function meta_value_type(value: MetadataValue): MetadataType {
  if (value === null) {
    return "None";
  }
  switch (typeof value) {
    case "boolean":
      return "bool";
    case "number":
      return "Decimal";
    case "string":
      return "str";
    default:
      return value.t;
  }
}

/**
 * Convert a metadata value to a string ready for an input field.
 * @param value - the metadata value.
 */
function meta_value_to_string(value: MetadataValue): string {
  if (value === null) {
    return "";
  }
  switch (typeof value) {
    case "boolean":
      return value ? "TRUE" : "FALSE";
    case "number":
    case "string":
      return value.toString();
    default:
      return value.t === "Amount"
        ? `${value.number} ${value.currency}`
        : value.value;
  }
}

const DECIMAL_RE = /^-?\d+(?:\.\d+)?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// Matches a decimal number followed by a currency, e.g. "10.10 USD".
const AMOUNT_RE = /^(-?\d+(?:\.\d+)?)\s+([A-Z][A-Z0-9'._-]*)$/;

/**
 * Convert a string to a metadata value of the given type.
 * @param s - The string that the user entered.
 * @param type - The type of value to convert to.
 * @returns The value or undefined if the string is not valid for the type.
 */
function string_to_meta_value(
  s: string,
  type: MetadataType,
): MetadataValue | undefined {
  switch (type) {
    case "None":
      return s === "" ? null : undefined;
    case "bool":
      return s === "TRUE" ? true : s === "FALSE" ? false : undefined;
    case "Decimal":
      return DECIMAL_RE.test(s) ? { t: "Decimal", value: s } : undefined;
    case "date":
      return DATE_RE.test(s) && date(s).is_ok
        ? { t: "date", value: s }
        : undefined;
    case "Amount": {
      const [, number, currency] = AMOUNT_RE.exec(s) ?? [];
      return number != null && currency != null
        ? { t: "Amount", number, currency }
        : undefined;
    }
    case "str":
      return s;
  }
}

/** Convert a string to a metadata value of the auto-detected type. */
function detect_meta_value(s: string): MetadataValue {
  for (const type of METADATA_TYPES) {
    const value = string_to_meta_value(s, type);
    if (value !== undefined) {
      return value;
    }
  }
  return s;
}

/**
 * Get all types that the given string can be read as, in the order of
 * auto-detection (so the first one is the auto-detected one).
 */
export function meta_value_types(s: string): MetadataType[] {
  return METADATA_TYPES.filter(
    (type) => string_to_meta_value(s, type) !== undefined,
  );
}

/** Metadate of a entry or posting. */
export class EntryMetadata {
  #meta: Readonly<Record<string, MetadataValue>>;

  constructor(meta?: Record<string, MetadataValue>) {
    this.#meta = meta ?? {};
  }

  /** Whether the metadata is empty. */
  is_empty(): boolean {
    return is_empty(this.#meta);
  }

  /** Get the filename, falling back to an empty string if missing. */
  get filename(): string {
    const value = this.#meta.filename;
    return typeof value === "string" ? value : "";
  }

  /** Get the line number as a string, falling back to an empty string if missing. */
  get lineno(): string {
    const value = this.#meta.lineno;
    return typeof value === "number" ? value.toString() : "";
  }

  toJSON(): Record<string, MetadataValue> {
    return this.#meta;
  }

  /** Delete a key from the metadata and return an updated copy. */
  delete(key: string): EntryMetadata {
    const { [key]: _ignored, ...rest } = this.#meta;
    return new EntryMetadata(rest);
  }

  /** All metadata entries (values as strings), filtering out hidden ones. */
  entries(): [key: string, value: string, type: MetadataType][] {
    return Object.entries(this.#meta)
      .filter(
        ([key]) =>
          !key.startsWith("_") && key !== "filename" && key !== "lineno",
      )
      .map(([key, value]) => [
        key,
        meta_value_to_string(value),
        meta_value_type(value),
      ]);
  }

  /** Get the value for a key. */
  get(key: string): MetadataValue | undefined {
    return this.#meta[key];
  }

  /** Set the value for a key and return an updated copy. */
  set(key: string, value: MetadataValue): EntryMetadata {
    return new EntryMetadata({ ...this.#meta, [key]: value });
  }

  /**
   * Set the value for a key from a string and return an updated copy.
   *
   * The value is converted to the given type if possible, otherwise its type
   * is auto-detected.
   */
  set_string(key: string, value: string, type?: MetadataType): EntryMetadata {
    const typed = type ? string_to_meta_value(value, type) : undefined;
    return this.set(
      key,
      typed === undefined ? detect_meta_value(value) : typed,
    );
  }

  /** Add a new empty key and value and return an updated copy. */
  add(): EntryMetadata {
    return this.set("", "");
  }

  /** Change a key and a return an updated copy. */
  update_key(current_key: string, new_key: string): EntryMetadata {
    return new EntryMetadata(
      Object.fromEntries(
        Object.entries(this.#meta).map(([key, value]) => [
          key === current_key ? new_key : key,
          value,
        ]),
      ),
    );
  }

  private static raw_validator = record(entry_meta_item);

  static validator: Validator<EntryMetadata> = (json) =>
    EntryMetadata.raw_validator(json).map((meta) => new EntryMetadata(meta));
}
