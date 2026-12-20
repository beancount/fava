import { equal } from "node:assert/strict";
import { test } from "node:test";

import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";

import Options from "../src/reports/options/Options.svelte";
import { ledger_data } from "../src/stores/index.ts";
import { init_theme, theme } from "../src/stores/theme.ts";
import { initialise_ledger_data } from "./helpers.ts";

test("theme overrides, persistence and automatic fallback", async (t) => {
  await initialise_ledger_data();
  const data = get(ledger_data);
  const root = document.documentElement;
  const previous = root.dataset.theme;
  localStorage.setItem("fava-ui-theme", '"unknown"');
  const scheme = localStorage.getItem("fava-theme");
  const icon = document.createElement("link");
  icon.rel = "shortcut icon";
  icon.href = "/favicon.ico";
  document.head.append(icon);
  const original = icon.href;
  const stop = init_theme();
  t.after(() => {
    stop();
    icon.remove();
    ledger_data.set(data);
    localStorage.removeItem("fava-ui-theme");
    if (previous === undefined) {
      delete root.dataset.theme;
    } else {
      root.dataset.theme = previous;
    }
  });
  equal(get(theme), "automatic");
  equal(root.dataset.theme, "default");
  ledger_data.set({ ...data, theme: "pacioli" });
  equal(root.dataset.theme, "pacioli");
  equal(icon.href.startsWith("data:image/svg+xml,"), true);
  theme.set("default");
  equal(icon.href, original);
  equal(root.dataset.theme, "default");
  theme.set("automatic");
  equal(root.dataset.theme, "pacioli");
  theme.set("pacioli");
  ledger_data.set(data);
  equal(root.dataset.theme, "pacioli");
  equal(localStorage.getItem("fava-ui-theme"), '"pacioli"');
  equal(localStorage.getItem("fava-theme"), scheme);
});

test("Options offers all registered themes and restores the saved selection", async (t) => {
  await initialise_ledger_data();
  localStorage.setItem("fava-ui-theme", '"terminal"');
  const target = document.createElement("div");
  document.body.append(target);
  const options = mount(Options, {
    target,
    props: { fava_options: {}, beancount_options: {} },
  });
  t.after(async () => {
    await unmount(options);
    target.remove();
    localStorage.removeItem("fava-ui-theme");
  });
  flushSync();
  equal(get(theme), "terminal");
  const labels = [...target.querySelectorAll("p:first-of-type label")];
  equal(labels.length, get(ledger_data).themes.length + 1);
  const neon = labels.find(
    (label) => label.textContent.trim() === "Shenzhen 2037",
  );
  neon?.querySelector("input")?.click();
  flushSync();
  equal(get(theme), "shenzhen-2037");
  equal(localStorage.getItem("fava-ui-theme"), '"shenzhen-2037"');
});
