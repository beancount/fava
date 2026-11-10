<script lang="ts">
  import type { Balance } from "../../../entries/index.ts";
  import { url_for_account } from "../../../helpers.ts";
  import { ctx } from "../../../stores/format.ts";
  import { currency_name } from "../../../stores/index.ts";
  import type { Inventory } from "../entry.ts";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Balance;
    balance: Inventory | undefined;
  }

  let { entry, balance }: Props = $props();

  let accumulated = $derived(
    entry.diff_amount ? entry.amount.num + entry.diff_amount.num : null,
  );
</script>

<JournalEntryBase {entry} cls="balance" flag="Bal" {balance}>
  {#snippet description()}
    <a href={$url_for_account(entry.account)}>{entry.account}</a>
  {/snippet}
  {#snippet amounts()}
    <span
      class={["num asserted", entry.diff_amount && "pending"]}
      title={$currency_name(entry.amount.currency)}
    >
      {entry.amount.str($ctx)}
    </span>
    {#if entry.diff_amount}
      <span
        class="change num"
        title={$currency_name(entry.diff_amount.currency)}
      >
        {entry.diff_amount.str($ctx)}
      </span>
    {:else}
      <span class="change num"></span>
    {/if}
    {#if !balance}
      {#if accumulated != null}
        <span class="num" title={$currency_name(entry.amount.currency)}>
          {$ctx.amount(accumulated, entry.amount.currency)}
        </span>
      {:else}
        <span class="num"></span>
      {/if}
    {/if}
  {/snippet}
</JournalEntryBase>

<style>
  :global(.journal .asserted) {
    background-color: var(--entry-background);
  }
</style>
