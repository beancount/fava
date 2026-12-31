<!--
    @component
    Button to show or hide accounts with zero balance in the account trees.
-->
<script lang="ts">
  import { _ } from "../i18n.ts";
  import { keyboard_shortcut } from "../keyboard-shortcuts.ts";
  import {
    show_zero_balance_accounts,
    toggle_zero_balance_accounts,
  } from "../stores/accounts.ts";
</script>

<button
  type="button"
  class={{ inactive: !$show_zero_balance_accounts }}
  aria-pressed={$show_zero_balance_accounts}
  title={_("Toggle accounts with zero balance")}
  onclick={toggle_zero_balance_accounts}
  {@attach keyboard_shortcut("z")}
>
  {_("Zero balance")}
</button>

<style>
  @media print {
    button {
      display: none;
    }
  }
</style>
