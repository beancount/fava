import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";

import {
  Amount,
  Balance,
  Cost,
  Custom,
  Document,
  EntryMetadata,
  entry_validator,
  Note,
  Posting,
  Transaction,
} from "../src/entries/index.ts";
import type { MetadataType } from "../src/entries/metadata.ts";
import { meta_value_types } from "../src/entries/metadata.ts";
import { Position } from "../src/entries/position.ts";
import { formatter_context } from "../src/format.ts";

test("metadata: basic operations", () => {
  const meta = new EntryMetadata([["key", "value"]]);
  equal(meta.is_empty(), false);
  deepEqual(meta.toJSON(), [["key", "value"]]);
  equal(meta.get("key"), "value");
  equal(meta.get("nokey"), undefined);
  deepEqual(meta.entries_with_type(), [["key", "value", "str"]]);
  deepEqual(meta.entries_str(), [["key", "value"]]);

  const meta_empty = meta.delete("key");
  ok(meta_empty.is_empty());

  const meta_added = meta.add();
  deepEqual(meta_added.entries_with_type(), [
    ["key", "value", "str"],
    ["", "", "str"],
  ]);

  const meta_updated = meta.update_key("key", "newkey");
  deepEqual(meta_updated.entries_with_type(), [["newkey", "value", "str"]]);

  const meta_added_updated = meta_added.update_key("key", "newkey");
  deepEqual(meta_added_updated.entries_with_type(), [
    ["newkey", "value", "str"],
    ["", "", "str"],
  ]);

  // Renaming to an existing key replaces that item.
  deepEqual(meta_added.update_key("", "key").toJSON(), [["key", ""]]);

  const meta_none = new EntryMetadata([["key", null]]);
  deepEqual(meta_none.entries_str(), [["key", null]]);
  deepEqual(meta_none.entries_with_type(), [["key", "", "None"]]);

  // Setting an existing key keeps its position.
  deepEqual(meta_added.set("key", "other").toJSON(), [
    ["key", "other"],
    ["", ""],
  ]);
});

test("metadata: validate JSON with fallback", () => {
  const json = [
    ["boolean", true],
    ["false", false],
    ["key", "value"],
    ["null", null],
    ["number", 10],
    ["decimal", { t: "Decimal", value: "0.1234567891011121314151617" }],
    ["decimal_string", "10.00"],
    ["date", { t: "date", value: "2022-12-12" }],
    ["amount", { t: "Amount", number: "10.10", currency: "USD" }],
    ["unsupported", []],
  ];
  const meta = EntryMetadata.validator(json).unwrap();
  equal(meta.get("null"), null);
  deepEqual(meta.entries_with_type(), [
    ["boolean", "TRUE", "bool"],
    ["false", "FALSE", "bool"],
    ["key", "value", "str"],
    ["null", "", "None"],
    ["number", "10", "Decimal"],
    ["decimal", "0.1234567891011121314151617", "Decimal"],
    ["decimal_string", "10.00", "str"],
    ["date", "2022-12-12", "date"],
    ["amount", "10.10 USD", "Amount"],
    ["unsupported", "Unsupported metadata value", "str"],
  ]);
  deepEqual(JSON.parse(JSON.stringify(meta)), [
    ...json.slice(0, -1),
    ["unsupported", "Unsupported metadata value"],
  ]);
});

test("metadata: set from string with auto-detected type", () => {
  const meta = new EntryMetadata();
  const set = (value: string) => meta.set_string("key", value).get("key");
  equal(set(""), null);
  equal(set("TRUE"), true);
  equal(set("true"), "true");
  equal(set("string"), "string");
  equal(set("FALSE"), false);
  deepEqual(set("0.1234567891011121314151617"), {
    t: "Decimal",
    value: "0.1234567891011121314151617",
  });
  deepEqual(set("-10"), { t: "Decimal", value: "-10" });
  deepEqual(set("2022-12-12"), { t: "date", value: "2022-12-12" });
  deepEqual(set("2022-02-30"), "2022-02-30");
  deepEqual(set("2024-13-01"), "2024-13-01");
  deepEqual(set("10.10 USD"), {
    t: "Amount",
    number: "10.10",
    currency: "USD",
  });
  equal(set("10.10 usd"), "10.10 usd");
  equal(set("10.10.10"), "10.10.10");
});

