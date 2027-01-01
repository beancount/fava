import { equal, ok } from "node:assert/strict";
import { test } from "node:test";

import { mount, tick, unmount } from "svelte";

import { Document } from "../src/entries/index.ts";
import { array } from "../src/lib/validation.ts";
import Documents from "../src/reports/documents/Documents.svelte";
import { selected_account } from "../src/reports/documents/stores.ts";
import { user_events } from "./dom.ts";
import { initialise_ledger_data, load_json_snapshot } from "./helpers.ts";

test.before(initialise_ledger_data);

test("render documents report", async (t) => {
  const data = await load_json_snapshot(
    "test_json_api-test_api-documents.json",
  );
  const documents = array(Document.validator)(data).unwrap();

  const component = mount(Documents, {
    target: document.body,
    props: { documents },
  });
  t.after(async () => {
    selected_account.set("");
    await unmount(component);
  });

  await tick();

  equal(document.querySelectorAll("table tbody tr").length, documents.length);
});

test("documents mobile bar toggles accounts, selection, move modal, and restores scroll", async (t) => {
  const data = await load_json_snapshot(
    "test_json_api-test_api-documents.json",
  );
  const documents = array(Document.validator)(data).unwrap();

  const component = mount(Documents, {
    target: document.body,
    props: { documents },
  });
  t.after(async () => {
    selected_account.set("");
    await unmount(component);
  });

  await tick();

  const container = document.body.querySelector(".fixed-fullsize-container");
  const accounts_pane = document.body.querySelector(".accounts-pane");
  const table_pane = document.body.querySelector(".table-pane");
  const accounts_toggle = document.body.querySelector(
    ".mobile-bar button[aria-expanded]",
  );
  ok(container instanceof HTMLDivElement);
  ok(accounts_pane instanceof HTMLDivElement);
  ok(table_pane instanceof HTMLDivElement);
  ok(accounts_toggle instanceof HTMLButtonElement);

  // Toggle Accounts pane open and verify selecting an account closes it.
  equal(accounts_toggle.getAttribute("aria-expanded"), "false");
  user_events.click(accounts_toggle);
  equal(accounts_toggle.getAttribute("aria-expanded"), "true");
  ok(accounts_pane.classList.contains("open"));

  const account_btn = accounts_pane.querySelector("button.leaf");
  ok(account_btn instanceof HTMLButtonElement);
  user_events.click(account_btn);
  equal(accounts_toggle.getAttribute("aria-expanded"), "false");
  ok(!accounts_pane.classList.contains("open"));

  // Save scroll position when selecting a row and restore it on Back.
  table_pane.scrollTop = 120;
  const row = table_pane.querySelector("tbody tr");
  ok(row instanceof HTMLTableRowElement);
  user_events.click(row);
  ok(container.classList.contains("has-selection"));

  const bar_buttons = [...document.body.querySelectorAll(".mobile-bar button")];
  const back_btn = bar_buttons.find((b) => b.textContent.includes("Back"));
  const move_btn = bar_buttons.find((b) => b.textContent.includes("Move"));
  ok(back_btn instanceof HTMLButtonElement);
  ok(move_btn instanceof HTMLButtonElement);

  // Move button opens the modal dialog.
  user_events.click(move_btn);
  const dialog = document.body.querySelector("dialog");
  ok(dialog instanceof HTMLDialogElement);
  ok(dialog.open);

  const close_btn = document.body.querySelector("dialog button.close");
  ok(close_btn instanceof HTMLButtonElement);
  user_events.click(close_btn);
  equal(document.body.querySelector("dialog"), null);

  // Back clears selection and restores saved scrollTop.
  table_pane.scrollTop = 0;
  user_events.click(back_btn);
  await tick();
  ok(!container.classList.contains("has-selection"));
  equal(table_pane.scrollTop, 120);
});
