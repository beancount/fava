<script lang="ts">
  import type { AccountBudget } from "../api/validators.ts";
  import type { AccountTreeNode } from "../charts/hierarchy.ts";
  import type { NonEmptyArray } from "../lib/array.ts";
  import { is_empty } from "../lib/objects.ts";
  import { toggled_accounts } from "../stores/accounts.ts";
  import { ctx } from "../stores/format.ts";
  import { currency_name } from "../stores/index.ts";
  import AccountCell from "./AccountCell.svelte";
  import Diff from "./Diff.svelte";
  import { getTreeTableNotShownContext } from "./helpers.ts";
  import IntervalTreeTableNode from "./IntervalTreeTableNode.svelte";

  type Nodes = NonEmptyArray<AccountTreeNode>;

  interface Props {
    /** The account nodes to show. */
    nodes: Nodes;
    /** The budgets (per account a list per date range). */
    budgets: Record<string, AccountBudget[]>;
  }

  let { nodes, budgets }: Props = $props();

  const not_shown = getTreeTableNotShownContext();

  let [node] = $derived(nodes);
  let { account, children } = $derived(node);
  let account_budgets = $derived(budgets[account]);

  let is_toggled = $derived($toggled_accounts.has(account));
</script>

<li>
  <p>
    <AccountCell {node} />
    {#each nodes as n, index (index)}
      {const account_budget = $derived(account_budgets?.[index])}
      {const has_balance = $derived(
        !is_empty(n.balance) ||
          (account_budget != null && !is_empty(account_budget.budget)),
      )}
      {const show_balance = $derived(!is_toggled && has_balance)}
      {const shown_balance = $derived(
        show_balance ? n.balance : n.balance_children,
      )}
      {const shown_budget = $derived(
        show_balance ? account_budget?.budget : account_budget?.budget_children,
      )}
      <span class={["num other", !is_toggled && !has_balance && "dimmed"]}>
        {#each Object.entries(shown_balance) as [currency, number] (currency)}
          {const budget = $derived(shown_budget?.[currency])}
          <span title={$currency_name(currency)}>
            {$ctx.amount(number, currency)}
          </span>
          {#if budget}
            <Diff diff={budget - number} num={budget} {currency} />
          {/if}
          <br />
        {/each}
        {#if shown_budget}
          {#each Object.entries(shown_budget).filter(([c]) => !(shown_balance[c] ?? 0)) as [currency, budget] (currency)}
            <span title={$currency_name(currency)}>
              {$ctx.amount(0, currency)}
            </span>
            <Diff diff={budget} num={budget} {currency} />
            <br />
          {/each}
        {/if}
      </span>
    {/each}
  </p>
  {#if !is_toggled && children.some((n) => !$not_shown.has(n.account))}
    <ol>
      {#each children as child, index (child.account)}
        {#if !$not_shown.has(child.account)}
          <IntervalTreeTableNode
            nodes={nodes.map((n) => n.children[index]) as unknown as Nodes}
            {budgets}
          />
        {/if}
      {/each}
    </ol>
  {/if}
</li>
