import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";

import { flushSync, getAllContexts, mount, unmount } from "svelte";
import { get } from "svelte/store";

import { ParsedBarChart } from "../src/charts/bar.ts";
import { set_chart_tooltip } from "../src/charts/context.ts";
import HierarchyContainer from "../src/charts/HierarchyContainer.svelte";
import {
  colors10,
  colors15,
  filter_ticks,
  include_zero,
  pad_extent,
} from "../src/charts/helpers.ts";
import {
  type AccountHierarchyInputDatum,
  HierarchyChart,
  ParsedHierarchyChart,
} from "../src/charts/hierarchy.ts";
import { charts_validator } from "../src/charts/index.ts";
import { LineChart, ParsedLineChart } from "../src/charts/line.ts";
import { get_query_chart } from "../src/charts/query-charts.ts";
import { ScatterPlot } from "../src/charts/scatterplot.ts";
import { Tooltip } from "../src/charts/tooltip.ts";
import { day } from "../src/format.ts";
import { FiscalYearEnd } from "../src/lib/interval.ts";
import { query_table_validator } from "../src/reports/query/query_table.ts";
import { toggle_account, toggled_accounts } from "../src/stores/accounts.ts";
import { hierarchy_chart_mode } from "../src/stores/chart.ts";
import { user_events } from "./dom.ts";
import { initialise_ledger_data, load_json_snapshot } from "./helpers.ts";

test("chart helpers (filter ticks)", () => {
  deepEqual(filter_ticks(["1", "2", "3"], 2), ["1", "3"]);
  deepEqual(filter_ticks(["1", "2", "3"], 4), ["1", "2", "3"]);
});

test("chart helpers (color scales)", () => {
  equal(colors10[0], "rgb(126, 174, 253)");
  equal(colors15[0], "rgb(173, 200, 254)");
});

test("chart helpers (include zero in extent)", () => {
  deepEqual(include_zero([2, 5]), [0, 5]);
  deepEqual(include_zero([-12, -5]), [-12, 0]);
  deepEqual(include_zero([-5, 5]), [-5, 5]);
  deepEqual(include_zero([undefined, undefined]), [0, 1]);
});

test("chart helpers (pad extent)", () => {
  deepEqual(pad_extent([0, 1]), [-0.03, 1.03]);
  deepEqual(pad_extent([undefined, undefined]), [0, 1]);
});

const fiscal_year_end = FiscalYearEnd.default;

test("handle data for hierarchical chart", async () => {
  const ctx = { currencies: ["USD"], fiscal_year_end };
  ok(ParsedHierarchyChart.validator({ label: "name", data: "" }).is_err);
  const data = await load_json_snapshot(
    "test_internal_api-test_chart_api.json",
  );
  const validated = charts_validator(data).unwrap();

  const [hierarchy, balances, net_worth] = validated;
  ok(hierarchy instanceof ParsedHierarchyChart);
  ok(balances instanceof ParsedLineChart);
  ok(net_worth instanceof ParsedLineChart);
  const hierarchy_with_context = hierarchy.with_context(ctx);
  deepEqual(hierarchy_with_context.currencies, ["USD"]);
  ok(hierarchy_with_context.hierarchies(new Set()).get("USD"));
});

