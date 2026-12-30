<script lang="ts">
  import { group } from "d3-array";
  import { tick } from "svelte";

  import { move_document } from "../../api/index.ts";
  import type { Document } from "../../entries/index.ts";
  import AccountInput from "../../entry-forms/AccountInput.svelte";
  import { url_for_raw } from "../../helpers.ts";
  import { _ } from "../../i18n.ts";
  import { basename } from "../../lib/paths.ts";
  import { stratify_accounts } from "../../lib/tree.ts";
  import ModalBase from "../../modals/ModalBase.svelte";
  import { router } from "../../router.ts";
  import Accounts from "./Accounts.svelte";
  import DocumentPreview from "./DocumentPreview.svelte";
  import type { DocumentsReportProps } from "./index.ts";
  import { selected_account } from "./stores.ts";
  import Table from "./Table.svelte";

  let { documents }: DocumentsReportProps = $props();

  interface MoveDetails {
    account: string;
    filename: string;
    new_name: string;
  }

  let grouped = $derived(group(documents, (d) => d.account));
  let node = $derived(
    stratify_accounts(
      grouped.entries(),
      ([s]) => s,
      (name, d) => ({ name, count: d?.[1].length ?? 0 }),
    ),
  );

  let selected: Document | null = $state(null);
  let moving: MoveDetails | null = $state(null);
  let show_accounts_mobile = $state(false);
  let table_pane: HTMLDivElement | undefined = $state();
  let saved_scroll_top = 0;

  function start_move(doc: Document) {
    moving = {
      account: doc.account,
      filename: doc.filename,
      new_name: basename(doc.filename),
    };
  }

  /**
   * Rename the selected document with <F2>.
   */
  function keyup(ev: KeyboardEvent) {
    if (ev.key === "F2" && selected && !moving) {
      start_move(selected);
    }
  }

  async function move(event: SubmitEvent) {
    event.preventDefault();
    if (moving) {
      const moved = await move_document(
        moving.filename,
        moving.account,
        moving.new_name,
      );
      if (moved) {
        moving = null;
        router.reload();
      }
    }
  }
</script>

<svelte:window onkeyup={keyup} />
{#if moving}
  <ModalBase
    shown={true}
    close_handler={() => {
      moving = null;
    }}
  >
    <form class="move-form" onsubmit={move}>
      <h3>{_("Move or rename document")}</h3>
      <p><code>{moving.filename}</code></p>
      <div class="flex-row move-fields">
        <AccountInput bind:value={moving.account} />
        <input size={40} bind:value={moving.new_name} />
        <button type="submit">{_("Move")}</button>
      </div>
    </form>
  </ModalBase>
{/if}
<div class={["fixed-fullsize-container", selected && "has-selection"]}>
  <div class="mobile-bar">
    {#if selected}
      <button
        type="button"
        onclick={() => {
          selected = null;
          void tick().then(() => {
            if (table_pane) {
              table_pane.scrollTop = saved_scroll_top;
            }
          });
        }}
      >
        ← {_("Back")}
      </button>
      <span class="bar-label">{basename(selected.filename)}</span>
      <button
        type="button"
        onclick={() => {
          if (selected) {
            start_move(selected);
          }
        }}
      >
        {_("Move")}
      </button>
      <a
        class="button"
        href={$url_for_raw("document/", { filename: selected.filename })}
        target="_blank"
        rel="noopener"
      >
        {_("Open")}
      </a>
    {:else}
      <button
        type="button"
        aria-expanded={show_accounts_mobile}
        onclick={() => {
          show_accounts_mobile = !show_accounts_mobile;
        }}
      >
        {show_accounts_mobile ? "▾" : "▸"}
        {_("Accounts")}
      </button>
      {#if $selected_account}
        <span class="bar-label">{$selected_account}</span>
        <button
          type="button"
          class="muted"
          aria-label={_("Clear")}
          onclick={() => {
            $selected_account = "";
          }}
        >
          ×
        </button>
      {/if}
    {/if}
  </div>
  <div class={["accounts-pane", show_accounts_mobile && "open"]}>
    <Accounts
      {node}
      move={(arg: { account: string; filename: string }) => {
        moving = { ...arg, new_name: basename(arg.filename) };
      }}
      onselect={() => {
        show_accounts_mobile = false;
      }}
    />
  </div>
  <div class="table-pane" bind:this={table_pane}>
    <Table
      bind:selected={
        () => selected,
        (doc: Document | null) => {
          if (doc && !selected && table_pane) {
            saved_scroll_top = table_pane.scrollTop;
          }
          selected = doc;
        }
      }
      data={documents}
    />
  </div>
  {#if selected}
    <div class="preview-pane">
      <DocumentPreview filename={selected.filename} />
    </div>
  {/if}
</div>

<style>
  .mobile-bar {
    display: none;
  }

  .fixed-fullsize-container {
    display: grid;
    grid-template-columns: 1fr 2fr 3fr;
  }

  .fixed-fullsize-container > :global(*) {
    height: 100%;
    overflow: auto;
    resize: horizontal;
  }

  .table-pane,
  .preview-pane {
    border-left: thin solid var(--sidebar-border);
  }

  .move-form code {
    display: block;
    max-width: 100%;
    padding: 4px 6px;
    overflow-wrap: anywhere;
  }

  .move-fields input {
    max-width: 100%;
  }

  @media (width <= 767px) {
    .mobile-bar {
      display: flex;
      flex-shrink: 0;
      gap: 0.5rem;
      align-items: center;
      height: auto;
      padding: 0.5rem;
      overflow: hidden;
      background: var(--sidebar-background);
      border-bottom: thin solid var(--sidebar-border);
    }

    .mobile-bar button,
    .mobile-bar a.button {
      flex-shrink: 0;
      padding: 0.35em 0.6em;
    }

    .mobile-bar a.button:link,
    .mobile-bar a.button:visited {
      color: var(--button-color);
    }

    .bar-label {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .fixed-fullsize-container {
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .fixed-fullsize-container > :global(*) {
      resize: none;
      border-left: 0;
    }

    .accounts-pane {
      display: none;
      flex-shrink: 0;
      height: auto;
      max-height: 45vh;
      border-bottom: thin solid var(--sidebar-border);
    }

    .accounts-pane.open {
      display: block;
    }

    .table-pane,
    .preview-pane {
      flex: 1;
      width: 100%;
      height: auto;
      min-height: 0;
    }

    .fixed-fullsize-container.has-selection .accounts-pane,
    .fixed-fullsize-container.has-selection .table-pane {
      display: none;
    }

    .move-fields > :global(span),
    .move-fields input {
      flex: 1 1 100%;
      width: 100%;
      min-width: 0;
      max-width: 100%;
    }
  }
</style>
