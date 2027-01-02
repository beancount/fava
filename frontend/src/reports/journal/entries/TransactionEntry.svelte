<script lang="ts">
  import type { Transaction } from "../../../entries/index.ts";
  import { flag_to_type, type Inventory } from "../entry.ts";
  import { exact_match, filter_url } from "../filter.ts";
  import InventorySvelte from "../Inventory.svelte";
  import Postings from "../Postings.svelte";
  import TagsLinks from "../TagsLinks.svelte";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Transaction;
    change: Inventory | undefined;
    balance: Inventory | undefined;
    /** Whether the entry is selected (only selectable if `onselect` is given). */
    selected?: boolean | undefined;
    /** Toggle the selection of this entry. */
    onselect?: (() => void) | undefined;
  }

  let { entry, change, balance, selected, onselect }: Props = $props();
</script>

<JournalEntryBase
  {entry}
  cls={[
    "transaction",
    flag_to_type(entry.flag),
    selected === true && "selected",
  ]}
  flag={entry.flag}
  {balance}
  selected={onselect ? (selected ?? false) : null}
  {onselect}
>
  {#snippet description()}
    {#if entry.payee}
      <a class="payee" href={$filter_url(`payee:${exact_match(entry.payee)}`)}>
        {entry.payee}
      </a>
      {#if entry.narration}
        <span class="separator"></span>
      {/if}
    {/if}
    {entry.narration}
    <TagsLinks tags={entry.tags} links={entry.links} />
  {/snippet}
  {#snippet amounts()}
    {#if change}
      <InventorySvelte inventory={change} class="change num" />
    {/if}
  {/snippet}
  {#snippet postings(show_metadata: boolean)}
    {#if entry.postings.length}
      <Postings {entry} {show_metadata} />
    {/if}
  {/snippet}
</JournalEntryBase>

<style>
  :global {
    .journal .transaction {
      .payee {
        font-weight: 500;
        color: inherit;
      }

      .separator::before {
        padding: 2px;
        margin: 0 3px;
        font-weight: 500;
        color: var(--text-color-lighter);
        content: "•";
      }
    }
  }
</style>
