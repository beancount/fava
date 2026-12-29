<script lang="ts" module>
  import IntervalSelect from "../../components/IntervalSelect.svelte";
  import { _, format } from "../../i18n.ts";
  import type { KeySpec } from "../../keyboard-shortcuts.ts";
  import { keyboard_shortcut } from "../../keyboard-shortcuts.ts";
  import { toggle } from "../../lib/set.ts";
  import { journal_show, journal_show_set } from "../../stores/journal.ts";

  const toggle_text = _("Toggle %(type)s entries");

  /**
   * This is the list of all toggle buttons to show.
   * For some entry types we have subtypes (like 'cleared' for 'transaction'),
   * which get special-cased in the toggle logic below.
   */
  const buttons: [
    type: string,
    button_text: string,
    title: string | null,
    shortcut: KeySpec,
    supertype?: string,
  ][] = [
    ["open", "Open", null, "s o"],
    ["close", "Close", null, "s c"],
    ["transaction", "Transaction", null, "s t"],
    ["cleared", "*", _("Cleared transactions"), "t c", "transaction"],
    ["pending", "!", _("Pending transactions"), "t p", "transaction"],
    ["other", "x", _("Other transactions"), "t o", "transaction"],
    ["balance", "Balance", null, "s b"],
    ["note", "Note", null, "s n"],
    ["document", "Document", null, "s d"],
    [
      "discovered",
      "D",
      _("Documents with a #discovered tag"),
      "d d",
      "document",
    ],
    ["linked", "L", _("Documents with a #linked tag"), "d l", "document"],
    ["pad", "Pad", null, "s p"],
    ["query", "Query", null, "s q"],
    ["custom", "Custom", null, "s C"],
    ["budget", "B", _("Budget entries"), "s B", "custom"],
    ["metadata", _("Metadata"), _("Toggle metadata"), "m"],
    ["postings", _("Postings"), _("Toggle postings"), "p"],
    ["group", _("Group"), _("Group by interval"), "i"],
  ];
</script>

<script lang="ts">
  function toggle_type(type: string) {
    journal_show.update((show) => {
      const set = new Set(show);
      toggle(set, type);
      // Also toggle all entries that have `type` as their supertype.
      buttons
        .filter((b) => b[4] === type)
        .forEach((b) => {
          toggle(set, b[0]);
        });
      return [...set].sort();
    });
  }

  let active = $derived((type: string, supertype?: string): boolean =>
    supertype != null
      ? $journal_show_set.has(type) && $journal_show_set.has(supertype)
      : $journal_show_set.has(type),
  );
</script>

<form class="flex-row">
  {#each buttons as [type, button_text, title, shortcut, supertype] (type)}
    <button
      type="button"
      aria-label={title}
      aria-pressed={active(type, supertype)}
      title={title ?? format(toggle_text, { type: button_text })}
      {@attach keyboard_shortcut(shortcut)}
      class={{ inactive: !active(type, supertype) }}
      onclick={() => {
        toggle_type(type);
      }}
    >
      {button_text}
    </button>
  {/each}
  <IntervalSelect />
</form>

<style>
  form {
    justify-content: flex-end;
  }
</style>
