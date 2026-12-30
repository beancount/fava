<script lang="ts">
  import type { EntryMetadata } from "../entries/index.ts";
  import type { MetadataType } from "../entries/metadata.ts";
  import { meta_value_types } from "../entries/metadata.ts";
  import { _ } from "../i18n.ts";

  interface Props {
    meta: EntryMetadata;
  }

  let { meta = $bindable() }: Props = $props();

  let meta_entries = $derived(meta.entries_with_type());

  const type_names: Record<MetadataType, string> = {
    None: _("None"),
    bool: _("Boolean"),
    Decimal: _("Number"),
    date: _("Date"),
    Amount: _("Amount"),
    str: _("String"),
  };
</script>

{#each meta_entries as [key, value, type], index (index)}
  <div class="flex-row">
    <button
      type="button"
      class="muted round remove-row"
      onclick={() => {
        meta = meta.delete(key);
      }}
      tabindex={-1}
    >
      ×
    </button>
    <input
      type="text"
      class="key"
      pattern="[a-z][A-Za-z0-9_\-]+"
      placeholder={_("Key")}
      value={key}
      onchange={(event) => {
        meta = meta.update_key(key, event.currentTarget.value);
      }}
      required
    />
    :
    <input
      type="text"
      class="value"
      placeholder={_("Value")}
      {value}
      onchange={(event) => {
        // Keep an explicitly chosen type (one that differs from the
        // auto-detected one) if the new value is still valid for it. Empty
        // values (like newly added ones) have no explicit type.
        const explicit_type =
          value === "" || type === meta_value_types(value)[0]
            ? undefined
            : type;
        meta = meta.set_string(key, event.currentTarget.value, explicit_type);
      }}
    />
    <select
      value={type}
      onchange={(event) => {
        meta = meta.set_string(
          key,
          value,
          event.currentTarget.value as MetadataType,
        );
      }}
      aria-label={_("Type")}
    >
      {#each meta_value_types(value) as option (option)}
        <option value={option}>{type_names[option]}</option>
      {/each}
    </select>
    {#if index === meta_entries.length - 1 && key}
      <button
        type="button"
        class="muted round"
        onclick={() => {
          meta = meta.add();
        }}
        aria-label={_("Add metadata")}
        title={_("Add metadata")}
      >
        +
      </button>
    {/if}
  </div>
{/each}

<style>
  div {
    padding-left: 3rem;
  }

  input.key {
    width: 12rem;
  }

  input.value {
    flex-grow: 1;
  }

  select {
    width: 7rem;
  }

  @media (width <= 767px) {
    div {
      padding-left: 0;
    }
  }
</style>
