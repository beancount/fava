<script lang="ts">
  import type { HierarchyRectangularNode } from "d3-hierarchy";
  import { partition } from "d3-hierarchy";
  import { scaleLinear, scaleSqrt } from "d3-scale";
  import { arc } from "d3-shape";
  import { untrack } from "svelte";

  import { url_for_account } from "../helpers.ts";
  import { ctx } from "../stores/format.ts";
  import { get_chart_tooltip } from "./context.ts";
  import { sunburst_scale } from "./helpers.ts";
  import {
    type AccountHierarchyDatum,
    type AccountHierarchyNode,
    balance_with_percentage,
  } from "./hierarchy.ts";
  import { domHelpers } from "./tooltip.ts";

  interface Props {
    data: AccountHierarchyNode;
    currency: string;
    width: number;
    height: number;
  }

  let { data, currency, width, height }: Props = $props();

  const tooltip = get_chart_tooltip();

  let radius = $derived(Math.min(width, height) / 2);

  let root = $derived(partition<AccountHierarchyDatum>()(data));
  let nodes = $derived(
    root.descendants().filter((d) => !d.data.dummy && d.depth > 0),
  );

  let current = $state<AccountHierarchyNode>();

  $effect.pre(() => {
    // Reset current on each change of chart.
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    data;
    untrack(() => {
      current = undefined;
    });
  });

  const x = scaleLinear([0, 2 * Math.PI]);
  let y = $derived(scaleSqrt([0, radius]));
  let arcShape = $derived(
    arc<HierarchyRectangularNode<AccountHierarchyDatum>>()
      .startAngle((d) => x(d.x0))
      .endAngle((d) => x(d.x1))
      .innerRadius((d) => y(d.y0))
      .outerRadius((d) => y(d.y1)),
  );
</script>

<g
  {width}
  {height}
  transform={`translate(${(width / 2).toString()},${(height / 2).toString()})`}
  onmouseleave={() => {
    current = undefined;
  }}
  role="img"
>
  <circle r={radius} />
  <text class="account" text-anchor="middle">
    {(current ?? root).data.account}
  </text>
  <text class="balance" dy="1.2em" text-anchor="middle">
    {balance_with_percentage($ctx, current ?? root, currency)}
  </text>
  {#each nodes as d (d.data.account)}
    <a
      href={$url_for_account(d.data.account)}
      aria-label={d.data.account}
      onmouseover={() => {
        current = d;
      }}
      onfocus={() => {
        current = d;
      }}
    >
      <path
        {@attach tooltip.on_tap(() => [
          balance_with_percentage($ctx, d, currency),
          domHelpers.em(d.data.account),
        ])}
        class={{
          half: current && !current.data.account.startsWith(d.data.account),
        }}
        fill-rule="evenodd"
        fill={$sunburst_scale(d.data.account)}
        d={arcShape(d)}
        role="img"
      />
    </a>
  {/each}
</g>

<style>
  circle {
    opacity: 0;
  }

  .half {
    opacity: 0.5;
  }

  .account {
    fill: var(--text-color);
  }

  .balance {
    font-family: var(--font-family-monospaced);
  }

  path {
    cursor: pointer;
  }
</style>
