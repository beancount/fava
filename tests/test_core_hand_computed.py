"""Reports for a small ledger, checked against values computed by hand.

The snapshot tests cover the large example ledgers. Here a ledger small
enough to compute every number on paper is used instead, so that each
expected value below can be checked by hand (the arithmetic is given in the
comments). There are also some controls: inputs that Fava or Beancount have
to reject.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from textwrap import dedent
from typing import TYPE_CHECKING

import pytest

from fava.beans.abc import Custom
from fava.beans.load import load_string
from fava.core import FavaLedger
from fava.core.budgets import calculate_budget
from fava.core.budgets import calculate_budget_children
from fava.core.budgets import parse_budgets
from fava.core.conversion import AT_COST
from fava.core.conversion import AT_VALUE
from fava.core.conversion import conversion_from_str
from fava.core.conversion import UNITS
from fava.core.inventory import CounterInventory
from fava.util.date import FiscalYearEnd
from fava.util.date import FiscalYearEnds
from fava.util.date import Month

if TYPE_CHECKING:  # pragma: no cover
    from collections.abc import Mapping
    from pathlib import Path

    from fava.core.conversion import Conversion


LEDGER = """
option "operating_currency" "USD"

2024-01-01 open Assets:Bank                 USD
2024-01-01 open Assets:Broker:ABC           ABC
2024-01-01 open Equity:Opening-Balances
2024-01-01 open Income:Salary
2024-01-01 open Income:Gains
2024-01-01 open Expenses:Food
2024-01-01 open Expenses:Food:Restaurant
2024-01-01 open Expenses:Rent
2024-01-01 open Expenses:Travel

2024-01-01 custom "budget" Expenses:Food            "monthly"    310.00 USD
2024-01-01 custom "budget" Expenses:Food:Restaurant "monthly"     62.00 USD
2024-01-16 custom "budget" Expenses:Food            "monthly"    620.00 USD
2024-01-01 custom "budget" Expenses:Rent            "quarterly" 3640.00 USD
2024-01-01 custom "budget" Expenses:Travel          "yearly"     366.00 USD

2024-01-01 * "Opening balance"
  Assets:Bank                1000.00 USD
  Equity:Opening-Balances

2024-01-05 * "Salary"
  Assets:Bank                3000.00 USD
  Income:Salary

2024-01-10 * "Groceries"
  Expenses:Food               120.50 USD
  Assets:Bank

2024-01-12 * "Dinner"
  Expenses:Food:Restaurant     45.25 USD
  Assets:Bank

2024-01-31 * "Rent"
  Expenses:Rent              1200.00 USD
  Assets:Bank

2024-02-01 balance Assets:Bank   2634.25 USD

2024-02-01 * "Buy ABC"
  Assets:Broker:ABC                10 ABC {50.00 USD}
  Assets:Bank                -500.00 USD

2024-02-15 price ABC   55.00 USD

2024-03-01 * "Sell some ABC"
  Assets:Broker:ABC                -4 ABC {50.00 USD} @ 60.00 USD
  Assets:Bank                 240.00 USD
  Income:Gains                -40.00 USD

2024-03-15 price ABC   62.50 USD

2024-03-20 * "Hotel abroad"
  Expenses:Travel             100.00 EUR @ 1.10 USD
  Assets:Bank                -110.00 USD

