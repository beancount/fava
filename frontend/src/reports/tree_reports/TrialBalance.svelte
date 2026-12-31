<script lang="ts">
  import ChartSwitcher from "../../charts/ChartSwitcher.svelte";
  import TreeTable from "../../tree-table/TreeTable.svelte";
  import ZeroBalanceToggle from "../../tree-table/ZeroBalanceToggle.svelte";
  import type { TreeReportProps } from "./index.ts";

  let { charts, trees, date_range }: TreeReportProps = $props();
  let end = $derived(date_range?.end ?? null);
</script>

<ChartSwitcher {charts}>
  <ZeroBalanceToggle />
</ChartSwitcher>

<div class="row">
  {#each trees as tree (tree.account)}
    <TreeTable {tree} {end} />
  {/each}
</div>
