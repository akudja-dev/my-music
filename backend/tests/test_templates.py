"""Шаблоны путей: проверка и живой пример по правилам music-tidy."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from mymusic.settings import LibrarySettings
from mymusic.templates import TEMPLATE_NAMES, TemplateSet, preview, template_error

DEFAULTS = TemplateSet(**{name: getattr(LibrarySettings(), name) for name in TEMPLATE_NAMES})
UNCLOSED = "фигурные скобки не закрыты: у каждой { должна быть пара }"


def paths(result):
    return {example.kind: example.path for example in result.examples}


def test_default_templates_give_examples_without_problems():
    result = preview(DEFAULTS)
    assert result.problems == []
    assert paths(result) == {
        "album": "Pink Floyd\\Animals (1977)\\02 - Dogs.flac",
        "multidisc": "The Beatles\\The Beatles (1968)\\2-01 - Birthday.flac",
        "compilation": "Various Artists\\Hits of the 80s (2005)\\03 - Take On Me.mp3",
        "loose": "Daft Punk\\Singles\\Daft Punk - One More Time.opus",
    }


def test_template_errors():
    assert template_error("{title") == UNCLOSED
    assert template_error("{} - {title}") == "в фигурных скобках нужно имя поля, например {title}"
    assert template_error("{0}") == "в фигурных скобках нужно имя поля, например {title}"
    assert template_error("{title!x}") == "неизвестное преобразование !x"
    assert template_error("   ") == "шаблон пуст"
    assert template_error("{track:02d} - {title}") is None


def test_problems_hide_only_the_examples_they_break():
    result = preview(DEFAULTS.model_copy(update={
        "track_file": "{track:02d - {title}",
        "loose_dir": "{albumartst}/Singles",
        "loose_file": "{artist}",
    }))
    problems = {(problem.template, problem.level): problem.message for problem in result.problems}
    assert problems == {
        ("track_file", "error"): UNCLOSED,
        ("loose_dir", "warning"): "поле {albumartst} неизвестно и останется пустым",
        ("loose_file", "warning"): "без {title} у файлов будут одинаковые имена",
    }
    found = paths(result)
    assert found["album"] is None and found["compilation"] is None
    assert found["multidisc"] == "The Beatles\\The Beatles (1968)\\2-01 - Birthday.flac"
    assert found["loose"] == "Singles\\Daft Punk.opus"


def test_library_settings_reject_broken_templates_and_inbox_names():
    with pytest.raises(ValidationError, match="фигурные скобки не закрыты"):
        LibrarySettings(track_file="{title")
    for bad in ("in/box", "a:b", " inbox", "inbox."):
        with pytest.raises(ValidationError):
            LibrarySettings(inbox_name=bad)
    assert LibrarySettings(inbox_name="_Входящие").inbox_name == "_Входящие"
