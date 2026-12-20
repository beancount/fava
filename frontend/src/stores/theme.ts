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

/** Use the active button colours for the bean and its curved seam. */
function bean_icon(style: CSSStyleDeclaration): string {
  const bean = style.getPropertyValue("--button-background").trim();
  const seam = style.getPropertyValue("--button-color").trim();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <path fill="${bean}" stroke="${seam}" stroke-width="1.5" d="M2 19C3 9 12 1 21 2C32 3 33 17 23 19C18 20 18 21 16 26C12 34 0 30 2 19Z"/>
    <path fill="none" stroke="${seam}" stroke-linecap="round" stroke-width="3" d="M11 20Q13 13 21 12"/>
  </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function init_theme(): () => void {
  const icon = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
  const original = icon?.href;
  return derived([ledger_data, theme], ([data, choice]) =>
    choice === automatic ? data.theme : choice,
  ).subscribe((name) => {
    const root = document.documentElement;
    root.dataset.theme = name;
    const style = window.getComputedStyle(root);
    if (icon && original !== undefined) {
      icon.href = name === "default" ? original : bean_icon(style);
    }
    const colors = style.getPropertyValue("--chart-palette").trim();
    chart_palette.set(colors ? colors.split(/\s*,\s*/) : undefined);
  });
}
