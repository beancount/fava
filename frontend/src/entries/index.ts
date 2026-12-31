import type { ValidationT, Validator } from "../lib/validation.ts";
import {
  array,
  constant,
  default_value,
  object,
  optional,
  optional_string,
  string,
  tagged_union,
} from "../lib/validation.ts";
import { Amount } from "./amount.ts";
import { Cost } from "./cost.ts";
import type { MetadataValue } from "./metadata.ts";
import { EntryMetadata } from "./metadata.ts";
import { Position } from "./position.ts";
import type { CustomValue } from "./tagged.ts";
import { custom_value } from "./tagged.ts";

export type { CustomValue };
export { Amount, Cost, EntryMetadata, Position };

/** A posting. */
export class Posting {
  readonly meta: EntryMetadata;
  readonly account: string;
  readonly amount: string;
  readonly flag: string;
  /** The units, cost, and price are only set for booked postings (in the journal). */
  readonly units: Amount | null;
  readonly cost: Cost | null;
  readonly price: Amount | null;

  constructor(
    meta: EntryMetadata,
    account: string,
    amount: string,
    flag = "",
    units: Amount | null = null,
    cost: Cost | null = null,
    price: Amount | null = null,
  ) {
    this.meta = meta;
    this.account = account;
    this.amount = amount;
    this.flag = flag;
    this.units = units;
    this.cost = cost;
    this.price = price;
  }

  /** Create a new empty Posting. */
  static empty(): Posting {
    return new Posting(new EntryMetadata(), "", "");
  }

  is_empty(): boolean {
    return !this.account && !this.amount && this.meta.is_empty();
  }

  /** The fields to send to the backend (units, cost, price are only for display). */
  toJSON(): Pick<Posting, "meta" | "account" | "amount" | "flag"> {
    const { meta, account, amount, flag } = this;
    return { meta, account, amount, flag };
  }

  /** Set a property and return an updated copy (without units, cost, price). */
  set<K extends "meta" | "account" | "amount" | "flag">(
    key: K,
    value: Posting[K],
  ): Posting {
    const copy = new Posting(this.meta, this.account, this.amount, this.flag);
    copy[key] = value;
    return copy;
  }

  private static raw_validator = object({
    meta: default_value(EntryMetadata.validator, () => new EntryMetadata()),
    account: string,
    amount: optional_string,
    flag: optional_string,
    units: optional(Amount.validator),
    cost: optional(Cost.validator),
    price: optional(Amount.validator),
  });

  static validator: Validator<Posting> = (json) =>
    Posting.raw_validator(json).map(
      ({ meta, account, amount, flag, units, cost, price }) =>
        new Posting(meta, account, amount, flag, units, cost, price),
    );
}

const string_array_validator = array(string);
const optional_string_array_validator = optional(string_array_validator);

abstract class EntryBase<T extends string> {
  readonly t: T;
  readonly meta: EntryMetadata;
  readonly date: string;
  readonly entry_hash: string;

  constructor(t: T, meta: EntryMetadata, date: string, entry_hash: string) {
    this.t = t;
    this.meta = meta;
    this.date = date;
    this.entry_hash = entry_hash;
  }

  /** Clone. */
  clone(): this {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const copy: typeof this = Object.assign(
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
      Object.create(Object.getPrototypeOf(this)),
      this,
    );
    return copy;
  }

  /** Set a property and return an updated copy. */
  set(key: "date", value: string): this;
  set<K extends keyof typeof this>(key: K, value: (typeof this)[K]): this;
  set<K extends keyof typeof this>(key: K, value: (typeof this)[K]): this {
    const copy = this.clone();
    copy[key] = value;
    return copy;
  }

  /** Set the value for a key and return an updated copy. */
  set_meta(key: string, value: MetadataValue): this {
    return this.set("meta", this.meta.set(key, value));
  }

  /** Check whether the given entry is marked as duplicate (used in imports). */
  is_duplicate(): boolean {
    const value = this.meta.get("__duplicate__");
    return value != null && value !== false;
  }

  /** A human-readable summary of the entry as a single string. */
  summary(): string {
    return "";
  }
}

