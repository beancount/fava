<script lang="ts">
  import IntervalSelect from "../components/IntervalSelect.svelte";
  import SelectCombobox from "../components/SelectCombobox.svelte";
  import { _, format } from "../i18n.ts";
  import { current_url } from "../reports/report-url.ts";
  import { router } from "../router.ts";
  import { conversions } from "../stores/chart.ts";

  // Match the value in the URL bar, before the new data might have loaded.
  const { conversion } = current_url;

  const conversion_description = (option: string) => {
    switch (option) {
      case "at_cost":
        return _("At Cost");
      case "at_value":
        return _("At Market Value");
      case "units":
        return _("Units");
      default:
        return format(_("Converted to %(currency)s"), { currency: option });
    }
  };

  const is_currency_conversion = (option: string) =>
    !["at_cost", "at_value", "units"].includes(option);
</script>

<SelectCombobox
  label={_("Conversion")}
  bind:value={
    () => $conversion,
    (value: string) => {
      router.set_search_param("conversion", value === "at_cost" ? "" : value);
    }
  }
  options={$conversions}
  description={conversion_description}
  multiple_select={is_currency_conversion}
/>
<IntervalSelect />