test("hierarchical chart collapses toggled accounts", () => {
  const node = (
    account: string,
    balance: Record<string, number>,
    children: AccountHierarchyInputDatum[] = [],
  ): AccountHierarchyInputDatum => ({
    account,
    balance,
    children,
  });
  const data = node("Expenses", {}, [
    node("Expenses:Food", { EUR: 1 }),
    node("Expenses:Sport", { EUR: 2 }, [
      node("Expenses:Sport:Cycling", { EUR: 3 }, [
        node("Expenses:Sport:Cycling:Gravel", { EUR: 4 }),
      ]),
    ]),
  ]);
  const ctx = { currencies: ["EUR"], fiscal_year_end };
  const chart = new ParsedHierarchyChart(null, data).with_context(ctx);
  const leaves = (toggled: string[]) =>
    chart
      .hierarchies(new Set(toggled))
      .get("EUR")
      ?.leaves()
      .filter((d) => d.value !== 0)
      .map((d) => [d.data.account, d.value]);

  deepEqual(leaves([]), [
    ["Expenses:Sport:Cycling:Gravel", 4],
    ["Expenses:Sport:Cycling", 3],
    ["Expenses:Sport", 2],
    ["Expenses:Food", 1],
  ]);
  deepEqual(leaves(["Expenses:Sport", "Expenses:Sport:Cycling"]), [
    ["Expenses:Sport", 9],
    ["Expenses:Food", 1],
  ]);
  deepEqual(leaves(["Expenses"]), [["Expenses", 10]]);

  // Currencies whose balances cancel out are kept, also when collapsed.
  const cancelling = new ParsedHierarchyChart(
    null,
    node("Assets", {}, [
      node("Assets:Cash", {}, [
        node("Assets:Cash:Wallet", { USD: 5 }),
        node("Assets:Cash:Debt", { USD: -5 }),
      ]),
    ]),
  ).with_context({ currencies: ["EUR", "USD"], fiscal_year_end });
  deepEqual(cancelling.currencies, ["USD"]);
  equal(cancelling.hierarchies(new Set()).get("USD")?.value, 5);
  equal(cancelling.hierarchies(new Set(["Assets:Cash"])).get("USD")?.value, 0);
});

test("hierarchical charts warn when opposite-sign balances are omitted", async (t) => {
  await initialise_ledger_data();
  const target = document.createElement("div");
  document.body.append(target);
  const context_provider = mount(
    () => {
      set_chart_tooltip(new Tooltip());
      return { context: getAllContexts() };
    },
    { target },
  );
  const mode = get(hierarchy_chart_mode);
  const svg_proto = window.SVGElement.prototype;
  Object.defineProperty(svg_proto, "getComputedTextLength", {
    configurable: true,
    value: () => 20,
  });
  const account = "Equity:SignTest";
  const chart = new HierarchyChart(
    null,
    {
      account: "Equity",
      balance: {},
      children: [
        {
          account,
          balance: {},
          children: [
            {
              account: `${account}:Previous`,
              balance: { USD: -100, EUR: -30, CAD: 10, GBP: 100 },
              children: [],
            },
            {
              account: `${account}:Current`,
              balance: { USD: 20, EUR: -10, CAD: -10, GBP: -20 },
              children: [],
            },
            {
              account: `${account}:Zero`,
              balance: { USD: 0, EUR: 0 },
              children: [],
            },
          ],
        },
      ],
    },
    ["USD", "EUR", "CAD", "GBP"],
  );
  const toggled = get(toggled_accounts).has(account);
  const toggle = () => {
    toggle_account(account, new MouseEvent("click"));
  };
  if (toggled) {
    toggle();
  }
  hierarchy_chart_mode.set("sunburst");
  const component = mount(HierarchyContainer, {
    target,
    context: context_provider.context,
    props: { chart, width: 600 },
  });
  t.after(async () => {
    await unmount(component);
    await unmount(context_provider);
    if (toggled !== get(toggled_accounts).has(account)) {
      toggle();
    }
    hierarchy_chart_mode.set(mode);
    Reflect.deleteProperty(svg_proto, "getComputedTextLength");
    target.remove();
  });
  flushSync();
  const warning = () =>
    target.querySelector('[role="status"]')?.textContent.trim() ?? "";
  ok(target.querySelector("svg"));
  ok(
    warning().includes("USD, CAD, GBP"),
    `Expected USD, CAD and GBP warning, got ${warning()}`,
  );
  ok(!warning().includes("EUR"));
  const data = chart.hierarchies(new Set());
  equal(data.get("USD")?.value, -100);
  equal(data.get("EUR")?.value, -40);
  equal(data.get("CAD")?.value, 10);
  equal(data.get("GBP")?.value, 100);
  hierarchy_chart_mode.set("icicle");
  flushSync();
  ok(warning().includes("USD, CAD, GBP"));
  hierarchy_chart_mode.set("treemap");
  flushSync();
  ok(warning().includes("(USD)"));
  chart.treemap_currency?.set("EUR");
  flushSync();
  equal(warning(), "");
  chart.treemap_currency?.set("CAD");
  flushSync();
  ok(warning().includes("(CAD)"));
  hierarchy_chart_mode.set("icicle");
  flushSync();
  toggle();
  flushSync();
  equal(warning(), "");
  toggle();
  flushSync();
  ok(warning().includes("USD, CAD, GBP"));
});

