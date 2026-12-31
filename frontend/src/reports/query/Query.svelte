<script lang="ts">
  import { onMount } from "svelte";
  import { derived } from "svelte/store";

  import { get_query } from "../../api/index.ts";
  import { err, ok, type Result } from "../../lib/result.ts";
  import { log_error } from "../../log.ts";
  import { router } from "../../router.ts";
  import { query_shell_history } from "../../stores/query.ts";
  import { get_report_url } from "../report-url.ts";
  import type { QueryReportProps } from "./index.ts";
  import QueryBox from "./QueryBox.svelte";
  import QueryEditor from "./QueryEditor.svelte";
  import type { QueryResult } from "./query_table.ts";
  import StoredQueries from "./StoredQueries.svelte";

  let { codemirror_bql }: QueryReportProps = $props();

  /** The current query string in the editor. */
  let query_string = $state.raw("");
  /** The currently loaded results. */
  let results: Record<string, Result<QueryResult, string>> = $state({});
  /** The toggle states of the individual boxes. */
  const is_open: Record<string, boolean> = $state({});

  const report_url = get_report_url();
  const url_query_string = report_url.param("query_string");
  /** The filters of the report, to run the queries with. */
  const filters = derived(
    [
      report_url.param("time"),
      report_url.param("account"),
      report_url.param("filter"),
    ],
    ([time, account, filter]) => ({ time, account, filter }),
  );

  onMount(() =>
    url_query_string.subscribe(($url_query_string) => {
      // Set the query string to the value from the URL query if that changes (e.g. on navigation).
      if ($url_query_string !== query_string) {
        query_string = $url_query_string;
        submit();
      }
    }),
  );

  onMount(() =>
    filters.subscribe(() => {
      rerun_all_open();
    }),
  );

  /** Submit the current query and load the result for it. */
  function submit() {
    const query = query_string;
    if (!query) {
      return;
    }
    if (query.trim().toUpperCase() === "CLEAR") {
      query_shell_history.clear();
      query_string = "";
      router.set_search_param("query_string", "");
      return;
    }
    query_shell_history.add(query);
    router.set_search_param("query_string", query);
    get_query({ query_string: query, ...$filters })
      .then(
        (res) => ok(res),
        (error: unknown) =>
          err(error instanceof Error ? error.message : "INTERNAL ERROR"),
      )
      .then((res) => {
        results[query] = res;
        is_open[query] = true;
        document.querySelector("article")?.scroll(0, 0);
      })
      .catch(log_error);
  }

  /* Re-run all open queries on global filter change. */
  function rerun_all_open() {
    const to_rerun = Object.entries(is_open)
      .filter(([, is_open]) => is_open)
      .map(([query]) => query);
    results = {};
    for (const query of to_rerun) {
      get_query({ query_string: query, ...$filters })
        .then(
          (res) => ok(res),
          (error: unknown) =>
            err(error instanceof Error ? error.message : "INTERNAL ERROR"),
        )
        .then((res) => {
          results[query] = res;
        })
        .catch(log_error);
    }
  }

  /** Delete the given query from the history and potentially clear it from the form. */
  function delete_item(query: string) {
    query_shell_history.remove(query);
    if (query_string === query) {
      query_string = "";
      router.set_search_param("query_string", "");
    }
  }
</script>

<StoredQueries
  onselect={(query: string) => {
    query_string = query;
    submit();
  }}
/>
<QueryEditor bind:value={query_string} {submit} {codemirror_bql} />
{#each $query_shell_history as query (query)}
  <QueryBox
    {query}
    result={results[query]}
    bind:open={is_open[query]}
    onselect={() => {
      query_string = query;
      submit();
    }}
    ondelete={() => {
      delete_item(query);
    }}
    {codemirror_bql}
  />
{/each}