test("metadata: set from string with explicit type", () => {
  const meta = new EntryMetadata();
  const set = (value: string, type: MetadataType) =>
    meta.set_string("key", value, type).get("key");
  equal(set("10.00", "str"), "10.00");
  equal(set("", "str"), "");
  equal(set("TRUE", "str"), "TRUE");
  equal(set("2022-12-12", "str"), "2022-12-12");
  // falls back to auto-detection for invalid types
  deepEqual(set("10.00", "date"), { t: "Decimal", value: "10.00" });
});

test("metadata: possible types for a string", () => {
  deepEqual(meta_value_types(""), ["None", "str"]);
  deepEqual(meta_value_types("TRUE"), ["bool", "str"]);
  deepEqual(meta_value_types("10.00"), ["Decimal", "str"]);
  deepEqual(meta_value_types("2022-12-12"), ["date", "str"]);
  deepEqual(meta_value_types("10 USD"), ["Amount", "str"]);
  deepEqual(meta_value_types("text"), ["str"]);
});

test("metadata: get filename and lineno", () => {
  const meta = new EntryMetadata();
  const meta_with_position = new EntryMetadata([
    ["filename", "/path"],
    ["lineno", 100],
  ]);
  equal(meta_with_position.filename, "/path");
  equal(meta_with_position.lineno, "100");
  equal(meta.filename, "");
  equal(meta.lineno, "");
});

test("postings", () => {
  const posting = Posting.empty();
  ok(posting instanceof Posting);
  ok(posting.is_empty());

  equal(posting.account, "");
  const modified = posting.set("account", "Assets");
  equal(posting.account, "");
  equal(modified.account, "Assets");
});

test("create empty entries on a date", () => {
  ok(Balance.empty("2012-12-12") instanceof Balance);
  ok(Note.empty("2012-12-12") instanceof Note);
  ok(Transaction.empty("2012-12-12") instanceof Transaction);
});

test("create amounts, cost, and positions from JSON data", () => {
  const amt = Amount.validator({ number: "10", currency: "EUR" }).unwrap();
  equal(amt.number, "10");
  equal(amt.num, 10);
  ok(amt instanceof Amount);

  const cost = Cost.validator({
    number: "10",
    currency: "EUR",
    date: "2012-12-12",
    label: "a label",
  }).unwrap();
  equal(cost.number, "10");
  equal(cost.num, 10);
  equal(cost.date, "2012-12-12");
  ok(cost instanceof Cost);

  const position = Position.validator({
    units: { number: "10", currency: "EUR" },
  }).unwrap();
  equal(position.units.num, 10);
  equal(position.cost, null);
  ok(position instanceof Position);

  const ctx = formatter_context(false, null, {});
  equal(amt.str(ctx), "10.00 EUR");
  equal(amt.str(ctx, true), "10 EUR");
  equal(
    new Amount("1.5", "USD").str(formatter_context(true, null, {}), true),
    "X.X USD",
  );
  equal(cost.str(ctx), '10.00 EUR, 2012-12-12, "a label"');
  equal(cost.str(ctx, true), '10 EUR, 2012-12-12, "a label"');
  equal(
    new Cost("1.5", "USD", null, "").str(
      formatter_context(true, null, {}),
      true,
    ),
    "X.X USD",
  );
});

