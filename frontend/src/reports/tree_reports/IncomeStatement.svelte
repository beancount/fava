<script lang="ts">
  import type { AccountBudget } from "../../api/validators.ts";
  import ChartSwitcher from "../../charts/ChartSwitcher.svelte";
  import TreeTable from "../../tree-table/TreeTable.svelte";
  import type { TreeReportProps } from "./index.ts";

  let {
    charts,
    trees,
    date_range,
    budgets,
  }: TreeReportProps & {
    budgets: Record<string, AccountBudget> | null;
  } = $props();
  let end = $derived(date_range?.end ?? null);
</script>

<ChartSwitcher {charts} />

<div class="row">
  <div class="column">
    {#each trees.slice(0, 2) as tree, index (tree.account)}
      <TreeTable {tree} {end} budgets={index === 0 ? budgets : null} />
    {/each}
  </div>
  <div class="column">
    {#each trees.slice(2) as tree (tree.account)}
      <TreeTable {tree} {end} {budgets} />
    {/each}
  </div>
</div>
