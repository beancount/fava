<script lang="ts">
  import { ctx } from "../stores/format.ts";

  interface Props {
    /** Difference to show. */
    diff: number;
    /** Number to show on hover. */
    num: number;
    /** The currency that both numbers are in. */
    currency: string;
    /** Show the difference beside its value. */
    inline?: boolean;
  }

  let { diff, num, currency, inline = false }: Props = $props();
  let positive = $derived(diff > 0);
</script>

{#if !inline}<br />{/if}
<span class={{ positive }} title={$ctx.amount(num, currency)}>
  ({positive ? "+" : "-"}{$ctx.num(Math.abs(diff), currency)})
</span>

<style>
  span {
    margin-right: 3px;
    font-size: 0.9em;
    color: var(--diff-negative);
    white-space: nowrap;
  }

  .positive {
    color: var(--diff-positive);
  }
</style>
