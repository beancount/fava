import { derived, get, writable } from "svelte/store";

import { _ } from "../i18n.ts";
import { local_storage_synced_store } from "../lib/store.ts";
import { constants } from "../lib/validation.ts";
import { ledger_data } from "./index.ts";

const automatic = "automatic";

// The "theme" key already stores the light/dark preference.
export const theme = local_storage_synced_store<string>(
  "ui-theme",
  (value) => constants(automatic, ...get(ledger_data).themes)(value),
  () => automatic,
  () => [
    [automatic, _("Automatic")],
    ...get(ledger_data).themes.map((name): [string, string] => [
      name,
      name === "default"
        ? _("Default")
        : name.charAt(0).toUpperCase() + name.slice(1).replaceAll("-", " "),
    ]),
  ],
);

export const chart_palette = writable<string[] | undefined>();

export function init_theme(): () => void {
  return derived([ledger_data, theme], ([data, choice]) =>
    choice === automatic ? data.theme : choice,
  ).subscribe((name) => {
    const root = document.documentElement;
    root.dataset.theme = name;
    const colors = window
      .getComputedStyle(root)
      .getPropertyValue("--chart-palette")
      .trim();
    chart_palette.set(colors ? colors.split(/\s*,\s*/) : undefined);
  });
}