/** A balance. */
export class Balance extends EntryBase<"Balance"> {
  readonly account: string;
  readonly amount: Amount;
  /** Set if the balance assertion failed. */
  readonly diff_amount: Amount | null;

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    account: string,
    amount: Amount,
    diff_amount: Amount | null = null,
  ) {
    super("Balance", meta, date, entry_hash);
    this.account = account;
    this.amount = amount;
    this.diff_amount = diff_amount;
  }

  /** Create a new empty Balance entry on the date. */
  static empty(date: string): Balance {
    return new Balance(new EntryMetadata(), date, "", "", Amount.empty());
  }

  override summary(): string {
    return `${this.account} ${this.amount.number} ${this.amount.currency}`;
  }

  private static raw_validator = object({
    t: constant("Balance"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    account: string,
    amount: Amount.validator,
    diff_amount: optional(Amount.validator),
  });

  static validator: Validator<Balance> = (json) =>
    Balance.raw_validator(json).map(
      ({ date, meta, account, amount, diff_amount, entry_hash }) =>
        new Balance(meta, date, entry_hash, account, amount, diff_amount),
    );
}

/** A commodity. */
export class Commodity extends EntryBase<"Commodity"> {
  readonly currency: string;

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    currency: string,
  ) {
    super("Commodity", meta, date, entry_hash);
    this.currency = currency;
  }

  private static raw_validator = object({
    t: constant("Commodity"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    currency: string,
  });

  static validator: Validator<Commodity> = (json) =>
    Commodity.raw_validator(json).map(
      ({ meta, date, entry_hash, currency }) =>
        new Commodity(meta, date, entry_hash, currency),
    );
}

/** A document. */
export class Document extends EntryBase<"Document"> {
  readonly account: string;
  readonly filename: string;
  readonly tags: string[] | null;
  readonly links: string[] | null;

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    account: string,
    filename: string,
    tags: string[] | null,
    links: string[] | null,
  ) {
    super("Document", meta, date, entry_hash);
    this.account = account;
    this.filename = filename;
    this.tags = tags;
    this.links = links;
  }

  private static raw_validator = object({
    t: constant("Document"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    account: string,
    filename: string,
    tags: optional_string_array_validator,
    links: optional_string_array_validator,
  });

  static validator: Validator<Document> = (json) =>
    Document.raw_validator(json).map(
      ({ date, meta, account, filename, entry_hash, tags, links }) =>
        new Document(meta, date, entry_hash, account, filename, tags, links),
    );
}

/** An event. */
export class Event extends EntryBase<"Event"> {
  readonly type: string;
  readonly description: string;

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    type: string,
    description: string,
  ) {
    super("Event", meta, date, entry_hash);
    this.type = type;
    this.description = description;
  }

  private static raw_validator = object({
    t: constant("Event"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    type: string,
    description: string,
  });

  static validator: Validator<Event> = (json) =>
    Event.raw_validator(json).map(
      ({ meta, date, entry_hash, type, description }) =>
        new Event(meta, date, entry_hash, type, description),
    );
}

/** A note. */
export class Note extends EntryBase<"Note"> {
  readonly account: string;
  readonly comment: string;
  readonly tags: string[] | null;
  readonly links: string[] | null;

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    account: string,
    comment: string,
    tags: string[] | null,
    links: string[] | null,
  ) {
    super("Note", meta, date, entry_hash);
    this.account = account;
    this.comment = comment;
    this.tags = tags;
    this.links = links;
  }

  /** Create a new empty Note entry on the date. */
  static empty(date: string): Note {
    return new Note(new EntryMetadata(), date, "", "", "", null, null);
  }

  override summary(): string {
    return `${this.account} - ${this.comment}`;
  }

  private static raw_validator = object({
    t: constant("Note"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    account: string,
    comment: string,
    tags: optional_string_array_validator,
    links: optional_string_array_validator,
  });

  static validator: Validator<Note> = (json) =>
    Note.raw_validator(json).map(
      ({ meta, date, entry_hash, account, comment, tags, links }) =>
        new Note(meta, date, entry_hash, account, comment, tags, links),
    );
}

