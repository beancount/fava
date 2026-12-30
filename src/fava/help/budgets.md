Budgets on a per-account basis can be added via `custom` directives in the
Beancount file:

```beancount
2012-01-01 custom "budget" Expenses:Coffee       "daily"         4.00 EUR
2013-01-01 custom "budget" Expenses:Books        "weekly"       20.00 EUR
2014-02-10 custom "budget" Expenses:Groceries    "monthly"      40.00 EUR
2015-05-01 custom "budget" Expenses:Electricity  "quarterly"    85.00 EUR
2016-06-01 custom "budget" Expenses:Holiday      "yearly"     2500.00 EUR
```

If budgets are specified, Fava's reports and charts will display remaining
budgets and related information.

Budget intervals include `daily`, `weekly`, `monthly`, `quarterly`, and
`yearly`. With a fiscal year end configured, `fiscal_year` is available, and
`fiscal_quarter` is available for fiscal years with defined quarters. A budget
is valid until another directive replaces it for that account and currency. Fava
prorates each budget by day and sums it over the report's date range.

This makes the budgets very flexible, allowing for a monthly budget, being taken
over by a weekly budget, and so on.

Fava displays budgets in both charts and reports. You can find a visualization
of the global budget in the `Net Profit` and `Expenses` charts for the Income
Statement report. The Income Statement tables show account budgets for the
selected time filter, or for the activity dates in the report without a time
filter. The budget follows the account balance shown in the row, including child
budgets when the row shows a rolled-up balance. A variance compares amounts in
the same currency. Positive variance means spending below budget or income above
budget.

In an account report, the `Changes` chart visualizes the data. The `Changes` and
`Balances` tables show budgets for each interval and cumulative budgets,
respectively.
