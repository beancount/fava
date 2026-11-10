<!--
  @component
  A cell for the change or balance (in the account journal).
-->
<script lang="ts">
  import { ctx } from "../../stores/format.ts";
  import { currency_name } from "../../stores/index.ts";
  import type { Inventory } from "./entry.ts";

  interface Props {
    inventory: Inventory;
    class: string;
  }

  let { inventory, class: cls }: Props = $props();
</script>

<span class={cls}>
  {#each Object.entries(inventory) as [currency, number] (currency)}
    <span title={$currency_name(currency)}>
      {$ctx.amount(number, currency)}
    </span>
  {/each}
</span>

<style>
  span > span {
    display: block;
  }
</style>
