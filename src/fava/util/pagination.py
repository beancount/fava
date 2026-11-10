"""Pagination helper."""

from __future__ import annotations

from typing import Literal
from typing import TYPE_CHECKING
from typing import TypeVar

if TYPE_CHECKING:  # pragma: no cover
    from collections.abc import Sequence

T = TypeVar("T")


def paginate(
    seq: Sequence[T],
    page: int,
    per_page: int,
    order: Literal["asc", "desc"],
) -> tuple[Sequence[T], int] | None:
    """Get a page of a sequence (an empty sequence has one empty page).

    Args:
        seq: The sequence to paginate (in ascending order).
        page: Page number (1-indexed).
        per_page: Number of items per page.
        order: The order to return the pages and their items in.

    Returns:
        The items on the page and the total number of pages, or None if the
        page does not exist.
    """
    total_pages = max(1, -(-len(seq) // per_page))
    if not 1 <= page <= total_pages:
        return None
    start = (page - 1) * per_page
    if order == "asc":
        return seq[start : start + per_page], total_pages
    end = len(seq) - start
    return seq[max(0, end - per_page) : end][::-1], total_pages
