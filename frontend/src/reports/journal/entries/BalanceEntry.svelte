<script lang="ts">
  import type { Balance } from "../../../entries/index.ts";
  import { url_for_account } from "../../../helpers.ts";
  import { ctx } from "../../../stores/format.ts";
  import Amount from "../Amount.svelte";
  import type { Inventory } from "../entry.ts";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Balance;
    balance: Inventory | null;
  }

  let { entry, balance }: Props = $props();

  let accumulated = $derived(
    entry.diff_amount ? entry.amount.num + entry.diff_amount.num : null,
  );
</script>

<JournalEntryBase {entry} cls="balance" flag="Bal" {balance}>
  {#snippet description()}
    <a href={$url_for_account(entry.account)}>{entry.account}</a>
    {#if accumulated != null}
      <span class="spacer"></span>
      accumulated
      <span class="num">
        {$ctx.amount(accumulated, entry.amount.currency)}
      </span>
    {/if}
  {/snippet}
  {#snippet amounts()}
    {#if entry.diff_amount}
      <Amount amount={entry.amount} class="num bal pending" />
      <Amount amount={entry.diff_amount} class="change num bal pending" />
    {:else}
      <Amount amount={entry.amount} class="num bal" />
      <span class="change num"></span>
    {/if}
    {#if !balance}
      <span class="change num"></span>
    {/if}
  {/snippet}
</JournalEntryBase>
