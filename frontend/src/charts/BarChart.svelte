<script lang="ts">
  import { extent, least, sort, union } from "d3-array";
  import { axisBottom, axisLeft } from "d3-axis";
  import { scaleBand, scaleLinear, scaleOrdinal } from "d3-scale";

  import { url_for_account } from "../helpers.ts";
  import { _ } from "../i18n.ts";
  import { get_internal_accounts } from "../lib/account.ts";
  import { toggled_accounts } from "../stores/accounts.ts";
  import {
    bar_chart_mode,
    chart_toggled_currencies_set,
  } from "../stores/chart.ts";
  import { ctx, short } from "../stores/format.ts";
  import Axis from "./Axis.svelte";
  import Brush from "./Brush.svelte";
  import type { BarChart } from "./bar.ts";
  import { get_chart_tooltip } from "./context.ts";
  import {
    currencies_scale,
    filter_ticks,
    hcl_color_range,
    include_zero,
    pad_extent,
    url_for_time_filter,
  } from "./helpers.ts";

  interface Props {
    chart: BarChart;
    width: number;
  }

  let { chart, width }: Props = $props();

  const today = new Date();
  const tooltip = get_chart_tooltip();

  // Constant dimensions
  const max_column_width = 100;
  const margin = { top: 10, right: 10, bottom: 30, left: 40 };
  const height = 250;
  const inner_height = height - margin.top - margin.bottom;

  // Chart data
  let { currencies, bar_groups, stacks, stats } = $derived(
    chart.filter($chart_toggled_currencies_set, $toggled_accounts),
  );

  /** Horizontal reference lines: average plus 10%/90% quantiles. */
  let reference_lines = $derived(
    stats.flatMap((s) => [
      {
        stats: s,
        kind: "p10" as const,
        value: s.p10,
        label: _("10th percentile"),
      },
      {
        stats: s,
        kind: "average" as const,
        value: s.average,
        label: _("Average"),
      },
      {
        stats: s,
        kind: "p90" as const,
        value: s.p90,
        label: _("90th percentile"),
      },
    ]),
  );

  // Computed dimensions
  let max_width = $derived(bar_groups.length * max_column_width);
  let offset = $derived(margin.left + Math.max(0, width - max_width) / 2);
  let inner_width = $derived(
    Math.min(width - margin.left - margin.right, max_width),
  );

  /** Whether to display stacked bars. */
  let show_stacked_bars = $derived(
    $bar_chart_mode === "stacked" && chart.has_stacked_data,
  );

  // Scales
  let x0 = $derived(
    scaleBand([0, inner_width])
      .domain(bar_groups.map((d) => d.label))
      .padding(0.1),
  );
  let x1 = $derived(scaleBand([0, x0.bandwidth()]).domain(currencies));

  let y_extent = $derived(
    show_stacked_bars
      ? extent(stacks.flatMap(([, s]) => s.flat(2)))
      : extent(
          bar_groups.flatMap((d) => d.values),
          (d) => d.value,
        ),
  );
  let y = $derived(
    scaleLinear([inner_height, 0]).domain(pad_extent(include_zero(y_extent))),
  );

  // Include parent accounts so that colors are stable on toggling accounts.
  let color_accounts = $derived(
    sort(union(chart.accounts, get_internal_accounts(chart.accounts))),
  );
  let account_color_scale = $derived(
    scaleOrdinal(hcl_color_range(color_accounts.length)).domain(color_accounts),
  );

  // Axes
  let x_axis = $derived(
    axisBottom(x0)
      .tickSizeOuter(0)
      .tickValues(filter_ticks(x0.domain(), inner_width / 70)),
  );
  let y_axis = $derived(
    axisLeft(y).tickPadding(6).tickSize(-inner_width).tickFormat($short),
  );

  /** Invert a pixel x position to the date of the nearest bar group. */
  function invert(px: number): Date {
    const half = x0.bandwidth() / 2;
    const closest = least(bar_groups, ({ label }) =>
      Math.abs(px - (x0(label) ?? 0) - half),
    );
    return closest?.date ?? new Date();
  }
