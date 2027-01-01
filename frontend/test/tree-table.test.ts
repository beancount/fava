import { equal, ok } from "node:assert/strict";
import { test } from "node:test";

import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";

import type { LedgerData } from "../src/api/validators.ts";
import type { AccountTreeNode } from "../src/charts/hierarchy.ts";
import {
  show_zero_balance_accounts,
  toggle_zero_balance_accounts,
} from "../src/stores/accounts.ts";
import { ledger_data } from "../src/stores/index.ts";
import { get_not_shown } from "../src/tree-table/helpers.ts";
import ZeroBalanceToggle from "../src/tree-table/ZeroBalanceToggle.svelte";
import { user_events } from "./dom.ts";
import { initialise_ledger_data } from "./helpers.ts";

const STORAGE_KEY = "fava-show-zero-balance-accounts";

let original_ledger_data: LedgerData;

test.before(async () => {
  await initialise_ledger_data();
  original_ledger_data = get(ledger_data);
});
test.afterEach(() => {
  ledger_data.set(original_ledger_data);
  // Unset the override of the option if there is one.
  if (![null, "null"].includes(localStorage.getItem(STORAGE_KEY))) {
    toggle_zero_balance_accounts();
  }
});

/** Set the value of the show-accounts-with-zero-balance option. */
function set_option(value: boolean) {
  ledger_data.update((data) => ({
    ...data,
    fava_options: {
      ...data.fava_options,
      show_accounts_with_zero_balance: value,
    },
  }));
}

const node = (
  account: string,
  balance: Record<string, number>,
  children: AccountTreeNode[] = [],
): AccountTreeNode => ({
  account,
  balance,
  balance_children: Object.assign(
    { ...balance },
    ...children.map((c) => c.balance_children),
  ) as Record<string, number>,
  children,
  cost: null,
  cost_children: null,
  has_txns: true,
});

test("tree-table: toggle accounts with zero balance", () => {
  const empty = "Assets:US:BofA:Checking";
  const tree = node("Assets:US", {}, [
    node("Assets:US:BofA", {}, [node(empty, {})]),
    node("Assets:US:ETrade:Cash", { USD: 10 }),
  ]);
  const not_shown = () => [...get(get_not_shown)(tree, null)];

  set_option(false);
  ok(not_shown().includes(empty));
  toggle_zero_balance_accounts();
  ok(!not_shown().includes(empty));
  toggle_zero_balance_accounts();
  ok(not_shown().includes(empty));
});

test("tree-table: zero balance toggle overrides the option", () => {
  set_option(true);
  equal(get(show_zero_balance_accounts), true);
  toggle_zero_balance_accounts();
  equal(get(show_zero_balance_accounts), false);
  equal(localStorage.getItem(STORAGE_KEY), "false");

  // On toggling back, the option should be used again.
  toggle_zero_balance_accounts();
  equal(localStorage.getItem(STORAGE_KEY), "null");
  set_option(false);
  equal(get(show_zero_balance_accounts), false);
});

test("tree-table: zero balance toggle button", (t) => {
  set_option(false);
  const component = mount(ZeroBalanceToggle, { target: document.body });
  t.after(async () => {
    await unmount(component);
  });
  flushSync();
  const button = document.querySelector("button");
  ok(button);

  equal(button.getAttribute("data-key"), "z");
  equal(button.getAttribute("aria-pressed"), "false");
  user_events.click(button);
  equal(button.getAttribute("aria-pressed"), "true");
});