/** An Open entry. */
export class Open extends EntryBase<"Open"> {
  readonly account: string;
  readonly currencies: string[] | null;
  readonly booking: string | null;

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    account: string,
    currencies: string[] | null,
    booking: string | null,
  ) {
    super("Open", meta, date, entry_hash);
    this.account = account;
    this.currencies = currencies;
    this.booking = booking;
  }

  private static raw_validator = object({
    t: constant("Open"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    account: string,
    currencies: optional_string_array_validator,
    booking: optional(string),
  });

  static validator: Validator<Open> = (json) =>
    Open.raw_validator(json).map(
      ({ meta, date, entry_hash, account, currencies, booking }) =>
        new Open(meta, date, entry_hash, account, currencies, booking),
    );
}

/** A Close entry. */
export class Close extends EntryBase<"Close"> {
  readonly account: string;

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    account: string,
  ) {
    super("Close", meta, date, entry_hash);
    this.account = account;
  }

  private static raw_validator = object({
    t: constant("Close"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    account: string,
  });

  static validator: Validator<Close> = (json) =>
    Close.raw_validator(json).map(
      ({ meta, date, entry_hash, account }) =>
        new Close(meta, date, entry_hash, account),
    );
}

/** A Price entry. */
export class Price extends EntryBase<"Price"> {
  readonly currency: string;
  readonly amount: Amount;

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    currency: string,
    amount: Amount,
  ) {
    super("Price", meta, date, entry_hash);
    this.currency = currency;
    this.amount = amount;
  }

  private static raw_validator = object({
    t: constant("Price"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    currency: string,
    amount: Amount.validator,
  });

  static validator: Validator<Price> = (json) =>
    Price.raw_validator(json).map(
      ({ meta, date, entry_hash, currency, amount }) =>
        new Price(meta, date, entry_hash, currency, amount),
    );
}

/** A Pad entry. */
export class Pad extends EntryBase<"Pad"> {
  readonly account: string;
  readonly source_account: string;

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    account: string,
    source_account: string,
  ) {
    super("Pad", meta, date, entry_hash);
    this.account = account;
    this.source_account = source_account;
  }

  private static raw_validator = object({
    t: constant("Pad"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    account: string,
    source_account: string,
  });

  static validator: Validator<Pad> = (json) =>
    Pad.raw_validator(json).map(
      ({ meta, date, entry_hash, account, source_account }) =>
        new Pad(meta, date, entry_hash, account, source_account),
    );
}

/** A Query entry. */
export class Query extends EntryBase<"Query"> {
  readonly name: string;
  readonly query_string: string;

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    name: string,
    query_string: string,
  ) {
    super("Query", meta, date, entry_hash);
    this.name = name;
    this.query_string = query_string;
  }

  private static raw_validator = object({
    t: constant("Query"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    name: string,
    query_string: string,
  });

  static validator: Validator<Query> = (json) =>
    Query.raw_validator(json).map(
      ({ meta, date, entry_hash, name, query_string }) =>
        new Query(meta, date, entry_hash, name, query_string),
    );
}

/** A Custom entry. */
export class Custom extends EntryBase<"Custom"> {
  readonly type: string; // This is the custom directive type string
  readonly values: CustomValue[];

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    type: string, // This is the custom directive type string
    values: CustomValue[],
  ) {
    super("Custom", meta, date, entry_hash);
    this.type = type;
    this.values = values;
  }

  private static raw_validator = object({
    t: constant("Custom"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    type: string,
    values: array(custom_value),
  });

  static validator: Validator<Custom> = (json) =>
    Custom.raw_validator(json).map(
      ({ meta, date, entry_hash, type, values }) =>
        new Custom(meta, date, entry_hash, type, values),
    );
}

