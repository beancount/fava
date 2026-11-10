<script lang="ts">
  import type { Query } from "../../../entries/index.ts";
  import { url_for } from "../../../helpers.ts";
  import type { Inventory } from "../entry.ts";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Query;
    balance: Inventory | undefined;
  }

  let { entry, balance }: Props = $props();
</script>

<JournalEntryBase {entry} cls="query" flag="Que" {balance}>
  {#snippet description()}
    <a href={$url_for("query/", { query_string: `run "${entry.name}"` })}>
      {entry.name}
    </a>
  {/snippet}
</JournalEntryBase>
