import { derived, type Readable, writable } from "svelte/store";

import type { BeancountError, LedgerData } from "../api/validators.ts";
import { get_internal_accounts } from "../lib/account.ts";
import { derived_array } from "../lib/store.ts";
import { compare_strings } from "../sort/index.ts";

/** The Beancount errors. */
export const errors = writable<readonly BeancountError[]>([]);

export const ledger_data = writable<LedgerData>();

/** Commodity display precisions. */
export const precisions = derived(ledger_data, (v) => v.precisions);
/** Whether Fava supports exporting to Excel. */
export const HAVE_EXCEL = derived(ledger_data, (v) => v.have_excel);
/** Whether Fava should obscure all numbers. */
export const incognito = derived(ledger_data, (v) => v.incognito);
/** Base URL. */
export const base_url = derived(ledger_data, (v) => v.base_url);
/** The Fava extensions. */
export const extensions = derived(ledger_data, (v) => v.extensions);

/** The ranked array of all accounts. */
export const accounts = derived_array(ledger_data, (v) => v.accounts);
export const accounts_set: Readable<ReadonlySet<string>> = derived(
  accounts,
  ($accounts) => new Set($accounts),
);
/** All non-leaf accounts. */
export const accounts_internal = derived_array(accounts, get_internal_accounts);

/** Get the name (as given per metadata) of a currency or undefined if not set. */
export const currency_name = derived(
  ledger_data,
  ({ currency_names }) =>
    (c: string) =>
      currency_names[c],
);

/** Account information. */
export const account_details = derived(ledger_data, (v) => v.account_details);
/** The ranked array of all currencies. */
export const currencies = derived_array(ledger_data, (v) => v.currencies);
/** The ranked array of all links. */
export const links = derived_array(ledger_data, (v) => v.links);
/** The ranked array of all payees. */
export const payees = derived_array(ledger_data, (v) => v.payees);
/** The ranked array of all tags. */
export const tags = derived_array(ledger_data, (v) => v.tags);
/** The array of all years. */
export const years = derived_array(ledger_data, (v) => v.years);

/** The sorted array of all used currencies. */
export const currencies_sorted = derived_array(currencies, ($currencies) =>
  $currencies.toSorted(compare_strings),
);
