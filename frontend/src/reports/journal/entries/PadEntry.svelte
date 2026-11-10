<script lang="ts">
  import type { Pad } from "../../../entries/index.ts";
  import { url_for_account } from "../../../helpers.ts";
  import { _ } from "../../../i18n.ts";
  import type { Inventory } from "../entry.ts";
  import JournalEntryBase from "./JournalEntryBase.svelte";

  interface Props {
    entry: Pad;
    balance: Inventory | undefined;
  }

  let { entry, balance }: Props = $props();
</script>

<JournalEntryBase {entry} cls="pad" flag="Pad" {balance}>
  {#snippet description()}
    <a href={$url_for_account(entry.account)}>{entry.account}</a>
    {_("from")}
    <a href={$url_for_account(entry.source_account)}>{entry.source_account}</a>
  {/snippet}
</JournalEntryBase>
