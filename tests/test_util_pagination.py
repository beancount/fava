from __future__ import annotations

from typing import Literal

import pytest

from fava.util.pagination import paginate


def test_paginate_empty() -> None:
    assert paginate([], 1, 10, "asc") == ([], 1)
    assert paginate([], 1, 10, "desc") == ([], 1)
    assert paginate([], 2, 10, "asc") is None


@pytest.mark.parametrize("page", [0, -1, 4])
def test_paginate_out_of_range(page: int) -> None:
    seq = list(range(25))
    assert paginate(seq, page, 10, "asc") is None
    assert paginate(seq, page, 10, "desc") is None


def test_paginate_asc() -> None:
    seq = list(range(25))
    assert paginate(seq, 1, 10, "asc") == (list(range(10)), 3)
    assert paginate(seq, 2, 10, "asc") == (list(range(10, 20)), 3)
    assert paginate(seq, 3, 10, "asc") == (list(range(20, 25)), 3)


def test_paginate_desc() -> None:
    seq = list(range(25))
    assert paginate(seq, 1, 10, "desc") == (list(range(24, 14, -1)), 3)
    assert paginate(seq, 2, 10, "desc") == (list(range(14, 4, -1)), 3)
    assert paginate(seq, 3, 10, "desc") == ([4, 3, 2, 1, 0], 3)


def test_paginate_exact_multiple() -> None:
    seq = list(range(20))
    assert paginate(seq, 2, 10, "asc") == (list(range(10, 20)), 2)
    assert paginate(seq, 2, 10, "desc") == (list(range(9, -1, -1)), 2)
    assert paginate(seq, 3, 10, "asc") is None


def test_paginate_single_page() -> None:
    seq = [1, 2, 3]
    assert paginate(seq, 1, 10, "asc") == ([1, 2, 3], 1)
    assert paginate(seq, 1, 10, "desc") == ([3, 2, 1], 1)


@pytest.mark.parametrize("order", ["asc", "desc"])
@pytest.mark.parametrize("length", [0, 1, 9, 10, 11, 37])
def test_paginate_covers_all_items(
    order: Literal["asc", "desc"], length: int
) -> None:
    seq = list(range(length))
    first = paginate(seq, 1, 10, order)
    assert first is not None
    _, total_pages = first
    items: list[int] = []
    for page in range(1, total_pages + 1):
        res = paginate(seq, page, 10, order)
        assert res is not None
        assert len(res[0]) <= 10
        items.extend(res[0])
    expected = seq if order == "asc" else seq[::-1]
    assert items == expected
