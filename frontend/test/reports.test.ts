import { equal } from "node:assert/strict";
import { test } from "node:test";

import { mount, tick, unmount } from "svelte";

import { Document } from "../src/entries/index.ts";
import { array } from "../src/lib/validation.ts";
import Documents from "../src/reports/documents/Documents.svelte";
import { initialise_ledger_data, load_json_snapshot } from "./helpers.ts";

test.before(initialise_ledger_data);

test("render documents report", async () => {
  const data = await load_json_snapshot(
    "test_json_api-test_api-documents.json",
  );
  const documents = array(Document.validator)(data).unwrap();

  const component = mount(Documents, {
    target: document.body,
    props: { documents },
  });

  await tick();

  equal(document.querySelectorAll("table tbody tr").length, documents.length);

  await unmount(component);
});
