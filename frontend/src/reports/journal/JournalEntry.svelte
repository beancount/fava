<!--
  @component
  A single entry in the journal, rendered by the component for its type, or a
  group heading.

  Commodity, Event, and Price entries are not part of journals (the backend
  does not send them).
-->
<script lang="ts">
  import BalanceEntry from "./entries/BalanceEntry.svelte";
  import CloseEntry from "./entries/CloseEntry.svelte";
  import CustomEntry from "./entries/CustomEntry.svelte";
  import DocumentEntry from "./entries/DocumentEntry.svelte";
  import NoteEntry from "./entries/NoteEntry.svelte";
  import OpenEntry from "./entries/OpenEntry.svelte";
  import PadEntry from "./entries/PadEntry.svelte";
  import QueryEntry from "./entries/QueryEntry.svelte";
  import TransactionEntry from "./entries/TransactionEntry.svelte";
  import type { JournalItem } from "./group.ts";
  import JournalGroupHeading from "./JournalGroupHeading.svelte";

  interface Props {
    /** Whether the entry is selected (transactions only). */
    selected?: boolean | undefined;
    /** Toggle the selection of the entry (transactions only). */
    onselect?: (() => void) | undefined;
  }

  let { entry, change, balance, selected, onselect }: JournalItem & Props =
    $props();
</script>

{#if entry.t === "Transaction"}
  <TransactionEntry {entry} {change} {balance} {selected} {onselect} />
{:else if entry.t === "group"}
  <JournalGroupHeading {entry} {change} {balance} />
{:else if entry.t === "Balance"}
  <BalanceEntry {entry} {balance} />
{:else if entry.t === "Close"}
  <CloseEntry {entry} {balance} />
{:else if entry.t === "Custom"}
  <CustomEntry {entry} {balance} />
{:else if entry.t === "Document"}
  <DocumentEntry {entry} {balance} />
{:else if entry.t === "Note"}
  <NoteEntry {entry} {balance} />
{:else if entry.t === "Open"}
  <OpenEntry {entry} {balance} />
{:else if entry.t === "Pad"}
  <PadEntry {entry} {balance} />
{:else if entry.t === "Query"}
  <QueryEntry {entry} {balance} />
{/if}
