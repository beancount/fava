"""Fava - A web interface for Beancount."""

from __future__ import annotations

LOCALES = [
    "bg",
    "ca",
    "da",
    "de",
    "es",
    "fa",
    "fi",
    "fr",
    "hu",
    "ja",
    "ko",
    "nl",
    "pt",
    "pt_BR",
    "ru",
    "sk",
    "sv",
    "uk",
    "zh",
    "zh_Hant_TW",
]


def __getattr__(name: str) -> str:
    if name == "__version__":
        from importlib.metadata import version

        return version("fava")
    raise AttributeError(name)
