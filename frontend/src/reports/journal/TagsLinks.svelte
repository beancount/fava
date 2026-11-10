<!--
  @component
  The tags and links of an entry. Clicking on one filters for it.
-->
<script lang="ts">
  import { filter_url } from "./filter.ts";

  interface Props {
    tags: readonly string[] | null;
    links: readonly string[] | null;
  }

  let { tags, links }: Props = $props();

  let items = $derived([
    ...(tags ?? []).map((tag) => ["tag", `#${tag}`] as const),
    ...(links ?? []).map((link) => ["link", `^${link}`] as const),
  ]);
</script>

{#each items as [cls, text] (text)}
  <a class={cls} href={$filter_url(text)}>{text}</a>
{/each}

<style>
  :global {
    .journal {
      .tag,
      .link {
        margin-left: 8px;
        font-size: 0.9em;
      }

      .tag {
        color: var(--journal-tag);
      }

      .link {
        color: var(--journal-link);
      }
    }
  }
</style>
