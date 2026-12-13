<!--
  @component
  The postings of a transaction in the journal.
-->
<script lang="ts">
  import type { Transaction } from "../../entries/index.ts";
  import { url_for_account } from "../../helpers.ts";
  import { ctx } from "../../stores/format.ts";
  import { flag_to_type } from "./entry.ts";
  import Metadata from "./Metadata.svelte";

  interface Props {
    entry: Transaction;
    show_metadata: boolean;
  }

  let { entry, show_metadata }: Props = $props();
</script>

<ul class="postings">
  {#each entry.postings as { flag, account, units, cost, price, meta }, index (index)}
    <li class={flag ? flag_to_type(flag) : undefined}>
      <p>
        <span class="flag">{flag}</span>
        <span class="description">
          <a href={$url_for_account(account)}>{account}</a>
        </span>
        {#if units}
          <span class="num" title={units.str($ctx, true)}>
            {units.str($ctx)}
          </span>
        {:else}
          <span class="num"></span>
        {/if}
        {#if cost}
          <span class="num" title={cost.str($ctx, true)}>
            {cost.str($ctx)}
          </span>
        {:else}
          <span class="num"></span>
        {/if}
        {#if price}
          <span class="num" title={price.str($ctx, true)}>
            {price.str($ctx)}
          </span>
        {:else}
          <span class="num"></span>
        {/if}
      </p>
      {#if show_metadata}
        <Metadata {meta} entry_hash={entry.entry_hash} posting />
      {/if}
    </li>
  {/each}
</ul>

<style>
  :global {
    .journal .postings {
      font-size: 0.9em;
      background-color: var(--journal-postings);
      opacity: 0.8;

      p {
        /* In place of the (empty) date column. */
        &::before {
          flex-shrink: 0;
          width: 6rem;
          content: "";
          background-color: var(--entry-background, transparent);
        }

        .description {
          white-space: normal;
        }

        .num {
          overflow: auto;
          line-height: 1rem;
        }
      }
    }

    @media (width <= 767px) {
      .journal .postings {
        p {
          &::before {
            display: none;
          }

          .description {
            flex-grow: 1;
            order: inherit;
            width: inherit;
          }
        }
      }
    }
  }
</style>
