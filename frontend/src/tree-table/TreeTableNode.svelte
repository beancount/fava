<script lang="ts">
  import type { AccountBudget } from "../api/validators.ts";
  import type { AccountTreeNode } from "../charts/hierarchy.ts";
  import { _ } from "../i18n.ts";
  import { is_empty } from "../lib/objects.ts";
  import { toggled_accounts } from "../stores/accounts.ts";
  import { ctx } from "../stores/format.ts";
  import { currency_name } from "../stores/index.ts";
  import { operating_currency } from "../stores/options.ts";
  import AccountCell from "./AccountCell.svelte";
  import Diff from "./Diff.svelte";
  import { getTreeTableNotShownContext } from "./helpers.ts";
  import TreeTableNode from "./TreeTableNode.svelte";

  interface Props {
    /** The account node to show. */
    node: AccountTreeNode;
    /** Whether to invert all numbers (either `1` or `-1`). */
    invert: number;
    /** The budgets for this tree's reporting period. */
    budgets: Record<string, AccountBudget> | null;
  }

  let { node, invert, budgets }: Props = $props();

  const not_shown = getTreeTableNotShownContext();

  let { account, children } = $derived(node);

  let is_toggled = $derived($toggled_accounts.has(account));

  let account_budget = $derived(budgets?.[account]);
  let has_balance = $derived(
    !is_empty(node.balance) ||
      (account_budget != null && !is_empty(account_budget.budget)),
  );
  /** Whether to show the balance (or balance_children) */
  let show_balance = $derived(!is_toggled && has_balance);
  let shown_balance = $derived(
    show_balance ? node.balance : node.balance_children,
  );
  let shown_cost = $derived(show_balance ? node.cost : node.cost_children);
  let shown_budget = $derived(
    show_balance ? account_budget?.budget : account_budget?.budget_children,
  );
  let other_currencies = $derived(
    [
      ...new Set([
        ...Object.keys(shown_balance),
        ...Object.keys(shown_budget ?? {}),
      ]),
    ]
      .filter((currency) => !$operating_currency.includes(currency))
      .sort(),
  );
  let dimmed = $derived(!is_toggled && !has_balance);
</script>

{#snippet budget_value(
  budget: number,
  currency: string,
  actual: number | undefined,
)}
  {@const comparable = actual ?? (is_empty(shown_balance) ? 0 : undefined)}
  <span class="budget-value">
    {_("Budget")}
    {$ctx.amount(invert * budget, currency)}
    {#if comparable !== undefined && budget !== comparable}
      <Diff
        diff={budget - comparable}
        num={invert * budget}
        {currency}
        inline
      />
    {/if}
  </span>
{/snippet}

<li>
  <p>
    <AccountCell {node} />
    {#each $operating_currency as currency (currency)}
      {const num = $derived(shown_balance[currency])}
      {const cost_num = $derived(shown_cost?.[currency] ?? 0)}
      {const budget = $derived(shown_budget?.[currency])}
      <span class={["num", dimmed && "dimmed"]}>
        {#if num}
          {$ctx.num(invert * num, currency)}
          {#if cost_num && num - cost_num}
            {const diff = $derived(invert * (num - cost_num))}
            <Diff {diff} num={invert * cost_num} {currency} />
          {/if}
        {/if}
        {#if budget !== undefined}
          {@render budget_value(budget, currency, num)}
        {/if}
      </span>
    {/each}
    <span class={["num other", dimmed && "dimmed"]}>
      {#each other_currencies as currency (currency)}
        {const num = $derived(shown_balance[currency])}
        {const cost_num = $derived(shown_cost?.[currency] ?? 0)}
        {const budget = $derived(shown_budget?.[currency])}
        {#if num !== undefined}
          <span title={$currency_name(currency)}>
            {$ctx.amount(invert * num, currency)}
          </span>
          {#if cost_num && num - cost_num}
            {const diff = $derived(invert * (num - cost_num))}
            <Diff {diff} num={invert * cost_num} {currency} />
          {/if}
          {#if budget === undefined}<br />{/if}
        {/if}
        {#if budget !== undefined}
          {@render budget_value(budget, currency, num)}
        {/if}
      {/each}
    </span>
  </p>
  {#if !is_toggled && children.some((n) => !$not_shown.has(n.account))}
    <ol>
      {#each children.filter((n) => !$not_shown.has(n.account)) as child (child.account)}
        <TreeTableNode node={child} {invert} {budgets} />
      {/each}
    </ol>
  {/if}
</li>

<style>
  .budget-value {
    display: block;
    font-size: 0.9em;
  }
</style>
