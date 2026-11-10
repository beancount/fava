<script lang="ts">
  import type { Open } from "../../../entries/index.ts";
  import { url_for_account } from "../../../helpers.ts";
  import type { Inventory } from "../entry.ts";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Open;
    balance: Inventory | undefined;
  }

  let { entry, balance }: Props = $props();
</script>

<JournalEntryBase {entry} cls="open" flag="Open" {balance}>
  {#snippet description()}
    <a href={$url_for_account(entry.account)}>{entry.account}</a>
  {/snippet}
</JournalEntryBase>