</script>

<svg viewBox={`0 0 ${width.toString()} ${height.toString()}`}>
  <Brush
    {invert}
    height={inner_height}
    transform={`translate(${offset.toString()},${margin.top.toString()})`}
  >
    <Axis x axis={x_axis} {inner_height} />
    <Axis y axis={y_axis} line_at_zero={y(0)} />
    {#each bar_groups as group (group.date)}
      {const date = $derived(group.date)}
      <g
        class={["group", date > today && "desaturate"]}
        {@attach tooltip.following(() => chart.tooltip_text($ctx, group))}
        transform={`translate(${(x0(group.label) ?? 0).toString()},0)`}
      >
        <rect
          class="group-box"
          x={(x0.bandwidth() - x0.step()) / 2}
          width={x0.step()}
          height={inner_height}
        />
        <a href={$url_for_time_filter(group.label)} aria-label={group.label}>
          <rect
            class="axis-group-box"
            y={inner_height}
            width={x0.bandwidth()}
            height={margin.bottom}
          />
        </a>
        {#if !show_stacked_bars}
          {#each group.values as { currency, value, budget } (currency)}
            <rect
              fill={$currencies_scale(currency)}
              width={x1.bandwidth()}
              x={x1(currency)}
              y={y(Math.max(0, value))}
              height={Math.abs(y(value) - y(0))}
            />
            <rect
              class="budget"
              width={x1.bandwidth()}
              x={x1(currency)}
              y={y(Math.max(0, budget))}
              height={Math.abs(y(budget) - y(0))}
            />
          {/each}
        {/if}
      </g>
    {/each}
    {#if show_stacked_bars}
      <g class="stacks">
        {#each stacks as [currency, account_stacks] (currency)}
          {#each account_stacks as stack (stack.key)}
            {const account = $derived(stack.key)}
            <a href={$url_for_account(account)}>
              {#each stack as bar (bar.data.date)}
                <rect
                  class={[bar.data.date > today && "desaturate"]}
                  width={x1.bandwidth()}
                  x={(x0(bar.data.label) ?? 0) + (x1(currency) ?? 0)}
                  y={y(Math.max(bar[0], bar[1]))}
                  height={Math.abs(y(bar[1]) - y(bar[0]))}
                  fill={account_color_scale(account)}
                  {@attach tooltip.following(() =>
                    chart.tooltip_text_account(
                      $ctx,
                      bar.data,
                      account,
                      $chart_toggled_currencies_set,
                    ),
                  )}
                />
              {/each}
            </a>
          {/each}
        {/each}
      </g>
    {/if}
    <g class="reference-lines">
      {#each reference_lines as line (line.stats.currency + line.kind)}
        {@const y_pos = y(line.value)}
        <g
          class={["reference", line.kind]}
          {@attach tooltip.following(() =>
            chart.tooltip_text_stats($ctx, line.stats, line.kind, line.label),
          )}
        >
          <line class="hit" x1={0} x2={inner_width} y1={y_pos} y2={y_pos} />
          <line
            x1={0}
            x2={inner_width}
            y1={y_pos}
            y2={y_pos}
            stroke={$currencies_scale(line.stats.currency)}
          />
        </g>
      {/each}
    </g>
  </Brush>
</svg>

<style>
  .stacks:hover a:not(:hover) {
    opacity: 0.5;
  }

  .axis-group-box,
  .group-box {
    opacity: 0;
  }

  .group:hover .group-box {
    opacity: 0.1;
  }

  .budget {
    opacity: 0.3;
  }

  .desaturate {
    filter: saturate(50%);
  }

  .reference line {
    pointer-events: stroke;
    fill: none;
    stroke-width: 1.5;
    shape-rendering: crispedges;
  }

  .reference .hit {
    stroke: transparent;
    stroke-width: 8;
  }

  .reference.average line:not(.hit) {
    stroke-dasharray: 6 4;
  }

  .reference.p10 line:not(.hit),
  .reference.p90 line:not(.hit) {
    opacity: 0.65;
    stroke-width: 1;
    stroke-dasharray: 2 4;
  }
</style>
