from __future__ import annotations

import datetime as dt
from difflib import Differ
from http import HTTPStatus
from importlib.metadata import version
from io import BytesIO
from pathlib import Path
from typing import TYPE_CHECKING

import pytest
from msgspec.json import Decoder

from fava.beans.funcs import hash_entry
from fava.context import g
from fava.core.file import _sha256_str
from fava.core.file import get_entry_slice
from fava.json_api import build_json_body_decoder
from fava.json_api import build_query_string_decoder
from fava.json_api import ProblemDetails
from fava.json_api import SuccessResponse
from fava.json_api import ValidationError

if TYPE_CHECKING:  # pragma: no cover
    from flask import Flask
    from flask.testing import FlaskClient
    from werkzeug.test import TestResponse

    from fava.core import FavaLedger

    from .conftest import GetFavaLedger
    from .conftest import SnapshotFunc


def diff_strings(a: str, b: str) -> list[str]:
    """Diff two strings and return the list of differing lines."""
    differ = Differ()
    return [
        line
        for line in differ.compare(a.splitlines(), b.splitlines())
        if line.startswith(("+", "-"))
    ]


def test_query_string_decoder_no_params() -> None:
    def noparams() -> None:
        pass

    assert build_query_string_decoder(noparams) is None


def test_query_string_decoder_str_and_int_params() -> None:
    def func(
        test: str, number: int, with_default: str = "asdf"
    ) -> tuple[str, int, str]:
        return test, number, with_default

    decoder = build_query_string_decoder(func)
    assert decoder
    with pytest.raises(ValidationError, match="missing required field `test`"):
        decoder({"notest": "value"})
    args = decoder({"test": "value", "number": "10"})
    assert isinstance(args, tuple)
    assert len(args) == 3
    assert isinstance(args[0], str)
    assert isinstance(args[1], int)
    assert isinstance(args[2], str)
    assert func(args[0], args[1], args[2]) == (
        "value",
        10,
        "asdf",
    )


def test_json_body_decoder() -> None:
    def func(test: str, items: list[int]) -> tuple[str, list[int]]:
        return test, items

    decoder = build_json_body_decoder(func)
    assert decoder
    with pytest.raises(ValidationError, match="Invalid JSON"):
        decoder(b"{{")
    with pytest.raises(ValidationError, match="missing required field `test`"):
        decoder(b"{}")
    args = decoder(b'{"test":"value","items":[1,2,3]}')
    assert isinstance(args, tuple)
    assert isinstance(args[0], str)
    assert isinstance(args[1], list)
    assert func(args[0], args[1]) == (
        "value",
        [1, 2, 3],
    )


_error_decoder = Decoder(ProblemDetails)
_success_decoder = Decoder(SuccessResponse)


def assert_api_error(
    response: TestResponse,
    msg: str | None = None,
    *,
    status: HTTPStatus = HTTPStatus.INTERNAL_SERVER_ERROR,
    title: str | None = None,
) -> str:
    """Asserts that the response errored and contains the message."""
    assert response.status_code == status.value
    assert response.content_type == "application/problem+json"
    json = _error_decoder.decode(response.data)
    assert json.status == status.value
    if title:
        assert title == json.title
    if msg:
        assert msg == json.detail
    return json.detail


def assert_api_success(
    response: TestResponse, data: object | None = None
) -> object:
    """Asserts that the request was successful and contains the data."""
    assert response.status_code == HTTPStatus.OK.value
    json = _success_decoder.decode(response.data)
    assert json
    if data is not None:
        assert data == json.data
    return json.data


def test_api_changed(test_client: FlaskClient) -> None:
    response = test_client.get("/long-example/api/changed")
    assert_api_success(response, data=False)


