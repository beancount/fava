<script lang="ts">
  import ModeSwitch from "../../charts/ModeSwitch.svelte";
  import { url_for } from "../../helpers.ts";
  import { _ } from "../../i18n.ts";
  import { color_scheme } from "../../stores/color_scheme.ts";
  import { theme } from "../../stores/theme.ts";
  import type { OptionsReportProps } from "./index.ts";
  import OptionsTable from "./OptionsTable.svelte";

  let { fava_options, beancount_options }: OptionsReportProps = $props();
</script>

<h2>{_("Theme")}</h2>
<p>
  <ModeSwitch store={theme} />
</p>

<h2>
  {_("Color scheme")}
</h2>
<p>
  <ModeSwitch store={color_scheme} />
</p>

<h2>
  {_("Fava options")}
  <a href={$url_for("help/options")}>({_("help")})</a>
</h2>
<OptionsTable options={fava_options} />

<h2>{_("Beancount options")}</h2>
<OptionsTable options={beancount_options} />
