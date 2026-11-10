<script lang="ts">
  import type { Custom } from "../../../entries/index.ts";
  import { meta_value_to_string } from "../../../entries/metadata.ts";
  import { url_for_account } from "../../../helpers.ts";
  import type { Inventory } from "../entry.ts";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Custom;
    balance: Inventory | undefined;
  }

  let { entry, balance }: Props = $props();
</script>

<JournalEntryBase
  {entry}
  cls={["custom", entry.type === "budget" && "budget"]}
  flag="Cus"
  {balance}
>
  {#snippet description()}
    <strong>{entry.type}</strong>
    {#each entry.values as value, index (index)}
      {#if typeof value === "object" && value.t === "Account"}
        <a class="custom-value" href={$url_for_account(value.value)}>
          {value.value}
        </a>
      {:else}
        <span class="custom-value">{meta_value_to_string(value)}</span>
      {/if}
    {/each}
  {/snippet}
</JournalEntryBase>

<style>
  :global(.journal .custom-value) {
    padding: 0 4px;
    margin-left: 4px;
    font-family: var(--font-family-monospaced);
    font-size: 0.9em;
    border: thin solid var(--table-border);
    border-radius: 3px;
  }
</style>