test("handle data for balances chart", () => {
  ok(ParsedLineChart.validator({ label: "name", data: "" }).is_err);
  const data: unknown = [
    { date: "2000-01-01", balance: { EUR: "10", USD: "10" } },
    { date: "2000-02-01", balance: { EUR: "10" } },
    { date: "2000-03-01", balance: { EUR: "10" } },
  ];
  const parsed = ParsedLineChart.validator({ label: "name", data })
    .unwrap()
    .with_context();
  ok(parsed instanceof LineChart);
  deepEqual(parsed.filter(new Set()), [
    {
      name: "EUR",
      values: [
        { date: new Date("2000-01-01"), name: "EUR", value: 10 },
        { date: new Date("2000-02-01"), name: "EUR", value: 10 },
        { date: new Date("2000-03-01"), name: "EUR", value: 10 },
      ],
    },
    {
      name: "USD",
      values: [
        { date: new Date("2000-01-01"), name: "USD", value: 10 },
        { date: new Date("2000-02-01"), name: "USD", value: 0 },
      ],
    },
  ]);
});

test("handle data for scatterplot chart", () => {
  ok(ScatterPlot.validator("asdfasdf").is_err);
  ok(ScatterPlot.validator({ label: "name", data: "" }).is_err);
  const data: unknown = [
    { type: "test", date: "2000-01-01", description: "desc" },
  ];
  const parsed = ScatterPlot.validator({ label: "name", data })
    .unwrap()
    .with_context();
  ok(parsed instanceof ScatterPlot);
  deepEqual(
    parsed,
    new ScatterPlot("name", [
      { date: new Date("2000-01-01"), description: "desc", type: "test" },
    ]),
  );
});

test("handle data for bar chart with stacked data", () => {
  ok(ParsedBarChart.validator({ label: "name", data: [] }).is_err);
  const data: unknown = [
    {
      date: "2000-01-01",
      balance: { EUR: "10", USD: "10" },
      budgets: { USD: "20" },
      account_balances: {
        "Expenses:Dining": { USD: "8" },
        "Expenses:Transportation": { EUR: "6" },
        "Expenses:Taxes": { USD: "2", EUR: "4" },
      },
    },
    {
      date: "2000-02-01",
      balance: { EUR: "100" },
      budgets: { EUR: "50" },
      account_balances: {
        "Expenses:Shoes": { EUR: "60" },
        "Expenses:Taxes": { EUR: "40" },
      },
    },
  ];
  const ctx = { currencies: ["EUR", "USD"], fiscal_year_end };
  const bar_chart = ParsedBarChart.validator({
    label: "name",
    interval: "month",
    data,
  })
    .unwrap()
    .with_context(ctx);
  equal(true, bar_chart.has_stacked_data);
  deepEqual(bar_chart.accounts, [
    "Expenses:Dining",
    "Expenses:Shoes",
    "Expenses:Taxes",
    "Expenses:Transportation",
  ]);
  const result = bar_chart.filter(new Set(), new Set());
  const simplified_stacks = result.stacks.map(([currency, series_arr]) => [
    currency,
    series_arr.map((series) => ({
      key: series.key,
      index: series.index,
      points: series.map((p) => [p[0], p[1]]),
    })),
  ]);
  deepEqual(simplified_stacks, [
    [
      "EUR",
      [
        { key: "Expenses:Shoes", index: 1, points: [[0, 60]] },
        {
          key: "Expenses:Taxes",
          index: 2,
          points: [
            [0, 4],
            [60, 100],
          ],
        },
        { key: "Expenses:Transportation", index: 3, points: [[4, 10]] },
      ],
    ],
    [
      "USD",
      [
        { key: "Expenses:Dining", index: 0, points: [[0, 8]] },
        { key: "Expenses:Taxes", index: 2, points: [[8, 10]] },
      ],
    ],
  ]);
  deepEqual(result.bar_groups, [
    {
      date: new Date("2000-01-01"),
      label: "2000-01",
      values: [
        {
          currency: "EUR",
          value: 10,
          budget: 0,
        },
        {
          currency: "USD",
          value: 10,
          budget: 20,
        },
      ],
      account_balances: {
        "Expenses:Dining": { USD: 8 },
        "Expenses:Transportation": { EUR: 6 },
        "Expenses:Taxes": { USD: 2, EUR: 4 },
      },
    },
    {
      date: new Date("2000-02-01"),
      label: "2000-02",
      values: [
        {
          currency: "EUR",
          value: 100,
          budget: 50,
        },
        {
          currency: "USD",
          value: 0,
          budget: 0,
        },
      ],
      account_balances: {
        "Expenses:Shoes": { EUR: 60 },
        "Expenses:Taxes": { EUR: 40 },
      },
    },
  ]);
});

