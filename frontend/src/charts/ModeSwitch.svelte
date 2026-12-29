<script lang="ts" generics="T extends string">
  import type { LocalStoreSyncedStore } from "../lib/store.ts";

  interface Props {
    /** The store to show a switch for. */
    store: LocalStoreSyncedStore<T>;
  }

  let { store }: Props = $props();
</script>

<span>
  {#each store.values() as [option, name] (option)}
    <label class={["button", $store !== option && "muted"]}>
      <input type="radio" bind:group={$store} value={option} />
      {name}
    </label>
  {/each}
</span>

<style>
  input {
    display: none;
  }

  @media print {
    label {
      display: none;
    }
  }

  label + label {
    margin-left: 0.125rem;
  }
</style>
