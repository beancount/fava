<script lang="ts">
  import { _, format } from "../../i18n.ts";
  import { leaf } from "../../lib/account.ts";
  import type { TreeNode } from "../../lib/tree.ts";
  import { toggle_account, toggled_accounts } from "../../stores/accounts.ts";
  import Accounts from "./Accounts.svelte";
  import { selected_account } from "./stores.ts";

  interface Props {
    node: TreeNode<{ name: string; count: number }>;
    move: (m: { account: string; filename: string }) => void;
    onselect?: (() => void) | undefined;
  }

  let { node, move, onselect }: Props = $props();
  let account = $derived(node.name);

  let drag = $state(false);
  let is_toggled = $derived($toggled_accounts.has(account));

  let hasChildren = $derived(node.children.length > 0);
  let selected = $derived($selected_account === node.name);

  /**
   * Start drag if a document filename is dragged onto an account.
   * @param event - The drag event that is passed to the event handler.
   */
  function dragenter(event: DragEvent) {
    const types = event.dataTransfer?.types ?? [];
    if (types.includes("fava/filename")) {
      event.preventDefault();
      drag = true;
    }
  }

  /**
   * Handle a drop and bubble the event.
   * @param event - The drag event that is passed to the event handler.
   */
  function drop(event: DragEvent) {
    event.preventDefault();
    const filename = event.dataTransfer?.getData("fava/filename");
    if (filename != null) {
      move({ account: node.name, filename });
      drag = false;
    }
  }
</script>

{#if account}
  <p
    ondragenter={dragenter}
    ondragover={dragenter}
    ondragleave={() => {
      drag = false;
    }}
    ondrop={drop}
    data-account-name={account}
    class={["droptarget", selected && "selected", drag && "drag"]}
  >
    {#if hasChildren}
      <button
        type="button"
        class="unset toggle"
        aria-label={format(_("Toggle %(name)s"), { name: account })}
        aria-expanded={!is_toggled}
        onclick={(event) => {
          toggle_account(account, event);
          event.stopPropagation();
        }}
      >
        {is_toggled ? "▸" : "▾"}
      </button>
    {/if}
    <button
      type="button"
      class="unset leaf"
      title={account}
      onclick={() => {
        $selected_account = selected ? "" : account;
        onselect?.();
      }}
    >
      {leaf(account)}
    </button>
    {#if node.count > 0}
      <span class="count"> {node.count}</span>
    {/if}
  </p>
{/if}
{#if hasChildren && !is_toggled}
  <ul>
    {#each node.children as child (child.name)}
      <li>
        <Accounts node={child} {move} {onselect} />
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    padding: 0 0 0 0.5em;
    margin: 0;
  }

  p {
    position: relative;
    display: flex;
    padding-right: 0.5em;
    margin: 0;
    overflow: hidden;
    border-bottom: 1px solid var(--table-border);
    border-left: 1px solid var(--table-border);
  }

  p > * {
    padding: 1px;
  }

  .count {
    opacity: 0.6;
  }

  .selected,
  .drag {
    background-color: var(--table-header-background);
  }

  .leaf {
    flex-grow: 1;
    margin-left: 1em;
  }

  .toggle {
    position: absolute;
    margin: 0 0.25rem;
    color: var(--treetable-expander);
  }

  @media (width <= 767px) {
    p {
      align-items: center;
      padding: 0.35em 0.5em 0.35em 0;
    }

    .leaf {
      overflow-wrap: break-word;
    }
  }
</style>