test("bar chart merges stacks of collapsed accounts", () => {
  const data: unknown = [
    {
      date: "2000-01-01",
      balance: { EUR: "10" },
      budgets: {},
      account_balances: {
        "Expenses:Food": { EUR: "1" },
        "Expenses:Sport": { EUR: "2" },
        "Expenses:Sport:Cycling": { EUR: "3" },
        "Expenses:Sport:Cycling:Gravel": { EUR: "4" },
      },
    },
  ];
  const ctx = { currencies: ["EUR"], fiscal_year_end };
  const bar_chart = ParsedBarChart.validator({
    label: "name",
    interval: "month",
    data,
  })
    .unwrap()
    .with_context(ctx);
  const result = bar_chart.filter(
    new Set(),
    new Set(["Expenses:Sport", "Expenses:Sport:Cycling"]),
  );
  deepEqual(result.bar_groups[0]?.account_balances, {
    "Expenses:Food": { EUR: 1 },
    "Expenses:Sport": { EUR: 9 },
  });
  deepEqual(
    result.stacks.map(([currency, series_arr]) => [
      currency,
      series_arr.map((series) => [series.key, series[0]?.[1]]),
    ]),
    [
      [
        "EUR",
        [
          ["Expenses:Food", 1],
          ["Expenses:Sport", 10],
        ],
      ],
    ],
  );
});

test("handle data for bar chart without stacked data", () => {
  const data: unknown = [
    {
      date: "2000-01-01",
      balance: { EUR: "10", USD: "10" },
      budgets: { USD: "20" },
      account_balances: {},
    },
    {
      date: "2000-02-01",
      balance: { EUR: "100" },
      budgets: { EUR: "50" },
      account_balances: {},
    },
  ];
  // even without the operating currencies, the two most popular ones will be selected
  const ctx = { currencies: [], fiscal_year_end };
  const bar_chart = ParsedBarChart.validator({
    label: "name",
    interval: "month",
    data,
  })
    .unwrap()
    .with_context(ctx);
  equal(false, bar_chart.has_stacked_data);
  deepEqual(bar_chart.filter(new Set(), new Set()).stacks, [
    ["EUR", []],
    ["USD", []],
  ]);
  const without_usd = bar_chart.filter(new Set(["USD"]), new Set());
  deepEqual(without_usd.stacks, [["EUR", []]]);
  deepEqual(without_usd.bar_groups, [
    {
      date: new Date("2000-01-01"),
      label: "2000-01",
      values: [{ currency: "EUR", value: 10, budget: 0 }],
      account_balances: {},
    },
    {
      date: new Date("2000-02-01"),
      label: "2000-02",
      values: [{ currency: "EUR", value: 100, budget: 50 }],
      account_balances: {},
    },
  ]);
});

test("only use currencies in records for bar chart", () => {
  const data: unknown = [
    {
      date: "2000-01-01",
      balance: { AUD: "10", USD: "10" },
      budgets: { USD: "20" },
      account_balances: {},
    },
    {
      date: "2000-02-01",
      balance: { AUD: "100" },
      budgets: { AUD: "50" },
      account_balances: {},
    },
  ];
  const ctx = { currencies: ["EUR", "USD"], fiscal_year_end };
  const bar_chart = ParsedBarChart.validator({
    label: "name",
    interval: "month",
    data,
  })
    .unwrap()
    .with_context(ctx);
  equal(false, bar_chart.has_stacked_data);
  deepEqual(bar_chart.filter(new Set(), new Set()).stacks, [
    ["USD", []],
    ["AUD", []],
  ]);
  deepEqual(bar_chart.filter(new Set(), new Set()).bar_groups, [
    {
      date: new Date("2000-01-01"),
      label: "2000-01",
      values: [
        { currency: "USD", value: 10, budget: 20 },
        { currency: "AUD", value: 10, budget: 0 },
      ],
      account_balances: {},
    },
    {
      date: new Date("2000-02-01"),
      label: "2000-02",
      values: [
        { currency: "USD", value: 0, budget: 0 },
        { currency: "AUD", value: 100, budget: 50 },
      ],
      account_balances: {},
    },
  ]);
});

