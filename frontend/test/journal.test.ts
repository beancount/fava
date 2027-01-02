import { deepEqual, equal, ok } from "node:assert/strict";
import { type TestContext, test } from "node:test";

import { type ComponentProps, flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";

import { account_journal_page_validator } from "../src/api/validators.ts";
import {
  Custom,
  Document,
  type Entry,
  EntryMetadata,
  Note,
  Posting,
  Transaction,
} from "../src/entries/index.ts";
import { FiscalYearEnd } from "../src/lib/interval.ts";
import type { Inventory, JournalRow } from "../src/reports/journal/entry.ts";
import { is_shown } from "../src/reports/journal/entry.ts";
import { filter_url } from "../src/reports/journal/filter.ts";
import {
  group_journal,
  type JournalGroup,
  JournalHeading,
} from "../src/reports/journal/group.ts";
import JournalTable from "../src/reports/journal/JournalTable.svelte";
import { current_url } from "../src/reports/report-url.ts";
import { journal_show, journal_sort } from "../src/stores/journal.ts";
import { user_events } from "./dom.ts";
import { initialise_ledger_data, load_json_snapshot } from "./helpers.ts";
import JournalSelectWrapper from "./journal_select_wrapper.svelte";

test.before(initialise_ledger_data);

/** A note (with the hash as comment). */
const note = (hash: string, account = "Assets:Cash", date = "2022-01-01") =>
  new Note(new EntryMetadata(), date, hash, account, hash, null, null);

/** Mount the journal with the given entry types shown (all reset after the test). */
function mount_journal(
  t: TestContext,
  show: string[],
  props: ComponentProps<typeof JournalTable>,
) {
  const initial_show = get(journal_show);
  const initial_sort = get(journal_sort);
  journal_show.set(show);
  const component = mount(JournalTable, { target: document.body, props });
  flushSync();
  t.after(async () => {
    journal_show.set(initial_show);
    journal_sort.set(initial_sort);
    await unmount(component);
  });
}

async function load_rows() {
  const data = await load_json_snapshot(
    "test_json_api-test_api-account_journal_page_off_by_one.json",
  );
  return account_journal_page_validator(data).unwrap().journal;
}

const entry_lis = () => [
  ...document.querySelectorAll("ol.journal:not(:has(.head)) > li"),
];

/** Drag a file onto the element and return the resulting drop target attributes. */
function drop_attrs(el: HTMLElement | null) {
  ok(el);
  user_events.dragenter(el);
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
  mount_journal(t, ["transaction", "cleared", "open"], {
    rows: await load_rows(),
    fetched_order: "desc",
    account: "Assets",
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
    ["1.00 COM", "100.00 USD, 2022-01-01", ""],
  );
  deepEqual(
    [...(posting?.querySelectorAll(".num") ?? [])].map((s) =>
      s.getAttribute("title"),
    ),
    ["1 COM", "100 USD, 2022-01-01", null],
  );

  // Reversing the (fetched) date order is done with CSS.
  const journal = document.querySelector("ol.journal:not(:has(.head))");
  ok(journal);
  ok(!journal.classList.contains("reversed"));
  journal_sort.set(["date", "asc"]);
  flushSync();
  ok(journal.classList.contains("reversed"));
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
    note("note_hash", "Assets:Note"),
  ].map((entry) => ({ entry }));
  mount_journal(
    t,
    [
      "transaction",
      "pending",
      "custom",
      "budget",
      "note",
      "metadata",
      "postings",
    ],
    { rows, fetched_order: "asc" },
  );

  const [tx, budget, note_li] = entry_lis();
  ok(tx && budget && note_li);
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
  deepEqual(drop_attrs(note_li.querySelector(".description")), [
    true,
    "Assets:Note",
    "2022-01-01",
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
  mount_journal(t, ["transaction", "cleared", "postings", "open"], {
    rows,
    fetched_order: "desc",
    account: "Assets:Page",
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
  const entry = new Custom(new EntryMetadata(), "2022-01-01", "", "type", [
    { t: "Account", value: "Assets:Cash" },
    { t: "Amount", number: "1", currency: "USD" },
    false,
    { t: "date", value: "2022-01-02" },
    { t: "Decimal", value: "5.5" },
    "string",
  ]);
  mount_journal(t, ["custom"], { rows: [{ entry }], fetched_order: "asc" });

  const [li] = entry_lis();
  ok(li);
  deepEqual(
    [...li.querySelectorAll(".custom-value")].map((el) =>
      el.textContent.trim(),
    ),
    ["Assets:Cash", "1 USD", "FALSE", "2022-01-02", "5.5", "string"],
  );
  equal(
    li.querySelector(".description a")?.getAttribute("href"),
    "/long-example/account/Assets:Cash/",
  );
});

test("journal: rows of further pages are appended", async (t) => {
  const { promise: page, resolve: resolve_page } =
    Promise.withResolvers<JournalRow[]>();
  mount_journal(t, ["note"], {
    rows: [{ entry: note("one") }],
    more_rows: page,
    fetched_order: "asc",
  });

  deepEqual(descriptions(), ["one"]);
  resolve_page([{ entry: note("two") }, { entry: note("three") }]);
  await page;
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
  deepEqual(descriptions(), ["one", "two", "three"]);
});

test("journal: group rows by interval", () => {
  const rows = ["2022-01-30", "2022-01-31", "2022-02-01"].map((date) => ({
    entry: note(date, "Assets:Cash", date),
  }));
  const [a, b, c] = rows;
  const fye = FiscalYearEnd.default;
  const group = (label: string, rows: unknown[]) => ({
    heading: { entry: new JournalHeading(label) },
    rows,
  });
  deepEqual(group_journal(rows, "month", fye, "asc"), [
    group("2022-01", [a, b]),
    group("2022-02", [c]),
  ]);
  deepEqual(group_journal(rows, "year", fye, "asc"), [
    group("2022", [a, b, c]),
  ]);
  deepEqual(
    group_journal(rows, "fiscal_year", new FiscalYearEnd(1, 31), "asc"),
    [group("FY2022", [a, b]), group("FY2023", [c])],
  );
  deepEqual(group_journal([], "day", fye, "asc"), []);
});

test("journal: sum changes and take latest balance per group", () => {
  const row = (date: string, change: Inventory, balance: Inventory) => ({
    entry: note(date, "Assets:Cash", date),
    change,
    balance,
  });
  const rows = [
    row("2022-01-30", { EUR: 1, USD: 2 }, { EUR: 1, USD: 2 }),
    row("2022-01-31", {}, { EUR: 1, USD: 2 }),
    row("2022-01-31", { EUR: 3 }, { EUR: 4, USD: 2 }),
    row("2022-02-01", { EUR: -4 }, { EUR: 0, USD: 2 }),
  ];
  const fye = FiscalYearEnd.default;
  const totals = (groups: JournalGroup[]) =>
    groups.map(({ heading: { entry, change, balance } }) => [
      entry.label,
      change,
      balance,
    ]);
  deepEqual(totals(group_journal(rows, "month", fye, "asc")), [
    ["2022-01", { EUR: 4, USD: 2 }, { EUR: 4, USD: 2 }],
    ["2022-02", { EUR: -4 }, { EUR: 0, USD: 2 }],
  ]);
  deepEqual(totals(group_journal(rows.toReversed(), "month", fye, "desc")), [
    ["2022-02", { EUR: -4 }, { EUR: 0, USD: 2 }],
    ["2022-01", { EUR: 4, USD: 2 }, { EUR: 4, USD: 2 }],
  ]);
});

test("journal: select transactions and show the sum", (t) => {
  const tx = (hash: string, change: Inventory) => ({
    entry: new Transaction(
      new EntryMetadata(),
      "2022-01-01",
      hash,
      "*",
      "",
      `Narration ${hash}`,
      [],
      [],
      [new Posting(new EntryMetadata(), "Assets:Cash", "1 USD")],
    ),
    change,
    balance: change,
  });
  const rows = [
    tx("tx_1", { USD: 1 }),
    tx("tx_2", { USD: 2 }),
    tx("tx_3", { EUR: 3, USD: 2 }),
  ];

  mount_journal(t, ["transaction", "cleared"], {
    rows,
    fetched_order: "asc",
    account: "Assets:Cash",
  });

  const lis = entry_lis();
  const checkboxes = lis.map((li) =>
    li.querySelector<HTMLInputElement>(".entry-select input"),
  );
  equal(checkboxes.length, 3);
  ok(checkboxes.every((box) => box instanceof HTMLInputElement));

  // Initially, nothing is selected and no summary is shown.
  equal(document.querySelector(".journal-selection"), null);

  const [box1, , box3] = checkboxes;
  ok(box1 && box3);
  user_events.click(box1);
  user_events.click(box3);

  const [first, second, third] = entry_lis();
  ok(first && second && third);
  equal(first.classList.contains("selected"), true);
  equal(second.classList.contains("selected"), false);
  equal(third.classList.contains("selected"), true);

  const summary = document.querySelector(".journal-selection");
  ok(summary);
  equal(
    summary.querySelector(".journal-selection-count")?.textContent.trim(),
    "2 entries selected",
  );
  deepEqual(
    [...summary.querySelectorAll(".num > span")].map((s) =>
      s.textContent.trim(),
    ),
    ["3.00 USD", "3.00 EUR"],
  );

  // Unselecting one of them updates the sum and shows the singular text.
  user_events.click(box1);
  equal(
    document.querySelector(".journal-selection-count")?.textContent.trim(),
    "1 entry selected",
  );
  deepEqual(
    [...document.querySelectorAll(".journal-selection .num > span")].map((s) =>
      s.textContent.trim(),
    ),
    ["3.00 EUR", "2.00 USD"],
  );

  // Clearing the selection hides the summary again.
  const clear = document.querySelector(".journal-selection button");
  ok(clear instanceof HTMLElement);
  user_events.click(clear);
  equal(document.querySelector(".journal-selection"), null);
});

test("journal: non-transaction entries keep the selection spacer in account journals", (t) => {
  const rows: JournalRow[] = [
    {
      entry: new Transaction(
        new EntryMetadata(),
        "2022-01-01",
        "tx_1",
        "*",
        "",
        "Narration",
        [],
        [],
        [new Posting(new EntryMetadata(), "Assets:Cash", "1 USD")],
      ),
      change: { USD: 1 },
      balance: { USD: 1 },
    },
    {
      entry: note("note_1", "Assets:Cash", "2022-01-02"),
      change: {},
      balance: { USD: 1 },
    },
  ];

  mount_journal(t, ["transaction", "cleared", "note"], {
    rows,
    fetched_order: "asc",
    account: "Assets:Cash",
  });

  ok(document.querySelector(".head .entry-select"));
  const [tx_li, note_li] = entry_lis();
  ok(tx_li && note_li);
  ok(tx_li.querySelector(".entry-select input"));
  ok(note_li.querySelector(".entry-select"));
  equal(note_li.querySelector(".entry-select input"), null);
});

test("journal: entries in non-account journals are not selectable", (t) => {
  const rows = [
    {
      entry: new Transaction(
        new EntryMetadata(),
        "2022-01-01",
        "tx_1",
        "*",
        "",
        "Narration",
        [],
        [],
        [new Posting(new EntryMetadata(), "Assets:Cash", "1 USD")],
      ),
    },
  ];

  mount_journal(t, ["transaction", "cleared"], {
    rows,
    fetched_order: "asc",
  });

  // No selection column is rendered at all (header and rows stay aligned).
  equal(document.querySelector(".entry-select"), null);
  equal(document.querySelector(".head .entry-select"), null);
});

test("journal: selection is reset when the account changes", (t) => {
  const rows = [
    {
      entry: new Transaction(
        new EntryMetadata(),
        "2022-01-01",
        "tx_1",
        "*",
        "",
        "Narration",
        [],
        [],
        [new Posting(new EntryMetadata(), "Assets:Cash", "1 USD")],
      ),
      change: { USD: 1 },
      balance: { USD: 1 },
    },
  ];

  const initial_show = get(journal_show);
  journal_show.set(["transaction", "cleared"]);
  const component: { set_account: (value: string) => void } = mount(
    JournalSelectWrapper,
    {
      target: document.body,
      props: { rows },
    },
  );
  flushSync();
  t.after(async () => {
    journal_show.set(initial_show);
    await unmount(component);
  });

  const box = document.querySelector<HTMLInputElement>(".entry-select input");
  ok(box);
  user_events.click(box);
  ok(document.querySelector(".journal-selection"));

  component.set_account("Assets:Savings");
  flushSync();
  equal(document.querySelector(".journal-selection"), null);
});
