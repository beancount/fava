<!--
  @component
  A `<g>` wrapper for a brush for a horizontal time selection by dragging.

  Can show a positioned tooltip by providing a find function.
-->
<script lang="ts">
  import { pointer } from "d3-selection";
  import type { Snippet } from "svelte";
  import type {
    MouseEventHandler,
    PointerEventHandler,
    SVGAttributes,
  } from "svelte/elements";

  import { get_date_format } from "../format.ts";
  import { get_report_url } from "../reports/report-url.ts";
  import { router } from "../router.ts";
  import { fiscal_year_end } from "../stores/fava_options.ts";
  import { get_chart_tooltip } from "./context.ts";
  import type { TooltipFindNode } from "./tooltip.ts";

  /** Ignore tiny drags less than 5px. */
  const DRAG_THRESHOLD = 5;

  interface Props extends Pick<SVGAttributes<SVGGElement>, "transform"> {
    /** Function to invert an x position to its date. */
    invert: (px: number) => Date;
    /** Height of the `<g>`. */
    height: number;
    /** Optional content for a following tooltip to show. */
    find?: TooltipFindNode;
    children: Snippet;
  }

  let { invert, height, children, find, transform }: Props = $props();

  const { interval } = get_report_url();
  let date_format = $derived(get_date_format($interval, $fiscal_year_end));

  const tooltip = get_chart_tooltip();

  let x_start = $state(0);
  let x_current = $state(0);
  let active_pointer_id = $state<number>();
  /** The node that the tooltip currently shows the content for. */
  let tooltip_node: unknown;

  let active = $derived(
    active_pointer_id != null && Math.abs(x_current - x_start) > DRAG_THRESHOLD,
  );

  function onpointerdown(event: PointerEvent) {
    if (
      active_pointer_id != null ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }
    [x_start] = pointer(event);
    x_current = x_start;
    active_pointer_id = event.pointerId;
    event.preventDefault();
  }

  const show_tooltip_on_click_or_tap: MouseEventHandler<SVGGElement> = (
    event,
  ) => {
    if (find == null) {
      return;
    }
    const res = find(...pointer(event));
    const matrix = event.currentTarget.getCTM();
    if (res && matrix) {
      const [x, y, node, content] = res;
      const point = new DOMPoint(x, y).matrixTransform(matrix);
      if (node !== tooltip_node) {
        tooltip.content(content());
        tooltip_node = node;
      }
      tooltip.position(point.x, point.y);
    } else {
      tooltip.hide();
      tooltip_node = undefined;
    }
  };

  const onpointermove: PointerEventHandler<SVGGElement> = (event) => {
    show_tooltip_on_click_or_tap(event);
    if (event.pointerId === active_pointer_id) {
      [x_current] = pointer(event);
    }
  };

  function onpointerup(event: PointerEvent) {
    if (event.pointerId !== active_pointer_id) {
      return;
    }
    if (active) {
      const [x_end] = pointer(event);
      const start_date = invert(Math.min(x_start, x_end));
      const end_date = invert(Math.max(x_start, x_end));
      const start = date_format(start_date);
      const end = date_format(end_date);
      const time_filter = start === end ? start : `${start} - ${end}`;
      router.set_search_param("time", time_filter);
    }
    active_pointer_id = undefined;
  }

  function onpointerleave() {
    // Cancel when leaving the container element
    active_pointer_id = undefined;
    tooltip.hide();
    tooltip_node = undefined;
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<g
  class={{ active }}
  role="application"
  {transform}
  onclick={show_tooltip_on_click_or_tap}
  {onpointerdown}
  {onpointermove}
  {onpointerleave}
  {onpointerup}
>
  {@render children()}
  {#if active}
    <rect
      x={Math.min(x_start, x_current)}
      y="0"
      {height}
      width={Math.abs(x_current - x_start)}
    />
  {/if}
</g>

<style>
  g {
    pointer-events: all;
    touch-action: pan-y pinch-zoom;
  }

  g.active {
    cursor: ew-resize;
  }

  rect {
    opacity: 0.1;
    fill: var(--text-color);
  }
</style>
