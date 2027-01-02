"""Provide data suitable for Fava's charts."""

from __future__ import annotations

from collections import defaultdict
from re import Pattern
from typing import TYPE_CHECKING

import msgspec
from beancount.core.number import MISSING
from flask.json.provider import JSONProvider
from markupsafe import Markup
from msgspec import Struct

from fava.beans.abc import Transaction
from fava.beans.account import account_tester
from fava.beans.flags import FLAG_UNREALIZED
from fava.beans.helpers import slice_entry_dates
from fava.core.conversion import conversion_from_str
from fava.core.inventory import CounterInventory
from fava.core.module_base import FavaModule
from fava.util import listify
from fava.util.date import FiscalYearEnd

try:
    from typing import override
except ImportError:  # pragma: no cover
    from typing_extensions import override

if TYPE_CHECKING:  # pragma: no cover
    from collections.abc import Iterable
    from collections.abc import Mapping
    from datetime import date
    from decimal import Decimal

    from fava.beans.abc import Posting
    from fava.core import FilteredLedger
    from fava.core.conversion import Conversion
    from fava.core.inventory import SimpleCounterInventory
    from fava.core.tree import SerialisedTreeNode
    from fava.util.date import Interval


def _enc_hook(o: object) -> object:
    """Specific serialisation for data types unknown to msgspec."""
    if isinstance(o, Pattern):
        return o.pattern
    if isinstance(o, Markup):
        return str(o)
    if isinstance(o, FiscalYearEnd):
        return {"month": o.month, "day": o.day}
    if o is MISSING:  # pragma: no cover
        return None
    msg = f"Unsupported type: {type(o)}"  # pragma: no cover
    raise NotImplementedError(msg)  # pragma: no cover


_encoder = msgspec.json.Encoder(enc_hook=_enc_hook, order="sorted")
_decoder = msgspec.json.Decoder()


def dumps(obj: object) -> str:
    """Dump as a JSON string."""
    return _encoder.encode(obj).decode("utf-8")


def loads(s: str | bytes) -> object:
    """Load a JSON string."""
    return _decoder.decode(s)


class FavaJSONProvider(JSONProvider):
    """Use custom JSON encoder and decoder."""

    @override
    def dumps(self, obj: object, **_kwargs: object) -> str:
        return _encoder.encode(obj).decode("utf-8")

    @override
    def loads(self, s: str | bytes, **_kwargs: object) -> object:
        return _decoder.decode(s)


class DateAndBalance(Struct, frozen=True):
    """Balance at a date."""

    date: date
    balance: SimpleCounterInventory


class DateAndBalanceWithBudget(Struct, frozen=True):
    """Balance at a date with a budget."""

    date: date
    balance: SimpleCounterInventory
    account_balances: Mapping[str, SimpleCounterInventory]
    budgets: Mapping[str, Decimal]


