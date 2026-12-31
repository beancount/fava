<!--
  @component
  An input to select one of the queries that are stored in the Beancount file.
-->
<script lang="ts">
  import AutocompleteInput from "../../components/AutocompleteInput.svelte";
  import { _ } from "../../i18n.ts";
  import { ledger_data } from "../../stores/index.ts";

  interface Props {
    /** Handler to call with the query string of the selected query. */
    onselect: (query_string: string) => void;
  }

  let { onselect }: Props = $props();

  let value = $state.raw("");
  let user_queries = $derived($ledger_data.user_queries);
  let names = $derived([...new Set(user_queries.map((q) => q.name))]);

  function select() {
    const query = user_queries.find((q) => q.name === value);
    if (query) {
      value = "";
      onselect(query.query_string);
    }
  }
</script>

{#if names.length}
  <div>
    <AutocompleteInput
      bind:value
      placeholder={_("Select a stored query")}
      suggestions={names}
      onselect={select}
      onenter={select}
    />
  </div>
{/if}

<style>
  div {
    --autocomplete-wrapper-flex: 0 1 20em;
    display: flex;
    margin-bottom: 0.5em;
  }
</style>
