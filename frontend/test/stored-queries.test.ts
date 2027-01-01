import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";

import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";

import StoredQueries from "../src/reports/query/StoredQueries.svelte";
import AsideContents from "../src/sidebar/AsideContents.svelte";
import { ledger_data } from "../src/stores/index.ts";
import { user_events } from "./dom.ts";
import { initialise_ledger_data } from "./helpers.ts";

test.before(initialise_ledger_data);

/** Set the stored queries for the test. */
function set_queries(
  t: test.TestContext,
  user_queries: { name: string; query_string: string }[],
) {
  const original = get(ledger_data);
  ledger_data.set({ ...original, user_queries });
  t.after(() => {
    ledger_data.set(original);
  });
}

const queries = Array.from({ length: 8 }, (_, i) => ({
  name: `query ${i.toString()}`,
  query_string: `SELECT ${i.toString()}`,
}));

/** Mount the `StoredQueries` component and collect the selected queries. */
function mount_stored_queries(t: test.TestContext) {
  const selected: string[] = [];
  const component = mount(StoredQueries, {
    target: document.body,
    props: { onselect: (query: string) => selected.push(query) },
  });
  flushSync();
  t.after(async () => {
    await unmount(component);
  });
  return { input: document.body.querySelector("input"), selected };
}

test("StoredQueries: select a query by name", (t) => {
  // The first of multiple queries with the same name is used, like for `run`.
  set_queries(t, [...queries, { name: "query 6", query_string: "duplicate" }]);
  const { input, selected } = mount_stored_queries(t);
  ok(input);

  user_events.focus(input);
  equal(document.body.querySelectorAll("li").length, 8);
  user_events.type(input, "6");
  user_events.keydown(input, "Enter");
  deepEqual(selected, []);
  user_events.keydown(input, "ArrowDown");
  user_events.keydown(input, "Enter");
  deepEqual(selected, ["SELECT 6"]);
  equal(input.value, "");

  user_events.type(input, "query 7");
  user_events.keydown(input, "Enter");
  deepEqual(selected, ["SELECT 6", "SELECT 7"]);
});

test("StoredQueries: is not shown without stored queries", (t) => {
  set_queries(t, []);
  const { input } = mount_stored_queries(t);
  equal(input, null);
});

test("sidebar: limit the number of stored queries", (t) => {
  set_queries(t, queries);
  const component = mount(AsideContents, { target: document.body });
  t.after(async () => {
    await unmount(component);
  });
  flushSync();
  equal(document.body.querySelectorAll(".submenu li").length, 5);
});
