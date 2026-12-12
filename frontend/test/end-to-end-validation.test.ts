import { deepEqual, equal, ok } from "node:assert/strict";
import { before, test } from "node:test";

import { readable, get as store_get } from "svelte/store";

import { account_report_validator } from "../src/api/validators.ts";
import { chart_context } from "../src/charts/context.ts";
import {
  currencies_scale,
  sunburst_scale,
  treemap_scale,
} from "../src/charts/helpers.ts";
import {
  Amount,
  Cost,
  Event,
  entry_validator,
  Transaction,
} from "../src/entries/index.ts";
import { array } from "../src/lib/validation.ts";
import { conversions } from "../src/stores/chart.ts";
import { currencies, ledger_data } from "../src/stores/index.ts";
import { initialise_ledger_data, load_json_snapshot } from "./helpers.ts";

before(initialise_ledger_data);

test("validate ledger data", () => {
  const res = store_get(ledger_data);

  equal(res.accounts[0], "Liabilities:US:Chase:Slate");

  const $conversions = store_get(conversions);
  equal($conversions[0], "at_cost");

  deepEqual(store_get(treemap_scale).domain(), res.accounts);
  deepEqual(store_get(sunburst_scale).domain(), res.accounts);
  equal(
    store_get(sunburst_scale)("Liabilities:US:Chase:Slate"),
    "rgb(126, 174, 253)",
  );

  const all_currencies = [
    "USD",
    "VACHR",
    "IRAUSD",
    "VBMPX",
    "RGAGX",
    "GLD",
    "VEA",
    "VHT",
    "ITOT",
    "ABC",
    "XYZ",
  ];
  deepEqual(store_get(currencies), all_currencies);
  // Operating currency first, then sorted
  deepEqual(store_get(currencies_scale).domain().slice(0, 3), [
    "USD",
    "ABC",
    "GLD",
  ]);

  deepEqual(store_get(chart_context(readable("at_cost"))).currencies, ["USD"]);
});

test("validate events", async () => {
  const data = await load_json_snapshot("test_json_api-test_api-events.json");
  const res = array(Event.validator)(data);
  equal(res.unwrap()[0]?.type, "employer");
});

test("validate journal", async () => {
  const data = await load_json_snapshot("test_json_api-test_api-journal.json");
  const res = array(entry_validator)(data);
  ok(res.is_ok);
  const entries = res.unwrap();
  equal(entries.length, 26);
});

test("validate serialised entry types", async () => {
  const data = await load_json_snapshot(
    "test_serialisation-test_serialise_entry_types.json",
  );
  const entries = array(entry_validator)(data).unwrap();
  deepEqual(
    entries.map((e) => e.t),
    [
      "Custom",
      "Open",
      "Event",
      "Balance",
      "Balance",
      "Document",
      "Note",
      "Pad",
      "Close",
      "Commodity",
      "Price",
      "Query",
    ],
  );
  const [custom] = entries;
  ok(custom?.t === "Custom");
  deepEqual(custom.values, [
    { t: "Amount", number: "1", currency: "EUR" },
    false,
    { t: "Account", value: "Assets:Cash" },
    { t: "date", value: "2012-12-12" },
    { t: "Decimal", value: "10.00" },
  ]);
});

test("validate account journal", async () => {
  const data = await load_json_snapshot(
    "test_json_api-test_api-account_report_off_by_one_journal.json",
  );
  const report = account_report_validator(data).unwrap();
  ok(report.type === "journal");
  const { journal } = report;
  equal(journal.length, 4);
  const [entry, change, balance] = journal[0] ?? [];
  ok(entry instanceof Transaction);
  deepEqual(change, { USD: 1 });
  deepEqual(balance, { USD: 101 });
  const posting = entry.postings[1];
  deepEqual(posting?.units, new Amount("1", "COM"));
  deepEqual(posting.cost, new Cost("100", "USD", "2022-01-01", ""));
  equal(posting.price, null);
});