const TAG_OR_LINK_RE = /^([#^])([A-Za-z0-9\-_/.]+)$/;

/** A transaction. */
export class Transaction extends EntryBase<"Transaction"> {
  readonly flag: string;
  readonly payee: string;
  readonly narration: string;
  readonly tags: string[];
  readonly links: string[];
  readonly postings: readonly Posting[];
  /** Display amount for simple, balanced transactions in the general journal. */
  readonly size: Amount | null;

  constructor(
    meta: EntryMetadata,
    date: string,
    entry_hash: string,
    flag: string,
    payee: string,
    narration: string,
    tags: string[],
    links: string[],
    postings: readonly Posting[],
    size: Amount | null = null,
  ) {
    super("Transaction", meta, date, entry_hash);
    this.flag = flag;
    this.payee = payee;
    this.narration = narration;
    this.tags = tags;
    this.links = links;
    this.postings = postings;
    this.size = size;
  }

  /** Create a new empty Transaction entry on the date. */
  static empty(date: string): Transaction {
    return new Transaction(
      new EntryMetadata(),
      date,
      "",
      "*",
      "",
      "",
      [],
      [],
      [],
    );
  }

  /** Combine narration, tags, and links for a single `<input>`. */
  get_narration_tags_links(): string {
    let val = this.narration;
    if (this.tags.length) {
      val += ` ${this.tags.map((t) => `#${t}`).join(" ")}`;
    }
    if (this.links.length) {
      val += ` ${this.links.map((t) => `^${t}`).join(" ")}`;
    }
    return val;
  }

  /** Set narration and trailing tags and links from a single string. */
  set_narration_tags_links(value: string): Transaction {
    const tags: string[] = [];
    const links: string[] = [];
    let narration_end = value.length;
    const tokens = [...value.matchAll(/\S+/g)];
    for (const token of tokens.reverse()) {
      const match = TAG_OR_LINK_RE.exec(token[0]);
      if (!match) {
        break;
      }
      (match[1] === "#" ? tags : links).push(match[2] ?? "");
      narration_end = token.index;
    }
    return new Transaction(
      this.meta,
      this.date,
      this.entry_hash,
      this.flag,
      this.payee,
      value.slice(0, narration_end).trim(),
      tags.reverse(),
      links.reverse(),
      this.postings,
    );
  }

  override toString(): string {
    const postings = this.postings.map((p) => `  ${p.account}  ${p.amount}`);
    return (
      `${this.date} ${this.flag} "${this.payee}" "${this.narration}"` +
      `\n${postings.join("\n")}`
    );
  }

  override summary(): string {
    const title = [this.payee, this.narration].filter((s) => s).join(" · ");
    const posting = this.postings.find((p) => p.account);
    const posting_info = posting ? `${posting.account} ${posting.amount}` : "";
    return [title, posting_info].filter((s) => s).join(" - ");
  }

  toJSON(): Omit<ValidationT<typeof Transaction.raw_validator>, "size"> {
    return {
      t: this.t,
      meta: this.meta,
      date: this.date,
      entry_hash: this.entry_hash,
      flag: this.flag,
      payee: this.payee,
      narration: this.narration,
      tags: this.tags,
      links: this.links,
      postings: this.postings.filter((p) => !p.is_empty()),
    };
  }

  private static raw_validator = object({
    t: constant("Transaction"),
    meta: EntryMetadata.validator,
    date: string,
    entry_hash: string,
    flag: string,
    payee: optional_string,
    narration: optional_string,
    tags: string_array_validator,
    links: string_array_validator,
    postings: array(Posting.validator),
    size: optional(Amount.validator),
  });

  static validator: Validator<Transaction> = (json) =>
    Transaction.raw_validator(json).map(
      ({
        meta,
        date,
        entry_hash,
        flag,
        payee,
        narration,
        tags,
        links,
        postings,
        size,
      }) =>
        new Transaction(
          meta,
          date,
          entry_hash,
          flag,
          payee,
          narration,
          tags,
          links,
          postings,
          size,
        ),
    );
}

/** Validate an Entry. */
export const entry_validator = tagged_union("t", {
  Balance: Balance.validator,
  Close: Close.validator,
  Commodity: Commodity.validator,
  Custom: Custom.validator,
  Document: Document.validator,
  Event: Event.validator,
  Note: Note.validator,
  Open: Open.validator,
  Pad: Pad.validator,
  Price: Price.validator,
  Query: Query.validator,
  Transaction: Transaction.validator,
});

/** A Beancount entry, currently only supports some of the types. */
export type Entry = ValidationT<typeof entry_validator>;

/** The types that the entry component supports. */
export type EditableEntry = Balance | Note | Transaction;

/** Type guard for editable entry. */
export function is_editable(entry: Entry): entry is EditableEntry {
  return (
    entry instanceof Balance ||
    entry instanceof Note ||
    entry instanceof Transaction
  );
}
