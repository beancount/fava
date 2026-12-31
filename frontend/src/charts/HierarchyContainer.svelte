<script lang="ts">
  import { _, format } from "../i18n.ts";
  import { toggled_accounts } from "../stores/accounts.ts";
  import { hierarchy_chart_mode } from "../stores/chart.ts";
  import type { HierarchyChart } from "./hierarchy.ts";
  import Icicle from "./Icicle.svelte";
  import Sunburst from "./Sunburst.svelte";
  import Treemap from "./Treemap.svelte";

  interface Props {
    chart: HierarchyChart;
    width: number;
  }

  let { chart, width }: Props = $props();

  let data = $derived(chart.hierarchies($toggled_accounts));
  let currencies = $derived(chart.currencies);

  let treemap_currency = $derived(chart.treemap_currency);
  let mode = $derived($hierarchy_chart_mode);
  let treemap = $derived(
    mode === "treemap" ? data.get($treemap_currency ?? "") : undefined,
  );

  let omitted_currencies = $derived(
    [...data]
      .filter(
        ([currency, root]) =>
          (mode !== "treemap" || currency === $treemap_currency) &&
          root
            .leaves()
            .some(
              (d) => d.value === 0 && (d.data.balance[currency] ?? 0) !== 0,
            ),
      )
      .map(([currency]) => currency),
  );

  let treemap_height = $derived(Math.min(width / 2.5, 400));
  let sunburst_height = 500;
  let icicle_height = $derived(Math.min(width / 2.5, 400));
</script>

{#if omitted_currencies.length}
  <p class="omitted-balances" role="status">
    {format(
      _(
        "Chart totals exclude balances with the opposite sign (%(currencies)s).",
      ),
      { currencies: omitted_currencies.join(", ") },
    )}
  </p>
{/if}

{#if currencies.length === 0}
  <svg viewBox={`0 0 ${width.toString()} 160`}>
    <text x={width / 2} y={80} text-anchor="middle">
      {_("Chart is empty.")}
    </text>
  </svg>
{:else if treemap && $treemap_currency}
  <Treemap
    data={treemap}
    currency={$treemap_currency}
    {width}
    height={treemap_height}
  />
{:else if mode === "sunburst"}
  {const single_width = $derived(width / currencies.length)}
  <svg viewBox={`0 0 ${width.toString()} ${sunburst_height.toString()}`}>
    {#each [...data] as [chart_currency, d], i (chart_currency)}
      <g transform={`translate(${(single_width * i).toString()},0)`}>
        <Sunburst
          data={d}
          currency={chart_currency}
          width={single_width}
          height={sunburst_height}
        />
      </g>
    {/each}
  </svg>
{:else if mode === "icicle"}
  {const single_width = $derived(width / currencies.length)}
  <svg viewBox={`0 0 ${width.toString()} ${icicle_height.toString()}`}>
    {#each [...data] as [chart_currency, d], i (chart_currency)}
      <g transform={`translate(${(single_width * i).toString()},0)`}>
        <Icicle
          data={d}
          currency={chart_currency}
          width={single_width}
          height={icicle_height}
        />
      </g>
    {/each}
  </svg>
{/if}

<style>
  .omitted-balances {
    padding-inline-start: 0.5em;
    margin: 0 0 0.5em;
    border-inline-start: 3px solid var(--warning);
  }
</style>
