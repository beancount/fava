"""Tests for Fava's main Flask app."""

from __future__ import annotations

import datetime as dt
from http import HTTPStatus
from importlib.metadata import version
from pathlib import Path
from typing import TYPE_CHECKING

import pytest
from flask import get_template_attribute

from fava.application import create_app
from fava.application import static_url
from fava.application import url_for
from fava.beans import create
from fava.beans.funcs import hash_entry
from fava.context import g
from fava.core import StatementMetadataInvalidError
from fava.core import StatementNotFoundError
from fava.core.group_entries import group_entries_by_type

if TYPE_CHECKING:  # pragma: no cover
    from flask import Flask
    from flask.testing import FlaskClient
    from werkzeug.test import TestResponse

    from .conftest import SnapshotFunc

FILTER_COMBINATIONS = [
    {"account": "Assets"},
    {"filter": "any(account: Assets)"},
    {"time": "2015", "filter": "#tag1 payee:BayBook"},
]


@pytest.mark.parametrize(("filters"), FILTER_COMBINATIONS)
def test_reports(
    test_client: FlaskClient,
    filters: dict[str, str],
) -> None:
    """The APIs work without error (content isn't checked here)."""
    response = test_client.get(
        "/long-example/api/journal", query_string=filters
    )
    assert_success(response)


def assert_success(response: TestResponse) -> str:
    """Asserts that the request was successful and return the data."""
    assert response.status_code == HTTPStatus.OK.value
    return response.get_data(as_text=True)


def test_version() -> None:
    from fava import __version__  # noqa: PLC0415

    assert __version__ == version("fava")


def test_client_side_reports(test_client: FlaskClient) -> None:
    """The client-side rendered reports are generated."""
    response = test_client.get("/long-example/documents/")
    documents_html = assert_success(response)

    response = test_client.get("/long-example/account/Assets/")
    assert documents_html == assert_success(response)

    response = test_client.get("/long-example/holdings/by_account/")
    assert documents_html == assert_success(response)


def test_redirect(test_client: FlaskClient) -> None:
    """Redirect from root."""
    response = test_client.get("/")
    assert response.status_code == HTTPStatus.FOUND.value
    assert response.location == "/long-example/income_statement/"


@pytest.mark.parametrize(
    ("url"),
    [
        ("/asdfasdf/"),
        ("/asdfasdf/asdfasdf/"),
        ("/example/document/"),
        ("/example/document/?filename=not-path"),
        ("/example/not-a-report/"),
        ("/example/holdings/not-a-holdings-aggregation-key/"),
        ("/example/holdings/by_not-a-holdings-aggregation-key/"),
        ("/example/account/Assets:US:BofA:Checking/not_a_subreport/"),
    ],
)
def test_urls_not_found(test_client: FlaskClient, url: str) -> None:
    """Some URLs return a 404."""
    response = test_client.get(url)
    assert response.status_code == HTTPStatus.NOT_FOUND.value


