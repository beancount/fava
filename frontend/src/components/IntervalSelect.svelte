<script lang="ts">
  import { _ } from "../i18n.ts";
  import {
    DEFAULT_INTERVAL,
    get_interval,
    interval_label,
  } from "../lib/interval.ts";
  import { current_url } from "../reports/report-url.ts";
  import { router } from "../router.ts";
  import { fiscal_year_end } from "../stores/fava_options.ts";
  import SelectCombobox from "./SelectCombobox.svelte";

  // Match the value in the URL bar, before the new data might have loaded.
  const { interval } = current_url;
</script>

<SelectCombobox
  label={_("Interval")}
  bind:value={
    () => $interval,
    (value: string) => {
      router.set_search_param(
        "interval",
        value === DEFAULT_INTERVAL ? "" : value,
      );
    }
  }
  options={$fiscal_year_end.available_intervals}
  description={(o: string) => interval_label(get_interval(o, $fiscal_year_end))}
/>
