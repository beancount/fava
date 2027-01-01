from __future__ import annotations

from decimal import Decimal
from typing import TYPE_CHECKING

import pytest
from markupsafe import Markup

from fava.core import FavaLedger
from fava.core.charts import dumps
from fava.core.conversion import AT_COST
from fava.util.date import Day
from fava.util.date import Month

if TYPE_CHECKING:  # pragma: no cover
    from pathlib import Path

    from .conftest import GetFavaLedger
    from .conftest import SnapshotFunc


def test_interval_totals(
    small_example_ledger: FavaLedger,
    snapshot: SnapshotFunc,
) -> None:
    filtered = small_example_ledger.get_filtered()
    for conversion in ["at_cost", "USD"]:
        data = small_example_ledger.charts.interval_totals(
            filtered,
            Month,
            "Expenses",
            conversion,
        )
        snapshot(data, json=True)


def test_interval_totals_inverted(
    small_example_ledger: FavaLedger,
    snapshot: SnapshotFunc,
) -> None:
    filtered = small_example_ledger.get_filtered()
    for conversion in ["at_cost", "USD"]:
        data = small_example_ledger.charts.interval_totals(
            filtered,
            Month,
            "Expenses",
            conversion,
            invert=True,
        )
        snapshot(data, json=True)


@pytest.mark.parametrize("invert", [False, True])
@pytest.mark.parametrize("conversion", ["units", "EUR"])
@pytest.mark.parametrize(
    ("directives", "expected"),
    [
        (
            'Income:Salary "daily" -5000 USD\nExpenses:Food "daily" 3000 USD',
            {"USD": Decimal(-2000)},
        ),
        ('Income:Salary "daily" -5000 USD', {"USD": Decimal(-5000)}),
        ('Expenses:Food "daily" 3000 USD', {"USD": Decimal(3000)}),
        (
            'Income:Salary "daily" -2000 USD\nExpenses:Food "daily" 3000 USD',
            {"USD": Decimal(1000)},
        ),
        (
            'Income:Salary "daily" -3000 USD\nExpenses:Food "daily" 3000 USD',
            {"USD": Decimal(0)},
        ),
        ('Expenses:Food "daily" 0 USD', {"USD": Decimal(0)}),
        ("", {}),
        (
            'Income:Salary "daily" -5000 USD\nExpenses:Food "daily" 3000 EUR',
            {"USD": Decimal(-5000), "EUR": Decimal(3000)},
        ),
    ],
    ids=[
        "profit",
        "income-only",
        "expenses-only",
        "loss",
        "balanced",
        "zero",
        "missing",
        "currencies",
    ],
)
def test_interval_totals_net_profit_budget(
    tmp_path: Path,
    directives: str,
    expected: dict[str, Decimal],
    conversion: str,
    *,
    invert: bool,
) -> None:
    path = tmp_path / "net-profit.beancount"
    budgets = "\n".join(
        f'2017-01-01 custom "budget" {line}'
        for line in directives.splitlines()
    )
    path.write_text(
        'plugin "beancount.plugins.auto_accounts"\n'
        'option "operating_currency" "USD"\n'
        "2017-01-01 price USD 2 EUR\n"
        '2017-01-01 * "Income and spending"\n'
        "  Income:Salary -100 USD\n"
        "  Expenses:Food 30 USD\n"
        "  Assets:Cash 70 USD\n" + budgets,
        encoding="utf-8",
    )
    ledger = FavaLedger(str(path))
    assert not ledger.errors
    filtered = ledger.get_filtered(time="2017-01-01")
    (profit,) = ledger.charts.interval_totals(
        filtered, Day, ("Income", "Expenses"), conversion, invert=invert
    )
    sign = -1 if invert else 1
    assert profit.budgets == {k: sign * v for k, v in expected.items()}
    currency = "USD" if conversion == "units" else "EUR"
    assert profit.balance == {
        currency: sign * Decimal(-70 if currency == "USD" else -140)
    }
    assert profit.account_balances == {
        "Income:Salary": {
            currency: sign * Decimal(-100 if currency == "USD" else -200)
        },
        "Expenses:Food": {
            currency: sign * Decimal(30 if currency == "USD" else 60)
        },
    }


