<script lang="ts">
  import { Amount } from "../../../entries/amount.ts";
  import type { Custom, CustomValue } from "../../../entries/index.ts";
  import { url_for_account } from "../../../helpers.ts";
  import AmountSvelte from "../Amount.svelte";
  import type { Inventory } from "../entry.ts";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Custom;
    balance: Inventory | null;
  }

  let { entry, balance }: Props = $props();
</script>

{#snippet custom_value(value: CustomValue)}
  {#if typeof value === "string"}
    "{value}"
  {:else if typeof value === "boolean"}
    {value ? "True" : "False"}
  {:else if value.t === "Account"}
    <a href={$url_for_account(value.value)}>{value.value}</a>
  {:else if value.t === "Amount"}
    <AmountSvelte amount={new Amount(value.number, value.currency)} />
  {:else}
    {value.value}
  {/if}
{/snippet}

<JournalEntryBase
  {entry}
  cls={["custom", entry.type === "budget" && "budget"]}
  flag="Cus"
  {balance}
>
  {#snippet description()}
    <strong>{entry.type}</strong>
    {#each entry.values as value, index (index)}
      &nbsp;{@render custom_value(value)}
    {/each}
  {/snippet}
</JournalEntryBase>
