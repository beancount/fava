<script lang="ts">
  import { getAbortSignal } from "svelte";

  import { shallow_equal } from "../../lib/equals.ts";
  import { log_error } from "../../log.ts";
  import { is_loading, loading_state } from "../../router.ts";
  import type { SortOrder } from "../../sort/index.ts";
  import {
    journal_show,
    journal_show_postings,
    journal_sort,
  } from "../../stores/journal.ts";
  import { journal_ondragenter } from "./dragenter.ts";
  import { is_shown, type JournalRow } from "./entry.ts";
  import JournalEntry from "./JournalEntry.svelte";
  import JournalFilters from "./JournalFilters.svelte";
  import JournalHeaders from "./JournalHeaders.svelte";
  import type { JournalSortColumn } from "./sort.ts";
  import { sort_journal } from "./sort.ts";

  interface Props {
    /** The rows of the first page. */
    rows: readonly JournalRow[];
    /** The rows of all further pages (which are appended once loaded). */
    more_rows?: Promise<readonly JournalRow[]> | null;
    /** The date-wise order that the rows were fetched in. */
    fetched_order: SortOrder;
    /** The account of this journal, if this is an account journal. */
    account?: string | null;
  }

  let {
    rows,
    more_rows = null,
    fetched_order,
    account = null,
  }: Props = $props();

  let show = $derived(new Set($journal_show));

  let all_rows = $derived(rows);

  $effect(() => {
    if (more_rows != null) {
      const signal = getAbortSignal();
      loading_state
        .run(async () => {
          const rows = await more_rows;
          if (!signal.aborted) {
            all_rows = [...all_rows, ...rows];
          }
        })
        .catch(log_error);
    }
  });

  // Sort before filtering, so that toggling entry types does not re-sort.
  let sorted_rows = $derived(sort_journal(all_rows, $journal_sort));
  let shown_rows = $derived(
    sorted_rows.filter((row) => is_shown(row.entry, show)),
  );

  /** Whether to show the rows in reverse (see `sort_journal`). */
  let reversed = $derived(
    $journal_sort[0] === "date" && $journal_sort[1] !== fetched_order,
  );
</script>

<JournalFilters />
<JournalHeaders
  disabled={$is_loading}
  show_change_and_balance={account != null}
  set_sort_column={(column: JournalSortColumn) => {
    $journal_sort = [
      column,
      shallow_equal($journal_sort, [column, "asc"]) ? "desc" : "asc",
    ];
  }}
/>
<ol
  ondragenter={(event) => {
    journal_ondragenter(event, account, all_rows);
  }}
  class={[
    "flex-table",
    "journal",
    $journal_show_postings && "show-postings",
    reversed && "reversed",
  ]}
>
  {#each shown_rows as row (row)}
    <JournalEntry {row} />
  {/each}
</ol>
