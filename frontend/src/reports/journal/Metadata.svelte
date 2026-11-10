<!--
  @component
  The metadata of an entry or posting.
-->
<script lang="ts">
  import type { EntryMetadata } from "../../entries/metadata.ts";
  import { url_for_raw } from "../../helpers.ts";
  import { exact_match, filter_url } from "./filter.ts";

  interface Props {
    /** The metadata to show. */
    meta: EntryMetadata;
    /** The hash of the entry, for linking to statements in the metadata. */
    entry_hash: string;
    /** Whether this is the metadata of a posting. */
    posting?: boolean;
  }

  let { meta, entry_hash, posting = false }: Props = $props();

  let items = $derived(meta.entries_str());

  const filter_href = (expr: string) =>
    $filter_url(posting ? `any(${expr})` : expr);
</script>

{#if items.length}
  <dl class="metadata">
    {#each items as [key, value] (key)}
      <dt>
        <a class="filter" href={filter_href(`${key}:""`)}>{key}:</a>
      </dt>
      <dd>
        {#if value == null}
          <!-- No value to show or filter for. -->
        {:else if key.startsWith("document")}
          <a
            target="_blank"
            href={$url_for_raw("statement/", { entry_hash, key })}
          >
            {value}
          </a>
        {:else if value.startsWith("http://") || value.startsWith("https://")}
          <a target="_blank" rel="noreferrer" href={value}>
            {value}
          </a>
        {:else}
          <a class="filter" href={filter_href(`${key}:${exact_match(value)}`)}>
            {value}
          </a>
        {/if}
      </dd>
    {/each}
  </dl>
{/if}

<style>
  :global {
    .journal .metadata {
      display: grid;
      grid-template-columns: minmax(6rem, max-content) 1fr;
      padding-left: 9rem;
      font-size: 0.9em;
      border-bottom: thin solid var(--table-border);

      dt,
      dd {
        padding: 2px 3px;
        margin: 0;
      }

      dt {
        color: var(--journal-metadata);
      }

      a {
        font-family: var(--font-family-monospaced);
        font-size: 0.9em;
      }

      .filter {
        font: inherit;
        color: inherit;
      }
    }

    @media (width <= 767px) {
      .journal .metadata {
        padding-left: initial;
      }
    }
  }
</style>
