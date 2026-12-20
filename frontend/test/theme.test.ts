import { deepEqual, equal, match } from "node:assert/strict";
import { test } from "node:test";

import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";

import { currencies_scale, treemap_scale } from "../src/charts/helpers.ts";
import Options from "../src/reports/options/Options.svelte";
import { ledger_data } from "../src/stores/index.ts";
import { chart_palette, init_theme, theme } from "../src/stores/theme.ts";
import { initialise_ledger_data } from "./helpers.ts";

test.before(initialise_ledger_data);

const root = document.documentElement;

function isolate_theme(t: test.TestContext): void {
  const data = get(ledger_data);
  const palette = get(chart_palette);
  const previous = root.dataset.theme;
  const stored = localStorage.getItem("fava-ui-theme");
  localStorage.removeItem("fava-ui-theme");
  t.after(() => {
    ledger_data.set(data);
    chart_palette.set(palette);
    if (stored === null) {
      localStorage.removeItem("fava-ui-theme");
    } else {
      localStorage.setItem("fava-ui-theme", stored);
    }
    if (previous === undefined) {
      delete root.dataset.theme;
    } else {
      root.dataset.theme = previous;
    }
  });
}

test("unknown saved themes fall back to Automatic", (t) => {
  isolate_theme(t);
  localStorage.setItem("fava-ui-theme", '"unknown"');
  equal(get(theme), "automatic");
});

test("Automatic follows the server, including after a ledger reload", (t) => {
  isolate_theme(t);
  const data = get(ledger_data);
  t.after(init_theme());
  ledger_data.set({ ...data, theme: "pacioli" });
  equal(root.dataset.theme, "pacioli");
  theme.set("default");
  equal(root.dataset.theme, "default");
  theme.set("automatic");
  equal(root.dataset.theme, "pacioli");
  theme.set("terminal");
  ledger_data.set(data);
  equal(root.dataset.theme, "terminal");
});

test("switching back to default restores the favicon and both chart palettes", (t) => {
  isolate_theme(t);
  const icon = document.createElement("link");
  icon.rel = "shortcut icon";
  icon.href = "/favicon.ico";
  document.head.append(icon);
  const original = icon.href;
  const style = document.createElement("style");
  style.textContent = `
    :root[data-theme="pacioli"] {
      --chart-palette: #26427c, #8c2f20;
      --button-background: #8c2f20;
      --button-color: #fbf6ea;
    }
  `;
  document.head.append(style);
  t.after(() => {
    icon.remove();
    style.remove();
  });
  t.after(init_theme());
  const currencies = get(currencies_scale).range();
  const accounts = get(treemap_scale).range();

  theme.set("pacioli");
  match(decodeURIComponent(icon.href), /<path fill="#8c2f20" d=/);
  deepEqual(get(currencies_scale).range(), ["#26427c", "#8c2f20"]);
  deepEqual(get(treemap_scale).range(), ["#26427c", "#8c2f20"]);

  theme.set("default");
  equal(icon.href, original);
  deepEqual(get(currencies_scale).range(), currencies);
  deepEqual(get(treemap_scale).range(), accounts);
});

test("Options offers all registered themes and restores the saved selection", (t) => {
  isolate_theme(t);
  const scheme = localStorage.getItem("fava-theme");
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
  equal(localStorage.getItem("fava-theme"), scheme);
  equal(localStorage.getItem("fava-ui-theme"), '"shenzhen-2037"');
});
