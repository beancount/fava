<script lang="ts">
  import { treemap } from "d3-hierarchy";

  import { url_for_account } from "../helpers.ts";
  import { leaf } from "../lib/account.ts";
  import { ctx } from "../stores/format.ts";
  import { chart_palette } from "../stores/theme.ts";
  import { get_chart_tooltip } from "./context.ts";
  import { tile_text_color, treemap_scale } from "./helpers.ts";
  import {
    type AccountHierarchyDatum,
    type AccountHierarchyNode,
    balance_with_percentage,
  } from "./hierarchy.ts";
  import { domHelpers } from "./tooltip.ts";

  interface Props {
    data: AccountHierarchyNode;
    width: number;
    height: number;
    currency: string;
  }

  let { data, width, height, currency }: Props = $props();

  const tooltip = get_chart_tooltip();

  const tree = treemap<AccountHierarchyDatum>().paddingInner(2).round(true);
  let root = $derived(tree.size([width, height])(data.copy()));
  let leaves = $derived(
    root.leaves().filter((d) => d.value != null && d.value !== 0),
  );

  function fill(d: AccountHierarchyNode) {
    const node = d.data.dummy && d.parent ? d.parent : d;
    return $treemap_scale(
      node.depth === 1 || !node.parent
        ? node.data.account
        : node.parent.data.account,
    );
  }
</script>

<svg viewBox={`0 0 ${width.toString()} ${height.toString()}`}>
  {#each leaves as d (d.data.account)}
    {const account = $derived(d.data.account)}
    {const tile = $derived(fill(d))}
    <g
      transform={`translate(${d.x0.toString()},${d.y0.toString()})`}
      {@attach tooltip.following(() => [
        balance_with_percentage($ctx, d, currency),
        domHelpers.em(account),
      ])}
    >
      <rect fill={tile} width={d.x1 - d.x0} height={d.y1 - d.y0} />
      <a href={$url_for_account(account)}>
        <text
          style:fill={$chart_palette ? tile_text_color(tile) : undefined}
          dy=".5em"
          x={(d.x1 - d.x0) / 2}
          y={(d.y1 - d.y0) / 2}
          text-anchor="middle"
          {@attach (node: SVGTextElement) => {
            // Hide account names that are too long.
            const length = node.getComputedTextLength();
            node.style.visibility =
              d.x1 - d.x0 > length + 4 && d.y1 - d.y0 > 14
                ? "visible"
                : "hidden";
          }}
        >
          {leaf(account)}
        </text>
      </a>
    </g>
  {/each}
</svg>

<style>
  svg {
    shape-rendering: crispedges;
  }

  text {
    fill: var(--text-color-chart);
  }
</style>
