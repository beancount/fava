<script lang="ts">
  import type { JournalRow } from "../src/reports/journal/entry.ts";
  import JournalTable from "../src/reports/journal/JournalTable.svelte";

  interface Props {
    rows: JournalRow[];
  }

  let { rows }: Props = $props();

  let account = $state("Assets:Cash");

  /** Change the account, as navigation to a different account journal would. */
  export function set_account(value: string): void {
    account = value;
  }
</script>

<JournalTable {rows} fetched_order="asc" {account} />
