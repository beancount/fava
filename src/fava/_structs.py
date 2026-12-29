"""msgspec Structs used in serialisation."""

from __future__ import annotations

import datetime as dt  # noqa: TC003 - needed for msgspec
from decimal import Decimal  # noqa: TC003 - needed for msgspec
from typing import dataclass_transform

from beancount.core.data import Booking  # noqa: TC002 - needed for msgspec
from msgspec import Struct
from msgspec import UNSET
from msgspec import UnsetType  # noqa: TC002 - needed for msgspec

from fava.core.inventory import _Amount  # noqa: TC001 - needed for msgspec
from fava.core.inventory import _Cost  # noqa: TC001 - needed for msgspec


class TaggedDecimal(Struct, frozen=True, tag="Decimal", tag_field="t"):
    """A Decimal value (in metadata or custom entries)."""

    value: Decimal


class TaggedDate(Struct, frozen=True, tag="date", tag_field="t"):
    """A date value (in metadata or custom entries)."""

    value: dt.date


class TaggedAmount(Struct, frozen=True, tag="Amount", tag_field="t"):
    """An Amount value (in metadata or custom entries)."""

    number: Decimal
    currency: str


class TaggedAccount(Struct, frozen=True, tag="Account", tag_field="t"):
    """An account value (in custom entries)."""

    value: str


MetaValue = str | bool | int | TaggedDecimal | TaggedDate | TaggedAmount | None
CustomValue = (
    str | bool | TaggedDecimal | TaggedDate | TaggedAmount | TaggedAccount
)


# mark it so that ty realizes the subclasses are frozen as well:
@dataclass_transform(frozen_default=True)
class EntryStruct(Struct, frozen=True, tag_field="t", kw_only=True):
    """msgspec Struct representations of entries."""

    date: dt.date
    meta: list[tuple[str, MetaValue]]
    # Only present when sending entries to the frontend.
    entry_hash: str = ""


class Balance(EntryStruct):
    account: str
    amount: _Amount
    diff_amount: _Amount | None = None
    tolerance: Decimal | None = None


class Close(EntryStruct):
    account: str


class Commodity(EntryStruct):
    currency: str


class Custom(EntryStruct):
    type: str
    values: list[CustomValue]


class Document(EntryStruct):
    account: str
    filename: str
    tags: frozenset[str] | None = None
    links: frozenset[str] | None = None


class Event(EntryStruct):
    type: str
    description: str


class Note(EntryStruct):
    account: str
    comment: str
    tags: frozenset[str] | None = None
    links: frozenset[str] | None = None


class Open(EntryStruct):
    account: str
    currencies: list[str] | None
    booking: Booking | None = None


class Pad(EntryStruct):
    account: str
    source_account: str


class Price(EntryStruct):
    currency: str
    amount: _Amount


class Query(EntryStruct):
    name: str
    query_string: str


class Posting(Struct, frozen=True, kw_only=True, omit_defaults=True):
    account: str
    amount: str = ""
    flag: str = ""
    meta: list[tuple[str, MetaValue]] | None = None
    # Only set for booked postings, which are sent to display in the journal.
    units: _Amount | None = None
    cost: _Cost | None = None
    price: _Amount | None = None


class Transaction(EntryStruct):
    flag: str
    narration: str
    postings: list[Posting]
    payee: str = ""
    tags: frozenset[str] = frozenset()
    links: frozenset[str] = frozenset()
    # Display only, for transactions in the general journal.
    size: _Amount | UnsetType = UNSET
