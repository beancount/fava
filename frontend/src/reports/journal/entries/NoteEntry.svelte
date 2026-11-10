<script lang="ts">
  import type { Note } from "../../../entries/index.ts";
  import type { Inventory } from "../entry.ts";
  import TagsLinks from "../TagsLinks.svelte";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Note;
    balance: Inventory | undefined;
  }

  let { entry, balance }: Props = $props();
</script>

<JournalEntryBase {entry} cls="note" flag="Note" {balance}>
  {#snippet description()}
    {entry.comment}
    <TagsLinks tags={entry.tags} links={entry.links} />
  {/snippet}
</JournalEntryBase>
