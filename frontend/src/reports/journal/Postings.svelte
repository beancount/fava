<!--
  @component
  The postings of a transaction in the journal.
-->
<script lang="ts">
  import type { Transaction } from "../../entries/index.ts";
  import { url_for_account } from "../../helpers.ts";
  import { ctx } from "../../stores/format.ts";
  import Amount from "./Amount.svelte";
  import { flag_to_type } from "./entry.ts";
  import Metadata from "./Metadata.svelte";

  interface Props {
    entry: Transaction;
    /** Whether to show the metadata of the postings. */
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
        <!-- These are shown with the same precision as in the input file. -->
        <span class="num">
          {#if units}
            {$ctx.raw(units.number)} {units.currency}
          {/if}
        </span>
        <span class="num">
          {#if cost}
            {cost.str($ctx, true)}
          {/if}
        </span>
        {#if price}
          <Amount amount={price} />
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
  .postings {
    font-size: 0.9em;
    background-color: var(--journal-postings);
    opacity: 0.8;
  }

  /* In place of the (empty) date column. */
  p {
    border-left: 6rem solid var(--entry-background, transparent);
  }

  /* The price is rendered by the Amount component. */
  .postings :global(.num) {
    overflow: auto;
    line-height: 1rem;
  }

  @media (width <= 767px) {
    p {
      border-left: none;
    }

    .postings .flag {
      display: none;
    }

    .postings .description {
      flex-grow: 1;
      order: inherit;
      width: inherit;
    }
  }
</style>