test("query charts", () => {
  const get_chart = (dtype: string, rows: [unknown, unknown][]) =>
    get_query_chart(
      query_table_validator({
        types: [
          { dtype, name: "first" },
          { dtype: "Inventory", name: "second" },
        ],
        rows,
      }).unwrap(),
      { currencies: ["EUR"], fiscal_year_end: FiscalYearEnd.default },
    );
  const get_points = (dtype: string, rows: [unknown, unknown][]) => {
    const chart = get_chart(dtype, rows);
    ok(chart instanceof LineChart);
    return chart
      .filter(new Set())
      .flatMap((s) => s.values)
      .map((d) => [day(d.date), d.value]);
  };
  const [a, b] = [{ EUR: "1" }, { EUR: "2" }];

  const dates = [
    ["2020-02-03", 1],
    ["2021-02-03", 2],
  ];
  deepEqual(
    get_points("date", [
      ["2021-02-03", b],
      ["2020-02-03", a],
    ]),
    dates,
  );
  deepEqual(
    get_points("int", [
      [2021, b],
      [2020, a],
    ]),
    [
      ["2020-01-01", 1],
      ["2021-01-01", 2],
    ],
  );
  deepEqual(
    get_points("str", [
      ["2020-Q4", b],
      ["2020-Q1", a],
    ]),
    [
      ["2020-01-01", 1],
      ["2020-10-01", 2],
    ],
  );

  deepEqual(
    get_points("date", [
      [null, b],
      ["2020-02-03", a],
    ]),
    [["2020-02-03", 1]],
  );
  equal(get_chart("date", [[null, a]]), null);

  const mixed = get_chart("str", [
    ["2020-Q1", a],
    ["Payee", b],
  ]);
  ok(mixed instanceof HierarchyChart);
  equal(get_chart("str", []), null);
  equal(get_chart("int", [[12, a]]), null);
  equal(get_chart("int", []), null);
});

test("chart tooltip (link in tooltip on tap)", () => {
  const tooltip = new Tooltip();
  const container = document.createElement("div");
  document.body.append(container);
  const remove = tooltip.init(container);
  const node = document.createElementNS("http://www.w3.org/2000/svg", "g");
  node.innerHTML = '<a href="/account/"></a>';
  document.body.append(node);
  const detach = tooltip.following(() => ["details"])(node);

  const div = container.querySelector("div");
  const link = () => container.querySelector("a");
  const press = (pointerType: string) => {
    user_events.pointerdown(node, { pointerType });
    return user_events.click(node);
  };

  ok(press("mouse"));
  equal(link(), null);

  user_events.pointermove(node, { pointerType: "touch" });
  equal(div?.style.visibility, "hidden");

  for (let i = 0; i < 2; i += 1) {
    ok(!press("touch"));
    equal(link()?.getAttribute("href"), "/account/");
    equal(link()?.textContent, "details");
    equal(div.style.visibility, "visible");
  }

  const tooltip_link = link();
  ok(tooltip_link);
  user_events.pointerdown(tooltip_link, { pointerType: "touch" });
  equal(div.style.visibility, "visible");
  for (const pointerType of ["mouse", "touch"]) {
    press("touch");
    equal(div.style.visibility, "visible");
    user_events.pointerdown(document.body, { pointerType });
    equal(div.style.visibility, "hidden");
  }

  // Removing the element hides the tooltip.
  press("touch");
  equal(div.style.visibility, "visible");
  detach?.();
  equal(div.style.visibility, "hidden");
  ok(press("touch"));

  remove?.();
  node.remove();
  container.remove();
});
