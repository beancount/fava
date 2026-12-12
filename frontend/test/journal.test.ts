import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";

import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";

import { account_report_validator } from "../src/api/validators.ts";
import {
  Amount,
  Balance,
  Custom,
  Document,
  type Entry,
  EntryMetadata,
  Note,
  Posting,
  Transaction,
} from "../src/entries/index.ts";
import type { JournalRow } from "../src/reports/journal/entry.ts";
import { is_shown } from "../src/reports/journal/entry.ts";
import { filter_url } from "../src/reports/journal/filter.ts";
import JournalTable from "../src/reports/journal/JournalTable.svelte";
import { sort_journal } from "../src/reports/journal/sort.ts";
import { current_url } from "../src/reports/report-url.ts";
import { journal_show, journal_sort } from "../src/stores/journal.ts";
import { initialise_ledger_data, load_json_snapshot } from "./helpers.ts";

test.before(initialise_ledger_data);

async function load_rows(): Promise<JournalRow[]> {
  const data = await load_json_snapshot(
    "test_json_api-test_api-account_report_off_by_one_journal.json",
  );
  const report = account_report_validator(data).unwrap();
  ok(report.type === "journal");
  return report.journal.map(([entry, change, balance]) => ({
    entry,
    change,
    balance,
  }));
}