test("entries: create changed copies", () => {
  const balance = Balance.empty("2012-12-12");
  ok(balance instanceof Balance);
  const balance_changed = balance.set("account", "Assets:Cash");
  equal(balance_changed.account, "Assets:Cash");
  equal(balance.account, "");

  const balance_with_meta = balance.set_meta("key", "value");
  equal(balance.meta.get("key"), undefined);
  equal(balance_with_meta.meta.get("key"), "value");

  equal(balance.is_duplicate(), false);
  ok(balance.set_meta("__duplicate__", true).is_duplicate());
  ok(balance.set_meta("__duplicate__", "asdfasdf").is_duplicate());
});

test("create entries from JSON data", () => {
  const balance = entry_validator({
    t: "Balance",
    meta: [
      ["filename", "/home/test/test.beancount"],
      ["lineno", 1],
    ],
    date: "2022-12-12",
    entry_hash: "ENTRY_HASH",
    account: "Expenses:Food",
    amount: { number: "10", currency: "USD" },
  }).unwrap();
  ok(balance instanceof Balance);

  const doc = entry_validator({
    t: "Document",
    meta: [
      ["filename", "/home/test/test.beancount"],
      ["lineno", 1],
    ],
    date: "2022-12-12",
    entry_hash: "ENTRY_HASH",
    account: "Expenses:Food",
    filename: "/tmp/some/path",
    tags: [],
    links: [],
  }).unwrap();
  ok(doc instanceof Document);

  const note = entry_validator({
    t: "Note",
    meta: [
      ["filename", "/home/test/test.beancount"],
      ["lineno", 1],
    ],
    date: "2022-12-12",
    entry_hash: "ENTRY_HASH",
    account: "Expenses:Food",
    comment: "Some note for the expenses account",
  }).unwrap();
  ok(note instanceof Note);

  const custom_values = [
    "string",
    true,
    { t: "Decimal", value: "10.00" },
    { t: "date", value: "2022-12-12" },
    { t: "Amount", number: "10", currency: "USD" },
    { t: "Account", value: "Assets:Cash" },
  ];
  const raw_custom = {
    t: "Custom",
    meta: [
      ["filename", "/home/test/test.beancount"],
      ["lineno", 1],
    ],
    date: "2022-12-12",
    entry_hash: "ENTRY_HASH",
    type: "some-type",
    values: custom_values,
  };
  const custom = entry_validator(raw_custom).unwrap();
  ok(custom instanceof Custom);
  deepEqual(custom.values, custom_values);
  ok(
    entry_validator({
      ...raw_custom,
      values: [{ number: "10", currency: "USD" }],
    }).is_err,
  );

  const raw = {
    t: "Transaction",
    meta: [
      ["filename", "/home/test/test.beancount"],
      ["lineno", 1],
    ],
    date: "2022-12-12",
    entry_hash: "ENTRY_HASH",
    flag: "*",
    payee: "Some Store",
    narration: "Bought food",
    tags: [],
    links: [],
    postings: [
      { account: "Expenses:Food", amount: "", flag: "", meta: [] },
      { account: "Assets:Cash", amount: "-5.15 EUR", flag: "!", meta: [] },
      { account: "Assets:Cash", amount: "-5.15 EUR", flag: "", meta: [] },
    ],
  };
  const transaction = entry_validator(raw).unwrap();
  ok(transaction instanceof Transaction);
  const json: unknown = JSON.parse(JSON.stringify(transaction));
  deepEqual(Object.keys(raw), Object.keys(json as Record<string, unknown>));
  deepEqual(raw, json);

  const raw_with_null_meta_postings = {
    t: "Transaction",
    meta: [
      ["filename", "/home/test/test.beancount"],
      ["lineno", 1],
    ],
    date: "2022-12-12",
    entry_hash: "ENTRY_HASH",
    flag: "*",
    payee: "Some Store",
    narration: "Bought food",
    tags: [],
    links: [],
    postings: [
      { account: "Expenses:Food", amount: "", meta: [] },
      { account: "Assets:Cash", amount: "-5.15 EUR", meta: null },
      { account: "Assets:Cash", amount: "-5.15 EUR" },
    ],
  };
  const transaction_with_null_meta = entry_validator(
    raw_with_null_meta_postings,
  ).unwrap();
  ok(transaction_with_null_meta instanceof Transaction);
});

