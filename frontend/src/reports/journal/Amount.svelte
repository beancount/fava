<!--
  @component
  An amount, formatted with the precision of the currency.
-->
<script lang="ts">
  import type { Amount } from "../../entries/amount.ts";
  import { ctx } from "../../stores/format.ts";
  import { currency_name } from "../../stores/index.ts";

  interface Props {
    amount: Amount;
    class?: string;
  }

  let { amount, class: cls = "num" }: Props = $props();
</script>

<span class={cls} title={$currency_name(amount.currency)}>
  {amount.str($ctx)}
</span>
