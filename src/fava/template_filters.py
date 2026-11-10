"""Template filters for Fava.

All functions in this module will be automatically added as template filters.
"""

from __future__ import annotations

from decimal import Decimal
from re import sub
from typing import TYPE_CHECKING

from fava.context import g

if TYPE_CHECKING:  # pragma: no cover
    from typing import TypeVar

    T = TypeVar("T")


ZERO = Decimal()


def replace_numbers(value: T) -> str | None:
    """Replace numbers, to be used in incognito mode."""
    return sub(r"[0-9]", "X", str(value)) if value is not None else None


def passthrough_numbers(value: T) -> T:
    """Pass through value unchanged."""
    return value


def format_currency(value: Decimal, currency: str | None = None) -> str:
    """Format a value using the derived precision for a specified currency."""
    return g.ledger.format_decimal(value or ZERO, currency)
