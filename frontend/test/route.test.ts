import { equal, ok } from "node:assert/strict";
import { test } from "node:test";

import { flushSync, mount, unmount } from "svelte";

import ReportLoadError from "../src/reports/ReportLoadError.svelte";
import { updateable_props } from "../src/reports/route.svelte.ts";

test("updateable props update the component", async () => {
  const error = new Error("first");
  const [props, update_props] = updateable_props({ title: "one", error });
  equal(props.title, "one");

  const target = document.createElement("div");
  const component = mount(ReportLoadError, { target, props });
  flushSync();
  ok(target.textContent.includes("Loading one failed"));
  ok(target.textContent.includes("first"));

  update_props({ title: "two", error: new Error("second") });
  flushSync();
  equal(props.title, "two");
  ok(target.textContent.includes("Loading two failed"));
  ok(target.textContent.includes("second"));

  await unmount(component);
});
