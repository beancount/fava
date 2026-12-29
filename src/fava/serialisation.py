"""(De)serialisation of entries.

When adding entries, these are saved via the JSON API - using the functionality
of this module to obtain the appropriate data structures from
`beancount.core.data`. Similarly, for the full entry completion, a JSON
representation of the entry is provided.

This is not intended to work well enough for full roundtrips yet.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Mapping
from decimal import Decimal
from functools import singledispatch
from typing import Any
from typing import TYPE_CHECKING

from beancount.core import amount
from beancount.core.account import TYPE as ACCOUNT_TYPE
from beancount.parser.parser import parse_string
from msgspec import UNSET
from msgspec.structs import replace as replace_struct

from fava._structs import Balance
from fava._structs import Close
from fava._structs import Commodity
from fava._structs import Custom
from fava._structs import Document
from fava._structs import Event
from fava._structs import Note
from fava._structs import Open
from fava._structs import Pad
from fava._structs import Posting
from fava._structs import Price
from fava._structs import Query
from fava._structs import TaggedAccount
from fava._structs import TaggedAmount
from fava._structs import TaggedDate
from fava._structs import TaggedDecimal
from fava._structs import Transaction
from fava.beans import abc
from fava.beans import create
from fava.beans import protocols
from fava.beans.funcs import hash_entry
from fava.beans.helpers import replace
from fava.beans.str import to_string
from fava.core.inventory import _Amount
from fava.core.inventory import _Cost
from fava.helpers import FavaAPIError

if TYPE_CHECKING:  # pragma: no cover
    from collections.abc import Callable
    from collections.abc import Iterable

    from msgspec import UnsetType

    from fava._structs import CustomValue
    from fava._structs import MetaValue


class InvalidAmountError(FavaAPIError):
    """Invalid amount."""

    def __init__(self, amount: str) -> None:
        super().__init__(f"Invalid amount: {amount}")


SerialisableValue = (
    abc.Directive
    | amount.Amount
    | protocols.Amount
    | dt.date
    | str
    | int
    | Decimal
    | None
    | Mapping[str, "SerialisableValue"]
)


@singledispatch
def serialise(o: SerialisableValue) -> object:
    """Map a value so that it can be serialised to JSON."""
    # Serialise a value that does not need any special handling
    return o


def _serialise_dict(o: Mapping[str, SerialisableValue]) -> dict[str, Any]:
    # Beancount's inferred tolerances (meta.__tolerances__) can contain the
    # MISSING sentinel as a key, which cannot be serialised to JSON.
    return {k: serialise(v) for k, v in o.items() if isinstance(k, str)}


serialise.register(dict, _serialise_dict)


def _tag_value(
    o: Decimal | dt.date | amount.Amount | protocols.Amount,
) -> TaggedDecimal | TaggedDate | TaggedAmount:
    """Tag a metadata or custom value that is not a native JSON type."""
    if isinstance(o, Decimal):
        return TaggedDecimal(o)
    if isinstance(o, dt.date):
        return TaggedDate(o)
    return TaggedAmount(o.number, o.currency)  # type: ignore[arg-type]  # ty: ignore[invalid-argument-type]


def _serialise_meta_value(o: SerialisableValue) -> object:
    if isinstance(o, (Decimal, amount.Amount)) or (
        isinstance(o, dt.date) and not isinstance(o, dt.datetime)
    ):
        return _tag_value(o)
    if o is None or isinstance(
        o, (str, int, float, dt.datetime, list, tuple, set, frozenset, dict)
    ):
        return serialise(o)
    # Plugins might set arbitrary values that msgspec cannot encode.
    return str(o)


def _serialise_custom_value(o: protocols.ValueType) -> CustomValue:
    value = o.value
    if isinstance(value, str) and o.dtype == ACCOUNT_TYPE:
        return TaggedAccount(value)
    if isinstance(value, (str, bool)):
        return value
    return _tag_value(value)


def _serialise_meta(o: abc.Meta) -> list[tuple[str, Any]]:
    return [(k, _serialise_meta_value(v)) for k, v in o.items()]


@serialise.register
def _(o: abc.Balance) -> Balance:
    return Balance(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        account=o.account,
        amount=_Amount.from_amount(o.amount),
        diff_amount=_Amount.from_amount(o.diff_amount),
        tolerance=o.tolerance,
    )


@serialise.register
def _(o: abc.Close) -> Close:
    return Close(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        account=o.account,
    )


@serialise.register
def _(o: abc.Commodity) -> Commodity:
    return Commodity(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        currency=o.currency,
    )


@serialise.register
def _(o: abc.Custom) -> Custom:
    return Custom(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        type=o.type,
        values=[_serialise_custom_value(v) for v in o.values],
    )


@serialise.register
def _(o: abc.Document) -> Document:
    return Document(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        account=o.account,
        filename=o.filename,
        tags=o.tags,
        links=o.links,
    )


@serialise.register
def _(o: abc.Event) -> Event:
    return Event(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        type=o.type,
        description=o.description,
    )


@serialise.register
def _(o: abc.Note) -> Note:
    return Note(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        account=o.account,
        comment=o.comment,
        tags=o.tags,
        links=o.links,
    )


@serialise.register
def _(o: abc.Open) -> Open:
    return Open(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        account=o.account,
        currencies=list(o.currencies) if o.currencies else None,
        booking=o.booking,
    )


@serialise.register
def _(o: abc.Pad) -> Pad:
    return Pad(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        account=o.account,
        source_account=o.source_account,
    )


@serialise.register
def _(o: abc.Price) -> Price:
    return Price(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        currency=o.currency,
        amount=_Amount.from_amount(o.amount),
    )


@serialise.register
def _(o: abc.Query) -> Query:
    return Query(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        name=o.name,
        query_string=o.query_string,
    )


def _serialise_posting(o: abc.Posting) -> Posting:
    position_str = to_string(o) if o.units is not None else ""

    if o.price is not None:
        position_str += f" @ {to_string(o.price)}"

    return Posting(
        account=o.account,
        amount=position_str,
        flag=o.flag or "",
        meta=_serialise_meta(o.meta) if o.meta is not None else None,
    )


def _serialise_journal_posting(o: abc.Posting) -> Posting:
    return replace_struct(
        _serialise_posting(o),
        units=_Amount.from_amount(o.units),
        cost=_Cost.from_cost(o.cost),
        price=_Amount.from_amount(o.price),
    )


def _serialise_transaction(
    o: abc.Transaction,
    serialise_posting: Callable[[abc.Posting], Posting] = _serialise_posting,
) -> Transaction:
    return Transaction(
        entry_hash=hash_entry(o),
        date=o.date,
        meta=_serialise_meta(o.meta),
        flag=o.flag,
        narration=o.narration,
        postings=list(map(serialise_posting, o.postings)),
        payee=o.payee or "",
        tags=o.tags,
        links=o.links,
    )


serialise.register(abc.Transaction, _serialise_transaction)


def _transaction_size(postings: list[Posting]) -> _Amount | UnsetType:
    """Sum one side of a balanced transaction in a single unit currency."""
    currency = None
    positive = negative = Decimal(0)
    for posting in postings:
        units = posting.units
        # With a cost or price, balancing weights can differ from units.
        if (
            units is None
            or posting.cost is not None
            or posting.price is not None
        ):
            return UNSET
        if currency is None:
            currency = units.currency
        elif currency != units.currency:
            return UNSET
        if units.number > 0:
            positive += units.number
        else:
            negative -= units.number
    if currency is None or positive != negative:
        return UNSET
    return _Amount(positive, currency)


def serialise_journal_entry(
    entry: abc.Directive, *, include_size: bool = False
) -> object:
    """Serialise a booked entry for display in the journal.

    In addition to :func:`serialise`, this includes the units, cost and price
    of postings (which are only well-defined for booked entries).
    """
    if isinstance(entry, abc.Transaction):
        txn = _serialise_transaction(entry, _serialise_journal_posting)
        if include_size:
            return replace_struct(txn, size=_transaction_size(txn.postings))
        return txn
    return serialise(entry)


def _deserialise_meta_value(
    o: MetaValue,
) -> str | bool | int | Decimal | dt.date | protocols.Amount | None:
    """Deserialise a single metadata value, unwrapping the tagged types."""
    if isinstance(o, (TaggedDecimal, TaggedDate)):
        return o.value
    if isinstance(o, TaggedAmount):
        return create.amount(o.number, o.currency)
    return o


def _deserialise_meta(
    o: Iterable[tuple[str, MetaValue]],
) -> abc.Meta:
    """Deserialise metadata key-value pairs, restoring the tagged values."""
    return {key: _deserialise_meta_value(value) for key, value in o}


def _deserialise_posting(posting: Posting) -> abc.Posting:
    """Parse JSON to a Beancount Posting."""
    entries, errors, _ = parse_string(
        f'2000-01-01 * "" ""\n Assets:Account {posting.amount}',
    )
    if errors:
        raise InvalidAmountError(posting.amount)
    txn = entries[0]
    if not isinstance(txn, abc.Transaction):  # pragma: no cover
        msg = "Expected transaction"
        raise TypeError(msg)
    pos = txn.postings[0]
    return replace(
        pos,
        account=posting.account,
        flag=posting.flag or None,
        meta=_deserialise_meta(posting.meta) if posting.meta else None,
    )


def deserialise(entry: Balance | Note | Transaction) -> abc.Directive:
    """Convert an entry received from the frontend to a Beancount entry."""
    if isinstance(entry, Transaction):
        return create.transaction(
            meta=_deserialise_meta(entry.meta),
            date=entry.date,
            flag=entry.flag,
            payee=entry.payee,
            narration=entry.narration,
            tags=entry.tags,
            links=entry.links,
            postings=[_deserialise_posting(pos) for pos in entry.postings],
        )
    if isinstance(entry, Balance):
        return create.balance(
            meta=_deserialise_meta(entry.meta),
            date=entry.date,
            account=entry.account,
            amount=create.amount(entry.amount.number, entry.amount.currency),
        )

    comment = entry.comment.replace('"', "")
    return create.note(
        meta=_deserialise_meta(entry.meta),
        date=entry.date,
        account=entry.account,
        comment=comment,
    )