def test_interval_totals_net_profit_periods(
    tmp_path: Path, snapshot: SnapshotFunc
) -> None:
    path = tmp_path / "net-profit-periods.beancount"
    transactions = "\n".join(
        f'2017-{month:02}-10 * "Income and spending"\n'
        "  Income:Salary -100 USD\n"
        "  Expenses:Food 30 USD\n"
        "  Assets:Cash 70 USD\n"
        for month in range(1, 4)
    )
    path.write_text(
        'plugin "beancount.plugins.auto_accounts"\n'
        'option "operating_currency" "USD"\n'
        '2017-02-01 custom "budget" Income:Salary "daily" -5.25 USD\n'
        '2017-02-01 custom "budget" Expenses:Food "daily" 3.10 USD\n'
        '2017-03-01 custom "budget" Expenses:Food "daily" 7.10 USD\n'
        '2017-04-01 custom "budget" Expenses:Food "daily" 5.25 USD\n'
        + transactions,
        encoding="utf-8",
    )
    ledger = FavaLedger(str(path))
    assert not ledger.errors
    filtered = ledger.get_filtered(time="2017-01 - 2017-04")
    data = ledger.charts.interval_totals(
        filtered, Month, ("Income", "Expenses"), "units", invert=True
    )
    assert [d.budgets for d in data] == [
        {},
        {"USD": Decimal("60.20")},
        {"USD": Decimal("-57.35")},
        {"USD": Decimal(0)},
    ]
    assert [d.balance for d in data] == [
        {"USD": Decimal(70)},
        {"USD": Decimal(70)},
        {"USD": Decimal(70)},
        {},
    ]
    snapshot(data, json=True)

    # Account filters select transactions; budgets keep the same account scope
    # as the Income and Expenses charts.
    account_filtered = ledger.get_filtered(
        account="Expenses:Missing", time="2017-01 - 2017-04"
    )
    filtered_data = ledger.charts.interval_totals(
        account_filtered, Month, ("Income", "Expenses"), "units", invert=True
    )
    assert [d.budgets for d in filtered_data] == [d.budgets for d in data]
    assert all(not d.balance for d in filtered_data)
    partial = ledger.charts.interval_totals(
        ledger.get_filtered(time="2017-02-10 - 2017-02-12"),
        Month,
        ("Income", "Expenses"),
        "units",
        invert=True,
    )
    # Budgets are prorated over the selected partial month.
    assert len(partial) == 1
    assert partial[0].budgets == {"USD": Decimal("6.45")}
    assert partial[0].balance == {"USD": Decimal(70)}


def test_linechart_data(
    example_ledger: FavaLedger,
    snapshot: SnapshotFunc,
) -> None:
    filtered = example_ledger.get_filtered()
    for conversion in ["at_cost", "units", "at_value", "USD"]:
        data = example_ledger.charts.linechart(
            filtered,
            "Assets:Testing:MultipleCommodities",
            conversion,
        )
        snapshot(data, json=True)

    assert not example_ledger.charts.linechart(
        filtered,
        "Assets:Testing:MultipleCommodities:NotAnAccount",
        "units",
    )


def test_net_worth(example_ledger: FavaLedger, snapshot: SnapshotFunc) -> None:
    filtered = example_ledger.get_filtered()
    data = example_ledger.charts.net_worth(filtered, Month, "USD")
    snapshot(data, json=True)


def test_net_worth_off_by_one(
    snapshot: SnapshotFunc,
    get_ledger: GetFavaLedger,
) -> None:
    off_by_one = get_ledger("off-by-one")
    off_by_one_filtered = off_by_one.get_filtered()
    assert not off_by_one.errors
    assert len(off_by_one_filtered.entries) == 9

    for interval in [Day, Month]:
        data = off_by_one.charts.net_worth(
            off_by_one_filtered,
            interval,
            "at_value",
        )
        assert len(data) == 4 if interval == Day else 1
        snapshot(data, json=True)


def test_hierarchy(example_ledger: FavaLedger) -> None:
    filtered = example_ledger.get_filtered()

    data = example_ledger.charts.hierarchy(filtered, "Assets", AT_COST)
    assert data.balance_children == {
        "IRAUSD": Decimal("7200.00"),
        "USD": Decimal("94320.27840"),
        "VACHR": Decimal(-82),
    }
    assert data.balance == {}
    etrade = data.children[1].children[2]
    assert etrade.account == "Assets:US:ETrade"
    assert etrade.balance_children == {"USD": Decimal("23137.54")}


def test_interval_totals_sibling_with_shared_prefix(
    small_example_ledger: FavaLedger,
) -> None:
    """Accounts that merely share a name prefix are not children."""
    filtered = small_example_ledger.get_filtered()

    for interval in small_example_ledger.charts.interval_totals(
        filtered, Month, "Expenses:Other", "EUR"
    ):
        assert not interval.balance
        assert not interval.account_balances

    for interval in small_example_ledger.charts.interval_totals(
        filtered, Month, "Expenses:Others", "EUR"
    ):
        assert set(interval.account_balances) == {"Expenses:Others"}


def test_dumps_markup() -> None:
    assert dumps({"a": Markup("<b>")}) == '{"a":"<b>"}'