2024-03-25 price EUR    1.20 USD
"""

# Hand-computed balances (all entries):
#
# Assets:Bank        1000 + 3000 - 120.50 - 45.25 - 1200 - 500 + 240 - 110
#                    = 2264.25 USD
# Assets:Broker:ABC  10 - 4 = 6 ABC {50.00 USD}
#                    at cost 6 * 50.00 = 300.00 USD,
#                    at value 6 * 62.50 = 375.00 USD (last price)
# Income             -3000.00 (Salary) - 40.00 (Gains) = -3040.00 USD
# Expenses:Food      120.50 USD, with Restaurant 120.50 + 45.25 = 165.75 USD
# Expenses           165.75 + 1200.00 = 1365.75 USD and 100.00 EUR (Travel)

D = Decimal


def _cents(inventory: Mapping[str, Decimal]) -> dict[str, Decimal]:
    """Round to cents.

    Budgets are summed per day, so a monthly budget of 620 for a 29-day
    month is 29 times 620/29, which is only equal to 620 up to the precision
    of the Decimal context.
    """
    return {k: v.quantize(D("0.01")) for k, v in inventory.items()}


@pytest.fixture(scope="module")
def ledger(tmp_path_factory: pytest.TempPathFactory) -> FavaLedger:
    path = tmp_path_factory.mktemp("hand-computed") / "ledger.beancount"
    path.write_text(LEDGER, encoding="utf-8")
    return FavaLedger(str(path))


def _write_ledger(tmp_path: Path, contents: str) -> FavaLedger:
    path = tmp_path / "ledger.beancount"
    path.write_text(dedent(contents), encoding="utf-8")
    return FavaLedger(str(path))


def test_ledger_has_no_errors(ledger: FavaLedger) -> None:
    # This includes the balance assertion on 2024-02-01:
    # 1000 + 3000 - 120.50 - 45.25 - 1200 = 2634.25 USD
    assert not ledger.errors


def test_trial_balance(ledger: FavaLedger) -> None:
    tree = ledger.get_filtered().root_tree

    assert dict(UNITS.apply(tree.get("Assets:Bank").balance)) == {
        "USD": D("2264.25")
    }
    assert dict(UNITS.apply(tree.get("Assets:Broker:ABC").balance)) == {
        "ABC": D(6)
    }
    assert dict(AT_COST.apply(tree.get("Assets").balance_children)) == {
        "USD": D("2564.25")  # 2264.25 + 300.00
    }
    assert dict(AT_COST.apply(tree.get("Income").balance_children)) == {
        "USD": D("-3040.00")
    }
    food = tree.get("Expenses:Food")
    assert dict(UNITS.apply(food.balance)) == {"USD": D("120.50")}
    assert dict(UNITS.apply(food.balance_children)) == {"USD": D("165.75")}
    assert dict(UNITS.apply(tree.get("Expenses").balance_children)) == {
        "USD": D("1365.75"),
        "EUR": D("100.00"),
    }

    # All postings together, at cost. The units sum to
    # 2264.25 - 1000 - 3040 + 1365.75 = -410.00 USD, plus 6 ABC at a cost of
    # 300.00 USD and 100.00 EUR. The hotel was paid in USD at 1.10 USD/EUR,
    # so the total is not zero per currency.
    assert dict(AT_COST.apply(tree.get("").balance_children)) == {
        "USD": D("-110.00"),
        "EUR": D("100.00"),
    }


def test_balance_sheet_closes(ledger: FavaLedger) -> None:
    tree = ledger.get_filtered().root_tree_closed
    prices = ledger.prices

    def at(account: str, conv: Conversion) -> dict[str, D]:
        node = tree.get(account)
        return dict(conv.apply(node.balance_children, prices, None))

    # The conversions undo the trial balance total above.
    assert at("Equity:Conversions:Current", AT_COST) == {
        "USD": D("110.00"),
        "EUR": D("-100.00"),
    }
    # Net profit: -3040.00 + 1365.75 = -1674.25 USD, and 100.00 EUR.
    assert at("Equity:Earnings:Current", AT_COST) == {
        "USD": D("-1674.25"),
        "EUR": D("100.00"),
    }
    # The unrealized gain is 6 * (62.50 - 50.00) = 75.00 USD, which is
    # zero at cost.
    assert at("Equity:Earnings:Unrealized", AT_COST) == {}
    assert at("Equity:Earnings:Unrealized", AT_VALUE) == {"USD": D("-75.00")}

    # Assets = 2564.25 USD at cost and 2639.25 USD at value, and equity is
    # -1000 + 110 - 1674.25 (- 75 at value). Together they are zero.
    for conv, assets in [(AT_COST, D("2564.25")), (AT_VALUE, D("2639.25"))]:
        assert at("Assets", conv) == {"USD": assets}
        assert at("Equity", conv) == {"USD": -assets}
        assert at("Liabilities", conv) == {}


def test_income_statement_for_one_month(ledger: FavaLedger) -> None:
    filtered = ledger.get_filtered(time="2024-03")
    tree = filtered.root_tree

    # March only has the gain on the sale, 4 * (60.00 - 50.00) = 40.00 USD
    # and the hotel.
    assert dict(UNITS.apply(tree.get("Income").balance_children)) == {
        "USD": D("-40.00")
    }
    assert dict(UNITS.apply(tree.get("Expenses").balance_children)) == {
        "EUR": D("100.00")
    }

    # Everything before March is summarised. The previous earnings are
    # -3000 + 120.50 + 45.25 + 1200 = -1634.25 USD.
    closed = filtered.root_tree_closed
    previous = closed.get("Equity:Earnings:Previous").balance_children
    assert dict(UNITS.apply(previous)) == {"USD": D("-1634.25")}
    for conv in (AT_COST, AT_VALUE):
        assets = conv.apply(
            closed.get("Assets").balance_children, ledger.prices, None
        )
        equity = conv.apply(
            closed.get("Equity").balance_children, ledger.prices, None
        )
        assert dict(equity) == {k: -v for k, v in assets.items()}


@pytest.mark.parametrize(
    ("conversion", "on_date", "expected"),
    [
        # The hotel is booked in EUR, the first EUR price is on 2024-03-25.
        ("units", date(2024, 3, 31), {"USD": "1365.75", "EUR": "100.00"}),
        ("at_cost", date(2024, 3, 31), {"USD": "1365.75", "EUR": "100.00"}),
        ("USD", date(2024, 3, 31), {"USD": "1485.75"}),  # + 100 * 1.20
        # No price before 2024-03-25, so the EUR are kept as they are.
        ("USD", date(2024, 3, 21), {"USD": "1365.75", "EUR": "100.00"}),
    ],
)
def test_expenses_converted(
    ledger: FavaLedger,
    conversion: str,
    on_date: date,
    expected: dict[str, str],
) -> None:
    tree = ledger.get_filtered().root_tree
    expenses = tree.get("Expenses").balance_children
    conv = conversion_from_str(conversion)
    result = conv.apply(expenses, ledger.prices, on_date)
    assert dict(result) == {k: D(v) for k, v in expected.items()}


def test_net_worth(ledger: FavaLedger) -> None:
    filtered = ledger.get_filtered()

    def net_worth(conversion: str) -> list[tuple[date, dict[str, D]]]:
        return [
            (d.date, dict(d.balance))
            for d in ledger.charts.net_worth(filtered, Month, conversion)
        ]

    # Jan: 2634.25 in the bank.
    # Feb: 2634.25 - 500 = 2134.25 in the bank and 10 ABC.
    # Mar: 2264.25 in the bank and 6 ABC.
    assert net_worth("at_cost") == [
        (date(2024, 1, 31), {"USD": D("2634.25")}),
        (date(2024, 2, 29), {"USD": D("2634.25")}),  # 2134.25 + 10 * 50
        (date(2024, 3, 31), {"USD": D("2564.25")}),  # 2264.25 + 6 * 50
    ]
    assert net_worth("at_value") == [
        (date(2024, 1, 31), {"USD": D("2634.25")}),
        (date(2024, 2, 29), {"USD": D("2684.25")}),  # 2134.25 + 10 * 55
        (date(2024, 3, 31), {"USD": D("2639.25")}),  # 2264.25 + 6 * 62.50
    ]


@pytest.mark.parametrize(
    ("account", "begin", "end", "expected"),
    [
        # 310 for January is 10 per day, 620 is 20 per day.
        # 15 * 10 + 16 * 20 = 470
        ("Expenses:Food", date(2024, 1, 1), date(2024, 2, 1), "470.00"),
        # Across the end of the month: 7 * 20 + 4 * 620 / 29 = 225.517...
        ("Expenses:Food", date(2024, 1, 25), date(2024, 2, 5), "225.52"),
        # A whole leap-year February.
        ("Expenses:Food", date(2024, 2, 1), date(2024, 3, 1), "620.00"),
        # Q1 and Q2 2024 both have 91 days, so 3640 is 40 per day.
        # Across the end of the quarter: 7 * 40 + 4 * 40 = 440
        ("Expenses:Rent", date(2024, 3, 25), date(2024, 4, 5), "440.00"),
        # Q3 has 92 days.
        ("Expenses:Rent", date(2024, 7, 1), date(2024, 10, 1), "3640.00"),
        # 2024 has 366 days, so the yearly budget of 366 is 1 per day.
        ("Expenses:Travel", date(2024, 2, 1), date(2024, 3, 1), "29.00"),
        ("Expenses:Travel", date(2024, 1, 1), date(2025, 1, 1), "366.00"),
        # 2025 has 365 days: 28 * 366 / 365 = 28.0767...
        ("Expenses:Travel", date(2025, 2, 1), date(2025, 3, 1), "28.08"),
        ("Expenses:Travel", date(2025, 1, 1), date(2026, 1, 1), "366.00"),
        # Before the first budget entry.
        ("Expenses:Travel", date(2023, 12, 1), date(2024, 1, 1), None),
    ],
)
def test_budget(
    ledger: FavaLedger,
    account: str,
    begin: date,
    end: date,
    expected: str | None,
) -> None:
    budget = ledger.budgets.calculate(account, begin, end)
    assert _cents(budget) == ({"USD": D(expected)} if expected else {})


def test_budget_children(ledger: FavaLedger) -> None:
    # Restaurant: 62 per month, so 2 per day in January.
    begin, end = date(2024, 1, 1), date(2024, 2, 1)
    assert ledger.budgets.calculate(
        "Expenses:Food:Restaurant", begin, end
    ) == {"USD": D("62.00")}
    # 470 + 62 = 532
    children = ledger.budgets.calculate_children("Expenses:Food", begin, end)
    assert _cents(children) == {"USD": D("532.00")}
    # 532 + 31 * 40 (Rent) + 31 * 1 (Travel) = 1803
    expenses = ledger.budgets.calculate_children("Expenses", begin, end)
    assert _cents(expenses) == {"USD": D("1803.00")}


def test_interval_totals_with_budgets(ledger: FavaLedger) -> None:
    filtered = ledger.get_filtered()
    totals = ledger.charts.interval_totals(
        filtered, Month, "Expenses:Food", "USD"
    )
    assert [(t.date, dict(t.balance), _cents(t.budgets)) for t in totals] == [
        # 120.50 + 45.25; budget 470 + 62
        (date(2024, 1, 31), {"USD": D("165.75")}, {"USD": D("532.00")}),
        # No spending; budget 620 + 62
        (date(2024, 2, 29), {}, {"USD": D("682.00")}),
        (date(2024, 3, 31), {}, {"USD": D("682.00")}),
    ]


def _custom_entries(contents: str) -> list[Custom]:
    entries, _, _ = load_string(dedent(contents))
    return [e for e in entries if isinstance(e, Custom)]


def test_fiscal_budgets() -> None:
    # The fiscal year from 2023-04-01 to 2024-03-31 contains 2024-02-29.
    entries = _custom_entries("""
        2023-04-01 custom "budget" Expenses:Tax "fiscal_year"    366.00 USD
        2023-04-01 custom "budget" Expenses:Fee "fiscal_quarter" 910.00 USD
        """)
    budgets, errors = parse_budgets(entries, FiscalYearEnd(3, 31))
    assert not errors

    def budget(account: str, begin: date, end: date) -> dict[str, D]:
        return _cents(calculate_budget(budgets, account, begin, end))

    # 366 days in the fiscal year, so 1 per day.
    tax = "Expenses:Tax"
    assert budget(tax, date(2024, 3, 1), date(2024, 4, 1)) == {"USD": D(31)}
    # 365 days in the next fiscal year: 30 * 366 / 365 = 30.082...
    assert budget(tax, date(2024, 4, 1), date(2024, 5, 1)) == {
        "USD": D("30.08")
    }
    # The fiscal quarters Jan-Mar and Apr-Jun 2024 both have 91 days, so
    # 910 is 10 per day: 7 * 10 + 4 * 10 = 110
    fee = "Expenses:Fee"
    assert budget(fee, date(2024, 3, 25), date(2024, 4, 5)) == {"USD": D(110)}
    assert calculate_budget_children(
        budgets, "Expenses", date(2024, 3, 1), date(2024, 3, 2)
    ) == {"USD": D(1) + D(10)}


@pytest.mark.parametrize(
    ("fye", "budget_line"),
    [
        # Fiscal intervals need a fiscal year end other than 12-31.
        (
            FiscalYearEnd(12, 31),
            '2024-01-01 custom "budget" Expenses:A "fiscal_year" 1 USD',
        ),
        # A fiscal year that starts on 04-06 has no quarters.
        (
            FiscalYearEnds.UK,
            '2024-01-01 custom "budget" Expenses:A "fiscal_quarter" 1 USD',
        ),
        (
            FiscalYearEnd(12, 31),
            '2024-01-01 custom "budget" Expenses:A "fortnightly" 1 USD',
        ),
        # The amount is missing.
        (
            FiscalYearEnd(12, 31),
            '2024-01-01 custom "budget" Expenses:A "monthly"',
        ),
    ],
)
def test_invalid_budget_is_rejected(
    fye: FiscalYearEnd, budget_line: str
) -> None:
    budgets, errors = parse_budgets(_custom_entries(budget_line), fye)
    assert not budgets
    assert len(errors) == 1
    assert errors[0].message.startswith("Failed to parse budget entry")


def test_unbalanced_transaction_is_rejected(tmp_path: Path) -> None:
    ledger = _write_ledger(
        tmp_path,
        """
        option "operating_currency" "USD"
        2024-01-01 open Assets:Bank
        2024-01-01 open Expenses:Food

        2024-01-10 * "Groceries, typo in one leg"
          Expenses:Food               120.50 USD
          Assets:Bank                -125.00 USD
        """,
    )
    assert [e.message for e in ledger.errors] == [
        "Transaction does not balance: (-4.50 USD)"
    ]


def test_wrong_balance_assertion_is_rejected(tmp_path: Path) -> None:
    ledger = _write_ledger(
        tmp_path,
        LEDGER.replace(
            "2024-02-01 balance Assets:Bank   2634.25 USD",
            "2024-02-01 balance Assets:Bank   2634.52 USD",
        ),
    )
    assert len(ledger.errors) == 1
    assert ledger.errors[0].message == (
        "Balance failed for 'Assets:Bank': expected 2634.52 USD != "
        "accumulated 2634.25 USD (0.27 too little)"
    )


def test_inventory_lots_are_kept_apart() -> None:
    # Two lots of the same commodity at different costs are separate
    # positions, and the cost of both is 2 * 50 + 3 * 60 = 280.
    entries, errors, _ = load_string(
        dedent("""
        2024-01-01 open Assets:Broker
        2024-01-01 open Assets:Bank
        2024-01-02 * "lot 1"
          Assets:Broker   2 ABC {50.00 USD}
          Assets:Bank
        2024-01-03 * "lot 2"
          Assets:Broker   3 ABC {60.00 USD}
          Assets:Bank
        """)
    )
    assert not errors
    lots = CounterInventory()
    for entry in entries:
        for posting in getattr(entry, "postings", []):
            if posting.account == "Assets:Broker":
                lots.add_position(posting)
    assert sorted(lots.to_strings()) == [
        "2 ABC {50.00 USD, 2024-01-02}",
        "3 ABC {60.00 USD, 2024-01-03}",
    ]
    assert dict(AT_COST.apply(lots)) == {"USD": D("280.00")}
    assert dict(UNITS.apply(lots)) == {"ABC": D(5)}
