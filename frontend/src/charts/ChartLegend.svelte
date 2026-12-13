<!--
  @component
  A chart legend, allowing toggling of items.
-->
<script lang="ts">
  import type { Writable } from "svelte/store";

  import { _ } from "../i18n.ts";
  import { currencies_scale } from "./helpers.ts";

  interface Props {
    /** The chart legend to show. */
    legend: readonly string[];
    /** Whether to use currency colors. */
    color: boolean;
    /** A list of elements that are toggled. */
    toggled?: Writable<string[]>;
    /** Alternatively, a single active element, all others are toggled. */
    active?: Writable<string | null>;
  }

  let { legend, color, toggled, active }: Props = $props();

  let toggled_items = $derived($toggled ?? []);
  let all_shown = $derived(
    !legend.some((item) => toggled_items.includes(item)),
  );

  let all_colors_pie = $derived.by(() => {
    if (!color) {
      return "#bbb";
    }
    const step = 100 / legend.length;
    const stops = legend.map((item, index) => {
      const from = (index * step).toString();
      const to = ((index + 1) * step).toString();
      return `${$currencies_scale(item)} ${from}% ${to}%`;
    });
    return `conic-gradient(${stops.join(", ")})`;
  });
</script>

<div>
  {#if toggled && legend.length > 1}
    <button
      type="button"
      class="unset"
      aria-pressed={all_shown}
      onclick={() => {
        toggled.update((v) =>
          all_shown ? [...v, ...legend] : v.filter((i) => !legend.includes(i)),
        );
      }}
    >
      <i style="background: {all_colors_pie}"></i>
      <span>{_("All")}</span>
    </button>
  {/if}
  {#each legend as item (item)}
    <button
      type="button"
      class="unset"
      aria-pressed={active ? item === $active : !toggled_items.includes(item)}
      onclick={() => {
        if (active) {
          active.set(item);
        } else if (toggled) {
          toggled.update((v) =>
            v.includes(item) ? v.filter((i) => i !== item) : [...v, item],
          );
        }
      }}
    >
      <i style="background-color: {color ? $currencies_scale(item) : '#bbb'}">
      </i>
      <span>{item}</span>
    </button>
  {/each}
</div>

<style>
  button {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    margin-left: 5px;
  }

  [aria-pressed="false"] span {
    text-decoration: line-through;
  }

  i {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 10px;
  }

  [aria-pressed="false"] i {
    filter: grayscale();
  }

  @media print {
    [aria-pressed="false"] {
      display: none;
    }
  }
</style>
