<script lang="ts">
  import { day } from "../format.ts";
  import { url_for_account } from "../helpers.ts";
  import { ancestors, leaf } from "../lib/account.ts";
  import { account_details } from "../stores/index.ts";
  import AccountIndicator from "./AccountIndicator.svelte";

  interface Props {
    account: string;
  }

  let { account }: Props = $props();

  let parts = $derived(ancestors(account));
  let details = $derived($account_details[account]);
  let last = $derived(details?.last_entry);
</script>

<span class="droptarget" data-account-name={account}>
  {#each parts as name, index (index)}
    <a href={$url_for_account(name)} title={name}>
      {leaf(name)}
    </a>{#if index < parts.length - 1}:{/if}
  {/each}
  <AccountIndicator {account} />
  {#if last}
    <span class="last-activity">
      (Last entry: <a href="#context-{last.entry_hash}">{day(last.date)}</a>)
    </span>
  {/if}
</span>

<style>
  a {
    color: unset;
  }

  .droptarget {
    padding: 0.6em;
    margin-left: -0.6em;
  }

  .last-activity {
    display: inline-block;
    margin-left: 10px;
    font-size: 12px;
    font-weight: normal;
    opacity: 0.8;
  }
</style>
