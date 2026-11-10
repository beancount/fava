<!--
  @component
  Indicators for the postings and metadata of an entry. Clicking on them
  toggles showing the full entry.
-->
<script lang="ts">
  import type { Entry, EntryMetadata } from "../../entries/index.ts";
  import { show_metadata_indicators } from "../../stores/fava_options.ts";
  import { flag_to_type } from "./entry.ts";

  interface Props {
    entry: Entry;
    toggle: () => void;
  }

  let { entry, toggle }: Props = $props();

  /** A metadata indicator (with key and value) or a posting indicator. */
  type Indicator = [
    cls: "metadata-indicator" | "cleared" | "pending" | "other" | undefined,
    key: string,
    value: string | null,
  ];

  const metadata = (meta: EntryMetadata): Indicator[] =>
    $show_metadata_indicators
      ? meta
          .entries_str()
          .map(([key, value]) => ["metadata-indicator", key, value])
      : [];

  let indicators = $derived([
    ...metadata(entry.meta),
    ...(entry.t === "Transaction"
      ? entry.postings.flatMap(({ flag, meta }): Indicator[] => [
          [flag ? flag_to_type(flag) : undefined, "", ""],
          ...metadata(meta),
        ])
      : []),
  ]);
</script>

<button type="button" class="unset indicators" onclick={toggle}>
  {#each indicators as [cls, key, value], index (index)}
    <span class={cls} title={key ? `${key}: ${value ?? ""}` : undefined}>
      {key.slice(0, 2)}
    </span>
  {/each}
</button>

<style>
  :global {
    .journal .indicators {
      display: flex;
      flex-shrink: 3;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;

      span {
        min-width: 6px;
        height: 6px;
        padding: 0;
        margin-right: 4px;
        background-color: var(--journal-posting-indicator);
        border-radius: 3px;
      }

      .pending,
      .other {
        background-color: var(--entry-background);
      }

      .metadata-indicator {
        height: 16px;
        padding: 0 6px;
        font-size: 10px;
        line-height: 16px;
        color: var(--journal-metadata-indicator);
        text-transform: lowercase;
        border-radius: 20px;
      }
    }

    @media (width <= 767px) {
      .journal .indicators {
        flex-grow: 1;
      }
    }
  }
</style>
