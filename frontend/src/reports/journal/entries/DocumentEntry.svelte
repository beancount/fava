<script lang="ts">
  import type { Document } from "../../../entries/index.ts";
  import { url_for_account, url_for_raw } from "../../../helpers.ts";
  import { basename } from "../../../lib/paths.ts";
  import type { Inventory } from "../entry.ts";
  import TagsLinks from "../TagsLinks.svelte";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Document;
    balance: Inventory | undefined;
  }

  let { entry, balance }: Props = $props();
</script>

<JournalEntryBase {entry} cls="document" flag="Doc" {balance}>
  {#snippet description()}
    <a href={$url_for_account(entry.account)}>{entry.account}</a>
    <a
      class="filename"
      target="_blank"
      href={$url_for_raw("document/", { filename: entry.filename })}
    >
      {basename(entry.filename)}
    </a>
    <TagsLinks tags={entry.tags} links={entry.links} />
  {/snippet}
</JournalEntryBase>

<style>
  :global(.journal .filename) {
    margin-left: 1em;
    font-family: var(--font-family-monospaced);
    font-size: 0.9em;
  }
</style>
