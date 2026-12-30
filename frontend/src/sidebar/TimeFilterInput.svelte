<!--
  @component
  The input for the time filter, with links to the previous and next period.

  The time filter is validated by the backend, while typing and on submit.
-->
<script lang="ts">
  import { tick } from "svelte";
  import { SvelteMap } from "svelte/reactivity";

  import { get_time_filter } from "../api/index.ts";
  import type { TimeFilterCheckResult } from "../api/validators.ts";
  import { url_for_time_filter } from "../charts/helpers.ts";
  import AutocompleteInput from "../components/AutocompleteInput.svelte";
  import { _ } from "../i18n.ts";
  import { log_error } from "../log.ts";
  import { notify_err } from "../notifications.ts";
  import { router } from "../router.ts";
  import { time_filter } from "../stores/filters.ts";
  import { years } from "../stores/index.ts";

  /** The entered value, which is reset if the time filter changes. */
  let value = $derived($time_filter);
  let input = $state.raw<{ report_validity: () => void }>();

  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const requests = new Map<string, Promise<TimeFilterCheckResult>>();
  const results = new SvelteMap<string, TimeFilterCheckResult>();

  const current = $derived(results.get($time_filter));
  const previous = $derived(
    current?.is_ok === true ? current.value.previous : null,
  );
  const next = $derived(current?.is_ok === true ? current.value.next : null);

  async function check(time: string) {
    if (!time) {
      return null;
    }
    const request = requests.get(time) ?? get_time_filter({ time });
    requests.set(time, request);
    try {
      const info = await request;
      results.set(time, info);
      return info;
    } catch (error) {
      requests.delete(time);
      throw error;
    }
  }

  // Validate while typing and update the links for the current time filter.
  $effect(() => {
    check(value).catch(log_error);
  });

  async function submit(time: string) {
    try {
      const info = await check(time);
      if (time === value) {
        if (info?.is_err !== true) {
          router.set_search_param("time", time);
        } else {
          await tick();
          input?.report_validity();
        }
      }
    } catch (error) {
      notify_err(error);
    }
  }
</script>

<span>
  {#if previous != null}
    <a
      href={$url_for_time_filter(previous)}
      title={previous}
      aria-label={_("Previous")}
    >
      ‹
    </a>
  {/if}
  <AutocompleteInput
    bind:value
    bind:this={input}
    placeholder={_("Time")}
    suggestions={$years}
    key="f t"
    clear_button={true}
    set_size={true}
    check_validity={(time: string) => {
      const info = results.get(time);
      return info?.is_err === true ? info.error : "";
    }}
    onchange={(time: string) => {
      if (time !== $time_filter) {
        void submit(time);
      }
    }}
  />
  {#if next != null}
    <a href={$url_for_time_filter(next)} title={next} aria-label={_("Next")}>
      ›
    </a>
  {/if}
</span>

<style>
  span {
    display: flex;
    align-items: center;
  }

  a {
    padding: 4px 8px;
    font-size: 1.25em;
    line-height: 1;
    color: var(--header-placeholder-color);
  }

  a:hover,
  a:focus-visible {
    color: var(--header-color);
  }

  @media print {
    a {
      display: none;
    }
  }
</style>
