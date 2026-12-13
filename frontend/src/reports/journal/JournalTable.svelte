<script lang="ts">
  import { getAbortSignal } from "svelte";
  import { SvelteSet } from "svelte/reactivity";

  import { shallow_equal } from "../../lib/equals.ts";
  import { toggle } from "../../lib/set.ts";
  import { log_error } from "../../log.ts";
  import { is_loading, loading_state } from "../../router.ts";
  import type { SortOrder } from "../../sort/index.ts";
  import { fiscal_year_end } from "../../stores/fava_options.ts";
  import {
    journal_show_grouped,
    journal_show_set,
    journal_sort,
  } from "../../stores/journal.ts";
  import { get_report_url } from "../report-url.ts";
  import { journal_ondragenter } from "./dragenter.ts";
  import { is_shown, type JournalRow } from "./entry.ts";
  import { group_journal, set_collapsed_journal_groups } from "./group.ts";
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

  const collapsed = new SvelteSet<string>();
  set_collapsed_journal_groups({
    collapsed,
    toggle: (label) => {
      toggle(collapsed, label);
    },
  });

  const { interval } = get_report_url();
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
    sorted_rows.filter((row) => is_shown(row.entry, $journal_show_set)),
  );

  /** Whether to show the rows in reverse (see `sort_journal`). */
  let reversed = $derived(
    $journal_sort[0] === "date" && $journal_sort[1] !== fetched_order,
  );

  let groups = $derived(
    $journal_sort[0] === "date" && $journal_show_grouped
      ? group_journal(shown_rows, $interval, $fiscal_year_end, fetched_order)
      : null,
  );

  let items = $derived(
    groups != null
      ? groups.flatMap(({ heading, rows }) => {
          if (collapsed.has(heading.entry.label)) {
            return [heading];
          }
          return reversed ? [...rows, heading] : [heading, ...rows];
        })
      : shown_rows,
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
  class={["flex-table", "journal", reversed && "reversed"]}
>
  {#each items as item (item)}
    <JournalEntry {...item} />
  {/each}
</ol>
