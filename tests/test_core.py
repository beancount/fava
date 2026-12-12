from __future__ import annotations

from datetime import timedelta
from pathlib import Path
from textwrap import dedent
from typing import TYPE_CHECKING

import pytest

from fava.beans.funcs import hash_entry
from fava.core import EntryNotFoundForHashError
from fava.core import FavaLedger
from fava.core import FilteredLedger
from fava.util.date import local_today
from fava.util.date import Month

if TYPE_CHECKING:  # pragma: no cover
    from collections.abc import Sequence

    from fava.beans.abc import Directive


def test_attributes(example_ledger: FavaLedger) -> None:
    assert len(example_ledger.attributes.accounts) == 61
    assert "Assets" not in example_ledger.attributes.accounts


def test_filtered_ledger(
    small_example_ledger: FavaLedger,
) -> None:
    filtered = FilteredLedger(small_example_ledger, account="NONE")
    assert not filtered.entries
    assert (
        filtered.entries_with_all_prices
        == small_example_ledger.all_entries_by_type.Price
    )
    assert filtered.prices("EUR", "USD")
    assert filtered.prices("UNKNOWN1", "UNKNOWN2") == []
    assert filtered.date_range is None
    assert not filtered.interval_ranges(Month)

    all_entries = FilteredLedger(small_example_ledger)
    closed_acc = "Assets:Account1"
    unclosed_acc = "Expenses:Food"
    assert all_entries.account_is_closed(closed_acc)
    assert not all_entries.account_is_closed(unclosed_acc)

    year_2012 = FilteredLedger(small_example_ledger, time="2012")
    assert not year_2012.account_is_closed(closed_acc)
    assert not year_2012.account_is_closed(unclosed_acc)


def test_ledger_get_entry(
    small_example_ledger: FavaLedger,
) -> None:
    first = small_example_ledger.all_entries[0]
    assert small_example_ledger.get_entry(hash_entry(first)) == first

    with pytest.raises(EntryNotFoundForHashError):
        small_example_ledger.get_entry("asdfa")


def test_paths_to_watch(
    example_ledger: FavaLedger,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    assert example_ledger.paths_to_watch() == (
        [Path(example_ledger.beancount_file_path)],
        [],
    )
    monkeypatch.setitem(example_ledger.options, "documents", ["folder"])  # ty:ignore[invalid-argument-type]
    base = Path(example_ledger.beancount_file_path).parent / "folder"
    assert example_ledger.paths_to_watch() == (
        [Path(example_ledger.beancount_file_path)],
        [
            base / account
            for account in [
                "Assets",
                "Liabilities",
                "Equity",
                "Income",
                "Expenses",
            ]
        ],
    )


def test_account_metadata(example_ledger: FavaLedger) -> None:
    data = example_ledger.accounts["Assets:US:BofA"].meta
    assert data["address"] == "123 America Street, LargeTown, USA"
    assert data["institution"] == "Bank of America"

    assert not example_ledger.accounts["Assets"].meta
    assert not example_ledger.accounts["NOACCOUNT"].meta


def test_group_entries(
    example_ledger: FavaLedger,
    load_doc_entries: Sequence[Directive],
) -> None:
    """
    2010-11-12 * "test"
        Assets:T   4.00 USD
        Expenses:T
    2010-11-12 * "test"
        Assets:T   4.00 USD
        Expenses:T
    2012-12-12 note Expenses:T "test"
    """

    assert len(load_doc_entries) == 3
    data = example_ledger.group_entries_by_type(load_doc_entries)
    assert data.Note == [load_doc_entries[2]]
    assert data.Transaction == load_doc_entries[0:2]


def test_account_uptodate_status(example_ledger: FavaLedger) -> None:
    accounts = example_ledger.accounts
    assert accounts["Assets:US:BofA"].uptodate_status is None
    assert accounts["Assets:US:BofA:Checking"].uptodate_status == "yellow"
    assert accounts["Liabilities:US:Chase:Slate"].uptodate_status == "green"


def test_account_balance_directive(example_ledger: FavaLedger) -> None:
    today = local_today()
    bal = f"{today} balance Assets:US:BofA:Checking              1632.79 USD\n"

    assert (
        example_ledger.accounts["Assets:US:BofA:Checking"].balance_string
        == bal
    )
    assert example_ledger.accounts.all_balance_directives() == bal


def test_account_balance_directive_ignores_today_and_future(
    tmp_path: Path,
) -> None:
    today = local_today()
    later = today + timedelta(days=30)
    ledger_path = tmp_path / "ledger.beancount"
    ledger_path.write_text(
        dedent(f"""
        option "operating_currency" "USD"
        2020-01-01 open Assets:Cash
          fava-uptodate-indication: TRUE
        2020-01-01 open Equity:Opening-Balances
        2020-01-01 open Expenses:Food

        2020-01-02 * "opening balance"
          Assets:Cash               100.00 USD
          Equity:Opening-Balances

        {today} * "lunch"
          Expenses:Food              10.00 USD
          Assets:Cash

        {later} * "scheduled"
          Expenses:Food               5.00 USD
          Assets:Cash
        """),
        encoding="utf-8",
    )
    ledger = FavaLedger(str(ledger_path))
    assert not ledger.errors

    # A balance directive applies at the start of its date, so neither the
    # posting from today nor the future one is part of it.
    bal = ledger.accounts["Assets:Cash"].balance_string
    assert bal == (
        f"{today} balance Assets:Cash                           100.00 USD\n"
    )

    # The suggested directive passes when added to the ledger.
    with ledger_path.open("a", encoding="utf-8") as ledger_file:
        ledger_file.write(bal)
    ledger.load_file()
    assert not ledger.errors


def test_commodity_names(example_ledger: FavaLedger) -> None:
    assert example_ledger.commodities.name("USD") == "US Dollar"
    assert example_ledger.commodities.name("NOCOMMODITY") == "NOCOMMODITY"
    assert example_ledger.commodities.name("VMMXX") == "VMMXX"


def test_paginate_journal(small_example_ledger: FavaLedger) -> None:
    empty = FilteredLedger(small_example_ledger, filter="never")
    first_page = empty.paginate_journal(1)
    assert first_page
    assert not first_page.entries
    assert first_page.total_pages == 1

    filtered = FilteredLedger(small_example_ledger)
    total_entries = len(filtered.journal_entries)
    assert total_entries > 4, "Need at least 4 entries for this test"

    per_page = 2
    expected_total_pages = (total_entries + per_page - 1) // per_page

    all_indices = []
    all_entries = []
    for page in range(1, expected_total_pages + 1):
        journal_page = filtered.paginate_journal(page, per_page)
        assert journal_page
        assert journal_page.total_pages == expected_total_pages
        assert journal_page.entries
        all_indices.extend(
            [entry_tuple[0] for entry_tuple in journal_page.entries]
        )
        all_entries.extend(
            [id(entry_tuple[1]) for entry_tuple in journal_page.entries]
        )

    assert len(set(all_indices)) == total_entries
    assert all(0 <= idx < total_entries for idx in all_indices)
    assert len(set(all_entries)) == total_entries