const entry_lis = () => [
  ...document.querySelectorAll<HTMLLIElement>(
    "ol.journal:not(:has(.head)) > li",
  ),
];
/** Drag a file onto the element and return the resulting drop target attributes. */
function drop_attrs(el: Element | null | undefined) {
  ok(el);
  // jsdom implements neither DragEvent nor DataTransfer.
  const event = new MouseEvent("dragenter", {
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(event, "dataTransfer", { value: { types: ["Files"] } });
  el.dispatchEvent(event);
  return [
    el.classList.contains("dragover"),
    el.getAttribute("data-account-name"),
    el.getAttribute("data-entry-date"),
    el.getAttribute("data-entry-hash"),
  ];
}

const descriptions = () =>
  entry_lis().map((li) => li.querySelector(".description")?.textContent.trim());

test("journal: render entries", async (t) => {
  journal_sort.set(["date", "desc"]);
  const initial_show = get(journal_show);
  journal_show.set(["transaction", "cleared", "open"]);
  const component = mount(JournalTable, {
    target: document.body,
    props: {
      rows: await load_rows(),
      fetched_order: "desc",
      account: "Assets",
    },
  });
  flushSync();
  t.after(async () => {
    await unmount(component);
  });

  const lis = entry_lis();
  equal(lis.length, 4);
  const [buy] = lis;
  ok(buy);
  deepEqual([...buy.classList], ["transaction", "cleared"]);
  equal(
    buy.querySelector(".datecell")?.getAttribute("href"),
    "#context-ENTRY_HASH",
  );
  equal(buy.querySelector(":scope > p > .change")?.textContent, "1.00 USD");
  deepEqual(
    [...document.querySelectorAll(".open .description a")].map((a) =>
      a.getAttribute("href"),
    ),
    [
      "/long-example/account/Assets:Cash/",
      "/long-example/account/Assets:Commodity/",
    ],
  );

  // Toggle postings and metadata by clicking on the indicators.
  equal(buy.querySelector(".postings"), null);
  const indicator = buy.querySelector<HTMLElement>(":scope > p > button span");
  indicator?.click();
  flushSync();
  const posting = buy.querySelectorAll(".postings > li")[1];
  deepEqual(
    [...(posting?.querySelectorAll(".num") ?? [])].map((s) =>
      s.textContent.trim().replace(/\s+/g, " "),
    ),
    ["1 COM", "100 USD, 2022-01-01", ""],
  );

  // Sort by clicking on the column headers.
  document.querySelector<HTMLButtonElement>(".head .description")?.click();
  flushSync();
  deepEqual(descriptions(), [
    "Assets:Cash",
    "Assets:Commodity",
    "Buy",
    "Transfer",
  ]);
  // The toggled entry state is kept on sorting.
  ok(buy.querySelector(".postings"));

  // Reversing the (fetched) date order is done with CSS.
  const journal = document.querySelector("ol.journal:not(:has(.head))");
  ok(journal);
  ok(!journal.classList.contains("reversed"));
  document.querySelector<HTMLButtonElement>(".head .datecell")?.click();
  flushSync();
  ok(journal.classList.contains("reversed"));
  deepEqual(descriptions(), [
    "Buy",
    "Transfer",
    "Assets:Cash",
    "Assets:Commodity",
  ]);
  // Entries are filtered by type.
  journal_show.set(["transaction", "cleared"]);
  flushSync();
  deepEqual(descriptions(), ["Buy", "Transfer"]);

  journal_sort.set(["date", "desc"]);
  journal_show.set(initial_show);
});

test("journal: filter_url adds to the filter", () => {
  const initial_url = get(current_url.url);
  const url = (search: string) =>
    new URL(`http://localhost:5000/l/journal/${search}`);
  current_url.url.set(url(""));
  equal(get(filter_url)("#tag"), "/l/journal/?filter=%23tag");
  current_url.url.set(url("?time=2020&filter=a&conversion=at_cost"));
  equal(
    get(filter_url)("b c"),
    "/l/journal/?time=2020&conversion=at_cost&filter=a%20b%20c",
  );
  current_url.url.set(initial_url);
});

test("journal: filters, drop targets, and entry classes", (t) => {
  const initial_show = get(journal_show);
  journal_show.set([
    "transaction",
    "pending",
    "custom",
    "budget",
    "note",
    "metadata",
    "postings",
  ]);

  const meta = new EntryMetadata([["key", "a.b"]]);
  const rows = [
    new Transaction(
      meta,
      "2022-01-01",
      "tx_hash",
      "!",
      "Pay.ee",
      "Narration",
      ["tag"],
      ["link"],
      [new Posting(meta, "Assets:Cash", "1 USD")],
    ),
    new Custom(new EntryMetadata(), "2022-01-02", "budget_hash", "budget", []),
    new Note(
      new EntryMetadata(),
      "2022-01-03",
      "note_hash",
      "Assets:Note",
      "comment",
      null,
      null,
    ),
  ].map((entry) => ({ entry, change: null, balance: null }));
  const component = mount(JournalTable, {
    target: document.body,
    props: { rows, fetched_order: "asc" },
  });
  flushSync();
  t.after(async () => {
    journal_show.set(initial_show);
    await unmount(component);
  });

  const [tx, budget, note] = entry_lis();
  ok(tx && budget && note);
  deepEqual([...tx.classList], ["transaction", "pending"]);
  deepEqual([...budget.classList], ["custom", "budget"]);

  /** The filter of the link. */
  const filter = (el: Element | null | undefined) => {
    ok(el instanceof HTMLAnchorElement);
    return new URL(el.href).searchParams.get("filter");
  };
  equal(filter(tx.querySelector(".tag")), "#tag");
  equal(filter(tx.querySelector(".link")), "^link");
  equal(filter(tx.querySelector(".payee")), 'payee:"^Pay\\.ee$"');
  equal(filter(tx.querySelector(":scope > dl dt a")), 'key:""');
  equal(filter(tx.querySelector(":scope > dl dd a")), 'key:"^a\\.b$"');
  equal(filter(tx.querySelector(".postings dt a")), 'any(key:"")');
  equal(filter(tx.querySelector(".postings dd a")), 'any(key:"^a\\.b$")');

  const tx_attrs = [true, "Assets:Cash", "2022-01-01", "tx_hash"];
  deepEqual(
    drop_attrs(tx.querySelector(":scope > p > .description")),
    tx_attrs,
  );
  deepEqual(drop_attrs(tx.querySelector(".postings .description")), tx_attrs);
  deepEqual(drop_attrs(note.querySelector(".description")), [
    true,
    "Assets:Note",
    "2022-01-03",
    "note_hash",
  ]);
  deepEqual(drop_attrs(budget.querySelector(".description")), [
    false,
    null,
    null,
    null,
  ]);
});

test("journal: drops in account journals use the entry account", async (t) => {
  const rows = await load_rows();
  const initial_show = get(journal_show);
  journal_show.set(["transaction", "cleared", "postings", "open"]);
  const component = mount(JournalTable, {
    target: document.body,
    props: {
      rows,
      fetched_order: "desc",
      account: "Assets:Page",
    },
  });
  flushSync();
  t.after(async () => {
    journal_show.set(initial_show);
    await unmount(component);
  });

  const [buy] = entry_lis();
  ok(buy);
  // Transactions use their first posting's account, not the journal's.
  equal(
    drop_attrs(buy.querySelector(":scope > p > .description"))[1],
    "Assets:Cash",
  );
  equal(
    drop_attrs(buy.querySelector(".postings .description"))[1],
    "Assets:Cash",
  );
  // Other entries use their own account.
  const open = entry_lis().find((li) => li.classList.contains("open"));
  const open_row = rows.find((row) => row.entry.t === "Open");
  ok(open && open_row?.entry.t === "Open");
  equal(
    drop_attrs(open.querySelector(".description"))[1],
    open_row.entry.account,
  );
});

test("journal: filter entries by type", async () => {
  const [buy, , open] = await load_rows();
  ok(buy && open);
  const shown = (entry: Entry, ...show: string[]) =>
    is_shown(entry, new Set(show));

  ok(shown(buy.entry, "transaction", "cleared"));
  ok(!shown(buy.entry, "transaction", "pending"));
  ok(!shown(buy.entry, "cleared"));
  ok(shown(open.entry, "open"));
  ok(!shown(open.entry, "close"));

  const doc = (tags: string[]) =>
    new Document(
      new EntryMetadata(),
      "2022-01-01",
      "",
      "Assets:Cash",
      "f",
      tags,
      [],
    );
  ok(shown(doc([]), "document"));
  ok(!shown(doc(["linked"]), "document"));
  ok(shown(doc(["linked"]), "document", "linked"));
  ok(shown(doc(["linked", "discovered"]), "document", "discovered"));
  ok(!shown(doc(["linked"]), "linked"));

  const custom = (type: string) =>
    new Custom(new EntryMetadata(), "2022-01-01", "", type, []);
  ok(shown(custom("other"), "custom"));
  ok(!shown(custom("budget"), "custom"));
  ok(shown(custom("budget"), "custom", "budget"));
});

test("journal: render custom entry values", (t) => {
  const initial_show = get(journal_show);
  journal_show.set(["custom"]);
  const entry = new Custom(new EntryMetadata(), "2022-01-01", "", "type", [
    { t: "Account", value: "Assets:Cash" },
    { t: "Amount", number: "1", currency: "USD" },
    false,
    { t: "date", value: "2022-01-02" },
    { t: "Decimal", value: "5.5" },
    "string",
  ]);
  const component = mount(JournalTable, {
    target: document.body,
    props: {
      rows: [{ entry, change: null, balance: null }],
      fetched_order: "asc",
    },
  });
  flushSync();
  t.after(async () => {
    journal_show.set(initial_show);
    await unmount(component);
  });

  const [li] = entry_lis();
  ok(li);
  equal(
    li.querySelector(".description")?.textContent.replace(/\s+/g, " ").trim(),
    'type Assets:Cash 1.00 USD False 2022-01-02 5.5 "string"',
  );
  equal(
    li.querySelector(".description a")?.getAttribute("href"),
    "/long-example/account/Assets:Cash/",
  );
});

test("journal: sort by change", () => {
  const meta = new EntryMetadata();
  const balance = (hash: string, diff: Amount | null) => ({
    entry: new Balance(
      meta,
      "2022-01-01",
      hash,
      "Assets:Cash",
      new Amount("10", "USD"),
      diff,
    ),
    change: null,
    balance: null,
  });
  const note = (hash: string, change: Record<string, number> | null) => ({
    entry: new Note(meta, "2022-01-01", hash, "Assets:Cash", "", null, null),
    change,
    balance: null,
  });
  const rows = [
    note("plus_two", { USD: 2, EUR: -5 }),
    balance("failed", new Amount("-3", "USD")),
    note("none", null),
    balance("passed", null),
    note("plus_one", { USD: 1 }),
  ];
  const order = (sort: "asc" | "desc") =>
    sort_journal(rows, ["change", sort]).map((row) => row.entry.entry_hash);
  deepEqual(order("asc"), ["failed", "none", "passed", "plus_one", "plus_two"]);
  deepEqual(order("desc"), [
    "plus_two",
    "plus_one",
    "none",
    "passed",
    "failed",
  ]);
  // Rows are kept in their fetched order for the date column.
  equal(sort_journal(rows, ["date", "desc"]), rows);
});

test("journal: rows of further pages are appended", async (t) => {
  const initial_show = get(journal_show);
  journal_show.set(["note"]);
  const note = (comment: string) => ({
    entry: new Note(
      new EntryMetadata(),
      "2022-01-01",
      comment,
      "Assets:Cash",
      comment,
      null,
      null,
    ),
    change: null,
    balance: null,
  });
  const { promise: page, resolve: resolve_page } =
    Promise.withResolvers<JournalRow[]>();
  const component = mount(JournalTable, {
    target: document.body,
    props: {
      rows: [note("one")],
      more_rows: page,
      fetched_order: "asc",
    },
  });
  flushSync();
  t.after(async () => {
    journal_show.set(initial_show);
    await unmount(component);
  });

  deepEqual(descriptions(), ["one"]);
  resolve_page([note("two"), note("three")]);
  await page;
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
  deepEqual(descriptions(), ["one", "two", "three"]);
});