@pytest.mark.parametrize(
    ("url", "option", "expect"),
    [
        ("/", None, "/long-example/income_statement/"),
        ("/long-example/", None, "/long-example/income_statement/"),
        ("/", "income_statement/", "/long-example/income_statement/"),
        (
            "/long-example/",
            "income_statement/",
            "/long-example/income_statement/",
        ),
        (
            "/",
            "balance_sheet/?account=Assets:US:BofA:Checking",
            "/long-example/balance_sheet/?account=Assets:US:BofA:Checking",
        ),
        (
            "/long-example/",
            "income_statement/?account=Assets:US:BofA:Checking",
            "/long-example/income_statement/?account=Assets:US:BofA:Checking",
        ),
        (
            "/",
            "balance_sheet/?time=year-2+-+year",
            "/long-example/balance_sheet/?time=year-2+-+year",
        ),
        (
            "/",
            "balance_sheet/?time=year-2 - year",
            "/long-example/balance_sheet/?time=year-2%20-%20year",
        ),
        (
            "/",
            "trial_balance/?time=2014&account=Expenses:Rent",
            "/long-example/trial_balance/?time=2014&account=Expenses:Rent",
        ),
    ],
)
def test_default_path_redirection(
    app: Flask,
    test_client: FlaskClient,
    url: str,
    option: str | None,
    expect: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Test that default-page option redirects as expected."""
    with app.test_request_context("/long-example/"):
        app.preprocess_request()
        if option:
            monkeypatch.setattr(g.ledger.fava_options, "default_page", option)
        response = test_client.get(url)
        get_url = response.headers.get("Location", "")
        assert response.status_code == HTTPStatus.FOUND.value
        assert get_url == expect


@pytest.mark.parametrize(
    ("referer", "jump_link", "expect"),
    [
        ("/?foo=bar", "/jump?foo=baz", "/?foo=baz"),
        ("/?foo=bar", "/jump?baz=qux", "/?foo=bar&baz=qux"),
        ("/", "/jump?foo=bar&baz=qux", "/?foo=bar&baz=qux"),
        ("/", "/jump?baz=qux", "/?baz=qux"),
        ("/?foo=bar", "/jump?foo=", "/"),
        ("/?foo=bar", "/jump?foo=&foo=", "/?foo=&foo="),
        ("/", "/jump?foo=", "/"),
    ],
)
def test_jump_handler(
    test_client: FlaskClient,
    referer: str,
    jump_link: str,
    expect: str,
) -> None:
    """Test /jump handler correctly redirect to the right location.

    Note: according to RFC 2616, Location: header should use an absolute URL.
    """
    response = test_client.get(jump_link, headers=[("Referer", referer)])
    get_url = response.headers.get("Location", "")
    assert response.status_code == HTTPStatus.FOUND.value
    assert get_url == expect


@pytest.mark.parametrize("link", ["/jump?time=month", "/toggle?time=month"])
def test_jump_and_toggle_without_referer(
    test_client: FlaskClient,
    link: str,
) -> None:
    """Without a referer, /jump and /toggle redirect to the index page."""
    response = test_client.get(link)
    assert response.status_code == HTTPStatus.FOUND.value
    assert response.headers.get("Location", "") == "/?time=month"


@pytest.mark.parametrize(
    ("referer", "toggle_link", "expect"),
    [
        ("/", "/toggle?time=month", "/?time=month"),
        ("/?time=month", "/toggle?time=month", "/"),
        ("/?time=2020", "/toggle?time=month", "/?time=month"),
        ("/?foo=bar&time=month", "/toggle?time=month", "/?foo=bar"),
        ("/", "/toggle?filter=-%23tag", "/?filter=-%23tag"),
        ("/?filter=-%23tag", "/toggle?filter=-%23tag", "/"),
        (
            "/?filter=%23other",
            "/toggle?filter=-%23tag",
            "/?filter=%23other+-%23tag",
        ),
        (
            "/?filter=%23a+-%23tag+%23b",
            "/toggle?filter=-%23tag",
            "/?filter=%23a+%23b",
        ),
        (
            "/?filter=-%23tagged",
            "/toggle?filter=-%23tag",
            "/?filter=-%23tagged+-%23tag",
        ),
        (
            "/?filter=%23a&time=month",
            "/toggle?filter=%23a&time=year",
            "/?time=year",
        ),
    ],
)
def test_toggle_handler(
    test_client: FlaskClient,
    referer: str,
    toggle_link: str,
    expect: str,
) -> None:
    """Test /toggle handler correctly redirect to the right location."""
    response = test_client.get(toggle_link, headers=[("Referer", referer)])
    get_url = response.headers.get("Location", "")
    assert response.status_code == HTTPStatus.FOUND.value
    assert get_url == expect


def test_help_pages(test_client: FlaskClient) -> None:
    """Help pages are rendered in the frontend, only the slug is checked."""
    response = test_client.get("/long-example/help/")
    assert assert_success(response)
    response = test_client.get("/long-example/help/filters")
    assert assert_success(response)
    response = test_client.get("/long-example/help/asdfasdf")
    assert response.status_code == HTTPStatus.NOT_FOUND.value


def test_query_download(test_client: FlaskClient) -> None:
    """Download query as csv."""
    result = test_client.get(
        "/long-example/download-query/query_result.csv",
        query_string={"query_string": "balances"},
    )
    assert_success(result)


def test_statement_download(
    app: Flask, test_client: FlaskClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Download entry statement.

    Document metadata on a posting (not the transaction) can also be
    served, and a non-string value on an earlier posting does not shadow
    a later one.
    """

    path = Path(__file__)
    by_account = path.parent.parent / "found_by_account"
    date = dt.date(2022, 1, 1)
    txn = create.transaction(
        {
            "filename": str(path),
            "lineno": 1,
            "statement": path.name,
            "account-statement": "found_by_account",
            "missing-statement": "asdf",
        },
        date,
        "*",
        "payee",
        "narration",
        postings=[
            create.posting("Assets:Cash", create.amount("10 EUR")),
            create.posting(
                "Assets:Savings",
                create.amount("-5 EUR"),
                meta={"posting-statement": True},
            ),
            create.posting(
                "Assets:Checking",
                create.amount("-5 EUR"),
                meta={"posting-statement": path.name},
            ),
        ],
    )
    txn_hash = hash_entry(txn)
    entries = [
        create.document({}, date, "Assets:Cash", str(by_account)),
        create.document({}, date, "Assets", str(path)),
        txn,
    ]

    with app.test_request_context("/long-example/"):
        app.preprocess_request()

        monkeypatch.setattr(g.ledger, "all_entries", entries)
        monkeypatch.setattr(
            g.ledger, "all_entries_by_type", group_entries_by_type(entries)
        )
        assert g.ledger.get_entry(txn_hash) == txn
        with pytest.raises(StatementMetadataInvalidError):
            g.ledger.statement_path(txn_hash, "asdf")
        with pytest.raises(StatementMetadataInvalidError):
            g.ledger.statement_path(txn_hash, "lineno")
        with pytest.raises(StatementNotFoundError):
            g.ledger.statement_path(txn_hash, "missing-statement")
        assert Path(g.ledger.statement_path(txn_hash, "statement")) == path
        assert (
            Path(g.ledger.statement_path(txn_hash, "account-statement"))
            == by_account
        )
        assert (
            Path(g.ledger.statement_path(txn_hash, "posting-statement"))
            == path
        )

        response = test_client.get(
            "/long-example/statement/",
            query_string={"entry_hash": txn_hash, "key": "statement"},
        )
        assert_success(response)

        response = test_client.get(
            "/long-example/statement/",
            query_string={"entry_hash": "asdf", "key": "asdf"},
        )
        assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR


def test_incognito(test_data_dir: Path) -> None:
    """Numbers get obfuscated in incognito mode."""
    app = create_app([test_data_dir / "example.beancount"], incognito=True)
    with app.test_request_context("/example/"):
        app.preprocess_request()
        render_amount = get_template_attribute(
            "macros/_commodity_macros.html", "render_amount"
        )
        assert ">XX USD<" in render_amount(g.ledger, create.amount("10 USD"))

    test_client = app.test_client()
    response = test_client.get("/example/api/commodities")
    assert "XXX" not in assert_success(response)


def test_read_only_mode(test_data_dir: Path) -> None:
    """Non GET requests returns 401 in read-only mode"""
    app = create_app([test_data_dir / "example.beancount"], read_only=True)
    test_client = app.test_client()

    response = test_client.get("/")
    assert response.status_code == HTTPStatus.FOUND.value

    for method in [
        test_client.delete,
        test_client.patch,
        test_client.post,
        test_client.put,
    ]:
        response = method("/any/path/")
        assert response.status_code == HTTPStatus.UNAUTHORIZED.value


def test_trusted_hosts(test_data_dir: Path) -> None:
    """Requests for other hosts return 400 if TRUSTED_HOSTS is set."""
    app = create_app([test_data_dir / "example.beancount"])
    app.config["TRUSTED_HOSTS"] = ["localhost"]
    test_client = app.test_client()

    response = test_client.get("/", headers={"Host": "localhost:5000"})
    assert response.status_code == HTTPStatus.FOUND.value
    response = test_client.get("/", headers={"Host": "evil.example:5000"})
    assert response.status_code == HTTPStatus.BAD_REQUEST.value


def test_download_journal(
    test_client: FlaskClient,
    snapshot: SnapshotFunc,
) -> None:
    """The currently filtered journal can be downloaded."""
    response = test_client.get(
        "/long-example/download-journal/",
        query_string={"time": "2016-05-07"},
    )
    snapshot(response.get_data(as_text=True))
    assert response.headers["Content-Disposition"].startswith(
        'attachment; filename="journal_',
    )
    assert response.headers["Content-Type"] == "application/octet-stream"


def test_static_url(app: Flask) -> None:
    """Static URLs have the mtime appended."""
    with app.test_request_context():
        url = static_url("app.js")
        assert url.startswith("/static/app.js?mtime=")
        url = static_url("nonexistent.js")
        assert url == "/static/nonexistent.js?mtime=0"


def test_load_extension_reports(test_client: FlaskClient) -> None:
    """Extension can register reports."""

    url = "/extension-report/extension/FavaExtTest/"
    response = test_client.get(url)
    assert_success(response)
    url = "/extension-report/extension_js_module/FavaExtTest.js"
    response = test_client.get(url)
    assert_success(response)


@pytest.mark.parametrize(
    ("url"),
    [
        ("/extension-report/extension/MissingExtension/"),
        ("/extension-report/extension/MissingExtension/example_data"),
        ("/extension-report/extension_js_module/Missing.js"),
        ("/extension-report/extension/FavaExtTest/missing_endpoint"),
    ],
)
def test_load_extension_not_found(test_client: FlaskClient, url: str) -> None:
    response = test_client.get(url)
    assert response.status_code == HTTPStatus.NOT_FOUND.value


def test_load_extension_endpoint(test_client: FlaskClient) -> None:
    url = "/extension-report/extension/FavaExtTest/example_data"
    response = test_client.get(url)
    assert assert_success(response)
    assert response.json == ["some data"]


def test_load_extension_endpoint_error(test_client: FlaskClient) -> None:
    """Exceptions in extension endpoints return JSON with a 500 status."""
    url = "/extension-report/extension/FavaExtTest/example_error"
    response = test_client.get(url)
    assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR.value
    assert response.content_type == "application/problem+json"
    assert response.json == {
        "title": "RuntimeError",
        "status": HTTPStatus.INTERNAL_SERVER_ERROR.value,
        "detail": "example error",
    }


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("year", "year"),
        ("week", "week"),
        ("yearly", "month"),
        ("Year", "month"),
        ("", "month"),
        ("fiscal_year", "month"),
    ],
)
def test_interval_from_url(app: Flask, value: str, expected: str) -> None:
    with app.test_request_context(f"/long-example/?interval={value}"):
        app.preprocess_request()
        assert g.interval.key == expected


def test_url_for_injects_filters(app: Flask) -> None:
    """Filters from the request are added to generated URLs."""
    with app.test_request_context("/?time=2015&account=Assets"):
        g.beancount_file_slug = "example"
        url = url_for("help_page", page_slug="options")
        assert "time=2015" in url
        assert "account=Assets" in url


@pytest.mark.parametrize(
    ("override", "expected"), [(None, "venetian"), ("default", "default")]
)
def test_theme(tmp_path: Path, override: str | None, expected: str) -> None:
    ledger = tmp_path / "theme.beancount"
    ledger.write_text('2026-01-01 custom "fava-option" "theme" "venetian"\n')
    client = create_app([ledger], theme=override).test_client()
    page = client.get("/", follow_redirects=True)
    assert f'<html data-theme="{expected}">' in page.text
