"""Internal API.

This is used to pre-process some data that is used in the templates, allowing
this part of the functionality to be tested and allowing some end-to-end tests
for the frontend data validation.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from flask import current_app
from flask import url_for
from flask_babel import gettext
from msgspec import Struct

from fava.context import g
from fava.serialisation import serialise
from fava.util.excel import HAVE_EXCEL

if TYPE_CHECKING:  # pragma: no cover
    from collections.abc import Sequence
    from typing import Literal

    from fava.beans.abc import Meta
    from fava.core.accounts import AccountDict
    from fava.core.charts import DateAndBalance
    from fava.core.charts import DateAndBalanceWithBudget
    from fava.core.extensions import ExtensionDetails
    from fava.core.fava_options import FavaOptions
    from fava.core.tree import SerialisedTreeNode
    from fava.helpers import BeancountError
    from fava.util.date import Interval
    from fava.util.date import IntervalKey


class SerialisedError(Struct, frozen=True):
    """A Beancount error, as passed to the frontend."""

    type: str
    source: Meta | None
    message: str

    @staticmethod
    def from_beancount_error(err: BeancountError) -> SerialisedError:
        """Get a serialisable error from a Beancount error."""
        source = dict(err.source) if err.source is not None else None
        if source is not None:
            source.pop("__tolerances__", None)
        return SerialisedError(err.__class__.__name__, source, err.message)


class LedgerData(Struct, frozen=True):
    """This is used as report-independent data in the frontend."""

    accounts: Sequence[str]
    account_details: AccountDict
    base_url: str
    currencies: Sequence[str]
    currency_names: dict[str, str]
    errors: Sequence[SerialisedError]
    fava_options: FavaOptions
    incognito: bool
    have_excel: bool
    links: Sequence[str]
    options: dict[str, str | Sequence[str]]
    payees: Sequence[str]
    precisions: dict[str, int]
    tags: Sequence[str]
    years: Sequence[str]
    user_queries: Sequence[object]
    upcoming_events_count: int
    extensions: Sequence[ExtensionDetails]
    sidebar_links: Sequence[tuple[str, str]]
    other_ledgers: Sequence[tuple[str, str]]


def get_errors() -> list[SerialisedError]:
    """Serialise errors (do not pass entry as that might fail serialisation."""
    return [SerialisedError.from_beancount_error(e) for e in g.ledger.errors]


def _get_options() -> dict[str, str | Sequence[str]]:
    options = g.ledger.options
    return {
        "documents": options["documents"],
        "filename": options["filename"],
        "include": options["include"],
        "operating_currency": options["operating_currency"],
        "title": options["title"],
        "name_assets": options["name_assets"],
        "name_liabilities": options["name_liabilities"],
        "name_equity": options["name_equity"],
        "name_income": options["name_income"],
        "name_expenses": options["name_expenses"],
    }


def get_ledger_data() -> LedgerData:
    """Get the report-independent ledger data."""
    ledger = g.ledger
    all_queries = ledger.all_entries_by_type.Query

    return LedgerData(
        ledger.attributes.accounts,
        ledger.accounts,
        url_for("index"),
        ledger.attributes.currencies,
        ledger.commodities.names,
        get_errors(),
        ledger.fava_options,
        current_app.config["INCOGNITO"],
        HAVE_EXCEL,
        ledger.attributes.links,
        _get_options(),
        ledger.attributes.payees,
        ledger.format_decimal.precisions,
        ledger.attributes.tags,
        ledger.attributes.years,
        [
            serialise(query)
            for query in all_queries[
                : ledger.fava_options.sidebar_show_queries
            ]
        ],
        len(ledger.misc.upcoming_events),
        ledger.extensions.extension_details,
        ledger.misc.sidebar_links,
        [
            (ledger.options["title"], url_for("index", bfile=file_slug))
            for (file_slug, ledger) in current_app.config["LEDGERS"].items()
            if file_slug != g.beancount_file_slug
        ],
    )


class BalancesChart(Struct, frozen=True):
    """Data for a balances chart."""

    label: str
    data: Sequence[DateAndBalance]
    type: Literal["balances"] = "balances"
    key: str | None = None


class BarChart(Struct, frozen=True):
    """Data for a bar chart."""

    label: str
    data: Sequence[DateAndBalanceWithBudget]
    interval: IntervalKey
    type: Literal["bar"] = "bar"
    key: str | None = None


class HierarchyChart(Struct, frozen=True):
    """Data for a hierarchy chart."""

    label: str
    data: SerialisedTreeNode
    type: Literal["hierarchy"] = "hierarchy"
    key: str | None = None


if TYPE_CHECKING:  # pragma: no cover
    ChartData = BalancesChart | BarChart | HierarchyChart


class ChartApi:
    """Functions to generate chart data."""

    @staticmethod
    def account_balance(account_name: str) -> ChartData:
        """Generate data for an account balances chart."""
        return BalancesChart(
            gettext("Account Balance"),
            g.ledger.charts.linechart(
                g.filtered,
                account_name,
                g.conv,
            ),
            key="account_balance",
        )

    @staticmethod
    def hierarchy(
        account_name: str,
        *,
        label: str | None = None,
    ) -> ChartData:
        """Generate data for an account hierarchy chart."""
        return HierarchyChart(
            label or account_name,
            g.ledger.charts.hierarchy(
                g.filtered,
                account_name,
                g.conv,
            ),
        )

    @staticmethod
    def interval_totals(
        interval: Interval,
        account_name: str | tuple[str, ...],
        label: str | None = None,
        *,
        key: str | None = None,
        invert: bool = False,
    ) -> ChartData:
        """Generate data for an account per interval chart."""
        return BarChart(
            label or str(account_name),
            g.ledger.charts.interval_totals(
                g.filtered,
                interval,
                account_name,
                g.conv,
                invert=invert,
            ),
            interval.key,
            key=key,
        )

    @staticmethod
    def net_worth_by_account() -> ChartData:
        """Show the accounts contributing to net worth."""
        return BarChart(
            gettext("Net Worth by Account"),
            g.ledger.charts.net_worth_by_account(
                g.filtered, g.interval, g.conv
            ),
            g.interval.key,
            key="net_worth_by_account",
        )

    @staticmethod
    def net_worth() -> ChartData:
        """Generate data for net worth chart."""
        return BalancesChart(
            gettext("Net Worth"),
            g.ledger.charts.net_worth(g.filtered, g.interval, g.conv),
            key="net_worth",
        )
