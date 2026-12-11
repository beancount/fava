<script lang="ts" module>
  import { _, format } from "../../i18n.ts";
  import type { KeySpec } from "../../keyboard-shortcuts.ts";
  import { keyboard_shortcut } from "../../keyboard-shortcuts.ts";
  import { toggle } from "../../lib/set.ts";
  import { journal_show } from "../../stores/journal.ts";

  const toggleText = _("Toggle %(type)s entries");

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
  ];
</script>

<script lang="ts">
  let shownSet = $derived(new Set($journal_show));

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
      ? shownSet.has(type) && shownSet.has(supertype)
      : shownSet.has(type),
  );
</script>

<form class="flex-row">
  {#each buttons as [type, button_text, title, shortcut, supertype] (type)}
    <button
      type="button"
      aria-label={title}
      aria-pressed={active(type, supertype)}
      title={title ?? format(toggleText, { type: button_text })}
      {@attach keyboard_shortcut(shortcut)}
      class:inactive={!active(type, supertype)}
      onclick={() => {
        toggle_type(type);
      }}
    >
      {button_text}
    </button>
  {/each}
</form>

<style>
  form {
    justify-content: flex-end;
  }
</style>