test("transaction: combine narration, tags, and links", () => {
  const txn = Transaction.empty("2022-12-12");
  equal(txn.get_narration_tags_links(), "");

  const basic_narration = txn.set("narration", "a narration");
  equal(basic_narration.get_narration_tags_links(), "a narration");
  const narration_and_tag = basic_narration.set("tags", ["tag"]);
  equal(narration_and_tag.get_narration_tags_links(), "a narration #tag");
  const narration_tag_and_link = narration_and_tag.set("links", ["link"]);
  equal(
    narration_tag_and_link.get_narration_tags_links(),
    "a narration #tag ^link",
  );

  const parsed = txn.set_narration_tags_links("a narration   #tag ^link");
  equal(parsed.narration, "a narration");
  deepEqual(parsed.tags, ["tag"]);
  deepEqual(parsed.links, ["link"]);
});

const narration_cases: [string, string, string[], string[]][] = [
  ["RETAILER #89 TORONTO ON", "RETAILER #89 TORONTO ON", [], []],
  ["RETAILER #89 TORONTO ON #test", "RETAILER #89 TORONTO ON", ["test"], []],
  ["invoice ^123 reference #test", "invoice ^123 reference", ["test"], []],
  ["a narration #tag ^link", "a narration", ["tag"], ["link"]],
  [
    "a narration ^first #one ^second #two #one",
    "a narration",
    ["one", "two", "one"],
    ["first", "second"],
  ],
  [" #tag ^link ", "", ["tag"], ["link"]],
  ["#tag", "", ["tag"], []],
  ["^link", "", [], ["link"]],
  [
    "  narration  with\tspaces #tag\t^link  ",
    "narration  with\tspaces",
    ["tag"],
    ["link"],
  ],
  ["text #tag-1_/. ^ref-2_/.", "text", ["tag-1_/."], ["ref-2_/."]],
  [
    "first\n#89 middle\nlast #tag\n^link\n",
    "first\n#89 middle\nlast",
    ["tag"],
    ["link"],
  ],
  ["narration #tag!", "narration #tag!", [], []],
  ["narration #tag! ^link", "narration #tag!", [], ["link"]],
  ["narration #tag trailing", "narration #tag trailing", [], []],
  ["narration #tag ^", "narration #tag ^", [], []],
  ["narration #tag #", "narration #tag #", [], []],
  ["narration#tag", "narration#tag", [], []],
  ["narration #tag^link", "narration #tag^link", [], []],
  ["narration ^link#tag", "narration ^link#tag", [], []],
  ["#", "#", [], []],
  ["^", "^", [], []],
  ["", "", [], []],
  [" \t ", "", [], []],
];

for (const [input, narration, tags, links] of narration_cases) {
  test(`transaction: parse trailing tags and links from ${JSON.stringify(input)}`, () => {
    const parsed =
      Transaction.empty("2022-12-12").set_narration_tags_links(input);

    equal(parsed.narration, narration);
    deepEqual(parsed.tags, tags);
    deepEqual(parsed.links, links);
  });
}

test("transaction: roundtrip narration containing internal tags and links", () => {
  const original = Transaction.empty("2022-12-12")
    .set("narration", "RETAILER #89 TORONTO ON ^123 reference")
    .set("tags", ["test"])
    .set("links", ["receipt"]);
  const parsed = original.set_narration_tags_links(
    original.get_narration_tags_links(),
  );

  equal(parsed.narration, original.narration);
  deepEqual(parsed.tags, original.tags);
  deepEqual(parsed.links, original.links);
});
