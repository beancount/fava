<!--
  @component
  A heading for a group of journal rows, which can be clicked to collapse it.
  In account journals, it shows the summed change and the latest balance.
-->
<script lang="ts">
  import { url_for_time_filter } from "../../charts/helpers.ts";
  import { _, format } from "../../i18n.ts";
  import type { Inventory } from "./entry.ts";
  import type { JournalHeading } from "./group.ts";
  import { get_collapsed_journal_groups } from "./group.ts";
  import InventorySvelte from "./Inventory.svelte";

  interface Props {
    entry: JournalHeading;
    change: Inventory | undefined;
    balance: Inventory | undefined;
  }

  let { entry, change, balance }: Props = $props();

  const { collapsed, toggle } = get_collapsed_journal_groups();

  let label = $derived(entry.label);
</script>

<li class="group">
  <h3>
    <button
      type="button"
      class="unset"
      aria-label={format(_("Toggle %(name)s"), { name: label })}
      aria-expanded={!collapsed.has(label)}
      onclick={() => {
        toggle(label);
      }}
    >
      {collapsed.has(label) ? "▸" : "▾"}
    </button>
    <a href={$url_for_time_filter(label)}>{label}</a>
  </h3>
  {#if change && balance}
    <InventorySvelte inventory={change} class="num" />
    <InventorySvelte inventory={balance} class="num" />
  {/if}
</li>

<style>
  :global {
    .journal > li.group {
      display: flex;
      background-color: var(--summary-background);

      h3 {
        position: relative;
        flex: 1;
        padding: 3px 4px;
        padding-left: 25px;
        margin: 0;
        font-size: inherit;

        button {
          position: absolute;
          inset: 0;
          padding: 0 0 0 10px;
          color: var(--treetable-expander);
          text-align: left;

          &:focus-visible {
            outline-offset: -2px;
          }
        }

        a {
          position: relative;
        }
      }

      > .num {
        flex-shrink: 0;
        width: var(--journal-num-column-width);
        padding: 3px 4px;
        border-left: 1px solid var(--table-border);

        > span {
          display: block;
        }
      }
    }
  }
</style>
