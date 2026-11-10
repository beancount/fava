<script lang="ts">
  import type { Close } from "../../../entries/index.ts";
  import { url_for_account } from "../../../helpers.ts";
  import type { Inventory } from "../entry.ts";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Close;
    balance: Inventory | undefined;
  }

  let { entry, balance }: Props = $props();
</script>

<JournalEntryBase {entry} cls="close" flag="Close" {balance}>
  {#snippet description()}
    <a href={$url_for_account(entry.account)}>{entry.account}</a>
  {/snippet}
</JournalEntryBase>
