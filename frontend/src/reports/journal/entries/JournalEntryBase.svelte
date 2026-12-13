<!--
  @component
  The layout shared by all entries in the journal. The entry type specific
  components fill the description and (optionally) amount columns.

  The entry type and subtype (passed as `cls`) are set as classes on the `<li>`
  for styling.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";

  import type { Entry } from "../../../entries/index.ts";
  import {
    journal_show_metadata,
    journal_show_postings,
  } from "../../../stores/journal.ts";
  import type { Inventory } from "../entry.ts";
  import Indicators from "../Indicators.svelte";
  import InventorySvelte from "../Inventory.svelte";
  import Metadata from "../Metadata.svelte";

  interface Props {
    entry: Entry;
    /** The class(es) for the entry type (and subtype). */
    cls: ClassValue;
    /** The text in the flag column. */
    flag: string;
    /** The balance of the account (only in account journals). */
    balance: Inventory | undefined;
    /** The content of the description column. */
    description: Snippet;
    /** Additional number columns (before the balance column). */
    amounts?: Snippet;
    /** The postings (only rendered if shown), with whether to show their metadata. */
    postings?: Snippet<[show_metadata: boolean]>;
  }

  let { entry, cls, flag, balance, description, amounts, postings }: Props =
    $props();

  /** Whether the postings and metadata were toggled for just this entry. */
  let expanded = $state(false);
  let show_metadata = $derived(expanded || $journal_show_metadata);
  let show_postings = $derived(expanded || $journal_show_postings);
</script>

<li class={cls}>
  <p>
    <a class="datecell" href="#context-{entry.entry_hash}">{entry.date}</a>
    <span class="flag">{flag}</span>
    <span class={["description", show_postings && "wrap"]}>
      {@render description()}
    </span>
    <Indicators
      {entry}
      toggle={() => {
        expanded = !expanded;
      }}
    />
    {@render amounts?.()}
    {#if balance}
      <InventorySvelte inventory={balance} class="num" />
    {/if}
  </p>
  {#if show_metadata}
    <Metadata meta={entry.meta} entry_hash={entry.entry_hash} />
  {/if}
  {#if show_postings}
    {@render postings?.(show_metadata)}
  {/if}
</li>

<style>
  :global {
    .journal > li:not(.head, .group):hover {
      background: var(--journal-hover-highlight);
    }

    /* Show the full description if the postings are shown. */
    .journal .description.wrap {
      white-space: normal;
    }
  }
</style>
