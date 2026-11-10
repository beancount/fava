<script lang="ts">
  import type { Note } from "../../../entries/index.ts";
  import type { Inventory } from "../entry.ts";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Note;
    balance: Inventory | null;
  }

  let { entry, balance }: Props = $props();
</script>

<JournalEntryBase {entry} cls="note" flag="Note" {balance}>
  {#snippet description()}
    {entry.comment}
  {/snippet}
</JournalEntryBase>