class ChartModule(FavaModule):
    """Return data for the various charts in Fava."""

    def hierarchy(
        self,
        filtered: FilteredLedger,
        account_name: str,
        conversion: Conversion,
    ) -> SerialisedTreeNode:
        """Render an account tree."""
        tree = filtered.root_tree
        return tree.get(account_name).serialise(
            conversion, self.ledger.prices, filtered.end_date
        )

    @listify
    def interval_totals(
        self,
        filtered: FilteredLedger,
        interval: Interval,
        accounts: str | tuple[str, ...],
        conversion: str | Conversion,
        *,
        invert: bool = False,
    ) -> Iterable[DateAndBalanceWithBudget]:
        """Render totals for account (or accounts) in the intervals.

        Args:
            filtered: The filtered ledger.
            interval: An interval.
            accounts: A single account (str) or a tuple of accounts.
            conversion: The conversion to use.
            invert: invert all numbers.

        Yields:
            The balances and budgets for the intervals.
        """
        conv = conversion_from_str(conversion)
        prices = self.ledger.prices
        is_child_account = account_tester(accounts, with_children=True)

        # limit the bar charts to 100 intervals
        intervals = filtered.interval_ranges(interval)[-100:]

        for date_range in intervals:
            inventory = CounterInventory()
            entries = slice_entry_dates(
                filtered.entries, date_range.begin, date_range.end
            )
            account_inventories: dict[str, CounterInventory] = defaultdict(
                CounterInventory,
            )
            for entry in entries:
                for posting in getattr(entry, "postings", []):
                    if is_child_account(posting.account):
                        account_inventories[posting.account].add_position(
                            posting,
                        )
                        inventory.add_position(posting)
            balance = conv.apply(
                inventory,
                prices,
                date_range.end_inclusive,
            )
            account_balances = {
                account: conv.apply(
                    acct_value,
                    prices,
                    date_range.end_inclusive,
                )
                for account, acct_value in account_inventories.items()
            }
            budgets = (
                self.ledger.budgets.calculate_children(
                    accounts,
                    date_range.begin,
                    date_range.end,
                )
                if isinstance(accounts, str)
                else {}
            )

            if invert:
                balance = -balance
                budgets = {k: -v for k, v in budgets.items()}
                account_balances = {k: -v for k, v in account_balances.items()}

            yield DateAndBalanceWithBudget(
                date_range.end_inclusive,
                balance,
                account_balances,
                budgets,
            )

    @listify
    def linechart(
        self,
        filtered: FilteredLedger,
        account_name: str,
        conversion: str | Conversion,
    ) -> Iterable[DateAndBalance]:
        """Get the balance of an account as a line chart.

        Args:
            filtered: The filtered ledger.
            account_name: A string.
            conversion: The conversion to use.

        Yields:
            Dicts for all dates on which the balance of the given
            account has changed containing the balance (in units) of the
            account at that date.
        """
        conv = conversion_from_str(conversion)

        def _balances() -> Iterable[tuple[date, CounterInventory]]:
            last_date = None
            running_balance = CounterInventory()
            is_child_account = account_tester(account_name, with_children=True)

            for entry in filtered.entries:
                for posting in getattr(entry, "postings", []):
                    if is_child_account(posting.account):
                        new_date = entry.date
                        if last_date is not None and new_date > last_date:
                            yield (last_date, running_balance)
                        running_balance.add_position(posting)
                        last_date = new_date

            if last_date is not None:
                yield (last_date, running_balance)

        prices = self.ledger.prices

        for d, running_bal in _balances():
            yield DateAndBalance(d, conv.apply(running_bal, prices, d))

    @listify
    def net_worth(
        self,
        filtered: FilteredLedger,
        interval: Interval,
        conversion: str | Conversion,
    ) -> Iterable[DateAndBalance]:
        """Compute net worth.

        Args:
            filtered: The filtered ledger.
            interval: A string for the interval.
            conversion: The conversion to use.

        Yields:
            Dicts for all ends of the given interval containing the
            net worth (Assets + Liabilities) separately converted to all
            operating currencies.
        """
        conv = conversion_from_str(conversion)
        inventory = CounterInventory()
        prices = self.ledger.prices
        for end, postings in self._net_worth_postings(filtered, interval):
            for posting in postings:
                inventory.add_position(posting)
            yield DateAndBalance(end, conv.apply(inventory, prices, end))

    @listify
    def net_worth_by_account(
        self,
        filtered: FilteredLedger,
        interval: Interval,
        conversion: str | Conversion,
    ) -> Iterable[DateAndBalanceWithBudget]:
        """Break down the last 100 net worth points by account."""
        conv = conversion_from_str(conversion)
        prices = self.ledger.prices
        inventory = CounterInventory()
        accounts: dict[str, CounterInventory] = defaultdict(CounterInventory)
        for end, postings in self._net_worth_postings(
            filtered, interval, limit=100
        ):
            for posting in postings:
                inventory.add_position(posting)
                accounts[posting.account].add_position(posting)
            yield DateAndBalanceWithBudget(
                end,
                conv.apply(inventory, prices, end),
                {
                    name: conv.apply(value, prices, end)
                    for name, value in accounts.items()
                },
                {},
            )

    def _net_worth_postings(
        self,
        filtered: FilteredLedger,
        interval: Interval,
        *,
        limit: int | None = None,
    ) -> Iterable[tuple[date, list[Posting]]]:
        """Include the opening balance even when only showing recent bars."""
        transactions = (
            entry
            for entry in filtered.entries
            if (
                isinstance(entry, Transaction)
                and entry.flag != FLAG_UNREALIZED
            )
        )

        is_assets_or_liabilities = account_tester(
            (
                self.ledger.options["name_assets"],
                self.ledger.options["name_liabilities"],
            ),
            with_children=True,
        )

        txn = next(transactions, None)
        ranges = filtered.interval_ranges(interval)
        if limit is not None:
            ranges = ranges[-limit:]
        for date_range in ranges:
            postings: list[Posting] = []
            while txn and txn.date < date_range.end:
                postings.extend(
                    posting
                    for posting in txn.postings
                    if is_assets_or_liabilities(posting.account)
                )
                txn = next(transactions, None)
            yield date_range.end_inclusive, postings