def test_api_add_document_and_move_and_delete(
    app: Flask,
    test_client: FlaskClient,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    add_url = "/long-example/api/add_document"
    get_url = "/long-example/document/"
    move_url = "/long-example/api/move"
    delete_url = "/long-example/api/document"
    account = "Expenses:Food:Restaurant"
    account_dir = tmp_path / "Expenses" / "Food" / "Restaurant"

    def _data(
        filename: str,
    ) -> dict[str, str | tuple[BytesIO, str]]:
        return {
            "folder": str(tmp_path),
            "account": account,
            "file": (BytesIO(b"asdfasdf"), filename),
        }

    with app.test_request_context("/long-example/"):
        app.preprocess_request()

        # error when no documents dir is set
        monkeypatch.setitem(g.ledger.options, "documents", [])  # ty:ignore[invalid-argument-type]

        response = test_client.put(add_url)
        assert_api_error(
            response,
            "You need to set a documents folder.",
            status=HTTPStatus.UNPROCESSABLE_ENTITY,
            title="DocumentDirectoryMissingError",
        )

        # upload to temporary directory
        monkeypatch.setitem(g.ledger.options, "documents", [str(tmp_path)])  # ty:ignore[invalid-argument-type]
        monkeypatch.setattr(
            g.ledger.fava_options, "import_dirs", [str(account_dir)]
        )

        response = test_client.put(add_url)
        assert_api_error(
            response, "No file uploaded.", status=HTTPStatus.BAD_REQUEST
        )

        response = test_client.put(add_url, data=_data(""))
        assert_api_error(
            response,
            "Uploaded file is missing filename.",
            status=HTTPStatus.BAD_REQUEST,
        )

        for missing in ("folder", "account"):
            data = _data("2015-12-12 test")
            del data[missing]
            response = test_client.put(add_url, data=data)
            assert_api_error(
                response,
                f"Invalid API request: Object missing"
                f" required field `{missing}`",
                status=HTTPStatus.BAD_REQUEST,
            )

        filename = account_dir / "2015-12-12 test"
        assert not filename.exists()
        response = test_client.put(add_url, data=_data("2015-12-12 test"))
        assert_api_success(response, f"Uploaded to {filename}")
        assert filename.read_text() == "asdfasdf"
        assert filename.is_file()

        response = test_client.get(
            get_url, query_string={"filename": str(filename)}
        )
        assert response.status_code == HTTPStatus.OK.value
        assert response.get_data() == b"asdfasdf"

        response = test_client.put(add_url, data=_data("2015-12-12 test"))
        assert_api_error(
            response, f"{filename} already exists.", status=HTTPStatus.CONFLICT
        )

        # move to same path should fail
        response = test_client.put(
            move_url,
            json={
                "account": account,
                "filename": str(filename),
                "new_name": "2015-12-12 test",
            },
        )
        assert_api_error(
            response, f"{filename} already exists.", status=HTTPStatus.CONFLICT
        )

        response = test_client.put(
            move_url,
            json={
                "account": account,
                "filename": str(filename),
                "new_name": "2015-12-12 test_moved",
            },
        )
        new_filename = account_dir / "2015-12-12 test_moved"
        assert_api_success(response, f"Moved {filename} to {new_filename}.")
        assert not filename.exists()
        assert new_filename.exists()

        # delete
        invalid_filename = tmp_path / "asdf"
        response = test_client.delete(
            delete_url,
            query_string={"filename": str(invalid_filename)},
        )
        assert_api_error(
            response,
            f"Not valid document or import file: '{invalid_filename}'.",
            status=HTTPStatus.BAD_REQUEST,
        )

        response = test_client.delete(
            delete_url,
            query_string={"filename": str(filename)},
        )
        assert_api_error(
            response,
            f"{filename} does not exist.",
            status=HTTPStatus.NOT_FOUND,
        )

        response = test_client.delete(
            delete_url,
            query_string={"filename": str(new_filename)},
        )
        assert_api_success(response, f"Deleted {new_filename}.")


def test_api_upload_import_file(
    app: Flask,
    test_client: FlaskClient,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    url = "/long-example/api/upload_import_file"

    with app.test_request_context("/long-example/"):
        app.preprocess_request()

        monkeypatch.setattr(
            g.ledger.fava_options, "import_dirs", [str(tmp_path)]
        )

        response = test_client.put(url)
        assert_api_error(
            response, "No file uploaded.", status=HTTPStatus.BAD_REQUEST
        )

        response = test_client.put(
            url, data={"file": (BytesIO(b"asdfasdf"), "")}
        )
        assert_api_error(
            response,
            "Uploaded file is missing filename.",
            status=HTTPStatus.BAD_REQUEST,
        )

        filename = tmp_path / "receipt.pdf"
        assert not filename.is_file()
        response = test_client.put(
            url, data={"file": (BytesIO(b"asdfasdf"), "receipt.pdf")}
        )
        assert_api_success(response, f"Uploaded to {filename}")
        assert filename.is_file()

        # Uploading the exact same file should fail due to path conflict
        response = test_client.put(
            url, data={"file": (BytesIO(b"asdfasdf"), "receipt.pdf")}
        )
        assert_api_error(
            response, f"{filename} already exists.", status=HTTPStatus.CONFLICT
        )


def test_api_errors(test_client: FlaskClient, snapshot: SnapshotFunc) -> None:
    response = test_client.get("/long-example/api/errors")
    assert_api_success(response, [])
    response = test_client.get("/errors/api/errors")
    data = assert_api_success(response)

    def get_message(err: dict[str, str]) -> str:
        return str(err["message"])

    assert isinstance(data, list)
    snapshot(sorted(data, key=get_message), json=True)


def test_api_context(
    test_client: FlaskClient,
    snapshot: SnapshotFunc,
    example_ledger: FavaLedger,
) -> None:
    response = test_client.get("/long-example/api/context")
    assert_api_error(
        response,
        "Invalid API request: Object missing required field `entry_hash`",
        status=HTTPStatus.BAD_REQUEST,
    )

    response = test_client.get(
        "/long-example/api/context",
        query_string={"entry_hash": "not_found"},
    )
    assert_api_error(
        response,
        'No entry found for hash "not_found"',
        status=HTTPStatus.NOT_FOUND,
        title="EntryNotFoundForHashError",
    )

    balance_entry_hash = hash_entry(
        example_ledger.all_entries_by_type.Balance[0]
    )
    response = test_client.get(
        "/long-example/api/context",
        query_string={"entry_hash": balance_entry_hash},
    )
    data = assert_api_success(response)
    assert isinstance(data, dict)
    assert data["balances_before"]
    assert not data["balances_after"]

    entry_hash = hash_entry(
        next(
            entry
            for entry in example_ledger.all_entries_by_type.Transaction
            if entry.narration == r"Investing 40% of cash in VBMPX"
            and entry.date == dt.date(2016, 5, 9)
        ),
    )

    response = test_client.get(
        "/long-example/api/context",
        query_string={"entry_hash": entry_hash},
    )
    data = assert_api_success(response)
    snapshot(data, json=True)
    response = test_client.get(
        "/long-example/api/source_slice",
        query_string={"entry_hash": entry_hash},
    )
    data = assert_api_success(response)
    snapshot(data, json=True)

    entry_hash = hash_entry(example_ledger.all_entries[10])
    response = test_client.get(
        "/long-example/api/context",
        query_string={"entry_hash": entry_hash},
    )
    data = assert_api_success(response)
    snapshot(data, json=True)
    assert isinstance(data, dict)
    assert not data.get("balances_before")
    response = test_client.get(
        "/long-example/api/source_slice",
        query_string={"entry_hash": entry_hash},
    )
    data = assert_api_success(response)
    snapshot(data, json=True)


def test_api_payee_accounts(
    test_client: FlaskClient,
    snapshot: SnapshotFunc,
) -> None:
    response = test_client.get("/long-example/api/payee_accounts")
    assert_api_error(response, status=HTTPStatus.BAD_REQUEST)

    response = test_client.get(
        "/long-example/api/payee_accounts",
        query_string={"payee": "EDISON POWER"},
    )
    data = assert_api_success(response)
    assert isinstance(data, list)
    assert data[0] == "Assets:US:BofA:Checking"
    assert data[1] == "Expenses:Home:Electricity"
    snapshot(data, json=True)


def test_api_payee_transaction(
    test_client: FlaskClient,
    snapshot: SnapshotFunc,
) -> None:
    response = test_client.get(
        "/long-example/api/payee_transaction",
        query_string={"payee": "EDISON POWER"},
    )
    data = assert_api_success(response)
    snapshot(data, json=True)


def test_api_narration_transaction(
    test_client: FlaskClient,
) -> None:
    response = test_client.get(
        "/long-example/api/narration_transaction",
        query_string={"narration": "Buying groceries"},
    )
    data = assert_api_success(response)
    assert isinstance(data, dict)
    assert data["date"] == "2016-04-21"
    assert data["narration"] == "Buying groceries"
    assert data["payee"] == "Farmer Fresh"
    assert len(data["postings"]) == 2
    assert data["t"] == "Transaction"


def test_api_imports(
    test_client: FlaskClient,
    snapshot: SnapshotFunc,
) -> None:
    response = test_client.get("/import/api/imports")
    data = assert_api_success(response)
    assert data
    snapshot(data, json=True)

    assert isinstance(data, list)
    importable = next(f for f in data if f["importers"])
    assert importable

    response = test_client.get(
        "/import/api/extract",
        query_string={
            "filename": importable["name"],
            "importer": importable["importers"][0]["importer_name"],
        },
    )
    data = assert_api_success(response)
    snapshot(data, json=True)


def test_api_move_not_a_document(
    test_client: FlaskClient,
    tmp_path: Path,
) -> None:
    """Only documents and files in an import dir may be moved."""
    other_file = tmp_path / "some-other-file"
    other_file.write_text("not a document")

    response = test_client.put(
        "/import/api/move",
        json={
            "account": "Assets:Checking",
            "new_name": "new",
            "filename": str(other_file),
        },
    )
    assert_api_error(
        response,
        f"Not valid document or import file: '{other_file}'.",
        status=HTTPStatus.BAD_REQUEST,
    )
    assert other_file.is_file()


@pytest.mark.parametrize(
    ("body", "expected"),
    [
        (["account"], "Expected `object`, got `array`"),
        ("account", "Expected `object`, got `str`"),
        (1, "Expected `object`, got `int`"),
        (None, "Invalid JSON body."),
    ],
)
def test_api_put_invalid_json_body(
    test_client: FlaskClient,
    body: object,
    expected: str,
) -> None:
    """The body of a PUT request needs to be a JSON object."""
    response = test_client.put("/long-example/api/move", json=body)
    assert_api_error(
        response,
        f"Invalid API request: {expected}",
        status=HTTPStatus.BAD_REQUEST,
    )


@pytest.mark.parametrize(
    ("value", "json_type"),
    [(["new"], "array"), ({"a": "new"}, "object"), (1, "int"), (True, "bool")],
)
def test_api_put_incorrect_parameter_type(
    test_client: FlaskClient,
    value: object,
    json_type: str,
) -> None:
    """A parameter that is declared as a string needs to be one."""
    response = test_client.put(
        "/long-example/api/move",
        json={"account": "Assets", "new_name": value, "filename": "old"},
    )
    assert_api_error(
        response,
        "Invalid API request: Expected `str`, got "
        f"`{json_type}` - at `$.new_name`",
        status=HTTPStatus.BAD_REQUEST,
    )


def test_api_move(test_client: FlaskClient) -> None:
    response = test_client.put("/long-example/api/move")
    assert_api_error(
        response,
        "Invalid API request: Invalid JSON body.",
        status=HTTPStatus.BAD_REQUEST,
        title="InvalidJsonRequestError",
    )

    invalid = {"account": "Assets", "new_name": "new", "filename": "old"}
    response = test_client.put("/long-example/api/move", json=invalid)
    assert_api_error(
        response,
        "You need to set a documents folder.",
        status=HTTPStatus.UNPROCESSABLE_ENTITY,
    )

    response = test_client.put("/import/api/move", json=invalid)
    assert_api_error(response, "Not a valid account: 'Assets'")

    response = test_client.put(
        "/import/api/move",
        json={
            **invalid,
            "account": "Assets:Checking",
        },
    )
    assert_api_error(
        response, "Not a file: 'old'", status=HTTPStatus.UNPROCESSABLE_ENTITY
    )


def test_api_get_source_invalid_unicode(test_client: FlaskClient) -> None:
    response = test_client.get("/invalid-unicode/api/source")
    err_msg = assert_api_error(response)
    assert "The source file contains invalid unicode" in err_msg


def test_api_get_source_unknown_file(test_client: FlaskClient) -> None:
    response = test_client.get(
        "/example/api/source",
        query_string={"filename": "/home/not-one-of-the-includes"},
    )
    err_msg = assert_api_error(response)
    assert "Trying to read a non-source file" in err_msg


def test_api_get_source_slice_unprocessable(
    test_client: FlaskClient, get_ledger: GetFavaLedger
) -> None:
    generated_open_entry = get_ledger("edit-example").all_entries[0]
    entry_hash = hash_entry(generated_open_entry)
    response = test_client.get(
        "/edit-example/api/source_slice",
        query_string={"entry_hash": entry_hash},
    )
    assert_api_error(
        response,
        status=HTTPStatus.UNPROCESSABLE_ENTITY,
    )


def test_api_put_source_bad_request(test_client: FlaskClient) -> None:
    response = test_client.put("/example/api/source")
    assert_api_error(
        response,
        "Invalid API request: Invalid JSON body.",
        status=HTTPStatus.BAD_REQUEST,
    )


def test_api_source(app_in_tmp_dir: Flask) -> None:
    test_client = app_in_tmp_dir.test_client()
    ledger = app_in_tmp_dir.config["LEDGERS"]["edit-example"]
    path = Path(ledger.beancount_file_path)
    url = "/edit-example/api/source"

    source = path.read_text("utf-8")
    changed_source = source + "\n;comment"
    sha256sum = _sha256_str(source)

    # read
    response = test_client.get(url)
    data = assert_api_success(response)
    assert isinstance(data, dict)
    assert data["source"] == source

    # change source
    response = test_client.put(
        url,
        json={
            "file_path": str(path),
            "sha256sum": sha256sum,
            "source": changed_source,
        },
    )
    sha256sum = _sha256_str(changed_source)
    assert_api_success(response, sha256sum)

    # check if the file has been written
    assert path.read_text("utf-8") == changed_source

    # write original source file
    response = test_client.put(
        url,
        json={
            "file_path": str(path),
            "sha256sum": sha256sum,
            "source": source,
        },
    )
    assert_api_success(response)
    assert path.read_text("utf-8") == source


def test_api_source_slice_and_insert_metadata(app_in_tmp_dir: Flask) -> None:
    test_client = app_in_tmp_dir.test_client()
    ledger = app_in_tmp_dir.config["LEDGERS"]["edit-example"]
    path = Path(ledger.beancount_file_path)

    source = path.read_text("utf-8")

    # get entry context and update an entry slice
    first_txn = next(e for e in ledger.all_entries if hasattr(e, "postings"))
    assert first_txn.payee == "Kin Soy"
    entry_hash = hash_entry(first_txn)
    response = test_client.get(
        "/edit-example/api/source_slice",
        query_string={"entry_hash": entry_hash},
    )
    data = assert_api_success(response)
    assert isinstance(data, dict)
    assert "Kin Soy" in data["slice"]

    response = test_client.put(
        "/edit-example/api/source_slice",
        json={
            "entry_hash": entry_hash,
            "sha256sum": data["sha256sum"],
            "source": data["slice"].replace("Kin Soy", "Lorem Ipsum"),
        },
    )
    assert_api_success(response)
    assert diff_strings(source, path.read_text("utf-8")) == [
        '- 2014-01-04 * "Kin Soy" "Eating out with Sue"',
        '+ 2014-01-04 * "Lorem Ipsum" "Eating out with Sue"',
    ]
    ledger.load_file()
    first_txn = next(e for e in ledger.all_entries if hasattr(e, "postings"))
    assert first_txn.payee == "Lorem Ipsum"
    entry_hash = hash_entry(first_txn)

    response = test_client.put(
        "/edit-example/api/attach_document",
        json={
            "entry_hash": entry_hash,
            "filename": "edit-example.beancount",
        },
    )
    assert_api_success(response)
    assert diff_strings(source, path.read_text("utf-8")) == [
        '- 2014-01-04 * "Kin Soy" "Eating out with Sue"',
        '+ 2014-01-04 * "Lorem Ipsum" "Eating out with Sue"',
        '+   document: "edit-example.beancount"',
    ]

    ledger.load_file()
    first_txn = next(e for e in ledger.all_entries if hasattr(e, "postings"))
    assert first_txn.payee == "Lorem Ipsum"
    entry_hash = hash_entry(first_txn)

    ledger.options["documents"] = [str(path.parent)]
    target_path = (
        path.parent
        / "Expenses"
        / "Food"
        / "Restaurant"
        / "2022-12-12 asdf.txt"
    )
    response = test_client.put(
        "/edit-example/api/add_document",
        data={
            "folder": str(path.parent),
            "account": "Expenses:Food:Restaurant",
            "file": (BytesIO(b"asdfasdf"), "2022-12-12 asdf.txt"),
            "hash": entry_hash,
        },
    )
    assert_api_success(response)
    assert target_path.exists()
    assert diff_strings(source, path.read_text("utf-8")) == [
        '- 2014-01-04 * "Kin Soy" "Eating out with Sue"',
        '+ 2014-01-04 * "Lorem Ipsum" "Eating out with Sue"',
        '+   document-2: "2022-12-12 asdf.txt"',
        '+   document: "edit-example.beancount"',
    ]


def test_api_source_slice_delete(app_in_tmp_dir: Flask) -> None:
    test_client = app_in_tmp_dir.test_client()
    ledger = app_in_tmp_dir.config["LEDGERS"]["edit-example"]
    path = Path(ledger.beancount_file_path)

    contents = path.read_text("utf-8")
    assert '2016-05-03 * "Chichipotle" "Eating out with Joe"' in contents

    url = "/edit-example/api/source_slice"
    # test bad request
    response = test_client.delete(url)
    assert_api_error(
        response,
        "Invalid API request: Object missing required field `entry_hash`",
        status=HTTPStatus.BAD_REQUEST,
    )

    entry = ledger.all_entries[-1]
    entry_hash = hash_entry(entry)
    sha256sum = get_entry_slice(entry).sha256sum

    # delete entry
    response = test_client.delete(
        url,
        query_string={"entry_hash": entry_hash, "sha256sum": sha256sum},
    )
    assert_api_success(response, f"Deleted entry {entry_hash}.")
    assert (
        '2016-05-03 * "Chichipotle" "Eating out with Joe"'
        not in path.read_text("utf-8")
    )


def test_api_add_entries(
    app: Flask,
    test_client: FlaskClient,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    with app.test_request_context("/long-example/"):
        app.preprocess_request()
        test_file = tmp_path / "test_file"
        test_file.touch()
        monkeypatch.setattr(g.ledger, "beancount_file_path", str(test_file))

        entries = [
            {
                "t": "Transaction",
                "date": "2017-12-12",
                "flag": "*",
                "payee": "Test3",
                "tags": [],
                "links": [],
                "narration": "",
                "meta": [["filename", "/path/to/import.csv"], ["lineno", 42]],
                "postings": [
                    {
                        "account": "Assets:US:ETrade:Cash",
                        "amount": "100 USD",
                        "meta": [["lineno", 1]],
                    },
                    {"account": "Assets:US:ETrade:GLD"},
                ],
            },
            {
                "t": "Transaction",
                "date": "2017-01-12",
                "flag": "*",
                "payee": "Test1",
                "tags": [],
                "links": [],
                "narration": "",
                "meta": [],
                "postings": [
                    {"account": "Assets:US:ETrade:Cash", "amount": "100 USD"},
                    {"account": "Assets:US:ETrade:GLD"},
                ],
            },
            {
                "t": "Transaction",
                "date": "2017-02-12",
                "flag": "*",
                "payee": "Test",
                "tags": [],
                "links": [],
                "narration": "Test",
                "meta": [],
                "postings": [
                    {"account": "Assets:US:ETrade:Cash", "amount": "100 USD"},
                    {"account": "Assets:US:ETrade:GLD"},
                ],
            },
        ]

        url = "/long-example/api/add_entries"

        err = test_client.put(url, json={"entries": "string"})
        assert_api_error(
            err,
            "Invalid API request: Expected `array`, got `str`"
            " - at `$.entries`",
            status=HTTPStatus.BAD_REQUEST,
        )

        response = test_client.put(url, json={"entries": entries})
        assert_api_success(response, "Stored 3 entries.")

        assert (
            test_file.read_text("utf-8")
            == """
2017-01-12 * "Test1" ""
  Assets:US:ETrade:Cash                                 100 USD
  Assets:US:ETrade:GLD

2017-02-12 * "Test" "Test"
  Assets:US:ETrade:Cash                                 100 USD
  Assets:US:ETrade:GLD

2017-12-12 * "Test3" ""
  Assets:US:ETrade:Cash                                 100 USD
  Assets:US:ETrade:GLD
"""
        )


@pytest.mark.parametrize(
    ("query_string", "name"),
    [
        ("balances from year = 2014", "balances"),
        ("select sum(day)", "sum"),
        ("journal from year = 2014 and month = 1", "journal"),
        (
            (
                "select day, position, units(position), balance, payee, tags"
                " from year = 2014 and month = 1"
            ),
            "misc",
        ),
        (".help", "help"),
    ],
)
def test_api_query_result(
    query_string: str,
    name: str,
    test_client: FlaskClient,
    snapshot: SnapshotFunc,
) -> None:
    response = test_client.get(
        "/long-example/api/query",
        query_string={"query_string": query_string},
    )
    data = assert_api_success(response)
    snapshot(data, name=name, json=True)


def test_api_query_result_types(
    test_client: FlaskClient,
) -> None:
    query_string = (
        "select day, position, units(position), balance, payee, tags, "
        "entry, meta from year = 2014 and month = 1"
    )
    response = test_client.get(
        "/long-example/api/query",
        query_string={"query_string": query_string},
    )
    assert_api_success(response)


def test_api_query_result_error(test_client: FlaskClient) -> None:
    response = test_client.get(
        "/long-example/api/query",
        query_string={"query_string": "nononono"},
    )
    msg = assert_api_error(response)
    assert "Query parse error: syntax error" in msg


def test_api_help(test_client: FlaskClient) -> None:
    response = test_client.get(
        "/long-example/api/help",
        query_string={"page_slug": "_index"},
    )
    data = assert_api_success(response)
    assert isinstance(data, dict)
    assert f"Fava <code>{version('fava')}</code>" in data["html"]
    assert ["_index", "Index"] in data["pages"]


def test_api_help_not_found(test_client: FlaskClient) -> None:
    response = test_client.get(
        "/long-example/api/help",
        query_string={"page_slug": "asdfasdf"},
    )
    assert_api_error(response, "Not found.", status=HTTPStatus.NOT_FOUND)


def test_api_commodities_empty(
    test_client: FlaskClient,
) -> None:
    response = test_client.get(
        "/long-example/api/commodities?time=3000",
    )
    data = assert_api_success(response)
    assert not data


def test_api_journal_page(test_client: FlaskClient) -> None:
    response = test_client.get(
        "/long-example/api/journal_page?page=1&order=asc"
    )
    data = assert_api_success(response)
    assert isinstance(data, dict)
    assert data["page"] == 1
    assert data["entries"]


def test_api_journal_page_not_found(
    test_client: FlaskClient,
) -> None:
    response = test_client.get(
        "/long-example/api/journal_page?page=1000&order=desc"
    )
    assert_api_error(response, status=HTTPStatus.NOT_FOUND)


def test_api_account_journal_page(test_client: FlaskClient) -> None:
    page = assert_api_success(
        test_client.get(
            "/long-example/api/account_journal_page",
            query_string={
                "account_name": "Assets",
                "page": 1,
                "order": "desc",
            },
        )
    )
    assert isinstance(page, dict)
    assert page["total_pages"] == 1

    page_asc = assert_api_success(
        test_client.get(
            "/long-example/api/account_journal_page",
            query_string={"account_name": "Assets", "page": 1, "order": "asc"},
        )
    )
    assert isinstance(page_asc, dict)
    assert page_asc["journal"] == page["journal"][::-1]

    response = test_client.get(
        "/long-example/api/account_journal_page",
        query_string={"account_name": "Assets", "page": 2, "order": "desc"},
    )
    assert_api_error(response, status=HTTPStatus.NOT_FOUND)


def test_api_journal_page_invalid_page(
    test_client: FlaskClient,
) -> None:
    response = test_client.get(
        "/long-example/api/journal_page?page=asdf&order=desc"
    )
    assert_api_error(
        response,
        "Invalid API request: Expected `int`, got `str` - at `$.page`",
        status=HTTPStatus.BAD_REQUEST,
    )


def test_api_account_report_empty(
    test_client: FlaskClient,
) -> None:
    """A filter matching no entries gives empty interval balances."""
    response = test_client.get(
        "/long-example/api/account_report",
        query_string={
            "account_name": "Assets",
            "accumulate": True,
            "filter": "payee:asdf",
        },
    )
    data = assert_api_success(response)
    assert isinstance(data, dict)
    assert data == {"budgets": {}, "dates": [], "interval_balances": []}


def test_api_half_year_interval(test_client: FlaskClient) -> None:
    """The same calendar halves drive charts, reports and time filters."""
    query = {"interval": "half_year", "time": "2012-H2 - 2013-H1"}
    response = test_client.get(
        "/example/api/income_statement", query_string=query
    )
    data = assert_api_success(response)
    assert isinstance(data, dict)
    assert data["date_range"] == {"begin": "2012-07-01", "end": "2013-07-01"}
    expenses = next(c for c in data["charts"] if c["key"] == "expenses")
    assert expenses["interval"] == "half_year"
    assert [row["date"] for row in expenses["data"]] == [
        "2012-12-31",
        "2013-06-30",
    ]
    assert expenses["data"][0]["balance"]["EUR"] == "360.00"
    assert not expenses["data"][1]["balance"]
    assert round(float(expenses["data"][0]["budgets"]["EUR"]), 2) == 120
    assert round(float(expenses["data"][1]["budgets"]["EUR"]), 2) == 517.14

    report = assert_api_success(
        test_client.get(
            "/example/api/account_report",
            query_string={
                **query,
                "account_name": "Expenses",
                "accumulate": False,
            },
        )
    )
    assert isinstance(report, dict)
    assert report["dates"] == [
        {"begin": "2013-01-01", "end": "2013-07-01"},
        {"begin": "2012-07-01", "end": "2013-01-01"},
    ]
    assert len(report["interval_balances"]) == 2

    # A chart's H2 label can be used directly as a Time filter.
    filtered = assert_api_success(
        test_client.get(
            "/example/api/income_statement",
            query_string={**query, "time": "2012-H2"},
        )
    )
    assert isinstance(filtered, dict)
    assert filtered["date_range"] == {
        "begin": "2012-07-01",
        "end": "2013-01-01",
    }


def test_api_filter_error(
    test_client: FlaskClient,
) -> None:
    response = test_client.get(
        "/long-example/api/commodities?time=20",
    )
    assert_api_error(response, status=HTTPStatus.BAD_REQUEST)


@pytest.mark.parametrize(
    ("time", "expected"),
    [
        (
            "2014-12",
            {"value": {"previous": "2014-11", "next": "2015-01"}},
        ),
        (
            "2014 - 2015",
            {"value": {"previous": None, "next": None}},
        ),
        (
            "2014-H1",
            {"value": {"previous": "2013-H2", "next": "2014-H2"}},
        ),
        (
            "2014-H2",
            {"value": {"previous": "2014-H1", "next": "2015-H1"}},
        ),
        (
            "2014-H1 - 2014-H2",
            {"value": {"previous": None, "next": None}},
        ),
        (
            "asdf",
            {"error": "Unexpected 'a' in parsed expression."},
        ),
        (
            "2015 - 2014",
            {"error": "End date needs to be after begin date."},
        ),
    ],
)
def test_api_time_filter(
    test_client: FlaskClient, time: str, expected: dict[str, object]
) -> None:
    response = test_client.get(
        "/long-example/api/time_filter", query_string={"time": time}
    )
    assert_api_success(response, expected)


@pytest.mark.parametrize(
    ("name", "url"),
    [
        ("commodities", "/long-example/api/commodities"),
        ("documents", "/example/api/documents"),
        ("events", "/long-example/api/events"),
        ("journal", "/example/api/journal"),
        ("income_statement", "/long-example/api/income_statement?time=2014"),
        ("narrations", "/long-example/api/narrations"),
        ("trial_balance", "/long-example/api/trial_balance?time=2014"),
        ("balance_sheet", "/long-example/api/balance_sheet"),
        (
            "balance_sheet_with_cost",
            "/long-example/api/balance_sheet?conversion=at_value",
        ),
        (
            "account_charts_off_by_one",
            (
                "/off-by-one/api/account_charts"
                "?interval=day&conversion=at_value&account_name=Assets"
            ),
        ),
        (
            "account_journal_page_off_by_one",
            (
                "/off-by-one/api/account_journal_page"
                "?interval=day&conversion=at_value&account_name=Assets"
                "&page=1&order=desc"
            ),
        ),
        (
            "account_report_off_by_one",
            (
                "/off-by-one/api/account_report"
                "?interval=day&conversion=at_value&account_name=Assets"
                "&accumulate=true"
            ),
        ),
        ("statistics", "/long-example/api/statistics"),
        ("options", "/long-example/api/options"),
    ],
)
def test_api(
    test_client: FlaskClient,
    snapshot: SnapshotFunc,
    name: str,
    url: str,
) -> None:
    response = test_client.get(url)
    data = assert_api_success(response)
    assert data
    snapshot(data, name=name, json=True)
