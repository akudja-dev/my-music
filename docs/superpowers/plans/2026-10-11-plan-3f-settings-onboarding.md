# План 3f: настройки и мастер первого запуска

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Экран «Настройки» со всеми разделами (Библиотека, Загрузка, Организация, Ключи, Инструменты, Оформление, О программе), где каждая настройка строкой сохраняется сразу; редактор шаблонов путей с живым примером по правилам music-tidy и чипами полей; ключи API с проверкой и импортом из `.env`; инструменты с установкой и обновлением yt-dlp; мастер первого запуска из трёх шагов, любой из которых можно пропустить.

**Architecture:** Бэкенд получает модуль `templates.py`: проверку шаблонов (ошибки и предупреждения) и пример путей через `musictidy.naming.build_target`, маршрут `POST /api/library/preview`, а настройки начинают отклонять сломанные шаблоны и плохие имена папки входящих. Фронтенд: `api/settings.ts` (типы и хуки ключей, инструментов, подсказок, проверки YouTube, примера шаблонов, сброса выбора, удаления пресета), `stores/toolsActivity.ts` (ход установки инструментов и обновления yt-dlp из событий `tool_install` и `ytdlp_update`), `useEventSync` обрабатывает ещё `secrets`, `tool_install`, `ytdlp_update`. Раздел за разделом в `features/settings/`, общие кирпичи `SettingsGroup`, `CommitInput`, `useSaveSettings`; `KeyField`, `EnvImport`, `ToolRow` используются и в мастере `features/onboarding/`. `App` показывает мастер, пока `settings.onboarded` ложно.

**Tech Stack:** React 19, TypeScript 6, @tanstack/react-query 5, zustand 5, shadcn/ui (Switch, ToggleGroup, Select, Slider, AlertDialog, Input), lucide-react, sonner, Vitest 5 + Testing Library; бэкенд FastAPI, pydantic 2, music-tidy (`musictidy.naming`), pytest.

**Spec:** `docs/superpowers/specs/2026-10-10-my-music-design.md`: раздел 5 («Экраны»: «Настройки» и «Первый запуск»; «Взаимодействие и доступность»), раздел 6 («Настройки», «API», «Ошибки»: действия по ошибкам yt-dlp ведут в настройки).

**Окружение:** планы 3a-3e выполнены. Команды фронтенда из `app\`: `pnpm vitest run --maxWorkers 2` (памяти мало), `pnpm build`, `pnpm lint`, `pnpm gen:api`. Бэкенд из `backend\`: `.venv\Scripts\python.exe -m pytest -q`. Dev-бэкенд в `.claude/launch.json` на порту 9765.

## Global Constraints

- Разделы настроек: Библиотека, Загрузка, Организация, Ключи, Инструменты, Оформление, О программе. Вкладка помнится в `useNavigation.tabs.settings`, идентификаторы `library`, `download`, `organize`, `keys`, `tools`, `appearance`, `about` (их уже используют `ErrorNotice` и `RunSetup`).
- Каждая настройка строкой: название, пояснение, контрол справа, как в Параметрах Windows 11 (`SettingRow`). Переключатели и выборы сохраняются сразу; текстовые поля по Enter или уходу фокуса, Esc возвращает сохранённое.
- Библиотека: путь, папка входящих, шаблоны путей (`album_dir`, `compilation_dir`, `track_file`, `multidisc_file`, `loose_dir`, `loose_file`). Редактор шаблонов с живым примером и чипами полей.
- Загрузка: формат и качество по умолчанию (пресет), пресеты, параллельность, SponsorBlock, cookies из браузера или файла, «Проверить доступ к YouTube», прокси, ограничение скорости.
- Организация: автоорганизация после загрузки, пороги `auto_accept` и `ask_below`, обложки (встраивать, cover.jpg, фото исполнителя, мин. и макс. размер), Last.fm, отпечатки, сброс запомненного выбора.
- Ключи: Last.fm API key, AcoustID key, «Проверить», «Импорт из .env». Хранятся в `keyring`; значение ключа после сохранения не показывается нигде.
- Инструменты: yt-dlp (версия, канал, проверить, обновить), yt-dlp-ejs, JS-рантайм, ffmpeg, fpcalc (найден или нет, путь, версия, установить).
- Оформление: тема, акцент, свёрнутое меню. О программе: версии, папка логов.
- Первый запуск: мастер из трёх шагов (Библиотека, Ключи, Инструменты), любой шаг можно пропустить.
- API: `GET/PUT /settings`, `GET /onboarding/suggestions`, `GET /secrets/status`, `PUT /secrets`, `GET /secrets/env-candidate`, `POST /secrets/import-env`, `POST /secrets/verify`, `GET/POST/DELETE /presets`, `GET /tools`, `POST /tools/ytdlp/check`, `POST /tools/ytdlp/update`, `POST /tools/{ffmpeg|js_runtime|fpcalc}/install`, `POST /youtube/check`, `POST /organize/choices/clear`, `GET /health`, новый `POST /library/preview`. События: `settings`, `secrets`, `tool_install`, `ytdlp_update`.
- Статус иконкой и текстом; скелетоны для загрузки дольше 300 мс; тосты Sonner; у иконочных кнопок `aria-label`; у сеток явные колонки; тексты по-русски, без длинного тире и эмодзи; коммиты с `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Пользователь набирает в шаблоне незакрытую скобку или поле с опечаткой: под полем ошибка или предупреждение, пример для затронутых путей пропадает, «Сохранить шаблоны» недоступна; бэкенд тоже не примет сломанный шаблон. Тесты: `test_templates.py`, `TestSettingsApi` (Task 1), `TemplateEditor` (Task 4).
2. В текстовом поле неверное значение (прокси без схемы, скорость «быстро», папка входящих со слэшем): ошибка под полем, ничего не сохраняется, Esc возвращает прежнее. Тесты: `CommitInput` (Task 3), `LibrarySection` (Task 4), `DownloadSection` (Task 5).
3. Установка инструмента идёт минутами или падает: в строке полоса прогресса по событиям, при ошибке тост с причиной и кнопка снова доступна, после успеха статус «Найден». Тесты: `useEventSync` (Task 2), `ToolsSection` (Task 8).
4. yt-dlp обновлён, но сервис не перезапущен (в том числе после перезагрузки интерфейса): раздел говорит, что новая версия заработает после перезапуска, а не предлагает проверить снова. Тест: `ToolsSection` (Task 8).
5. Первый запуск, пользователь всё пропустил: мастер закрывается, `onboarded` сохраняется, библиотека остаётся не выбранной и раздел «Библиотека» прямо об этом говорит. Тесты: `Onboarding` (Task 10), `LibrarySection` (Task 4).

---

## Файлы

- `backend/mymusic/templates.py` (новый): поля шаблонов, `template_error`, `template_problems`, `preview`, модели `TemplateSet`, `TemplateExample`, `TemplateProblem`, `TemplatePreview`.
- `backend/mymusic/settings.py`: проверка шаблонов и имени папки входящих в `LibrarySettings`.
- `backend/mymusic/api/settings_api.py`: `POST /library/preview`, текст ошибок без «Value error, ».
- `app/src/api/settings.ts` (новый): типы и хуки настроек, ключей, инструментов.
- `app/src/stores/toolsActivity.ts` (новый): ход установки и обновления.
- `app/src/features/settings/`: `labels.ts`, `useSaveSettings.ts`, `SettingsGroup.tsx`, `CommitInput.tsx`, `AppearanceSection.tsx`, `AboutSection.tsx`, `LibrarySection.tsx`, `TemplateEditor.tsx`, `DownloadSection.tsx`, `OrganizeSection.tsx`, `KeyField.tsx`, `EnvImport.tsx`, `KeysSection.tsx`, `ToolRow.tsx`, `YtdlpCard.tsx`, `ToolsSection.tsx`, `SettingsPage.tsx`.
- `app/src/features/onboarding/` (новая папка): `Onboarding.tsx`, `LibraryStep.tsx`, `KeysStep.tsx`, `ToolsStep.tsx`.
- `app/src/app/App.tsx` (мастер вместо оболочки), `app/src/app/useEventSync.ts` (новые события), `app/src/lib/platform.ts` (`pickFile`), `app/src/components/ui/slider.tsx` (подпись бегунка), `app/src/components/shell/CommandPalette.tsx` (команды настроек), `app/src/api/queries.ts` (ключи кэша), `app/src/test/fixtures.ts` (фабрики инструментов и состояния сервиса).

### Task 1: Шаблоны путей в бэкенде: проверка, живой пример, строгие настройки

**Files:**
- Create: `backend/mymusic/templates.py`
- Modify: `backend/mymusic/settings.py` (проверки в `LibrarySettings`), `backend/mymusic/api/settings_api.py` (маршрут `POST /library/preview`, `_describe`)
- Test: `backend/tests/test_templates.py` (новый), `backend/tests/test_api_core.py` (класс `TestSettingsApi`)
- Modify: `app/src/api/schema.d.ts` (генерация)

**Interfaces:**
- Consumes: `musictidy.naming.build_target(root, dir_template, file_template, values, extension) -> Path`; `LibrarySettings`; `AppContext`.
- Produces:
  - `mymusic.templates`: `FIELDS`, `TEMPLATE_NAMES`, `template_error(template) -> Optional[str]`, `template_problems(name, template) -> list[TemplateProblem]`, `preview(templates: TemplateSet) -> TemplatePreview`; модели `TemplateSet` (шесть строк), `TemplateExample(kind: "album" | "multidisc" | "compilation" | "loose", path: Optional[str])`, `TemplateProblem(template: str, level: "error" | "warning", message: str)`, `TemplatePreview(examples, problems)`.
  - `PUT /api/settings` отвечает 422 с текстом `library.<шаблон>: <ошибка>` на сломанный шаблон и на имя папки входящих с запрещёнными символами.
  - `POST /api/library/preview` (тело `TemplateSet`) -> `TemplatePreview`. Примеры: альбом, многодисковый альбом, сборник, трек без альбома; пути относительно библиотеки с `\`.

- [ ] **Step 1: Write the failing tests**

**File:** `backend/tests/test_templates.py`

```python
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
```

**Edit:** `backend/tests/test_api_core.py`, класс `TestSettingsApi`: после метода `test_suggestions` добавить:

```python
    def test_broken_template_rejected(self, client):
        response = client.put("/api/settings", json={"library": {"track_file": "{title"}})
        assert response.status_code == 422
        assert response.json()["detail"] == (
            "library.track_file: фигурные скобки не закрыты: у каждой { должна быть пара }"
        )
        assert client.get("/api/settings").json()["library"]["track_file"] == "{track:02d} - {title}"

    def test_template_preview(self, client):
        library = client.get("/api/settings").json()["library"]
        body = {name: library[name] for name in (
            "album_dir", "compilation_dir", "track_file", "multidisc_file", "loose_dir", "loose_file")}
        result = client.post("/api/library/preview", json=body).json()
        assert result["problems"] == []
        assert result["examples"][0] == {"kind": "album", "path": "Pink Floyd\\Animals (1977)\\02 - Dogs.flac"}
```

- [ ] **Step 2: Run tests to verify they fail**

Run (из `backend\`): `.venv\Scripts\python.exe -m pytest -q tests/test_templates.py tests/test_api_core.py`
Expected: FAIL: `ModuleNotFoundError: No module named 'mymusic.templates'`.

- [ ] **Step 3: Implement**

**File:** `backend/mymusic/templates.py`

```python
"""Шаблоны путей библиотеки: проверка и живой пример по правилам music-tidy.

Пример считает сам music-tidy (`build_target`), поэтому совпадает с тем, как
будут названы настоящие папки и файлы: те же замены символов и уборка пустых
скобок. Поля шаблонов повторяют `Planner._template_values`.
"""

from __future__ import annotations

import string
from pathlib import Path
from typing import Literal, Optional

from musictidy.naming import build_target
from pydantic import BaseModel

FIELDS = (
    "albumartist", "artist", "album", "title", "year", "date", "track", "disc",
    "genre", "albumtype", "country", "label", "catalognumber",
)
TEMPLATE_NAMES = ("album_dir", "compilation_dir", "track_file", "multidisc_file", "loose_dir", "loose_file")
FILE_TEMPLATES = ("track_file", "multidisc_file", "loose_file")

_PARSER = string.Formatter()
_EXAMPLE_ROOT = Path("C:/Music")

_ALBUM = {
    "albumartist": "Pink Floyd", "artist": "Pink Floyd", "album": "Animals", "title": "Dogs",
    "year": 1977, "date": "1977-01-23", "track": 2, "disc": 1, "genre": "Progressive Rock",
    "albumtype": "album", "country": "GB", "label": "Harvest", "catalognumber": "SHVL 815",
}
_MULTIDISC = {
    **_ALBUM, "albumartist": "The Beatles", "artist": "The Beatles", "album": "The Beatles",
    "title": "Birthday", "year": 1968, "date": "1968-11-22", "track": 1, "disc": 2, "genre": "Rock",
    "label": "Apple", "catalognumber": "PCS 7067",
}
_COMPILATION = {
    **_ALBUM, "albumartist": "Various Artists", "artist": "a-ha", "album": "Hits of the 80s",
    "title": "Take On Me", "year": 2005, "date": "2005-03-14", "track": 3, "disc": 1, "genre": "Pop",
    "albumtype": "compilation", "country": "XE", "label": "Sony", "catalognumber": "82876",
}
_LOOSE = {
    "albumartist": "Daft Punk", "artist": "Daft Punk", "album": "Unknown Album", "title": "One More Time",
    "year": "", "date": "", "track": None, "disc": None, "genre": "", "albumtype": "", "country": "",
    "label": "", "catalognumber": "",
}
_KINDS = (
    ("album", "album_dir", "track_file", _ALBUM, "flac"),
    ("multidisc", "album_dir", "multidisc_file", _MULTIDISC, "flac"),
    ("compilation", "compilation_dir", "track_file", _COMPILATION, "mp3"),
    ("loose", "loose_dir", "loose_file", _LOOSE, "opus"),
)


class TemplateSet(BaseModel):
    album_dir: str
    compilation_dir: str
    track_file: str
    multidisc_file: str
    loose_dir: str
    loose_file: str


class TemplateExample(BaseModel):
    kind: Literal["album", "multidisc", "compilation", "loose"]
    #: Путь относительно библиотеки; None, если в нужном шаблоне ошибка.
    path: Optional[str] = None


class TemplateProblem(BaseModel):
    template: str
    level: Literal["error", "warning"]
    message: str


class TemplatePreview(BaseModel):
    examples: list[TemplateExample]
    problems: list[TemplateProblem]


def template_error(template: str) -> Optional[str]:
    """Ошибка, с которой шаблон применить нельзя: music-tidy упал бы на подстановке."""
    if not template.strip():
        return "шаблон пуст"
    try:
        parsed = list(_PARSER.parse(template))
    except ValueError:
        return "фигурные скобки не закрыты: у каждой { должна быть пара }"
    for _literal, field, _spec, conversion in parsed:
        if field is None:
            continue
        if not field.strip() or field.strip().isdigit():
            return "в фигурных скобках нужно имя поля, например {title}"
        if conversion not in (None, "r", "s", "a"):
            return f"неизвестное преобразование !{conversion}"
    return None


def _field_names(template: str) -> list[str]:
    names: list[str] = []
    for _literal, field, _spec, _conversion in _PARSER.parse(template):
        if field is None:
            continue
        name = field.split(".", 1)[0].split("[", 1)[0]
        if name not in names:
            names.append(name)
    return names


def template_problems(name: str, template: str) -> list[TemplateProblem]:
    """Ошибка шаблона или предупреждения: неизвестные поля, файлы без названия трека."""
    error = template_error(template)
    if error:
        return [TemplateProblem(template=name, level="error", message=error)]
    fields = _field_names(template)
    problems = [
        TemplateProblem(template=name, level="warning", message=f"поле {{{field}}} неизвестно и останется пустым")
        for field in fields if field not in FIELDS
    ]
    if name in FILE_TEMPLATES and "title" not in fields:
        problems.append(TemplateProblem(template=name, level="warning",
                                        message="без {title} у файлов будут одинаковые имена"))
    return problems


def preview(templates: TemplateSet) -> TemplatePreview:
    """Проблемы шаблонов и пример пути для альбома, многодискового альбома, сборника и сингла."""
    values = templates.model_dump()
    problems = [problem for name in TEMPLATE_NAMES for problem in template_problems(name, values[name])]
    broken = {problem.template for problem in problems if problem.level == "error"}
    examples = []
    for kind, dir_name, file_name, sample, extension in _KINDS:
        path = None
        if dir_name not in broken and file_name not in broken:
            target = build_target(_EXAMPLE_ROOT, values[dir_name], values[file_name], sample, extension)
            path = str(target.relative_to(_EXAMPLE_ROOT))
        examples.append(TemplateExample(kind=kind, path=path))
    return TemplatePreview(examples=examples, problems=problems)
```

**Edit:** `backend/mymusic/settings.py`:

1. Строку импорта pydantic заменить на:

```python
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator
```

2. После строки `from .db import Database` добавить:

```python
from .templates import TEMPLATE_NAMES, template_error
```

3. В класс `LibrarySettings` после поля `loose_file: str = "{artist} - {title}"` (перед `def root_path`) добавить:

```python

    @field_validator(*TEMPLATE_NAMES)
    @classmethod
    def _template(cls, value: str) -> str:
        error = template_error(value)
        if error:
            raise ValueError(error)
        return value

    @field_validator("inbox_name")
    @classmethod
    def _inbox_name(cls, value: str) -> str:
        if any(char in value for char in '\\/:*?"<>|'):
            raise ValueError('имя папки входящих без символов \\ / : * ? " < > |')
        if value != value.strip() or value.endswith("."):
            raise ValueError("имя папки входящих без пробелов по краям и точки в конце")
        return value
```

**Edit:** `backend/mymusic/api/settings_api.py`:

1. После строки `from ..settings import Settings, check_library, discover_contact_email, ensure_inbox, suggest_library_root` добавить:

```python
from ..templates import TemplatePreview, TemplateSet, preview
```

2. После функции `suggestions` добавить маршрут:

```python
@router.post("/library/preview", response_model=TemplatePreview)
def preview_templates(templates: TemplateSet) -> TemplatePreview:
    """Живой пример шаблонов путей: считает music-tidy, как при настоящей организации."""
    return preview(templates)
```

3. Функцию `_describe` заменить целиком:

```python
def _describe(exc: ValidationError) -> str:
    parts = []
    for error in exc.errors():
        location = ".".join(str(item) for item in error.get("loc", ()))
        message = str(error.get("msg")).removeprefix("Value error, ")
        parts.append(f"{location}: {message}" if location else message)
    return "; ".join(parts)
```

- [ ] **Step 4: Run tests to verify they pass**

Run (из `backend\`): `.venv\Scripts\python.exe -m pytest -q tests/test_templates.py tests/test_api_core.py`
Expected: PASS.
Run (из `backend\`): `.venv\Scripts\python.exe -m pytest -q`
Expected: PASS, весь набор.

- [ ] **Step 5: Типы API**

Run (из `app\`): `pnpm gen:api`
Expected: `schema.d.ts обновлён`; в файле есть `"/api/library/preview"`, `TemplateSet`, `TemplatePreview`, `TemplateProblem`, `TemplateExample`.

- [ ] **Step 6: Commit**

```bash
git add backend/mymusic/templates.py backend/mymusic/settings.py backend/mymusic/api/settings_api.py backend/tests/test_templates.py backend/tests/test_api_core.py app/src/api/schema.d.ts
git commit -m "Check path templates and preview them with music-tidy rules" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Данные настроек: хуки, ход установки, подписи, события, выбор файла

**Files:**
- Create: `app/src/api/settings.ts`, `app/src/stores/toolsActivity.ts`, `app/src/features/settings/labels.ts`, `app/src/app/toolEvents.ts`
- Modify: `app/src/api/queries.ts` (ключи кэша), `app/src/app/useEventSync.ts` (события `secrets`, `tool_install`, `ytdlp_update`), `app/src/lib/platform.ts` (`pickFile`), `app/src/test/fixtures.ts` (фабрики)
- Test: `app/src/api/settings.test.ts`, `app/src/stores/toolsActivity.test.ts`, `app/src/features/settings/labels.test.ts`, `app/src/app/toolEvents.test.ts` (новые), `app/src/app/useEventSync.test.tsx`, `app/src/lib/platform.test.ts`

**Interfaces:**
- Consumes: `api`, `call` (`@/api/client`), `keys`, `useBackendReady`, `SettingsPatch` (`@/api/queries`), `Schema`, `Settings`, `EventPayloads`, `Health` (`@/api/types`), `restartBackend` (`@/api/backend`), `isTauri` (`@/lib/platform`), `StatusTone`, `PluralForms`.
- Produces:
  - `api/settings.ts`: типы `Tools`, `ToolStatus`, `RuntimeInfo`, `UpdateCheck`, `Suggestions`, `VerifyResult`, `KeyState`, `YoutubeCheck`, `TemplateSet`, `TemplatePreview`, `TemplateName`, `ExampleKind`, `ToolName` (`"ffmpeg" | "js_runtime" | "fpcalc"`), `SecretName` (`"lastfm_api_key" | "acoustid_api_key"`), `SecretsStatus`; константы `TOOL_NAMES`, `SECRET_NAMES`; `secretsStatus(raw)`; хуки `useSecretsStatus()`, `useSaveSecrets()` (`mutateAsync(values)`), `useVerifySecrets()`, `useEnvCandidate()`, `useImportEnv()` (`mutateAsync(path | null)`), `useSuggestions()`, `useTools()`, `useCheckYtdlp()`, `useUpdateYtdlp()`, `useInstallTool()` (`mutateAsync(name)`), `useYoutubeCheck()`, `useTemplatePreview(templates)`, `useClearChoices()`, `useDeletePreset()` (`mutateAsync(presetId)`).
  - `keys.secrets`, `keys.envCandidate`, `keys.suggestions`, `keys.tools`, `keys.templatePreview(templates)`.
  - `stores/toolsActivity.ts`: `useToolsActivity` (`installs[name]`, `ytdlp`, `onInstall(event)`, `onYtdlp(event)`: итог `done` очищает ход, дальше правда в `pending_restart`), `installing(event)`, `installProgress(event)`, типы `ToolInstall`, `YtdlpUpdate`.
  - `app/toolEvents.ts`: `onToolInstall(client, event)`, `onYtdlpUpdate(client, event)`.
  - `features/settings/labels.ts`: `TOOL_LABELS`, `toolLabel(name)`, `TOOL_PURPOSES`, `toolSource(source)`, `toolPathPatch(name, path)`, `type KeyStateView`, `keyStateView(state)`, `SECRET_LABELS`, `SECRET_PURPOSES`, `SECRET_LINKS`, `VERIFY_FIELDS`, `type Browser`, `BROWSERS`, `isRateLimit`, `isProxy`, `isEmail`, `inboxNameError`, `TEMPLATE_ROWS`, `TEMPLATE_FIELDS`, `DEFAULT_TEMPLATES`, `EXAMPLE_LABELS`, `templatesOf`, `sameTemplates`, `insertAt`, `CHOICES`, `MIN_COVER_SIZES`, `MAX_COVER_SIZES`, `CONCURRENCY`.
  - `lib/platform.ts`: `interface FileFilter`, `pickFile(title, filters?) -> Promise<string | null>`.
  - Фикстуры: `makeRuntime`, `makeToolStatus`, `makeTools`, `makeHealth`.

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/api/settings.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { secretsStatus } from "./settings"

describe("ключи", () => {
  it("статус ключей: недостающие считаются незаданными", () => {
    expect(secretsStatus({ lastfm_api_key: true })).toEqual({ lastfm_api_key: true, acoustid_api_key: false })
    expect(secretsStatus(undefined)).toEqual({ lastfm_api_key: false, acoustid_api_key: false })
  })
})
```

**File:** `app/src/stores/toolsActivity.test.ts`

```ts
import { beforeEach, describe, expect, it } from "vitest"
import { installProgress, installing, useToolsActivity } from "./toolsActivity"

beforeEach(() => {
  useToolsActivity.setState({ installs: {}, ytdlp: null })
})

describe("useToolsActivity", () => {
  it("ход установки и доля скачанного", () => {
    const { onInstall } = useToolsActivity.getState()
    onInstall({ name: "fpcalc", state: "started", done: null, total: null, status: null, message: null })
    expect(installing(useToolsActivity.getState().installs.fpcalc)).toBe(true)
    expect(installProgress(useToolsActivity.getState().installs.fpcalc)).toBeNull()
    onInstall({ name: "fpcalc", state: "downloading", done: 25, total: 100, status: null, message: null })
    expect(installProgress(useToolsActivity.getState().installs.fpcalc)).toBe(0.25)
    onInstall({ name: "fpcalc", state: "error", done: null, total: null, status: null, message: "нет сети" })
    expect(installing(useToolsActivity.getState().installs.fpcalc)).toBe(false)
    expect(installing(undefined)).toBe(false)
  })

  it("обновление yt-dlp: ход виден, итог очищает его", () => {
    const { onYtdlp } = useToolsActivity.getState()
    onYtdlp({ state: "started", message: null, versions: null, restart_required: null })
    expect(useToolsActivity.getState().ytdlp?.state).toBe("started")
    onYtdlp({ state: "done", message: null, versions: { "yt-dlp": "2026.10.05" }, restart_required: true })
    expect(useToolsActivity.getState().ytdlp).toBeNull()
  })
})
```

**File:** `app/src/features/settings/labels.test.ts`

```ts
import { describe, expect, it } from "vitest"
import {
  DEFAULT_TEMPLATES,
  inboxNameError,
  insertAt,
  isEmail,
  isProxy,
  isRateLimit,
  keyStateView,
  sameTemplates,
  templatesOf,
  toolLabel,
  toolPathPatch,
  toolSource,
} from "./labels"

describe("подписи настроек", () => {
  it("инструменты", () => {
    expect(toolLabel("js_runtime")).toBe("JS-рантайм")
    expect(toolLabel("other")).toBe("other")
    expect(toolSource("tools")).toBe("установлен приложением")
    expect(toolSource(null)).toBeNull()
    expect(toolPathPatch("fpcalc", "C:\\bin\\fpcalc.exe")).toEqual({ tools: { fpcalc_path: "C:\\bin\\fpcalc.exe" } })
    expect(toolPathPatch("ffmpeg", null)).toEqual({ tools: { ffmpeg_path: null } })
  })

  it("проверка текстовых полей", () => {
    expect(isRateLimit("2M")).toBe(true)
    expect(isRateLimit("1.5m")).toBe(true)
    expect(isRateLimit("быстро")).toBe(false)
    expect(isProxy("socks5://127.0.0.1:1080")).toBe(true)
    expect(isProxy("localhost:8080")).toBe(false)
    expect(isEmail("me@example.com")).toBe(true)
    expect(isEmail("me@")).toBe(false)
    expect(inboxNameError("_inbox")).toBeNull()
    expect(inboxNameError("  ")).toBe("Имя папки не может быть пустым")
    expect(inboxNameError("in/box")).toBe('Без символов \\ / : * ? " < > |')
    expect(inboxNameError("inbox.")).toBe("Имя не может кончаться точкой")
  })

  it("состояние ключа", () => {
    expect(keyStateView("invalid")).toMatchObject({ label: "Ключ не принят", tone: "destructive" })
    expect(keyStateView("ok")).toMatchObject({ label: "Ключ работает", tone: "success" })
  })

  it("шаблоны: вставка на место выделения, сравнение", () => {
    expect(insertAt("{artist} - ", "{title}", 11, 11)).toEqual({ text: "{artist} - {title}", caret: 18 })
    expect(insertAt("abc", "X", 1, 2)).toEqual({ text: "aXc", caret: 2 })
    expect(insertAt("abc", "X", 10, 10)).toEqual({ text: "abcX", caret: 4 })
    expect(sameTemplates(DEFAULT_TEMPLATES, templatesOf({ ...DEFAULT_TEMPLATES }))).toBe(true)
    expect(sameTemplates(DEFAULT_TEMPLATES, { ...DEFAULT_TEMPLATES, loose_file: "{title}" })).toBe(false)
  })
})
```

**File:** `app/src/app/toolEvents.test.ts`

```ts
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { useToolsActivity } from "@/stores/toolsActivity"
import { makeToolStatus } from "@/test/fixtures"
import { createTestClient } from "@/test/render"
import { onToolInstall, onYtdlpUpdate } from "./toolEvents"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

beforeEach(() => {
  useToolsActivity.setState({ installs: {}, ytdlp: null })
})

describe("события инструментов", () => {
  it("установка: итог тостом, список инструментов перечитывается", () => {
    const client = createTestClient()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    const status = makeToolStatus({ name: "fpcalc" })
    onToolInstall(client, { name: "fpcalc", state: "done", done: null, total: null, status, message: null })
    expect(toast.success).toHaveBeenCalledWith("fpcalc установлен")
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.tools })
    onToolInstall(client, { name: "js_runtime", state: "error", done: null, total: null, status: null, message: "нет сети" })
    expect(toast.error).toHaveBeenCalledWith("Не удалось установить JS-рантайм: нет сети")
    expect(useToolsActivity.getState().installs.js_runtime?.state).toBe("error")
  })

  it("обновление yt-dlp: перечитываются инструменты и состояние сервиса", () => {
    const client = createTestClient()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    onYtdlpUpdate(client, { state: "done", message: null, versions: { "yt-dlp": "2026.10.05" }, restart_required: true })
    expect(toast.success).toHaveBeenCalledWith("yt-dlp обновлён: новая версия заработает после перезапуска сервиса", {
      action: undefined,
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.tools })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.health })
    onYtdlpUpdate(client, { state: "error", message: "PyPI недоступен", versions: null, restart_required: null })
    expect(toast.error).toHaveBeenCalledWith("Не удалось обновить yt-dlp: PyPI недоступен")
  })
})
```

**Edit:** `app/src/app/useEventSync.test.tsx`:

1. Строку `vi.mock("sonner", () => ({ toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn() } }))` заменить на:

```tsx
vi.mock("sonner", () => ({ toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() } }))
```

2. После строки `import { useRunClock } from "@/stores/runClock"` добавить:

```tsx
import { useToolsActivity } from "@/stores/toolsActivity"
```

3. В `beforeEach` после строки `useRunClock.setState({ clocks: {} })` добавить:

```tsx
  useToolsActivity.setState({ installs: {}, ytdlp: null })
```

4. Перед последней закрывающей строкой `})` файла (конец `describe("useEventSync")`) добавить тест:

```tsx
  it("ключи и ход установки приходят событиями", () => {
    const { client, server } = setup()
    server.send({ type: "secrets", data: { lastfm_api_key: true, acoustid_api_key: false }, ts: 1 })
    expect(client.getQueryData(keys.secrets)).toEqual({ lastfm_api_key: true, acoustid_api_key: false })
    server.send({
      type: "tool_install",
      data: { name: "ffmpeg", state: "downloading", done: 1, total: 4, status: null, message: null },
      ts: 2,
    })
    expect(useToolsActivity.getState().installs.ffmpeg?.done).toBe(1)
  })
```

**Edit:** `app/src/lib/platform.test.ts`:

1. Строку `import { isTauri, openFolder, openUrl, platformInfo, systemAccent } from "./platform"` заменить на:

```ts
import { isTauri, openFolder, openUrl, pickFile, platformInfo, systemAccent } from "./platform"
```

2. Внутри `describe("в браузере", ...)` после теста «ссылка открывается в новой вкладке» добавить:

```ts
  it("файл в браузере спрашивается текстом", async () => {
    const prompt = vi.spyOn(window, "prompt").mockReturnValue("  C:\\cookies.txt  ")
    expect(await pickFile("Файл cookies")).toBe("C:\\cookies.txt")
    prompt.mockReturnValue("")
    expect(await pickFile("Файл cookies")).toBeNull()
    prompt.mockRestore()
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/api/settings.test.ts src/stores/toolsActivity.test.ts src/features/settings/labels.test.ts src/app/toolEvents.test.ts src/app/useEventSync.test.tsx src/lib/platform.test.ts`
Expected: FAIL: модулей `./settings`, `./toolsActivity`, `./labels`, `./toolEvents` нет, `pickFile` не экспортируется.

- [ ] **Step 3: Implement**

**Edit:** `app/src/api/queries.ts`: в объект `keys` после строки `history: ["history"] as const,` добавить:

```ts
  secrets: ["secrets"] as const,
  envCandidate: ["envCandidate"] as const,
  suggestions: ["suggestions"] as const,
  tools: ["tools"] as const,
  templatePreview: (templates: object) => ["templatePreview", templates] as const,
```

**File:** `app/src/api/settings.ts`

```ts
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api, call } from "./client"
import { keys, useBackendReady } from "./queries"
import type { components } from "./schema"
import type { Schema } from "./types"

export type Tools = Schema<"ToolsDTO">
export type ToolStatus = Schema<"ToolStatusDTO">
export type RuntimeInfo = Schema<"RuntimeInfo">
export type UpdateCheck = Schema<"UpdateCheck">
export type Suggestions = Schema<"Suggestions">
export type VerifyResult = Schema<"VerifyResult">
export type KeyState = VerifyResult["lastfm"]
export type YoutubeCheck = Schema<"YoutubeCheck">
export type TemplateSet = components["schemas"]["TemplateSet"]
export type TemplatePreview = Schema<"TemplatePreview">
export type TemplateName = keyof TemplateSet
export type ExampleKind = TemplatePreview["examples"][number]["kind"]
export type ToolName = "ffmpeg" | "js_runtime" | "fpcalc"
export type SecretName = "lastfm_api_key" | "acoustid_api_key"
export type SecretsStatus = Record<SecretName, boolean>

export const TOOL_NAMES: readonly ToolName[] = ["ffmpeg", "js_runtime", "fpcalc"]
export const SECRET_NAMES: readonly SecretName[] = ["lastfm_api_key", "acoustid_api_key"]

/** Какие ключи заданы. Бэкенд отдаёт словарь; ключа нет в ответе, значит он не задан. */
export function secretsStatus(raw: Record<string, boolean> | undefined): SecretsStatus {
  return { lastfm_api_key: raw?.lastfm_api_key === true, acoustid_api_key: raw?.acoustid_api_key === true }
}

/** Заданы ли ключи; сами значения бэкенд не отдаёт никогда. Свежесть держит событие secrets. */
export function useSecretsStatus() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.secrets,
    queryFn: async () => secretsStatus(await call(() => api().GET("/api/secrets/status"))),
    enabled: ready,
  })
}

/** Сохраняет или удаляет ключи: строка задаёт ключ, null убирает. */
export function useSaveSecrets() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (values: Record<string, string | null>) => call(() => api().PUT("/api/secrets", { body: values })),
    onSuccess: (status) => client.setQueryData(keys.secrets, secretsStatus(status)),
  })
}

export function useVerifySecrets() {
  return useMutation({ mutationFn: () => call(() => api().POST("/api/secrets/verify")) })
}

/** Файл .env с ключами, который бэкенд нашёл сам (например, у music-tidy). */
export function useEnvCandidate() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.envCandidate,
    queryFn: () => call(() => api().GET("/api/secrets/env-candidate")),
    enabled: ready,
  })
}

/** Импорт ключей из .env: путь или null, тогда бэкенд берёт найденный файл. */
export function useImportEnv() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (path: string | null) => call(() => api().POST("/api/secrets/import-env", { body: { path } })),
    onSuccess: (result) => client.setQueryData(keys.secrets, secretsStatus(result.status)),
  })
}

/** Подсказки первого запуска: папка библиотеки, файл .env, почта для MusicBrainz. */
export function useSuggestions() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.suggestions,
    queryFn: () => call(() => api().GET("/api/onboarding/suggestions")),
    enabled: ready,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

/** Внешние программы и yt-dlp: найдены ли, версии, что ставится сейчас. */
export function useTools() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.tools,
    queryFn: () => call(() => api().GET("/api/tools")),
    enabled: ready,
  })
}

/** Проверка обновлений yt-dlp; время последней проверки приходит со списком инструментов. */
export function useCheckYtdlp() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => call(() => api().POST("/api/tools/ytdlp/check")),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.tools }),
  })
}

/** Обновление yt-dlp идёт в фоне; ход приходит событием ytdlp_update. */
export function useUpdateYtdlp() {
  return useMutation({ mutationFn: () => call(() => api().POST("/api/tools/ytdlp/update")) })
}

/** Установка программы идёт в фоне; ход приходит событием tool_install. */
export function useInstallTool() {
  return useMutation({
    mutationFn: (name: ToolName) => call(() => api().POST("/api/tools/{name}/install", { params: { path: { name } } })),
  })
}

export function useYoutubeCheck() {
  return useMutation({ mutationFn: () => call(() => api().POST("/api/youtube/check")) })
}

/** Живой пример шаблонов путей; прошлый ответ держится на экране, пока идёт новый запрос. */
export function useTemplatePreview(templates: TemplateSet) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.templatePreview(templates),
    queryFn: () => call(() => api().POST("/api/library/preview", { body: templates })),
    enabled: ready,
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

/** Забыть запомненные выборы и пропуски music-tidy. */
export function useClearChoices() {
  return useMutation({ mutationFn: () => call(() => api().POST("/api/organize/choices/clear")) })
}

export function useDeletePreset() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (presetId: string) =>
      call(() => api().DELETE("/api/presets/{preset_id}", { params: { path: { preset_id: presetId } } })),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.presets }),
  })
}
```

**File:** `app/src/stores/toolsActivity.ts`

```ts
import { create } from "zustand"
import type { EventPayloads } from "@/api/types"

export type ToolInstall = EventPayloads["tool_install"]
export type YtdlpUpdate = EventPayloads["ytdlp_update"]

interface ToolsActivityState {
  /** Последнее событие установки по имени программы. */
  installs: Partial<Record<string, ToolInstall>>
  /** Идущее или неудачное обновление yt-dlp; после успеха null: дальше правда в pending_restart. */
  ytdlp: YtdlpUpdate | null
  onInstall: (event: ToolInstall) => void
  onYtdlp: (event: YtdlpUpdate) => void
}

/** Ход фоновых установок и обновления yt-dlp из событий бэкенда. */
export const useToolsActivity = create<ToolsActivityState>()((set) => ({
  installs: {},
  ytdlp: null,
  onInstall: (event) => set((state) => ({ installs: { ...state.installs, [event.name]: event } })),
  onYtdlp: (event) => set({ ytdlp: event.state === "done" ? null : event }),
}))

/** Установка начата или качается. */
export function installing(event: ToolInstall | undefined): boolean {
  return event?.state === "started" || event?.state === "downloading"
}

/** Доля скачанного для полосы прогресса; null, пока размер неизвестен. */
export function installProgress(event: ToolInstall | undefined): number | null {
  if (event?.state !== "downloading" || !event.total) return null
  return Math.min(1, (event.done ?? 0) / event.total)
}
```

**File:** `app/src/features/settings/labels.ts`

```ts
import { CircleAlert, CircleCheck, CircleHelp, CircleMinus, type LucideIcon } from "lucide-react"
import type { SettingsPatch } from "@/api/queries"
import type { ExampleKind, KeyState, SecretName, TemplateName, TemplateSet, ToolName } from "@/api/settings"
import type { Settings } from "@/api/types"
import type { StatusTone } from "@/components/common/StatusBadge"
import type { PluralForms } from "@/lib/format"

export const TOOL_LABELS: Record<ToolName, string> = { ffmpeg: "ffmpeg", js_runtime: "JS-рантайм", fpcalc: "fpcalc" }

export function toolLabel(name: string): string {
  return name in TOOL_LABELS ? TOOL_LABELS[name as ToolName] : name
}

export const TOOL_PURPOSES: Record<ToolName, string> = {
  ffmpeg: "Перекодирование в MP3 и M4A, встраивание обложек, нарезка по главам",
  js_runtime: "Нужен yt-dlp, чтобы получать потоки YouTube",
  fpcalc: "Отпечатки звука для опознания через AcoustID",
}

const SOURCES: Record<string, string> = {
  settings: "путь из настроек",
  tools: "установлен приложением",
  path: "найден в PATH",
  "music-files-app": "из папки music-tidy",
}

/** Откуда взята программа, словами. */
export function toolSource(source: string | null): string | null {
  return source ? (SOURCES[source] ?? source) : null
}

/** Свой путь к программе в настройках; null возвращает обычный поиск. */
export function toolPathPatch(name: ToolName, path: string | null): SettingsPatch {
  switch (name) {
    case "ffmpeg":
      return { tools: { ffmpeg_path: path } }
    case "js_runtime":
      return { tools: { js_runtime_path: path } }
    case "fpcalc":
      return { tools: { fpcalc_path: path } }
  }
}

export interface KeyStateView {
  label: string
  tone: StatusTone
  icon: LucideIcon
}

const KEY_STATES: Record<KeyState, KeyStateView> = {
  ok: { label: "Ключ работает", tone: "success", icon: CircleCheck },
  invalid: { label: "Ключ не принят", tone: "destructive", icon: CircleAlert },
  missing: { label: "Ключ не задан", tone: "muted", icon: CircleMinus },
  error: { label: "Не удалось проверить", tone: "warning", icon: CircleHelp },
}

export function keyStateView(state: KeyState): KeyStateView {
  return KEY_STATES[state]
}

export const SECRET_LABELS: Record<SecretName, string> = {
  lastfm_api_key: "Last.fm API key",
  acoustid_api_key: "AcoustID API key",
}

export const SECRET_PURPOSES: Record<SecretName, string> = {
  lastfm_api_key: "Жанры исполнителей и альбомов",
  acoustid_api_key: "Опознание по звуку, когда тегов нет или они неверные",
}

export const SECRET_LINKS: Record<SecretName, string> = {
  lastfm_api_key: "https://www.last.fm/api/account/create",
  acoustid_api_key: "https://acoustid.org/new-application",
}

/** Имя ключа в ответе проверки. */
export const VERIFY_FIELDS: Record<SecretName, "lastfm" | "acoustid"> = {
  lastfm_api_key: "lastfm",
  acoustid_api_key: "acoustid",
}

export type Browser = NonNullable<Settings["download"]["cookies_browser"]>

export const BROWSERS: readonly { value: Browser; label: string }[] = [
  { value: "firefox", label: "Firefox" },
  { value: "chrome", label: "Chrome" },
  { value: "edge", label: "Edge" },
  { value: "brave", label: "Brave" },
  { value: "opera", label: "Opera" },
  { value: "vivaldi", label: "Vivaldi" },
  { value: "chromium", label: "Chromium" },
]

/** Ограничение скорости в синтаксисе yt-dlp: число и необязательная приставка K, M или G. */
export function isRateLimit(text: string): boolean {
  return /^\d+(\.\d+)?[KMG]?$/i.test(text.trim())
}

/** Прокси со схемой: http, https или socks. */
export function isProxy(text: string): boolean {
  return /^(https?|socks4a?|socks5h?):\/\/\S+$/i.test(text.trim())
}

export function isEmail(text: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim())
}

const FORBIDDEN = /[\\/:*?"<>|]/

/** Ошибка в имени папки входящих или null. */
export function inboxNameError(text: string): string | null {
  const value = text.trim()
  if (!value) return "Имя папки не может быть пустым"
  if (FORBIDDEN.test(value)) return 'Без символов \\ / : * ? " < > |'
  if (value.endsWith(".")) return "Имя не может кончаться точкой"
  return null
}

export const TEMPLATE_ROWS: readonly { name: TemplateName; label: string; hint: string }[] = [
  { name: "album_dir", label: "Папка альбома", hint: "Куда попадает альбом" },
  { name: "track_file", label: "Файл трека", hint: "Имя файла в альбоме" },
  { name: "multidisc_file", label: "Файл в многодисковом", hint: "Когда у альбома несколько дисков" },
  { name: "compilation_dir", label: "Папка сборника", hint: "Альбом разных исполнителей" },
  { name: "loose_dir", label: "Папка синглов", hint: "Треки без альбома" },
  { name: "loose_file", label: "Файл сингла", hint: "Имя трека без альбома" },
]

/** Чипы полей: щелчок вставляет поле в шаблон под курсором. */
export const TEMPLATE_FIELDS: readonly { token: string; label: string }[] = [
  { token: "{albumartist}", label: "Исполнитель альбома" },
  { token: "{artist}", label: "Исполнитель трека" },
  { token: "{album}", label: "Альбом" },
  { token: "{title}", label: "Название трека" },
  { token: "{year}", label: "Год" },
  { token: "{track:02d}", label: "Номер трека, две цифры" },
  { token: "{disc}", label: "Номер диска" },
  { token: "{genre}", label: "Жанр" },
  { token: "{label}", label: "Лейбл" },
  { token: "{country}", label: "Страна релиза" },
]

/** Шаблоны по умолчанию, как в LibrarySettings бэкенда. */
export const DEFAULT_TEMPLATES: TemplateSet = {
  album_dir: "{albumartist}/{album} ({year})",
  compilation_dir: "Various Artists/{album} ({year})",
  track_file: "{track:02d} - {title}",
  multidisc_file: "{disc}-{track:02d} - {title}",
  loose_dir: "{albumartist}/Singles",
  loose_file: "{artist} - {title}",
}

export const EXAMPLE_LABELS: Record<ExampleKind, string> = {
  album: "Альбом",
  multidisc: "Многодисковый альбом",
  compilation: "Сборник",
  loose: "Трек без альбома",
}

/** Шесть шаблонов из настроек библиотеки. */
export function templatesOf(library: TemplateSet): TemplateSet {
  return {
    album_dir: library.album_dir,
    compilation_dir: library.compilation_dir,
    track_file: library.track_file,
    multidisc_file: library.multidisc_file,
    loose_dir: library.loose_dir,
    loose_file: library.loose_file,
  }
}

export function sameTemplates(a: TemplateSet, b: TemplateSet): boolean {
  return TEMPLATE_ROWS.every(({ name }) => a[name] === b[name])
}

/** Вставляет текст на место выделения; возвращает новый текст и позицию курсора после вставки. */
export function insertAt(text: string, insertion: string, start: number, end: number): { text: string; caret: number } {
  const from = Math.max(0, Math.min(start, text.length))
  const to = Math.max(from, Math.min(end, text.length))
  return { text: text.slice(0, from) + insertion + text.slice(to), caret: from + insertion.length }
}

export const CHOICES: PluralForms = ["решение", "решения", "решений"]
export const MIN_COVER_SIZES = [300, 500, 600, 800, 1000] as const
export const MAX_COVER_SIZES = [800, 1000, 1200, 1500, 2000, 3000] as const
export const CONCURRENCY = [1, 2, 3, 4, 5, 6] as const
```

**File:** `app/src/app/toolEvents.ts`

```ts
import type { QueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { restartBackend } from "@/api/backend"
import { keys } from "@/api/queries"
import { toolLabel } from "@/features/settings/labels"
import { isTauri } from "@/lib/platform"
import { type ToolInstall, type YtdlpUpdate, useToolsActivity } from "@/stores/toolsActivity"

/** Ход установки программы: в стор для её строки, итог тостом, список программ перечитывается. */
export function onToolInstall(client: QueryClient, event: ToolInstall): void {
  useToolsActivity.getState().onInstall(event)
  if (event.state === "done") {
    void client.invalidateQueries({ queryKey: keys.tools })
    toast.success(`${toolLabel(event.name)} установлен`)
  } else if (event.state === "error") {
    void client.invalidateQueries({ queryKey: keys.tools })
    toast.error(`Не удалось установить ${toolLabel(event.name)}: ${event.message ?? "причина неизвестна"}`)
  }
}

/** Обновление yt-dlp: новая версия начинает работать после перезапуска сервиса. */
export function onYtdlpUpdate(client: QueryClient, event: YtdlpUpdate): void {
  useToolsActivity.getState().onYtdlp(event)
  if (event.state === "done") {
    void client.invalidateQueries({ queryKey: keys.tools })
    void client.invalidateQueries({ queryKey: keys.health })
    toast.success("yt-dlp обновлён: новая версия заработает после перезапуска сервиса", {
      action: isTauri() ? { label: "Перезапустить", onClick: () => void restartBackend() } : undefined,
    })
  } else if (event.state === "error") {
    toast.error(`Не удалось обновить yt-dlp: ${event.message ?? "причина неизвестна"}`)
  }
}
```

**Edit:** `app/src/app/useEventSync.ts`:

1. После строки `import { type Run, mergeRun, patchProgress, upsertGroup } from "@/api/runs"` добавить:

```ts
import { secretsStatus } from "@/api/settings"
```

2. После строки `import { showNotice } from "./notices"` добавить:

```ts
import { onToolInstall, onYtdlpUpdate } from "./toolEvents"
```

3. После строки `socket.on("settings", (settings) => client.setQueryData(keys.settings, settings)),` добавить:

```ts
      socket.on("secrets", (status) => client.setQueryData(keys.secrets, secretsStatus(status))),
      socket.on("tool_install", (event) => onToolInstall(client, event)),
      socket.on("ytdlp_update", (event) => onYtdlpUpdate(client, event)),
```

**Edit:** `app/src/lib/platform.ts`: после функции `pickFolder` добавить:

```ts
export interface FileFilter {
  name: string
  extensions: string[]
}

/** Выбор файла; в браузере без Tauri путь спрашивается текстом. */
export async function pickFile(title: string, filters: FileFilter[] = []): Promise<string | null> {
  if (!isTauri()) return window.prompt(title, "")?.trim() || null
  const result = await open({ directory: false, multiple: false, title, filters })
  return typeof result === "string" ? result : null
}
```

**Edit:** `app/src/test/fixtures.ts`:

1. Строку `import type { DecisionSummary, Job, JobItem, Settings } from "@/api/types"` заменить на:

```ts
import type { DecisionSummary, Health, Job, JobItem, Settings } from "@/api/types"
import type { RuntimeInfo, ToolStatus, Tools } from "@/api/settings"
```

2. В конец файла добавить:

```ts
export function makeRuntime(overrides: Partial<RuntimeInfo> = {}): RuntimeInfo {
  return {
    version: "2026.09.20",
    ejs_version: "0.3.0",
    channel: "stable",
    installed: null,
    pending_restart: false,
    last_check: null,
    ...overrides,
  }
}

export function makeToolStatus(overrides: Partial<ToolStatus> = {}): ToolStatus {
  return {
    name: "ffmpeg",
    found: true,
    path: "C:\\Tools\\ffmpeg.exe",
    version: "7.1",
    source: "path",
    detail: null,
    installable: true,
    ...overrides,
  }
}

export function makeTools(overrides: Partial<Tools> = {}): Tools {
  return {
    tools: [
      makeToolStatus(),
      makeToolStatus({ name: "js_runtime", path: "C:\\Tools\\deno.exe", version: "2.5.0", detail: "deno" }),
      makeToolStatus({ name: "fpcalc", found: false, path: null, version: null, source: null }),
    ],
    installing: [],
    ytdlp: makeRuntime(),
    ...overrides,
  }
}

export function makeHealth(overrides: Partial<Health> = {}): Health {
  return { version: "0.1.0", pid: 100, ytdlp: makeRuntime(), ...overrides }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/api/settings.test.ts src/stores/toolsActivity.test.ts src/features/settings/labels.test.ts src/app/toolEvents.test.ts src/app/useEventSync.test.tsx src/lib/platform.test.ts`
Expected: PASS.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Commit**

```bash
git add app/src
git commit -m "Add settings data: keys, tools, template preview, install and update events" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Кирпичи настроек, «Оформление» и «О программе»

**Files:**
- Create: `app/src/features/settings/useSaveSettings.ts`, `app/src/features/settings/SettingsGroup.tsx`, `app/src/features/settings/CommitInput.tsx`, `app/src/features/settings/AppearanceSection.tsx`, `app/src/features/settings/AboutSection.tsx`
- Modify: `app/src/features/settings/labels.ts` (класс выбранного переключателя `TOGGLE`)
- Test: `app/src/features/settings/CommitInput.test.tsx`, `app/src/features/settings/AppearanceSection.test.tsx`, `app/src/features/settings/AboutSection.test.tsx`

**Interfaces:**
- Consumes: `useSettings`, `useUpdateSettings`, `useHealth`, `keys`, `SettingsPatch` (`@/api/queries`); `useChooseTheme` (`@/app/appearance`); `ThemeChoice` (`@/app/theme`); `SettingRow`; `Switch`, `ToggleGroup`, `Input`, `Button`, `Skeleton`; `useDelayedFlag`; `isTauri`, `openLogs`; `useNavigation`; фикстуры `makeSettings`, `makeHealth`; `mockApi`, `renderWithProviders`, `createTestClient`.
- Produces:
  - `useSaveSettings() -> { save(patch): Promise<boolean>, pending }`: ошибка бэкенда уходит в тост, результат `true`, если сохранилось.
  - `SettingsGroup({ title, description?, actions?, children })`: секция с заголовком `h3` и карточкой строк с разделителями; `SectionSkeleton()`: скелетон после 300 мс.
  - `CommitInput({ value, label, placeholder?, type?, className?, validate?, onCommit })`: сохраняет по Enter и при уходе фокуса, ошибка под полем, Esc возвращает значение.
  - `AppearanceSection()`, `AboutSection()`.
  - `labels.ts`: `TOGGLE`.

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/features/settings/CommitInput.test.tsx`

```tsx
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { CommitInput } from "./CommitInput"

const needsScheme = (text: string) => (text && !text.includes("://") ? "Нужна схема" : null)

describe("CommitInput", () => {
  it("ошибка без сохранения, Esc возвращает, уход фокуса сохраняет", async () => {
    const onCommit = vi.fn(async () => true)
    render(<CommitInput label="Прокси" value="" validate={needsScheme} onCommit={onCommit} />)
    const input = screen.getByRole("textbox", { name: "Прокси" })
    await userEvent.type(input, "localhost:8080{Enter}")
    expect(screen.getByText("Нужна схема")).toBeInTheDocument()
    expect(input).toHaveAttribute("aria-invalid", "true")
    expect(onCommit).not.toHaveBeenCalled()
    await userEvent.keyboard("{Escape}")
    expect(input).toHaveValue("")
    expect(screen.queryByText("Нужна схема")).not.toBeInTheDocument()
    await userEvent.type(input, "  http://proxy:3128 ")
    await userEvent.tab()
    expect(onCommit).toHaveBeenCalledWith("http://proxy:3128")
  })

  it("Enter сохраняет, то же значение не сохраняется второй раз", async () => {
    const onCommit = vi.fn(async () => true)
    render(<CommitInput label="Скорость" value="2M" onCommit={onCommit} />)
    const input = screen.getByRole("textbox", { name: "Скорость" })
    await userEvent.type(input, "{Enter}")
    expect(onCommit).not.toHaveBeenCalled()
    await userEvent.clear(input)
    await userEvent.type(input, "500K{Enter}")
    expect(onCommit).toHaveBeenCalledWith("500K")
  })

  it("новое значение снаружи заменяет черновик", () => {
    const { rerender } = render(<CommitInput label="Почта" value="a@b.c" onCommit={vi.fn(async () => true)} />)
    rerender(<CommitInput label="Почта" value="me@example.com" onCommit={vi.fn(async () => true)} />)
    expect(screen.getByRole("textbox", { name: "Почта" })).toHaveValue("me@example.com")
  })
})
```

**File:** `app/src/features/settings/AppearanceSection.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Settings } from "@/api/types"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { AppearanceSection } from "./AppearanceSection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function setup() {
  let current = makeSettings()
  const api = mockApi({
    "PUT /api/settings": ({ body }) => {
      const patch = body as { appearance?: Partial<Settings["appearance"]> }
      current = { ...current, appearance: { ...current.appearance, ...patch.appearance } }
      return current
    },
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  renderWithProviders(<AppearanceSection />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

beforeEach(() => {
  useNavigation.setState({ sidebarCollapsed: false })
})

describe("AppearanceSection", () => {
  it("тема, акцент и свёрнутое меню сохраняются сразу", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("radio", { name: "Тёмная" }))
    expect(document.documentElement).toHaveClass("dark")
    await userEvent.click(screen.getByRole("radio", { name: "Как в Windows" }))
    await userEvent.click(screen.getByRole("switch", { name: "Свёрнутое меню" }))
    expect(useNavigation.getState().sidebarCollapsed).toBe(true)
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([
        { appearance: { theme: "dark" } },
        { appearance: { accent: "system" } },
        { appearance: { sidebar_collapsed: true } },
      ]),
    )
    await vi.waitFor(() => expect(screen.getByRole("radio", { name: "Тёмная" })).toBeChecked())
  })
})
```

**File:** `app/src/features/settings/AboutSection.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { makeHealth } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { AboutSection } from "./AboutSection"

describe("AboutSection", () => {
  it("версии и папка логов; в браузере логи не открыть", () => {
    mockApi({})
    const client = createTestClient()
    client.setQueryData(keys.health, makeHealth())
    renderWithProviders(<AboutSection />, client)
    expect(screen.getByText("версия 0.1.0")).toBeInTheDocument()
    expect(screen.getByText("2026.09.20")).toBeInTheDocument()
    expect(screen.getByText("yt-dlp-ejs 0.3.0")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Открыть папку логов" })).toBeDisabled()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/CommitInput.test.tsx src/features/settings/AppearanceSection.test.tsx src/features/settings/AboutSection.test.tsx`
Expected: FAIL: модулей `./CommitInput`, `./AppearanceSection`, `./AboutSection` нет.

- [ ] **Step 3: Implement**

**Edit:** `app/src/features/settings/labels.ts`: в конец файла добавить:

```ts
/** Выбранный вариант в группе переключателей настроек. */
export const TOGGLE = "px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
```

**File:** `app/src/features/settings/useSaveSettings.ts`

```ts
import { useCallback } from "react"
import { toast } from "sonner"
import { type SettingsPatch, useUpdateSettings } from "@/api/queries"

/** Настройка сохраняется сразу, как в Параметрах Windows; ошибка бэкенда уходит в тост. */
export function useSaveSettings(): { save: (patch: SettingsPatch) => Promise<boolean>; pending: boolean } {
  const update = useUpdateSettings()
  const { mutateAsync } = update
  const save = useCallback(
    (patch: SettingsPatch) =>
      mutateAsync(patch).then(
        () => true,
        (error: unknown) => {
          toast.error(error instanceof Error ? error.message : "Не удалось сохранить настройку")
          return false
        },
      ),
    [mutateAsync],
  )
  return { save, pending: update.isPending }
}
```

**File:** `app/src/features/settings/SettingsGroup.tsx`

```tsx
import type { ReactNode } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"

interface SettingsGroupProps {
  title: string
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
}

/** Группа настроек: заголовок и карточка строк, разделённых линией, как в Параметрах Windows 11. */
export function SettingsGroup({ title, description, actions, children }: SettingsGroupProps) {
  return (
    <section aria-label={title} className="grid grid-cols-1 gap-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-subtitle font-semibold">{title}</h3>
          {description && <p className="mt-0.5 text-small text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-card px-4 py-3">
        {children}
      </div>
    </section>
  )
}

/** Скелетон раздела: появляется, только если загрузка дольше 300 мс. */
export function SectionSkeleton() {
  const slow = useDelayedFlag(true, 300)
  if (!slow) return null
  return (
    <div aria-busy="true" aria-label="Загружаю настройки" className="grid grid-cols-1 gap-3">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-32 rounded-xl" />
    </div>
  )
}
```

**File:** `app/src/features/settings/CommitInput.tsx`

```tsx
import { useId, useState } from "react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface CommitInputProps {
  value: string
  /** Подпись для экранных дикторов; видимое название стоит в строке настройки. */
  label: string
  placeholder?: string
  type?: "text" | "email"
  className?: string
  /** Текст ошибки или null. Проверяется уже обрезанный текст, пустой тоже. */
  validate?: (text: string) => string | null
  onCommit: (text: string) => Promise<boolean>
}

/** Поле настройки: сохраняется по Enter или при уходе фокуса, Esc возвращает сохранённое значение. */
export function CommitInput({ value, label, placeholder, type = "text", className, validate, onCommit }: CommitInputProps) {
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState<string | null>(null)
  const [seen, setSeen] = useState(value)
  const errorId = useId()
  // Значение сменилось снаружи (сохранили, пришло событие): черновик идёт за ним.
  if (seen !== value) {
    setSeen(value)
    setDraft(value)
    setError(null)
  }

  const commit = () => {
    const text = draft.trim()
    if (text === value) {
      setError(null)
      return
    }
    const problem = validate?.(text) ?? null
    setError(problem)
    if (!problem) void onCommit(text)
  }

  return (
    <div className="grid grid-cols-1 justify-items-end gap-1">
      <Input
        type={type}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={draft}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            commit()
          } else if (event.key === "Escape") {
            setDraft(value)
            setError(null)
          }
        }}
        className={cn("w-64", className)}
      />
      {error && (
        <p id={errorId} className="text-caption text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
```

**File:** `app/src/features/settings/AppearanceSection.tsx`

```tsx
import { useId } from "react"
import { useSettings } from "@/api/queries"
import { useChooseTheme } from "@/app/appearance"
import type { ThemeChoice } from "@/app/theme"
import { SettingRow } from "@/components/common/SettingRow"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useNavigation } from "@/stores/navigation"
import { TOGGLE } from "./labels"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"

/** Оформление: тема, акцентный цвет, свёрнутое меню. */
export function AppearanceSection() {
  const settings = useSettings().data
  const chooseTheme = useChooseTheme()
  const { save } = useSaveSettings()
  const collapsedId = useId()
  if (!settings) return <SectionSkeleton />
  const appearance = settings.appearance

  return (
    <SettingsGroup title="Оформление">
      <SettingRow title="Тема" description="Светлая, тёмная или как в Windows">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Тема"
          value={appearance.theme}
          onValueChange={(value) => {
            if (value) chooseTheme(value as ThemeChoice)
          }}
        >
          <ToggleGroupItem value="system" className={TOGGLE}>
            Как в системе
          </ToggleGroupItem>
          <ToggleGroupItem value="light" className={TOGGLE}>
            Светлая
          </ToggleGroupItem>
          <ToggleGroupItem value="dark" className={TOGGLE}>
            Тёмная
          </ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
      <SettingRow title="Акцентный цвет" description="Фирменный фиолетовый или цвет акцента Windows">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Акцентный цвет"
          value={appearance.accent}
          onValueChange={(value) => {
            if (value) void save({ appearance: { accent: value as "brand" | "system" } })
          }}
        >
          <ToggleGroupItem value="brand" className={TOGGLE}>
            Фирменный
          </ToggleGroupItem>
          <ToggleGroupItem value="system" className={TOGGLE}>
            Как в Windows
          </ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
      <SettingRow title="Свёрнутое меню" description="Слева остаются только значки разделов" htmlFor={collapsedId}>
        <Switch
          id={collapsedId}
          checked={appearance.sidebar_collapsed}
          onCheckedChange={(checked) => {
            useNavigation.getState().setSidebarCollapsed(checked)
            void save({ appearance: { sidebar_collapsed: checked } })
          }}
        />
      </SettingRow>
    </SettingsGroup>
  )
}
```

**File:** `app/src/features/settings/AboutSection.tsx`

```tsx
import { FolderOpen } from "lucide-react"
import { useHealth } from "@/api/queries"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { isTauri, openLogs } from "@/lib/platform"
import { SettingsGroup } from "./SettingsGroup"

/** О программе: версии приложения и yt-dlp, папка логов. */
export function AboutSection() {
  const health = useHealth().data
  const desktop = isTauri()
  const ejs = health?.ytdlp.ejs_version

  return (
    <SettingsGroup title="О программе">
      <SettingRow title="My Music" description="Загрузка музыки через yt-dlp и порядок в библиотеке через music-tidy">
        {health ? (
          <span className="text-small tabular-nums">версия {health.version}</span>
        ) : (
          <Skeleton className="h-4 w-20" />
        )}
      </SettingRow>
      <SettingRow title="yt-dlp" description={ejs ? `yt-dlp-ejs ${ejs}` : "yt-dlp-ejs не найден"}>
        {health ? (
          <span className="font-mono text-small">{health.ytdlp.version ?? "не найден"}</span>
        ) : (
          <Skeleton className="h-4 w-24" />
        )}
      </SettingRow>
      <SettingRow
        title="Логи"
        description={
          desktop
            ? "Журналы оболочки и сервиса пригодятся, если что-то пошло не так"
            : "Папка логов открывается из приложения, в браузере она недоступна"
        }
      >
        <Button variant="outline" disabled={!desktop} onClick={() => void openLogs()}>
          <FolderOpen />
          Открыть папку логов
        </Button>
      </SettingRow>
    </SettingsGroup>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/`
Expected: PASS.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Commit**

```bash
git add app/src
git commit -m "Add settings building blocks with appearance and about sections" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: «Библиотека»: папки и редактор шаблонов путей

**Files:**
- Create: `app/src/features/settings/TemplateEditor.tsx`, `app/src/features/settings/LibrarySection.tsx`
- Test: `app/src/features/settings/TemplateEditor.test.tsx`, `app/src/features/settings/LibrarySection.test.tsx`

**Interfaces:**
- Consumes: `useTemplatePreview`, `TemplateSet`, `TemplateName`, `TemplatePreview` (Task 2); `DEFAULT_TEMPLATES`, `EXAMPLE_LABELS`, `TEMPLATE_FIELDS`, `TEMPLATE_ROWS`, `insertAt`, `sameTemplates`, `templatesOf`, `inboxNameError` (Task 2); `SettingsGroup`, `SectionSkeleton`, `CommitInput`, `useSaveSettings` (Task 3); `useSettings`; `joinPath`, `prettyPath` (`@/features/organize/runLabels`); `pickFolder`; `useDebouncedValue`; `capitalize`.
- Produces: `TemplateEditor({ saved })` (черновик живёт в редакторе; новый `saved` приходит через `key`), `LibrarySection()`.

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/features/settings/TemplateEditor.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { describe, expect, it, vi } from "vitest"
import type { TemplateName, TemplatePreview, TemplateSet } from "@/api/settings"
import { mockApi } from "@/test/api"
import { renderWithProviders } from "@/test/render"
import { DEFAULT_TEMPLATES } from "./labels"
import { TemplateEditor } from "./TemplateEditor"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const EXAMPLES: TemplatePreview["examples"] = [
  { kind: "album", path: "Pink Floyd\\Animals (1977)\\02 - Dogs.flac" },
  { kind: "multidisc", path: "The Beatles\\The Beatles (1968)\\2-01 - Birthday.flac" },
  { kind: "compilation", path: "Various Artists\\Hits of the 80s (2005)\\03 - Take On Me.mp3" },
  { kind: "loose", path: "Daft Punk\\Singles\\Daft Punk - One More Time.opus" },
]

/** Подменный пример: незакрытая скобка даёт ошибку шаблона и пустые пути. */
function previewFor(body: TemplateSet): TemplatePreview {
  const names = Object.keys(body) as TemplateName[]
  const broken = names.filter((name) => body[name].split("{").length !== body[name].split("}").length)
  return {
    problems: broken.map((name) => ({
      template: name,
      level: "error",
      message: "фигурные скобки не закрыты: у каждой { должна быть пара }",
    })),
    examples: EXAMPLES.map((example) => ({ ...example, path: broken.length ? null : example.path })),
  }
}

function setup(saved: TemplateSet = DEFAULT_TEMPLATES) {
  const api = mockApi({
    "POST /api/library/preview": ({ body }) => previewFor(body as TemplateSet),
    "PUT /api/settings": () => ({}),
  })
  renderWithProviders(<TemplateEditor saved={saved} />)
  return api
}

describe("TemplateEditor", () => {
  it("живой пример; сломанный шаблон показывает ошибку и не даёт сохранить", async () => {
    setup()
    expect(await screen.findByText("Pink Floyd / Animals (1977) / 02 - Dogs.flac")).toBeInTheDocument()
    const track = screen.getByLabelText("Файл трека")
    await userEvent.clear(track)
    await userEvent.type(track, "{{track:02d} - {{title")
    expect(await screen.findByText("Фигурные скобки не закрыты: у каждой { должна быть пара }")).toBeInTheDocument()
    expect(track).toHaveAttribute("aria-invalid", "true")
    expect(screen.getAllByText("исправьте ошибку в шаблоне")).toHaveLength(4)
    expect(screen.getByRole("button", { name: "Сохранить шаблоны" })).toBeDisabled()
  })

  it("чипы вставляют поля под курсор, сохранение отправляет все шаблоны", async () => {
    const api = setup()
    const loose = screen.getByLabelText("Файл сингла")
    await userEvent.clear(loose)
    await userEvent.click(screen.getByRole("button", { name: "Вставить поле: Название трека" }))
    await userEvent.type(loose, " (")
    await userEvent.click(screen.getByRole("button", { name: "Вставить поле: Исполнитель трека" }))
    await userEvent.type(loose, ")")
    expect(loose).toHaveValue("{title} ({artist})")
    const save = screen.getByRole("button", { name: "Сохранить шаблоны" })
    await vi.waitFor(() => expect(save).toBeEnabled())
    await userEvent.click(save)
    await vi.waitFor(() =>
      expect(api.calls.find((call) => call.method === "PUT")?.body).toEqual({
        library: { ...DEFAULT_TEMPLATES, loose_file: "{title} ({artist})" },
      }),
    )
    expect(toast.success).toHaveBeenCalledWith("Шаблоны путей сохранены")
  })

  it("стандартные шаблоны и отмена изменений", async () => {
    setup({ ...DEFAULT_TEMPLATES, loose_dir: "Singles" })
    const looseDir = screen.getByLabelText("Папка синглов")
    expect(looseDir).toHaveValue("Singles")
    expect(screen.getByRole("button", { name: "Отменить изменения" })).toBeDisabled()
    await userEvent.click(screen.getByRole("button", { name: "Стандартные" }))
    expect(looseDir).toHaveValue("{albumartist}/Singles")
    await userEvent.click(screen.getByRole("button", { name: "Отменить изменения" }))
    expect(looseDir).toHaveValue("Singles")
  })
})
```

**File:** `app/src/features/settings/LibrarySection.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Settings } from "@/api/types"
import { mockApi } from "@/test/api"
import { makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { LibrarySection } from "./LibrarySection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

type Handler = Parameters<typeof mockApi>[0][string]

const reject = (detail: string) =>
  new Response(JSON.stringify({ detail }), { status: 422, headers: { "Content-Type": "application/json" } })

function setup(settings: Settings = makeSettings(), put?: Handler) {
  const api = mockApi({
    "POST /api/library/preview": () => ({ examples: [], problems: [] }),
    "PUT /api/settings":
      put ??
      (({ body }) => {
        const patch = body as { library?: Partial<Settings["library"]> }
        return { ...settings, library: { ...settings.library, ...patch.library } }
      }),
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, settings)
  renderWithProviders(<LibrarySection />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

afterEach(() => {
  vi.restoreAllMocks()
})

describe("LibrarySection", () => {
  it("папка библиотеки выбирается и сохраняется", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("D:\\Music")
    const api = setup()
    expect(screen.getByText("C:\\Music")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Изменить..." }))
    await vi.waitFor(() => expect(puts(api)).toEqual([{ library: { root: "D:\\Music" } }]))
    expect(toast.success).toHaveBeenCalledWith("Папка библиотеки сохранена")
    expect(await screen.findByText("D:\\Music")).toBeInTheDocument()
  })

  it("отказ бэкенда виден в тосте", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("D:\\Nope")
    setup(makeSettings(), () => reject("Папка библиотеки не найдена: D:\\Nope"))
    await userEvent.click(screen.getByRole("button", { name: "Изменить..." }))
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Папка библиотеки не найдена: D:\\Nope"))
  })

  it("без папки библиотеки раздел прямо говорит об этом", () => {
    setup(makeSettings({ library: { ...makeSettings().library, root: null } }))
    expect(screen.getByText("Не выбрана: загрузки ждут во входящих, а организация недоступна")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Выбрать..." })).toBeInTheDocument()
  })

  it("имя папки входящих проверяется до сохранения", async () => {
    const api = setup()
    expect(screen.getByText("Новые загрузки ждут здесь: C:\\Music\\_inbox")).toBeInTheDocument()
    const input = screen.getByRole("textbox", { name: "Папка входящих" })
    await userEvent.clear(input)
    await userEvent.type(input, "in/box{Enter}")
    expect(screen.getByText('Без символов \\ / : * ? " < > |')).toBeInTheDocument()
    expect(puts(api)).toEqual([])
    await userEvent.clear(input)
    await userEvent.type(input, "_Входящие{Enter}")
    await vi.waitFor(() => expect(puts(api)).toEqual([{ library: { inbox_name: "_Входящие" } }]))
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/TemplateEditor.test.tsx src/features/settings/LibrarySection.test.tsx`
Expected: FAIL: модулей `./TemplateEditor` и `./LibrarySection` нет.

- [ ] **Step 3: Implement**

**File:** `app/src/features/settings/TemplateEditor.tsx`

```tsx
import { CircleAlert, TriangleAlert } from "lucide-react"
import { Fragment, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { type TemplateName, type TemplateSet, useTemplatePreview } from "@/api/settings"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { prettyPath } from "@/features/organize/runLabels"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { capitalize } from "@/lib/format"
import { cn } from "@/lib/utils"
import { DEFAULT_TEMPLATES, EXAMPLE_LABELS, TEMPLATE_FIELDS, TEMPLATE_ROWS, insertAt, sameTemplates } from "./labels"
import { SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"

/**
 * Шаблоны путей: поля с чипами подстановок и живой пример. Пример считает бэкенд
 * по правилам music-tidy, поэтому он совпадает с будущими путями. Сохраняется всё разом.
 */
export function TemplateEditor({ saved }: { saved: TemplateSet }) {
  const baseId = useId()
  const [draft, setDraft] = useState<TemplateSet>(saved)
  const [active, setActive] = useState<TemplateName>("album_dir")
  const inputs = useRef<Partial<Record<TemplateName, HTMLInputElement | null>>>({})
  const debounced = useDebouncedValue(draft, 300)
  const preview = useTemplatePreview(debounced)
  const { save, pending } = useSaveSettings()
  const dirty = !sameTemplates(draft, saved)
  const problems = preview.data?.problems ?? []
  const examples = preview.data?.examples ?? []
  // Проверка относится к черновику, только когда пауза ввода прошла и пришёл ответ на неё.
  const checked = sameTemplates(debounced, draft) && preview.isSuccess && !preview.isPlaceholderData
  const broken = problems.some((problem) => problem.level === "error")

  const edit = (name: TemplateName, value: string) => setDraft({ ...draft, [name]: value })

  const insert = (token: string) => {
    const input = inputs.current[active]
    const value = draft[active]
    const next = insertAt(value, token, input?.selectionStart ?? value.length, input?.selectionEnd ?? value.length)
    edit(active, next.text)
    // После перерисовки курсор встаёт сразу за вставленным полем.
    window.setTimeout(() => {
      input?.focus()
      input?.setSelectionRange(next.caret, next.caret)
    }, 0)
  }

  const submit = () => {
    void save({ library: draft }).then((ok) => {
      if (ok) toast.success("Шаблоны путей сохранены")
    })
  }

  return (
    <SettingsGroup
      title="Шаблоны путей"
      description="Как music-tidy называет папки и файлы. Поля в фигурных скобках заменяются тегами трека."
    >
      <div className="grid grid-cols-1 gap-3 pb-3">
        <div role="group" aria-label="Поля для шаблона" className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-caption text-muted-foreground">Вставить поле:</span>
          {TEMPLATE_FIELDS.map((field) => (
            <button
              key={field.token}
              type="button"
              title={field.label}
              aria-label={`Вставить поле: ${field.label}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insert(field.token)}
              className="rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-caption transition-colors duration-120 hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {field.token}
            </button>
          ))}
        </div>
        {TEMPLATE_ROWS.map((row) => {
          const id = `${baseId}-${row.name}`
          const own = problems.filter((problem) => problem.template === row.name)
          return (
            <div key={row.name} className="grid grid-cols-[180px_minmax(0,1fr)] items-start gap-3">
              <div className="pt-1.5">
                <Label htmlFor={id}>{row.label}</Label>
                <p className="text-caption text-muted-foreground">{row.hint}</p>
              </div>
              <div className="grid grid-cols-1 gap-1">
                <Input
                  id={id}
                  ref={(element) => {
                    inputs.current[row.name] = element
                  }}
                  value={draft[row.name]}
                  onFocus={() => setActive(row.name)}
                  onChange={(event) => edit(row.name, event.target.value)}
                  aria-invalid={own.some((problem) => problem.level === "error") ? true : undefined}
                  spellCheck={false}
                  autoComplete="off"
                  className="font-mono"
                />
                {own.map((problem) => (
                  <p
                    key={problem.message}
                    className={cn(
                      "flex items-center gap-1.5 text-caption",
                      problem.level === "error" ? "text-destructive" : "text-warning",
                    )}
                  >
                    {problem.level === "error" ? (
                      <CircleAlert className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <TriangleAlert className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    {capitalize(problem.message)}
                  </p>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="grid grid-cols-1 gap-1.5 py-3">
        <p className="text-small font-medium">Пример</p>
        <dl aria-label="Пример путей" className="grid grid-cols-[180px_minmax(0,1fr)] gap-x-3 gap-y-1 text-small">
          {examples.map((example) => (
            <Fragment key={example.kind}>
              <dt className="text-muted-foreground">{EXAMPLE_LABELS[example.kind]}</dt>
              <dd className={cn("break-all font-mono text-caption", !example.path && "text-muted-foreground")}>
                {example.path ? prettyPath(example.path) : "исправьте ошибку в шаблоне"}
              </dd>
            </Fragment>
          ))}
        </dl>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 pt-3">
        <Button variant="ghost" disabled={sameTemplates(draft, DEFAULT_TEMPLATES)} onClick={() => setDraft(DEFAULT_TEMPLATES)}>
          Стандартные
        </Button>
        <Button variant="outline" disabled={!dirty} onClick={() => setDraft(saved)}>
          Отменить изменения
        </Button>
        <Button disabled={!dirty || pending || !checked || broken} onClick={submit}>
          Сохранить шаблоны
        </Button>
      </div>
    </SettingsGroup>
  )
}
```

**File:** `app/src/features/settings/LibrarySection.tsx`

```tsx
import { FolderOpen } from "lucide-react"
import { toast } from "sonner"
import { useSettings } from "@/api/queries"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { joinPath } from "@/features/organize/runLabels"
import { pickFolder } from "@/lib/platform"
import { CommitInput } from "./CommitInput"
import { inboxNameError, templatesOf } from "./labels"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { TemplateEditor } from "./TemplateEditor"
import { useSaveSettings } from "./useSaveSettings"

/** Библиотека: папка, входящие и шаблоны путей. */
export function LibrarySection() {
  const settings = useSettings().data
  const { save } = useSaveSettings()
  if (!settings) return <SectionSkeleton />
  const library = settings.library
  const templates = templatesOf(library)

  const choose = async () => {
    const picked = await pickFolder("Папка библиотеки", library.root ?? undefined)
    if (picked && (await save({ library: { root: picked } }))) toast.success("Папка библиотеки сохранена")
  }

  return (
    <>
      <SettingsGroup title="Папки">
        <SettingRow
          title="Папка библиотеки"
          description={
            library.root ? (
              <span className="break-all font-mono text-caption">{library.root}</span>
            ) : (
              "Не выбрана: загрузки ждут во входящих, а организация недоступна"
            )
          }
        >
          <Button variant="outline" onClick={() => void choose()}>
            <FolderOpen />
            {library.root ? "Изменить..." : "Выбрать..."}
          </Button>
        </SettingRow>
        <SettingRow
          title="Папка входящих"
          description={
            library.root
              ? `Новые загрузки ждут здесь: ${joinPath(library.root, library.inbox_name)}`
              : "Новые загрузки ждут здесь, пока их не разберут"
          }
        >
          <CommitInput
            label="Папка входящих"
            value={library.inbox_name}
            validate={inboxNameError}
            className="w-48"
            onCommit={(text) => save({ library: { inbox_name: text } })}
          />
        </SettingRow>
      </SettingsGroup>
      {/* Сохранённые шаблоны сменились: редактор начинает с них заново. */}
      <TemplateEditor key={JSON.stringify(templates)} saved={templates} />
    </>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/`
Expected: PASS.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Commit**

```bash
git add app/src
git commit -m "Add the library settings with a live path template editor" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: «Загрузка»: пресеты, параллельность, cookies, доступ к YouTube, прокси, скорость

**Files:**
- Create: `app/src/features/settings/DownloadSection.tsx`
- Test: `app/src/features/settings/DownloadSection.test.tsx`

**Interfaces:**
- Consumes: `usePresets` (`@/api/downloads`); `useDeletePreset`, `useYoutubeCheck`, `YoutubeCheck` (Task 2); `BROWSERS`, `Browser`, `CONCURRENCY`, `TOGGLE`, `isProxy`, `isRateLimit` (Task 2, 3); `SettingsGroup`, `SectionSkeleton`, `CommitInput`, `useSaveSettings` (Task 3); `errorActions` (`@/components/common/ErrorNotice`); `IconAction`, `SettingRow`, `Select`, `Switch`, `ToggleGroup`; `pickFile`; фикстуры `makeSettings`, `PRESETS`.
- Produces: `DownloadSection()`.

- [ ] **Step 1: Write the failing test**

**File:** `app/src/features/settings/DownloadSection.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { Preset } from "@/api/downloads"
import { keys } from "@/api/queries"
import type { Settings } from "@/api/types"
import { mockApi } from "@/test/api"
import { PRESETS, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { DownloadSection } from "./DownloadSection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const CUSTOM: Preset = { id: "c1", name: "Мой", options: PRESETS[1].options, builtin: false }

function setup(routes: Parameters<typeof mockApi>[0] = {}) {
  let current = makeSettings()
  const api = mockApi({
    "PUT /api/settings": ({ body }) => {
      const patch = body as { download?: Partial<Settings["download"]> }
      current = { ...current, download: { ...current.download, ...patch.download } }
      return current
    },
    "GET /api/presets": () => [...PRESETS, CUSTOM],
    ...routes,
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, current)
  client.setQueryData(keys.presets, [...PRESETS, CUSTOM])
  renderWithProviders(<DownloadSection />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

afterEach(() => {
  vi.restoreAllMocks()
})

describe("DownloadSection", () => {
  it("пресет по умолчанию, параллельность и SponsorBlock сохраняются сразу", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("combobox", { name: "Пресет по умолчанию" }))
    await userEvent.click(await screen.findByRole("option", { name: "MP3 320" }))
    await userEvent.click(screen.getByRole("radio", { name: "4" }))
    await userEvent.click(screen.getByRole("switch", { name: "Вырезать спонсорские вставки" }))
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([
        { download: { preset_id: "mp3-320" } },
        { download: { concurrency: 4 } },
        { download: { sponsorblock: false } },
      ]),
    )
  })

  it("cookies из браузера или из файла", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("C:\\cookies.txt")
    const api = setup()
    await userEvent.click(screen.getByRole("combobox", { name: "Источник cookies" }))
    await userEvent.click(await screen.findByRole("option", { name: "Firefox" }))
    await vi.waitFor(() => expect(puts(api)).toHaveLength(1))
    await userEvent.click(screen.getByRole("combobox", { name: "Источник cookies" }))
    await userEvent.click(await screen.findByRole("option", { name: "Из файла cookies.txt" }))
    expect(screen.getByText("Файл не выбран: экспортируйте cookies.txt расширением браузера")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Выбрать файл..." }))
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([
        { download: { cookies_browser: "firefox", cookies_file: null } },
        { download: { cookies_browser: null, cookies_file: "C:\\cookies.txt" } },
      ]),
    )
    expect(await screen.findByText("C:\\cookies.txt")).toBeInTheDocument()
  })

  it("проверка доступа к YouTube: ошибка с действием, потом успех", async () => {
    let attempt = 0
    setup({
      "POST /api/youtube/check": () => {
        attempt += 1
        return attempt === 1
          ? {
              ok: false,
              error: { code: "sign_in", message: "YouTube просит войти", action: "enable_cookies" },
              url: "https://music.youtube.com/watch?v=x",
              title: null,
            }
          : { ok: true, error: null, url: "https://music.youtube.com/watch?v=x", title: "Song" }
      },
    })
    await userEvent.click(screen.getByRole("button", { name: "Проверить доступ" }))
    expect(await screen.findByText("YouTube просит войти")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Настроить cookies" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Повторить" }))
    expect(await screen.findByText("Доступ есть: Song")).toBeInTheDocument()
  })

  it("прокси и скорость проверяются до сохранения", async () => {
    const api = setup()
    const proxy = screen.getByRole("textbox", { name: "Прокси" })
    await userEvent.type(proxy, "localhost:8080{Enter}")
    expect(screen.getByText("Адрес со схемой, например socks5://127.0.0.1:1080")).toBeInTheDocument()
    await userEvent.clear(proxy)
    await userEvent.type(proxy, "socks5://127.0.0.1:1080{Enter}")
    await vi.waitFor(() => expect(puts(api)).toHaveLength(1))
    const rate = screen.getByRole("textbox", { name: "Ограничение скорости" })
    await userEvent.type(rate, "быстро{Enter}")
    expect(screen.getByText("Число и K, M или G, например 2M")).toBeInTheDocument()
    await userEvent.clear(rate)
    await userEvent.type(rate, "2M{Enter}")
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([{ download: { proxy: "socks5://127.0.0.1:1080" } }, { download: { rate_limit: "2M" } }]),
    )
  })

  it("свой пресет удаляется; выбранный по умолчанию защищён", async () => {
    const api = setup({ "DELETE /api/presets/c1": () => undefined })
    await userEvent.click(screen.getByRole("button", { name: "Удалить пресет «Мой»" }))
    await vi.waitFor(() =>
      expect(api.calls.some((call) => call.method === "DELETE" && call.path === "/api/presets/c1")).toBe(true),
    )
    expect(toast.success).toHaveBeenCalledWith("Пресет «Мой» удалён")
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/DownloadSection.test.tsx`
Expected: FAIL: модуля `./DownloadSection` нет.

- [ ] **Step 3: Implement**

**File:** `app/src/features/settings/DownloadSection.tsx`

```tsx
import { CircleAlert, CircleCheck, LoaderCircle, ShieldCheck, Trash2 } from "lucide-react"
import { useId, useState } from "react"
import { toast } from "sonner"
import { usePresets } from "@/api/downloads"
import { useSettings } from "@/api/queries"
import { type YoutubeCheck, useDeletePreset, useYoutubeCheck } from "@/api/settings"
import { type NoticeAction, errorActions } from "@/components/common/ErrorNotice"
import { IconAction } from "@/components/common/IconAction"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { pickFile } from "@/lib/platform"
import { useNavigation } from "@/stores/navigation"
import { CommitInput } from "./CommitInput"
import { BROWSERS, type Browser, CONCURRENCY, TOGGLE, isProxy, isRateLimit } from "./labels"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"

const NONE = "none"
const FILE = "file"

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

/** Загрузка: пресет по умолчанию, свои пресеты, параллельность, SponsorBlock, cookies, проверка YouTube, прокси, скорость. */
export function DownloadSection() {
  const settings = useSettings().data
  const presets = usePresets().data ?? []
  const { save } = useSaveSettings()
  const removePreset = useDeletePreset()
  const sponsorId = useId()
  const [fileMode, setFileMode] = useState(false)
  if (!settings) return <SectionSkeleton />
  const download = settings.download
  const cookies = download.cookies_file || fileMode ? FILE : (download.cookies_browser ?? NONE)
  const custom = presets.filter((preset) => !preset.builtin)

  const chooseCookies = async () => {
    const picked = await pickFile("Файл cookies", [{ name: "Cookies", extensions: ["txt"] }])
    if (picked) void save({ download: { cookies_browser: null, cookies_file: picked } })
  }

  const deletePreset = (id: string, name: string) => {
    removePreset.mutateAsync(id).then(
      () => toast.success(`Пресет «${name}» удалён`),
      (error: unknown) => toast.error(message(error, "Не удалось удалить пресет")),
    )
  }

  return (
    <>
      <SettingsGroup title="Формат и очередь">
        <SettingRow title="Пресет по умолчанию" description="С какими опциями открывается новая загрузка">
          <Select value={download.preset_id} onValueChange={(id) => void save({ download: { preset_id: id } })}>
            <SelectTrigger aria-label="Пресет по умолчанию" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {presets.map((preset) => (
                <SelectItem key={preset.id} value={preset.id}>
                  {preset.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow
          title="Свои пресеты"
          description={
            custom.length
              ? "Встроенные пресеты удалить нельзя, пресет по умолчанию тоже"
              : "Свой набор опций сохраняется на экране загрузки кнопкой «Сохранить как пресет»"
          }
        >
          {custom.length > 0 && (
            <ul aria-label="Свои пресеты" className="flex flex-wrap justify-end gap-1.5">
              {custom.map((preset) => (
                <li
                  key={preset.id}
                  className="flex items-center gap-1 rounded-lg border border-border py-0.5 pr-0.5 pl-2.5 text-small"
                >
                  {preset.name}
                  <IconAction
                    label={`Удалить пресет «${preset.name}»`}
                    icon={Trash2}
                    disabled={preset.id === download.preset_id || removePreset.isPending}
                    onClick={() => deletePreset(preset.id, preset.name)}
                  />
                </li>
              ))}
            </ul>
          )}
        </SettingRow>
        <SettingRow
          title="Загрузок одновременно"
          description="Больше потоков быстрее, но YouTube охотнее просит подтвердить, что вы не бот"
        >
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            aria-label="Загрузок одновременно"
            value={String(download.concurrency)}
            onValueChange={(value) => {
              if (value) void save({ download: { concurrency: Number(value) } })
            }}
          >
            {CONCURRENCY.map((count) => (
              <ToggleGroupItem key={count} value={String(count)} className={TOGGLE}>
                {count}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </SettingRow>
        <SettingRow
          title="Вырезать спонсорские вставки"
          description="SponsorBlock убирает рекламу, вступления и концовки из клипов"
          htmlFor={sponsorId}
        >
          <Switch
            id={sponsorId}
            checked={download.sponsorblock}
            onCheckedChange={(checked) => void save({ download: { sponsorblock: checked } })}
          />
        </SettingRow>
      </SettingsGroup>
      <SettingsGroup title="Сеть и доступ">
        <SettingRow
          title="Cookies"
          description="Нужны, когда YouTube просит войти или подтвердить, что вы не бот. Надёжнее всего Firefox"
        >
          <Select
            value={cookies}
            onValueChange={(value) => {
              if (value === FILE) {
                setFileMode(true)
              } else {
                setFileMode(false)
                void save({ download: { cookies_browser: value === NONE ? null : (value as Browser), cookies_file: null } })
              }
            }}
          >
            <SelectTrigger aria-label="Источник cookies" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Не использовать</SelectItem>
              {BROWSERS.map((browser) => (
                <SelectItem key={browser.value} value={browser.value}>
                  {browser.label}
                </SelectItem>
              ))}
              <SelectItem value={FILE}>Из файла cookies.txt</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        {cookies === FILE && (
          <SettingRow
            title="Файл cookies"
            description={
              download.cookies_file ? (
                <span className="break-all font-mono text-caption">{download.cookies_file}</span>
              ) : (
                "Файл не выбран: экспортируйте cookies.txt расширением браузера"
              )
            }
          >
            <Button variant="outline" onClick={() => void chooseCookies()}>
              Выбрать файл...
            </Button>
          </SettingRow>
        )}
        <YoutubeCheckRow />
        <SettingRow title="Прокси" description="Для видео, недоступных в вашем регионе">
          <CommitInput
            label="Прокси"
            value={download.proxy ?? ""}
            placeholder="socks5://127.0.0.1:1080"
            validate={(text) => (text && !isProxy(text) ? "Адрес со схемой, например socks5://127.0.0.1:1080" : null)}
            onCommit={(text) => save({ download: { proxy: text || null } })}
          />
        </SettingRow>
        <SettingRow title="Ограничение скорости" description="Чтобы загрузки не забирали весь канал">
          <CommitInput
            label="Ограничение скорости"
            value={download.rate_limit ?? ""}
            placeholder="Без ограничения, например 2M"
            className="w-48"
            validate={(text) => (text && !isRateLimit(text) ? "Число и K, M или G, например 2M" : null)}
            onCommit={(text) => save({ download: { rate_limit: text || null } })}
          />
        </SettingRow>
      </SettingsGroup>
    </>
  )
}

/** Проверка доступа: пробует получить звук трека YouTube Music с текущими cookies и прокси. */
function YoutubeCheckRow() {
  const check = useYoutubeCheck()
  const navigate = useNavigation((state) => state.navigate)
  const run = () => {
    check.mutateAsync().catch((error: unknown) => toast.error(message(error, "Не удалось проверить доступ")))
  }
  const result = check.data
  const actions = result && !result.ok ? errorActions(result.error?.action ?? null, navigate, run) : []
  return (
    <SettingRow title="Доступ к YouTube" description={<CheckResult result={result} actions={actions} />}>
      <Button variant="outline" disabled={check.isPending} onClick={run}>
        {check.isPending ? <LoaderCircle className="animate-spin" /> : <ShieldCheck />}
        Проверить доступ
      </Button>
    </SettingRow>
  )
}

function CheckResult({ result, actions }: { result: YoutubeCheck | undefined; actions: NoticeAction[] }) {
  if (!result) return "Пробует получить звук трека YouTube Music с текущими cookies и прокси"
  if (result.ok) {
    return (
      <span className="flex items-center gap-1.5 text-success">
        <CircleCheck className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        {result.title ? `Доступ есть: ${result.title}` : "Доступ есть"}
      </span>
    )
  }
  return (
    <span className="grid grid-cols-1 gap-1.5">
      <span className="flex items-center gap-1.5 text-destructive">
        <CircleAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        {result.error?.message ?? "Доступа нет"}
      </span>
      {actions.length > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {actions.map((action) => (
            <Button key={action.label} size="sm" variant="outline" onClick={() => void action.run()}>
              {action.label}
            </Button>
          ))}
        </span>
      )}
    </span>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/`
Expected: PASS.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Commit**

```bash
git add app/src
git commit -m "Add the download settings with cookies, YouTube access check and presets" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: «Организация»: автоорганизация, пороги, обложки, источники, запомненные решения

**Files:**
- Create: `app/src/features/settings/OrganizeSection.tsx`
- Modify: `app/src/components/ui/slider.tsx` (подпись `aria-label` переходит на бегунок: у Radix имя берёт именно он)
- Test: `app/src/features/settings/OrganizeSection.test.tsx`

**Interfaces:**
- Consumes: `useSecretsStatus`, `useTools`, `useClearChoices` (Task 2); `CHOICES`, `MIN_COVER_SIZES`, `MAX_COVER_SIZES`, `TOGGLE`, `isEmail` (Task 2, 3); `SettingsGroup`, `SectionSkeleton`, `CommitInput`, `useSaveSettings` (Task 3); `Slider`, `Switch`, `ToggleGroup`, `AlertDialog`; `countLabel`, `formatPercent`; `useNavigation`; фикстуры `makeSettings`, `makeTools`.
- Produces: `OrganizeSection()`; у `Slider` подпись `aria-label` достаётся каждому бегунку (`role="slider"`), это чинит и ползунок прослушивания.

- [ ] **Step 1: Write the failing test**

**File:** `app/src/features/settings/OrganizeSection.test.tsx`

```tsx
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Settings } from "@/api/types"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeSettings, makeTools } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { OrganizeSection } from "./OrganizeSection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function setup(routes: Parameters<typeof mockApi>[0] = {}) {
  let current = makeSettings()
  const api = mockApi({
    "PUT /api/settings": ({ body }) => {
      const patch = body as { organize?: Partial<Settings["organize"]> }
      current = { ...current, organize: { ...current.organize, ...patch.organize } }
      return current
    },
    ...routes,
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, current)
  client.setQueryData(keys.secrets, { lastfm_api_key: false, acoustid_api_key: false })
  client.setQueryData(keys.tools, makeTools())
  renderWithProviders(<OrganizeSection />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

beforeEach(() => {
  useNavigation.setState({ section: "settings", tabs: { settings: "organize" } })
})

describe("OrganizeSection", () => {
  it("переключатели, пороги и размер обложек сохраняются сразу", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("switch", { name: "Организовать автоматически" }))
    screen.getByRole("slider", { name: "Применять сразу" }).focus()
    await userEvent.keyboard("{ArrowLeft}")
    const max = screen.getByRole("radiogroup", { name: "Максимальный размер обложки" })
    await userEvent.click(within(max).getByRole("radio", { name: "1500" }))
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([
        { organize: { auto_organize: false } },
        { organize: { auto_accept: 0.84, ask_below: 0.55 } },
        { organize: { cover_max_size: 1500 } },
      ]),
    )
    expect(screen.getByText("Совпадение от 84%: файлы сразу уезжают в библиотеку")).toBeInTheDocument()
    const min = screen.getByRole("radiogroup", { name: "Минимальный размер обложки" })
    expect(within(min).getByRole("radio", { name: "1000" })).toBeEnabled()
  })

  it("подсказки ведут к ключам и инструментам", async () => {
    setup()
    expect(screen.getByText(/Нужен ключ Last\.fm/)).toBeInTheDocument()
    expect(screen.getByText(/Сейчас недоступно: нет ключа AcoustID и нет fpcalc/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Установить fpcalc" }))
    expect(useNavigation.getState().tabs.settings).toBe("tools")
  })

  it("почта для MusicBrainz проверяется до сохранения", async () => {
    const api = setup()
    const email = screen.getByRole("textbox", { name: "Почта для MusicBrainz" })
    await userEvent.type(email, "me@{Enter}")
    expect(screen.getByText("Почта вида name@example.com")).toBeInTheDocument()
    await userEvent.clear(email)
    await userEvent.type(email, "me@example.com{Enter}")
    await vi.waitFor(() => expect(puts(api)).toEqual([{ organize: { contact_email: "me@example.com" } }]))
  })

  it("запомненные решения забываются после подтверждения", async () => {
    const api = setup({ "POST /api/organize/choices/clear": () => ({ removed: 3 }) })
    await userEvent.click(screen.getByRole("button", { name: "Забыть..." }))
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Забыть" }))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Забыто: 3 решения"))
    expect(api.calls.some((call) => call.path === "/api/organize/choices/clear")).toBe(true)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/OrganizeSection.test.tsx`
Expected: FAIL: модуля `./OrganizeSection` нет.

- [ ] **Step 3: Implement**

**Edit:** `app/src/components/ui/slider.tsx`:

1. Сигнатуру функции заменить на:

```tsx
function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  "aria-label": label,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root>) {
```

2. В `<SliderPrimitive.Thumb` после строки `key={index}` добавить:

```tsx
          aria-label={label}
```

**File:** `app/src/features/settings/OrganizeSection.tsx`

```tsx
import { Eraser } from "lucide-react"
import { useId, useState } from "react"
import { toast } from "sonner"
import { useSettings } from "@/api/queries"
import { useClearChoices, useSecretsStatus, useTools } from "@/api/settings"
import { SettingRow } from "@/components/common/SettingRow"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { countLabel, formatPercent } from "@/lib/format"
import { useNavigation } from "@/stores/navigation"
import { CommitInput } from "./CommitInput"
import { CHOICES, MAX_COVER_SIZES, MIN_COVER_SIZES, TOGGLE, isEmail } from "./labels"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

/** Организация: автоорганизация, пороги, обложки, источники, запомненные решения. */
export function OrganizeSection() {
  const settings = useSettings().data
  const secrets = useSecretsStatus().data
  const tools = useTools().data
  const { save } = useSaveSettings()
  const clear = useClearChoices()
  const navigate = useNavigation((state) => state.navigate)
  const ids = { auto: useId(), embed: useId(), coverFile: useId(), artist: useId(), lastfm: useId(), fingerprint: useId() }
  const [confirming, setConfirming] = useState(false)
  if (!settings) return <SectionSkeleton />
  const organize = settings.organize
  const fpcalc = tools?.tools.find((tool) => tool.name === "fpcalc")
  const noAcoustid = secrets !== undefined && !secrets.acoustid_api_key
  const noFpcalc = fpcalc !== undefined && !fpcalc.found
  const gaps = [noAcoustid && "нет ключа AcoustID", noFpcalc && "нет fpcalc"].filter(Boolean)

  const forget = () => {
    clear.mutateAsync().then(
      (result) => {
        setConfirming(false)
        toast.success(result.removed ? `Забыто: ${countLabel(result.removed, CHOICES)}` : "Запомненных решений не было")
      },
      (error: unknown) => toast.error(message(error, "Не удалось забыть решения")),
    )
  }

  return (
    <>
      <SettingsGroup title="После загрузки">
        <SettingRow
          title="Организовать автоматически"
          description="Опознанное сразу уезжает в библиотеку, спорное ждёт решения"
          htmlFor={ids.auto}
        >
          <Switch
            id={ids.auto}
            checked={organize.auto_organize}
            onCheckedChange={(checked) => void save({ organize: { auto_organize: checked } })}
          />
        </SettingRow>
        <Thresholds
          autoAccept={organize.auto_accept}
          askBelow={organize.ask_below}
          onCommit={(patch) => void save({ organize: patch })}
        />
      </SettingsGroup>
      <SettingsGroup title="Обложки">
        <SettingRow title="Встраивать обложки" description="Обложка релиза внутри каждого файла" htmlFor={ids.embed}>
          <Switch
            id={ids.embed}
            checked={organize.embed_covers}
            onCheckedChange={(checked) => void save({ organize: { embed_covers: checked } })}
          />
        </SettingRow>
        <SettingRow title="cover.jpg в папке альбома" description="Для плееров, которые берут обложку из папки" htmlFor={ids.coverFile}>
          <Switch
            id={ids.coverFile}
            checked={organize.save_cover_file}
            onCheckedChange={(checked) => void save({ organize: { save_cover_file: checked } })}
          />
        </SettingRow>
        <SettingRow title="Фото исполнителя" description="artist.jpg в папке исполнителя" htmlFor={ids.artist}>
          <Switch
            id={ids.artist}
            checked={organize.artist_image}
            onCheckedChange={(checked) => void save({ organize: { artist_image: checked } })}
          />
        </SettingRow>
        <SettingRow title="Минимальный размер" description="Обложки меньше этой стороны в пикселях не берутся">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            aria-label="Минимальный размер обложки"
            value={String(organize.cover_min_size)}
            onValueChange={(value) => {
              if (value) void save({ organize: { cover_min_size: Number(value) } })
            }}
          >
            {MIN_COVER_SIZES.map((size) => (
              <ToggleGroupItem key={size} value={String(size)} disabled={size > organize.cover_max_size} className={TOGGLE}>
                {size}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </SettingRow>
        <SettingRow title="Максимальный размер" description="Большие обложки уменьшаются до этой стороны">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            aria-label="Максимальный размер обложки"
            value={String(organize.cover_max_size)}
            onValueChange={(value) => {
              if (value) void save({ organize: { cover_max_size: Number(value) } })
            }}
          >
            {MAX_COVER_SIZES.map((size) => (
              <ToggleGroupItem key={size} value={String(size)} disabled={size < organize.cover_min_size} className={TOGGLE}>
                {size}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </SettingRow>
      </SettingsGroup>
      <SettingsGroup title="Источники">
        <SettingRow
          title="Жанры из Last.fm"
          htmlFor={ids.lastfm}
          description={
            secrets && !secrets.lastfm_api_key ? (
              <>
                Нужен ключ Last.fm.{" "}
                <Button variant="link" size="sm" className="h-auto p-0" onClick={() => navigate("settings", "keys")}>
                  Задать ключ
                </Button>
              </>
            ) : (
              "Жанры исполнителей и альбомов"
            )
          }
        >
          <Switch
            id={ids.lastfm}
            checked={organize.use_lastfm}
            onCheckedChange={(checked) => void save({ organize: { use_lastfm: checked } })}
          />
        </SettingRow>
        <SettingRow
          title="Отпечатки AcoustID"
          htmlFor={ids.fingerprint}
          description={
            gaps.length ? (
              <>
                Сейчас недоступно: {gaps.join(" и ")}.{" "}
                {noAcoustid && (
                  <Button variant="link" size="sm" className="h-auto p-0" onClick={() => navigate("settings", "keys")}>
                    Задать ключ
                  </Button>
                )}{" "}
                {noFpcalc && (
                  <Button variant="link" size="sm" className="h-auto p-0" onClick={() => navigate("settings", "tools")}>
                    Установить fpcalc
                  </Button>
                )}
              </>
            ) : (
              "Опознание по звуку, когда тегов нет или они неверные"
            )
          }
        >
          <Switch
            id={ids.fingerprint}
            checked={organize.use_fingerprint}
            onCheckedChange={(checked) => void save({ organize: { use_fingerprint: checked } })}
          />
        </SettingRow>
        <SettingRow title="Почта для MusicBrainz" description="MusicBrainz просит контакт в запросах; без неё используется общий адрес">
          <CommitInput
            label="Почта для MusicBrainz"
            type="email"
            value={organize.contact_email}
            placeholder="name@example.com"
            validate={(text) => (text && !isEmail(text) ? "Почта вида name@example.com" : null)}
            onCommit={(text) => save({ organize: { contact_email: text } })}
          />
        </SettingRow>
      </SettingsGroup>
      <SettingsGroup title="Запомненные решения">
        <SettingRow
          title="Забыть выбор и пропуски"
          description="music-tidy снова спросит о группах, по которым вы уже выбрали релиз или нажали «Пропустить»"
        >
          <Button variant="outline" onClick={() => setConfirming(true)}>
            <Eraser />
            Забыть...
          </Button>
        </SettingRow>
      </SettingsGroup>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Забыть запомненные решения?</AlertDialogTitle>
            <AlertDialogDescription>
              Файлы останутся на местах. При следующей организации music-tidy снова спросит о спорных группах.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Не забывать</AlertDialogCancel>
            <AlertDialogAction
              disabled={clear.isPending}
              onClick={(event) => {
                event.preventDefault()
                forget()
              }}
            >
              Забыть
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

interface ThresholdsProps {
  autoAccept: number
  askBelow: number
  onCommit: (patch: { auto_accept: number; ask_below: number }) => void
}

/** Пороги совпадения: выше первого применяется сразу, между ними ждёт решения. Порядок держится при движении. */
function Thresholds({ autoAccept, askBelow, onCommit }: ThresholdsProps) {
  const [values, setValues] = useState({ auto: autoAccept, ask: askBelow })
  const [seen, setSeen] = useState({ autoAccept, askBelow })
  // Сохранённые пороги сменились снаружи: ползунки встают на них.
  if (seen.autoAccept !== autoAccept || seen.askBelow !== askBelow) {
    setSeen({ autoAccept, askBelow })
    setValues({ auto: autoAccept, ask: askBelow })
  }
  const percent = (value: number) => Math.round(value * 100)

  return (
    <>
      <SettingRow title="Применять сразу" description={`Совпадение от ${formatPercent(values.auto)}: файлы сразу уезжают в библиотеку`}>
        <Slider
          aria-label="Применять сразу"
          className="w-56"
          min={50}
          max={100}
          step={1}
          value={[percent(values.auto)]}
          onValueChange={([next]) => setValues((current) => ({ auto: next / 100, ask: Math.min(current.ask, next / 100) }))}
          onValueCommit={([next]) => onCommit({ auto_accept: next / 100, ask_below: Math.min(values.ask, next / 100) })}
        />
      </SettingRow>
      <SettingRow
        title="Спрашивать"
        description={`От ${formatPercent(values.ask)} до ${formatPercent(values.auto)} группа ждёт решения; ниже файлы остаются во входящих`}
      >
        <Slider
          aria-label="Спрашивать"
          className="w-56"
          min={0}
          max={100}
          step={1}
          value={[percent(values.ask)]}
          onValueChange={([next]) => setValues((current) => ({ auto: Math.max(current.auto, next / 100), ask: next / 100 }))}
          onValueCommit={([next]) => onCommit({ auto_accept: Math.max(values.auto, next / 100), ask_below: next / 100 })}
        />
      </SettingRow>
    </>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/ src/features/player/`
Expected: PASS.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Commit**

```bash
git add app/src
git commit -m "Add the organize settings with thresholds, covers and remembered choices" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: «Ключи»: Last.fm и AcoustID, проверка, импорт из .env

**Files:**
- Create: `app/src/features/settings/KeyField.tsx`, `app/src/features/settings/EnvImport.tsx`, `app/src/features/settings/KeysSection.tsx`
- Test: `app/src/features/settings/KeysSection.test.tsx`

**Interfaces:**
- Consumes: `useSecretsStatus`, `useSaveSecrets`, `useVerifySecrets`, `useEnvCandidate`, `useImportEnv`, `SECRET_NAMES`, `KeyState`, `SecretName` (Task 2); `SECRET_LABELS`, `SECRET_PURPOSES`, `SECRET_LINKS`, `VERIFY_FIELDS`, `keyStateView` (Task 2); `SettingsGroup` (Task 3); `IconAction`, `StatusBadge`, `SettingRow`, `Input`, `Button`; `openUrl`, `pickFile`.
- Produces:
  - `KeyField({ name, isSet, state?, onSaved? })`: подпись, назначение, статус (или итог проверки), ссылка «Получить ключ», поле-пароль с «Сохранить», удаление; форма подписана «Новое значение <ключ>».
  - `EnvImport({ onImported? })`: строка «Импорт из .env» с найденным файлом и выбором своего.
  - `KeysSection()`.

- [ ] **Step 1: Write the failing test**

**File:** `app/src/features/settings/KeysSection.test.tsx`

```tsx
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { createTestClient, renderWithProviders } from "@/test/render"
import { KeysSection } from "./KeysSection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function setup(routes: Parameters<typeof mockApi>[0] = {}) {
  let status = { lastfm_api_key: true, acoustid_api_key: false }
  const api = mockApi({
    "PUT /api/secrets": ({ body }) => {
      for (const [name, value] of Object.entries(body as Record<string, string | null>)) {
        status = { ...status, [name]: Boolean(value) }
      }
      return status
    },
    "GET /api/secrets/env-candidate": () => ({ path: null }),
    ...routes,
  })
  const client = createTestClient()
  client.setQueryData(keys.secrets, status)
  renderWithProviders(<KeysSection />, client)
  return api
}

const secretPuts = (api: ReturnType<typeof mockApi>) =>
  api.calls.filter((call) => call.method === "PUT" && call.path === "/api/secrets").map((call) => call.body)

describe("KeysSection", () => {
  it("ключ сохраняется и удаляется, значение не остаётся в поле", async () => {
    const api = setup()
    const acoustid = screen.getByLabelText("AcoustID API key")
    expect(acoustid).toHaveAttribute("type", "password")
    await userEvent.type(acoustid, "abc123")
    await userEvent.click(within(screen.getByRole("form", { name: "Новое значение AcoustID API key" })).getByRole("button", { name: "Сохранить" }))
    await vi.waitFor(() => expect(acoustid).toHaveValue(""))
    expect(toast.success).toHaveBeenCalledWith("AcoustID API key сохранён")
    expect(screen.getAllByText("Задан")).toHaveLength(2)
    await userEvent.click(screen.getByRole("button", { name: "Удалить Last.fm API key" }))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Last.fm API key удалён"))
    expect(secretPuts(api)).toEqual([{ acoustid_api_key: "abc123" }, { lastfm_api_key: null }])
  })

  it("проверка ключей показывает итог по каждому", async () => {
    setup({ "POST /api/secrets/verify": () => ({ lastfm: "ok", acoustid: "missing" }) })
    await userEvent.click(screen.getByRole("button", { name: "Проверить ключи" }))
    expect(await screen.findByText("Ключ работает")).toBeInTheDocument()
    expect(screen.getByText("Ключ не задан")).toBeInTheDocument()
  })

  it("импорт из найденного .env", async () => {
    const api = setup({
      "GET /api/secrets/env-candidate": () => ({ path: "E:\\music-files-app\\.env" }),
      "POST /api/secrets/import-env": () => ({
        imported: ["lastfm_api_key", "acoustid_api_key"],
        status: { lastfm_api_key: true, acoustid_api_key: true },
      }),
    })
    expect(await screen.findByText("E:\\music-files-app\\.env")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Импортировать" }))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Импортировано ключей: 2"))
    expect(api.calls.find((call) => call.path === "/api/secrets/import-env")?.body).toEqual({
      path: "E:\\music-files-app\\.env",
    })
    expect(screen.getAllByText("Задан")).toHaveLength(2)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/KeysSection.test.tsx`
Expected: FAIL: модуля `./KeysSection` нет.

- [ ] **Step 3: Implement**

**File:** `app/src/features/settings/KeyField.tsx`

```tsx
import { CircleCheck, CircleMinus, Trash2 } from "lucide-react"
import { useId, useState } from "react"
import { toast } from "sonner"
import { type KeyState, type SecretName, useSaveSecrets } from "@/api/settings"
import { IconAction } from "@/components/common/IconAction"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { openUrl } from "@/lib/platform"
import { SECRET_LABELS, SECRET_LINKS, SECRET_PURPOSES, keyStateView } from "./labels"

interface KeyFieldProps {
  name: SecretName
  isSet: boolean
  /** Итог проверки, если она была после последнего изменения ключей. */
  state?: KeyState
  onSaved?: () => void
}

/** Ключ API: задан или нет, поле для нового значения, удаление. Значение ключа не показывается нигде. */
export function KeyField({ name, isSet, state, onSaved }: KeyFieldProps) {
  const [value, setValue] = useState("")
  const saveSecrets = useSaveSecrets()
  const id = useId()
  const label = SECRET_LABELS[name]
  const view = state ? keyStateView(state) : null

  const submit = (next: string | null) => {
    saveSecrets.mutateAsync({ [name]: next }).then(
      () => {
        setValue("")
        onSaved?.()
        toast.success(next ? `${label} сохранён` : `${label} удалён`)
      },
      (error: unknown) => toast.error(error instanceof Error ? error.message : "Не удалось сохранить ключ"),
    )
  }

  return (
    <div className="grid grid-cols-1 gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <label htmlFor={id} className="block text-body font-medium">
            {label}
          </label>
          <p className="mt-0.5 text-small text-muted-foreground">{SECRET_PURPOSES[name]}</p>
        </div>
        <div className="flex items-center gap-2">
          {view ? (
            <StatusBadge tone={view.tone} icon={view.icon}>
              {view.label}
            </StatusBadge>
          ) : (
            <StatusBadge tone={isSet ? "success" : "muted"} icon={isSet ? CircleCheck : CircleMinus}>
              {isSet ? "Задан" : "Не задан"}
            </StatusBadge>
          )}
          <Button variant="link" size="sm" onClick={() => void openUrl(SECRET_LINKS[name])}>
            Получить ключ
          </Button>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <form
          aria-label={`Новое значение ${label}`}
          className="flex flex-1 items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            const next = value.trim()
            if (next) submit(next)
          }}
        >
          <Input
            id={id}
            type="password"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={isSet ? "Новый ключ заменит сохранённый" : "Вставьте ключ"}
            autoComplete="off"
            spellCheck={false}
            className="flex-1 font-mono"
          />
          <Button type="submit" variant="outline" disabled={!value.trim() || saveSecrets.isPending}>
            Сохранить
          </Button>
        </form>
        {isSet && (
          <IconAction label={`Удалить ${label}`} icon={Trash2} disabled={saveSecrets.isPending} onClick={() => submit(null)} />
        )}
      </div>
    </div>
  )
}
```

**File:** `app/src/features/settings/EnvImport.tsx`

```tsx
import { FileUp } from "lucide-react"
import { toast } from "sonner"
import { useEnvCandidate, useImportEnv } from "@/api/settings"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { pickFile } from "@/lib/platform"

/** Ключи из файла .env: бэкенд сам находит файл music-tidy, или его можно выбрать. */
export function EnvImport({ onImported }: { onImported?: () => void }) {
  const candidate = useEnvCandidate().data?.path ?? null
  const importEnv = useImportEnv()

  const run = (path: string | null) => {
    importEnv.mutateAsync(path).then(
      (result) => {
        onImported?.()
        toast.success(
          result.imported.length ? `Импортировано ключей: ${result.imported.length}` : "В файле нет ключей Last.fm и AcoustID",
        )
      },
      (error: unknown) => toast.error(error instanceof Error ? error.message : "Не удалось импортировать ключи"),
    )
  }

  const choose = async () => {
    const picked = await pickFile("Файл .env", [
      { name: "Файл .env", extensions: ["env"] },
      { name: "Все файлы", extensions: ["*"] },
    ])
    if (picked) run(picked)
  }

  return (
    <SettingRow
      title="Импорт из .env"
      description={
        candidate ? (
          <>
            Найден файл <span className="break-all font-mono text-caption">{candidate}</span>
          </>
        ) : (
          "Файл .env с LASTFM_API_KEY и ACOUSTID_API_KEY, например от music-tidy"
        )
      }
    >
      {candidate && (
        <Button variant="outline" disabled={importEnv.isPending} onClick={() => run(candidate)}>
          <FileUp />
          Импортировать
        </Button>
      )}
      <Button variant="ghost" disabled={importEnv.isPending} onClick={() => void choose()}>
        Выбрать файл...
      </Button>
    </SettingRow>
  )
}
```

**File:** `app/src/features/settings/KeysSection.tsx`

```tsx
import { BadgeCheck, LoaderCircle } from "lucide-react"
import { toast } from "sonner"
import { SECRET_NAMES, useSecretsStatus, useVerifySecrets } from "@/api/settings"
import { Button } from "@/components/ui/button"
import { EnvImport } from "./EnvImport"
import { KeyField } from "./KeyField"
import { VERIFY_FIELDS } from "./labels"
import { SettingsGroup } from "./SettingsGroup"

/** Ключи API: статус, новые значения, проверка, импорт из .env. */
export function KeysSection() {
  const status = useSecretsStatus().data
  const verify = useVerifySecrets()
  const states = verify.data
  const check = () => {
    verify.mutateAsync().catch((error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Не удалось проверить ключи"),
    )
  }

  return (
    <>
      <SettingsGroup
        title="Ключи API"
        description="Бесплатные и необязательные. Хранятся в диспетчере учётных данных Windows, после сохранения значение не показывается."
        actions={
          <Button variant="outline" size="sm" disabled={verify.isPending} onClick={check}>
            {verify.isPending ? <LoaderCircle className="animate-spin" /> : <BadgeCheck />}
            Проверить ключи
          </Button>
        }
      >
        {SECRET_NAMES.map((name) => (
          <KeyField
            key={name}
            name={name}
            isSet={status?.[name] ?? false}
            state={states?.[VERIFY_FIELDS[name]]}
            onSaved={() => verify.reset()}
          />
        ))}
      </SettingsGroup>
      <SettingsGroup title="Перенос ключей">
        <EnvImport onImported={() => verify.reset()} />
      </SettingsGroup>
    </>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/`
Expected: PASS.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Commit**

```bash
git add app/src
git commit -m "Add the API keys settings with verification and import from .env" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: «Инструменты»: yt-dlp и программы

**Files:**
- Create: `app/src/features/settings/ToolRow.tsx`, `app/src/features/settings/YtdlpCard.tsx`, `app/src/features/settings/ToolsSection.tsx`
- Test: `app/src/features/settings/ToolsSection.test.tsx`

**Interfaces:**
- Consumes: `useTools`, `useInstallTool`, `useCheckYtdlp`, `useUpdateYtdlp`, `Tools`, `ToolStatus`, `ToolName` (Task 2); `useToolsActivity`, `installing`, `installProgress` (Task 2); `TOOL_LABELS`, `TOOL_PURPOSES`, `toolSource`, `toolPathPatch`, `TOGGLE` (Task 2, 3); `SettingsGroup`, `SectionSkeleton`, `useSaveSettings` (Task 3); `restartBackend` (`@/api/backend`); `ErrorNotice`, `ProgressBar`, `StatusBadge`, `SettingRow`; `pickFile`, `isTauri`; `formatRelative`, `capitalize`; фикстуры `makeTools`, `makeToolStatus`, `makeRuntime`, `makeSettings`.
- Produces: `ToolRow({ status, busy })` (группа с подписью имени программы), `YtdlpCard({ tools })`, `ToolsSection()`.

- [ ] **Step 1: Write the failing test**

**File:** `app/src/features/settings/ToolsSection.test.tsx`

```tsx
import { act, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Tools } from "@/api/settings"
import type { Settings } from "@/api/types"
import { useToolsActivity } from "@/stores/toolsActivity"
import { mockApi } from "@/test/api"
import { makeRuntime, makeSettings, makeToolStatus, makeTools } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { ToolsSection } from "./ToolsSection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

function setup(tools: Tools = makeTools(), routes: Parameters<typeof mockApi>[0] = {}) {
  let current = makeSettings()
  const api = mockApi({
    "GET /api/tools": () => tools,
    "PUT /api/settings": ({ body }) => {
      const patch = body as { tools?: Partial<Settings["tools"]> }
      current = { ...current, tools: { ...current.tools, ...patch.tools } }
      return current
    },
    ...routes,
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, current)
  client.setQueryData(keys.tools, tools)
  renderWithProviders(<ToolsSection />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

beforeEach(() => {
  useToolsActivity.setState({ installs: {}, ytdlp: null })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("ToolsSection", () => {
  it("программы: найдена или нет, откуда и версия; установка с ходом и ошибкой", async () => {
    const api = setup(makeTools(), { "POST /api/tools/fpcalc/install": () => ({ started: true }) })
    const ffmpeg = screen.getByRole("group", { name: "ffmpeg" })
    expect(within(ffmpeg).getByText("Найден")).toBeInTheDocument()
    expect(within(ffmpeg).getByText("версия 7.1 · найден в PATH · C:\\Tools\\ffmpeg.exe")).toBeInTheDocument()
    const fpcalc = screen.getByRole("group", { name: "fpcalc" })
    expect(within(fpcalc).getByText("Не найден")).toBeInTheDocument()
    await userEvent.click(within(fpcalc).getByRole("button", { name: "Установить" }))
    await vi.waitFor(() => expect(api.calls.some((call) => call.path === "/api/tools/fpcalc/install")).toBe(true))
    act(() =>
      useToolsActivity
        .getState()
        .onInstall({ name: "fpcalc", state: "downloading", done: 50, total: 100, status: null, message: null }),
    )
    expect(within(fpcalc).getByRole("progressbar", { name: "Установка fpcalc" })).toHaveAttribute("aria-valuenow", "50")
    expect(within(fpcalc).getByRole("button", { name: "Установить" })).toBeDisabled()
    act(() =>
      useToolsActivity
        .getState()
        .onInstall({ name: "fpcalc", state: "error", done: null, total: null, status: null, message: "нет сети" }),
    )
    expect(within(fpcalc).getByRole("button", { name: "Установить" })).toBeEnabled()
  })

  it("свой путь к программе и сброс", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("C:\\bin\\fpcalc.exe")
    const tools = makeTools({
      tools: [
        makeToolStatus({ source: "settings" }),
        makeToolStatus({ name: "fpcalc", found: false, path: null, version: null, source: null }),
      ],
    })
    const api = setup(tools)
    await userEvent.click(within(screen.getByRole("group", { name: "fpcalc" })).getByRole("button", { name: "Указать путь..." }))
    await vi.waitFor(() => expect(puts(api)).toHaveLength(1))
    await userEvent.click(within(screen.getByRole("group", { name: "ffmpeg" })).getByRole("button", { name: "Сбросить путь" }))
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([{ tools: { fpcalc_path: "C:\\bin\\fpcalc.exe" } }, { tools: { ffmpeg_path: null } }]),
    )
    await vi.waitFor(() => expect(api.calls.some((call) => call.method === "GET" && call.path === "/api/tools")).toBe(true))
  })

  it("yt-dlp: проверка, обновление, ход и канал", async () => {
    const api = setup(makeTools(), {
      "POST /api/tools/ytdlp/check": () => ({ current: "2026.09.20", latest: "2026.10.05", available: true, channel: "stable" }),
      "POST /api/tools/ytdlp/update": () => ({ started: true }),
    })
    expect(screen.getByText("Обновления ещё не проверялись")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Проверить обновления" }))
    expect(await screen.findByText("Доступна версия 2026.10.05")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Обновить до 2026.10.05" }))
    await vi.waitFor(() => expect(api.calls.some((call) => call.path === "/api/tools/ytdlp/update")).toBe(true))
    act(() => useToolsActivity.getState().onYtdlp({ state: "started", message: null, versions: null, restart_required: null }))
    expect(screen.getByText("Скачиваю новую версию...")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: "Nightly" }))
    await vi.waitFor(() => expect(puts(api)).toEqual([{ tools: { ytdlp_channel: "nightly" } }]))
  })

  it("новая версия ждёт перезапуска сервиса, в том числе после перезагрузки интерфейса", () => {
    setup(makeTools({ ytdlp: makeRuntime({ pending_restart: true, installed: "2026.10.05" }) }))
    expect(screen.getByText("Новая версия установлена. Она заработает после перезапуска сервиса")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Проверить обновления" })).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/ToolsSection.test.tsx`
Expected: FAIL: модуля `./ToolsSection` нет.

- [ ] **Step 3: Implement**

**File:** `app/src/features/settings/ToolRow.tsx`

```tsx
import { useQueryClient } from "@tanstack/react-query"
import { CircleCheck, Download, LoaderCircle, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { keys } from "@/api/queries"
import { type ToolName, type ToolStatus, useInstallTool } from "@/api/settings"
import { ProgressBar } from "@/components/common/ProgressBar"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { capitalize } from "@/lib/format"
import { pickFile } from "@/lib/platform"
import { installProgress, installing, useToolsActivity } from "@/stores/toolsActivity"
import { TOOL_LABELS, TOOL_PURPOSES, toolPathPatch, toolSource } from "./labels"
import { useSaveSettings } from "./useSaveSettings"

interface ToolRowProps {
  status: ToolStatus
  /** Бэкенд уже ставит эту программу (список installing из GET /tools). */
  busy: boolean
}

/** Программа: найдена ли, откуда и какая версия; установка с ходом, свой путь. */
export function ToolRow({ status, busy: busyOnServer }: ToolRowProps) {
  const name = status.name as ToolName
  const event = useToolsActivity((state) => state.installs[name])
  const install = useInstallTool()
  const { save } = useSaveSettings()
  const client = useQueryClient()
  const label = TOOL_LABELS[name]
  const finished = event?.state === "done" || event?.state === "error"
  const busy = installing(event) || install.isPending || (busyOnServer && !finished)
  const progress = installProgress(event)
  const canInstall = status.installable && (!status.found || status.source === "tools")
  const meta = [
    name === "js_runtime" ? status.detail : null,
    status.version ? `версия ${status.version}` : null,
    toolSource(status.source),
    status.path,
  ]
    .filter(Boolean)
    .join(" · ")

  const runInstall = () => {
    install.mutateAsync(name).then(
      (result) => {
        if (!result.started) toast.info(`${label} уже ставится`)
      },
      (error: unknown) => toast.error(error instanceof Error ? error.message : `Не удалось начать установку ${label}`),
    )
  }

  const setPath = async (path: string | null) => {
    if (await save(toolPathPatch(name, path))) void client.invalidateQueries({ queryKey: keys.tools })
  }

  const choose = async () => {
    const picked = await pickFile(`Где лежит ${label}`, [{ name: "Программа", extensions: ["exe"] }])
    if (picked) await setPath(picked)
  }

  return (
    <div role="group" aria-label={label} className="grid grid-cols-1 gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-body font-medium">{label}</p>
          <p className="mt-0.5 text-small text-muted-foreground">{TOOL_PURPOSES[name]}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {status.found ? (
            <StatusBadge tone="success" icon={CircleCheck}>
              Найден
            </StatusBadge>
          ) : (
            <StatusBadge tone="warning" icon={TriangleAlert}>
              Не найден
            </StatusBadge>
          )}
          {canInstall && (
            <Button size="sm" variant={status.found ? "outline" : "default"} disabled={busy} onClick={runInstall}>
              {busy ? <LoaderCircle className="animate-spin" /> : <Download />}
              {status.found ? "Переустановить" : "Установить"}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => void choose()}>
            Указать путь...
          </Button>
          {status.source === "settings" && (
            <Button size="sm" variant="ghost" onClick={() => void setPath(null)}>
              Сбросить путь
            </Button>
          )}
        </div>
      </div>
      {status.found && meta && (
        <p className="truncate font-mono text-caption text-muted-foreground" title={status.path ?? undefined}>
          {meta}
        </p>
      )}
      {status.detail && name !== "js_runtime" && (
        <p className="flex items-center gap-1.5 text-caption text-warning">
          <TriangleAlert className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {capitalize(status.detail)}
        </p>
      )}
      {busy &&
        (progress === null ? (
          <p className="flex items-center gap-1.5 text-caption text-muted-foreground">
            <LoaderCircle className="size-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            Скачиваю {label}...
          </p>
        ) : (
          <ProgressBar value={progress} label={`Установка ${label}`} />
        ))}
    </div>
  )
}
```

**File:** `app/src/features/settings/YtdlpCard.tsx`

```tsx
import { ArrowDownToLine, LoaderCircle, RefreshCw, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import { restartBackend } from "@/api/backend"
import { useSettings } from "@/api/queries"
import { type Tools, type UpdateCheck, useCheckYtdlp, useUpdateYtdlp } from "@/api/settings"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatRelative } from "@/lib/format"
import { isTauri } from "@/lib/platform"
import { type YtdlpUpdate, useToolsActivity } from "@/stores/toolsActivity"
import { TOGGLE } from "./labels"
import { SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

/** Строка состояния обновлений: идёт, не удалось, ждёт перезапуска, итог проверки или время прошлой. */
function updateStatus(info: Tools["ytdlp"], activity: YtdlpUpdate | null, updating: boolean, result: UpdateCheck | null): string {
  if (updating) return "Скачиваю новую версию..."
  if (activity?.state === "error") return `Не удалось обновить: ${activity.message ?? "причина неизвестна"}`
  if (info.pending_restart) return "Новая версия установлена. Она заработает после перезапуска сервиса"
  if (result?.available) return `Доступна версия ${result.latest}`
  if (result) return "Установлена последняя версия"
  return info.last_check ? `Последняя проверка ${formatRelative(info.last_check)}` : "Обновления ещё не проверялись"
}

/** yt-dlp: версия, канал, проверка и обновление; новая версия работает после перезапуска сервиса. */
export function YtdlpCard({ tools }: { tools: Tools }) {
  const settings = useSettings().data
  const activity = useToolsActivity((state) => state.ytdlp)
  const check = useCheckYtdlp()
  const update = useUpdateYtdlp()
  const { save } = useSaveSettings()
  const info = tools.ytdlp
  const channel = settings?.tools.ytdlp_channel ?? info.channel
  const updating = activity?.state === "started" || update.isPending
  // Итог проверки верен, пока стоит та же версия, что была при проверке.
  const result = check.data && check.data.current === info.version ? check.data : null

  const runCheck = () => {
    check.mutateAsync().catch((error: unknown) => toast.error(message(error, "Не удалось проверить обновления")))
  }
  const runUpdate = () => {
    update.mutateAsync().catch((error: unknown) => toast.error(message(error, "Не удалось начать обновление")))
  }

  return (
    <SettingsGroup
      title="yt-dlp"
      description="Скачивает музыку с YouTube и сотен других сайтов. Обновляется отдельно от приложения: сайты меняются часто."
    >
      <SettingRow title="Версия" description={info.ejs_version ? `yt-dlp-ejs ${info.ejs_version}` : "yt-dlp-ejs не найден"}>
        <span className="font-mono text-small">{info.version ?? "не найден"}</span>
      </SettingRow>
      <SettingRow title="Канал обновлений" description="Nightly получает исправления раньше, stable надёжнее">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Канал обновлений"
          value={channel}
          onValueChange={(value) => {
            if (value) void save({ tools: { ytdlp_channel: value as "stable" | "nightly" } })
          }}
        >
          <ToggleGroupItem value="stable" className={TOGGLE}>
            Stable
          </ToggleGroupItem>
          <ToggleGroupItem value="nightly" className={TOGGLE}>
            Nightly
          </ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
      <SettingRow title="Обновления" description={updateStatus(info, activity, updating, result)}>
        {info.pending_restart ? (
          isTauri() && (
            <Button onClick={() => void restartBackend()}>
              <RotateCcw />
              Перезапустить сервис
            </Button>
          )
        ) : result?.available ? (
          <Button disabled={updating} onClick={runUpdate}>
            {updating ? <LoaderCircle className="animate-spin" /> : <ArrowDownToLine />}
            Обновить до {result.latest}
          </Button>
        ) : (
          <Button variant="outline" disabled={check.isPending || updating} onClick={runCheck}>
            {check.isPending ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
            Проверить обновления
          </Button>
        )}
      </SettingRow>
    </SettingsGroup>
  )
}
```

**File:** `app/src/features/settings/ToolsSection.tsx`

```tsx
import { useTools } from "@/api/settings"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { ToolRow } from "./ToolRow"
import { YtdlpCard } from "./YtdlpCard"

/** Инструменты: yt-dlp и внешние программы. */
export function ToolsSection() {
  const tools = useTools()
  if (tools.isPending) return <SectionSkeleton />
  if (tools.isError) return <ErrorNotice error={tools.error} onRetry={() => void tools.refetch()} />

  return (
    <>
      <YtdlpCard tools={tools.data} />
      <SettingsGroup title="Программы" description="Нужны для загрузки и опознания. Приложение может поставить их само в свою папку.">
        {tools.data.tools.map((status) => (
          <ToolRow key={status.name} status={status} busy={tools.data.installing.includes(status.name)} />
        ))}
      </SettingsGroup>
    </>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/`
Expected: PASS.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Commit**

```bash
git add app/src
git commit -m "Add the tools settings: yt-dlp updates and program installs with progress" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Экран «Настройки» с разделами; команды настроек в палитре

**Files:**
- Modify: `app/src/features/settings/SettingsPage.tsx` (целиком), `app/src/components/shell/CommandPalette.tsx` (группа «Настройки»)
- Test: `app/src/features/settings/SettingsPage.test.tsx` (новый), `app/src/components/shell/CommandPalette.test.tsx`

**Interfaces:**
- Consumes: все разделы из Task 3-8; `useNavigation` (`tabs.settings`, `setTab`, `navigate`); `Page`, `PageHeader`; фикстуры `makeSettings`, `makeTools`, `makeHealth`, `PRESETS`.
- Produces: `SettingsPage()`: меню разделов слева (`nav` «Разделы настроек», кнопки с `aria-current="page"`), заголовок раздела `h2`, раздел справа; вкладка помнится в `tabs.settings`. Палитра: «Шаблоны путей», «Ключи API», «Инструменты и yt-dlp».

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/features/settings/SettingsPage.test.tsx`

```tsx
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { PRESETS, makeHealth, makeSettings, makeTools } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { SettingsPage } from "./SettingsPage"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const initialNavigation = useNavigation.getState()

function setup() {
  mockApi({
    "POST /api/library/preview": () => ({ examples: [], problems: [] }),
    "GET /api/secrets/env-candidate": () => ({ path: null }),
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  client.setQueryData(keys.secrets, { lastfm_api_key: false, acoustid_api_key: false })
  client.setQueryData(keys.tools, makeTools())
  client.setQueryData(keys.health, makeHealth())
  client.setQueryData(keys.presets, PRESETS)
  renderWithProviders(<SettingsPage />, client)
}

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("SettingsPage", () => {
  it("разделы слева, по умолчанию библиотека, выбор запоминается", async () => {
    setup()
    const nav = screen.getByRole("navigation", { name: "Разделы настроек" })
    expect(within(nav).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Библиотека",
      "Загрузка",
      "Организация",
      "Ключи",
      "Инструменты",
      "Оформление",
      "О программе",
    ])
    expect(within(nav).getByRole("button", { name: "Библиотека" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("heading", { level: 2, name: "Библиотека" })).toBeInTheDocument()
    await userEvent.click(within(nav).getByRole("button", { name: "Ключи" }))
    expect(screen.getByRole("heading", { level: 2, name: "Ключи" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Ключи API" })).toBeInTheDocument()
    expect(useNavigation.getState().tabs.settings).toBe("keys")
  })

  it("переход из ошибки открывает нужный раздел", () => {
    useNavigation.setState({ section: "settings", tabs: { settings: "tools" } })
    setup()
    expect(screen.getByRole("heading", { level: 2, name: "Инструменты" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "yt-dlp" })).toBeInTheDocument()
  })
})
```

**Edit:** `app/src/components/shell/CommandPalette.test.tsx`: перед последней закрывающей строкой `})` файла добавить:

```tsx
  it("«Ключи API» открывает раздел ключей в настройках", async () => {
    useNavigation.setState({ paletteOpen: true })
    renderWithProviders(<CommandPalette />)
    await userEvent.click(screen.getByRole("option", { name: "Ключи API" }))
    expect(useNavigation.getState()).toMatchObject({ section: "settings", paletteOpen: false, tabs: { settings: "keys" } })
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/settings/SettingsPage.test.tsx src/components/shell/CommandPalette.test.tsx`
Expected: FAIL: в настройках заглушка без меню разделов, в палитре нет «Ключи API».

- [ ] **Step 3: Implement**

**File:** `app/src/features/settings/SettingsPage.tsx`

```tsx
import { ArrowDownToLine, FolderTree, Info, KeyRound, Library, type LucideIcon, Palette, Wrench } from "lucide-react"
import type { ComponentType } from "react"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"
import { cn } from "@/lib/utils"
import { useNavigation } from "@/stores/navigation"
import { AboutSection } from "./AboutSection"
import { AppearanceSection } from "./AppearanceSection"
import { DownloadSection } from "./DownloadSection"
import { KeysSection } from "./KeysSection"
import { LibrarySection } from "./LibrarySection"
import { OrganizeSection } from "./OrganizeSection"
import { ToolsSection } from "./ToolsSection"

interface SectionEntry {
  /** Вкладка в tabs.settings: её же открывают действия из ошибок и разбор папки. */
  id: string
  label: string
  icon: LucideIcon
  component: ComponentType
}

const SECTIONS: readonly SectionEntry[] = [
  { id: "library", label: "Библиотека", icon: Library, component: LibrarySection },
  { id: "download", label: "Загрузка", icon: ArrowDownToLine, component: DownloadSection },
  { id: "organize", label: "Организация", icon: FolderTree, component: OrganizeSection },
  { id: "keys", label: "Ключи", icon: KeyRound, component: KeysSection },
  { id: "tools", label: "Инструменты", icon: Wrench, component: ToolsSection },
  { id: "appearance", label: "Оформление", icon: Palette, component: AppearanceSection },
  { id: "about", label: "О программе", icon: Info, component: AboutSection },
]

/** Настройки как в Параметрах Windows 11: разделы слева, строки с контролами справа. */
export function SettingsPage() {
  const tab = useNavigation((state) => state.tabs.settings)
  const setTab = useNavigation((state) => state.setTab)
  const current = SECTIONS.find((section) => section.id === tab) ?? SECTIONS[0]
  const Section = current.component

  return (
    <Page width="wide">
      <PageHeader title="Настройки" description="Библиотека, загрузка, организация, ключи, инструменты и оформление." />
      <div className="grid grid-cols-[200px_minmax(0,1fr)] items-start gap-8">
        <nav aria-label="Разделы настроек" className="sticky top-0 grid grid-cols-1 gap-0.5">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={id === current.id ? "page" : undefined}
              onClick={() => setTab("settings", id)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-left text-body transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                id === current.id
                  ? "bg-accent font-medium text-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <Icon className="size-4.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
        <div key={current.id} className="grid min-w-0 animate-page-in grid-cols-1 gap-6">
          <h2 className="text-title font-semibold">{current.label}</h2>
          <Section />
        </div>
      </div>
    </Page>
  )
}
```

**Edit:** `app/src/components/shell/CommandPalette.tsx`:

1. Строку импорта иконок заменить на:

```tsx
import { Braces, CircleHelp, FolderSearch, History, Inbox, KeyRound, Monitor, Moon, PanelLeft, Sun, Wrench } from "lucide-react"
```

2. Перед строкой `<CommandGroup heading="Оформление">` добавить:

```tsx
          <CommandGroup heading="Настройки">
            <CommandItem value="Шаблоны путей" onSelect={run(() => navigate("settings", "library"))}>
              <Braces strokeWidth={1.75} />
              Шаблоны путей
            </CommandItem>
            <CommandItem value="Ключи API" onSelect={run(() => navigate("settings", "keys"))}>
              <KeyRound strokeWidth={1.75} />
              Ключи API
            </CommandItem>
            <CommandItem value="Инструменты и yt-dlp" onSelect={run(() => navigate("settings", "tools"))}>
              <Wrench strokeWidth={1.75} />
              Инструменты и yt-dlp
            </CommandItem>
          </CommandGroup>
```

- [ ] **Step 4: Run tests to verify they pass**

Run (из `app\`): `pnpm vitest run --maxWorkers 2`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Commit**

```bash
git add app/src
git commit -m "Assemble the settings screen with section navigation and palette commands" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Мастер первого запуска, ворота в приложении, проверка вживую

**Files:**
- Create: `app/src/features/onboarding/Onboarding.tsx`, `app/src/features/onboarding/LibraryStep.tsx`, `app/src/features/onboarding/KeysStep.tsx`, `app/src/features/onboarding/ToolsStep.tsx`, `app/src/app/Screens.tsx`
- Modify: `app/src/app/App.tsx` (`Screens` вместо `AppShell`), `app/src/components/shell/TitleBar.tsx` (целиком: упрощённый вид для мастера)
- Test: `app/src/features/onboarding/Onboarding.test.tsx`

**Interfaces:**
- Consumes: `useSettings`, `SettingsPatch`; `useSuggestions`, `useSecretsStatus`, `useTools`, `SECRET_NAMES` (Task 2); `useSaveSettings` (Task 3); `KeyField`, `EnvImport` (Task 7); `ToolRow` (Task 8); `AppShell`, `TitleBar`, `AppMark`; `pickFolder`; `joinPath`; `useDelayedFlag`; фикстуры `makeSettings`, `makeTools`.
- Produces: `Onboarding()` (три шага: «Библиотека», «Ключи», «Инструменты»; «Назад», «Далее», «Начать работу», «Пропустить настройку»; итог `PUT /settings {onboarded: true}`), `LibraryStep()`, `KeysStep()`, `ToolsStep()`, `Screens()` (мастер, пока `settings.onboarded` ложно), `TitleBar({ minimal? })`.

- [ ] **Step 1: Write the failing test**

**File:** `app/src/features/onboarding/Onboarding.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Settings } from "@/api/types"
import { Screens } from "@/app/Screens"
import { mockApi } from "@/test/api"
import { makeSettings, makeTools } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const FIRST_RUN = makeSettings({
  onboarded: false,
  library: { ...makeSettings().library, root: null },
  organize: { ...makeSettings().organize, contact_email: "" },
})

interface Patch {
  onboarded?: boolean
  library?: Partial<Settings["library"]>
  organize?: Partial<Settings["organize"]>
}

function setup(settings: Settings = FIRST_RUN) {
  let current = settings
  const api = mockApi({
    "PUT /api/settings": ({ body }) => {
      const patch = body as Patch
      current = {
        ...current,
        onboarded: patch.onboarded ?? current.onboarded,
        library: { ...current.library, ...patch.library },
        organize: { ...current.organize, ...patch.organize },
      }
      return current
    },
    "GET /api/onboarding/suggestions": () => ({
      library_root: "C:\\Users\\me\\Music",
      env_file: null,
      contact_email: "me@example.com",
    }),
    "GET /api/secrets/status": () => ({ lastfm_api_key: false, acoustid_api_key: false }),
    "GET /api/secrets/env-candidate": () => ({ path: null }),
    "GET /api/tools": () => makeTools(),
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, settings)
  renderWithProviders(<Screens />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

describe("Onboarding", () => {
  it("библиотека, ключи, инструменты, затем приложение", async () => {
    const api = setup()
    expect(screen.getByRole("heading", { name: "Добро пожаловать в My Music" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Поиск и команды/ })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole("button", { name: "Использовать её" }))
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([
        { library: { root: "C:\\Users\\me\\Music" }, organize: { contact_email: "me@example.com" } },
      ]),
    )
    expect(await screen.findByText("Папка библиотеки выбрана")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Далее" }))
    expect(screen.getByRole("region", { name: "Ключи" })).toBeInTheDocument()
    expect(await screen.findByLabelText("Last.fm API key")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Далее" }))
    expect(await screen.findByRole("group", { name: "fpcalc" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Начать работу" }))
    await vi.waitFor(() => expect(puts(api).at(-1)).toEqual({ onboarded: true }))
    expect(await screen.findByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
  })

  it("всё пропущено: мастер закрывается, библиотека не выбрана", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("button", { name: "Пропустить настройку" }))
    await vi.waitFor(() => expect(puts(api)).toEqual([{ onboarded: true }]))
    expect(await screen.findByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
  })

  it("пройденный мастер больше не показывается", () => {
    setup(makeSettings())
    expect(screen.queryByText("Добро пожаловать в My Music")).not.toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (из `app\`): `pnpm vitest run --maxWorkers 2 src/features/onboarding/Onboarding.test.tsx`
Expected: FAIL: модуля `@/app/Screens` нет.

- [ ] **Step 3: Implement**

**File:** `app/src/components/shell/TitleBar.tsx`

```tsx
import { Search } from "lucide-react"
import { AppMark } from "@/components/common/AppMark"
import { Kbd } from "@/components/common/Kbd"
import { useNavigation } from "@/stores/navigation"
import { ActivityIndicator } from "./ActivityIndicator"
import { WindowControls } from "./WindowControls"

/**
 * Строка заголовка 40 px: знак, палитра команд, загрузки, кнопки окна.
 * В мастере первого запуска (minimal) только знак и кнопки окна.
 * Пустые места с data-tauri-drag-region тянут окно, двойной клик разворачивает.
 */
export function TitleBar({ minimal = false }: { minimal?: boolean }) {
  const setPaletteOpen = useNavigation((state) => state.setPaletteOpen)
  return (
    <header data-tauri-drag-region className="flex h-(--titlebar-height) shrink-0 select-none items-center">
      <div data-tauri-drag-region className="flex shrink-0 items-center gap-2.5 pl-4 pr-6">
        <AppMark className="pointer-events-none size-[18px]" />
        <span className="pointer-events-none text-small font-semibold tracking-tight text-foreground/90">My Music</span>
      </div>
      <div data-tauri-drag-region className="flex min-w-0 flex-1 justify-center px-4">
        {!minimal && (
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-7 w-full max-w-[420px] items-center gap-2 rounded-md border border-border bg-foreground/4 px-2.5 text-small text-muted-foreground transition-colors duration-120 hover:bg-foreground/7 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Search className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-left">Поиск и команды</span>
            <Kbd>Ctrl K</Kbd>
          </button>
        )}
      </div>
      <div className="flex h-full items-center gap-1">
        {!minimal && <ActivityIndicator />}
        <WindowControls />
      </div>
    </header>
  )
}
```

**File:** `app/src/app/Screens.tsx`

```tsx
import { useSettings } from "@/api/queries"
import { AppShell } from "@/components/shell/AppShell"
import { Onboarding } from "@/features/onboarding/Onboarding"

/** Пока первый запуск не пройден, вместо оболочки мастер; до ответа сервиса оболочка с баннером связи. */
export function Screens() {
  const settings = useSettings().data
  return settings && !settings.onboarded ? <Onboarding /> : <AppShell />
}
```

**Edit:** `app/src/app/App.tsx`:

1. Строку `import { AppShell } from "@/components/shell/AppShell"` удалить.
2. После строки `import { ThemeSync } from "./ThemeSync"` добавить:

```tsx
import { Screens } from "./Screens"
```

3. Строку `          <AppShell />` заменить на:

```tsx
          <Screens />
```

**File:** `app/src/features/onboarding/Onboarding.tsx`

```tsx
import { useState } from "react"
import { AppMark } from "@/components/common/AppMark"
import { TitleBar } from "@/components/shell/TitleBar"
import { Button } from "@/components/ui/button"
import { useSaveSettings } from "@/features/settings/useSaveSettings"
import { cn } from "@/lib/utils"
import { KeysStep } from "./KeysStep"
import { LibraryStep } from "./LibraryStep"
import { ToolsStep } from "./ToolsStep"

const STEPS = [
  { title: "Библиотека", hint: "Где будет жить музыка", component: LibraryStep },
  { title: "Ключи", hint: "Жанры и опознание по звуку", component: KeysStep },
  { title: "Инструменты", hint: "Программы для загрузки", component: ToolsStep },
] as const

/** Мастер первого запуска: библиотека, ключи, инструменты. Любой шаг можно пропустить, всё есть в настройках. */
export function Onboarding() {
  const [step, setStep] = useState(0)
  const { save, pending } = useSaveSettings()
  const last = step === STEPS.length - 1
  const current = STEPS[step]
  const Step = current.component

  const finish = () => {
    void save({ onboarded: true })
  }
  const next = () => {
    if (last) finish()
    else setStep(step + 1)
  }

  return (
    <div className="flex h-full flex-col">
      <TitleBar minimal />
      <main className="min-h-0 flex-1 overflow-y-auto rounded-tl-xl border-t border-l border-border bg-layer">
        <div className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-6 px-8 pt-10 pb-12">
          <header className="grid grid-cols-1 gap-2">
            <AppMark className="size-10" />
            <h1 className="text-display font-semibold tracking-tight">Добро пожаловать в My Music</h1>
            <p className="text-body text-muted-foreground">
              Три коротких шага. Любой можно пропустить и вернуться к нему в настройках.
            </p>
          </header>
          <ol aria-label="Шаги настройки" className="grid grid-cols-3 gap-2">
            {STEPS.map((item, index) => (
              <li
                key={item.title}
                aria-current={index === step ? "step" : undefined}
                className={cn(
                  "grid grid-cols-1 gap-0.5 rounded-xl border px-3 py-2",
                  index === step ? "border-primary/50 bg-primary/5" : "border-border",
                )}
              >
                <span className="text-caption text-muted-foreground">Шаг {index + 1}</span>
                <span className="font-medium">{item.title}</span>
                <span className="text-caption text-muted-foreground">{item.hint}</span>
              </li>
            ))}
          </ol>
          <section aria-label={current.title} className="grid grid-cols-1 gap-4">
            <Step />
          </section>
          <footer className="flex flex-wrap items-center gap-2">
            {step > 0 && (
              <Button variant="ghost" onClick={() => setStep(step - 1)}>
                Назад
              </Button>
            )}
            <Button variant="ghost" className="ml-auto" disabled={pending} onClick={finish}>
              Пропустить настройку
            </Button>
            <Button disabled={pending} onClick={next}>
              {last ? "Начать работу" : "Далее"}
            </Button>
          </footer>
        </div>
      </main>
    </div>
  )
}
```

**File:** `app/src/features/onboarding/LibraryStep.tsx`

```tsx
import { CircleCheck, FolderOpen } from "lucide-react"
import { type SettingsPatch, useSettings } from "@/api/queries"
import { useSuggestions } from "@/api/settings"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { joinPath } from "@/features/organize/runLabels"
import { useSaveSettings } from "@/features/settings/useSaveSettings"
import { pickFolder } from "@/lib/platform"

/** Шаг «Библиотека»: предложенная папка или своя; почта для MusicBrainz из music-tidy подхватывается заодно. */
export function LibraryStep() {
  const settings = useSettings().data
  const suggestions = useSuggestions().data
  const { save, pending } = useSaveSettings()
  const root = settings?.library.root ?? null

  const patchFor = (path: string): SettingsPatch => {
    const email = suggestions?.contact_email
    return email && !settings?.organize.contact_email
      ? { library: { root: path }, organize: { contact_email: email } }
      : { library: { root: path } }
  }

  const choose = async () => {
    const picked = await pickFolder("Папка библиотеки", root ?? suggestions?.library_root ?? undefined)
    if (picked) void save(patchFor(picked))
  }

  return (
    <>
      <p className="text-body">
        В папке библиотеки музыка раскладывается по исполнителям и альбомам. Новые загрузки сначала попадают во
        «Входящие» внутри неё.
      </p>
      <div className="rounded-xl border border-border bg-card p-4">
        {root ? (
          <div className="flex flex-wrap items-center gap-3">
            <CircleCheck className="size-5 shrink-0 text-success" strokeWidth={1.75} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">Папка библиотеки выбрана</p>
              <p className="break-all font-mono text-caption text-muted-foreground">{root}</p>
              <p className="break-all text-caption text-muted-foreground">
                Входящие: {joinPath(root, settings?.library.inbox_name ?? "_inbox")}
              </p>
            </div>
            <Button variant="outline" disabled={pending} onClick={() => void choose()}>
              <FolderOpen />
              Изменить...
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">Предлагаю папку</p>
              {suggestions ? (
                <p className="break-all font-mono text-caption text-muted-foreground">{suggestions.library_root}</p>
              ) : (
                <Skeleton className="mt-1 h-4 w-56" />
              )}
            </div>
            <Button
              disabled={!suggestions || pending}
              onClick={() => {
                if (suggestions) void save(patchFor(suggestions.library_root))
              }}
            >
              Использовать её
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => void choose()}>
              <FolderOpen />
              Другая папка...
            </Button>
          </div>
        )}
      </div>
    </>
  )
}
```

**File:** `app/src/features/onboarding/KeysStep.tsx`

```tsx
import { SECRET_NAMES, useSecretsStatus } from "@/api/settings"
import { EnvImport } from "@/features/settings/EnvImport"
import { KeyField } from "@/features/settings/KeyField"

/** Шаг «Ключи»: оба ключа необязательны, их можно взять из .env music-tidy. */
export function KeysStep() {
  const status = useSecretsStatus().data
  return (
    <>
      <p className="text-body">
        Ключи бесплатные и необязательные. Last.fm даёт жанры, AcoustID опознаёт трек по звуку, когда тегов нет.
      </p>
      <div className="grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-card px-4 py-3">
        {SECRET_NAMES.map((name) => (
          <KeyField key={name} name={name} isSet={status?.[name] ?? false} />
        ))}
        <EnvImport />
      </div>
    </>
  )
}
```

**File:** `app/src/features/onboarding/ToolsStep.tsx`

```tsx
import { useTools } from "@/api/settings"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { Skeleton } from "@/components/ui/skeleton"
import { ToolRow } from "@/features/settings/ToolRow"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"

/** Шаг «Инструменты»: какие программы найдены, недостающие ставятся одной кнопкой. */
export function ToolsStep() {
  const tools = useTools()
  const slow = useDelayedFlag(tools.isPending, 300)

  return (
    <>
      <p className="text-body">
        Для загрузки нужны ffmpeg и JS-рантайм, для опознания по звуку fpcalc. Приложение поставит их само в свою папку.
      </p>
      {tools.isPending ? (
        slow && <Skeleton className="h-40 rounded-xl" />
      ) : tools.isError ? (
        <ErrorNotice error={tools.error} onRetry={() => void tools.refetch()} />
      ) : (
        <div className="grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-card px-4 py-3">
          {tools.data.tools.map((status) => (
            <ToolRow key={status.name} status={status} busy={tools.data.installing.includes(status.name)} />
          ))}
        </div>
      )}
    </>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run (из `app\`): `pnpm vitest run --maxWorkers 2`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Проверка против живого бэкенда**

Перезапустить `backend-dev` (новый маршрут и проверки настроек), собрать интерфейс (`VITE_BACKEND_URL=http://127.0.0.1:9765 VITE_BACKEND_TOKEN=devtoken pnpm vite build --mode development --outDir ../.dev-data/ui --emptyOutDir`), `app-static`. Проверить по разделам, возвращая значения назад:
- «Библиотека»: папка и входящие из настроек; редактор шаблонов: живой пример, чип вставляет поле, незакрытая скобка даёт ошибку и блокирует сохранение, «Стандартные» и «Отменить изменения»; сохранение и возврат.
- «Загрузка»: пресет, параллельность, SponsorBlock, cookies (браузер, файл через подменённый `window.prompt`), «Проверить доступ», прокси и скорость с ошибкой и без.
- «Организация»: переключатели, пороги ползунками с клавиатуры, размеры обложек, подсказки про ключи и fpcalc, почта, «Забыть...» до подтверждения (отменить).
- «Ключи»: статус и проверка без ввода настоящих ключей; импорт из `.env` не запускать (это секреты пользователя).
- «Инструменты»: статусы и «Проверить обновления»; установку программ и обновление yt-dlp не запускать (скачивание файлов), их ход проверен тестами.
- «Оформление», «О программе», палитра: «Ключи API».
- Мастер: `PUT /api/settings {"onboarded": false}`, перезагрузка; шаг «Библиотека» через «Другая папка...» с папкой `.dev-data\Music` (не предложенную папку пользователя), «Далее» до конца, «Начать работу» открывает приложение.
- Тёмная и светлая темы, ширина 1024 px без горизонтальной прокрутки.
Найденные расхождения исправляются с тестом.

- [ ] **Step 6: Commit**

```bash
git add app/src
git commit -m "Add the first-run wizard: library, keys and tools steps" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Финальная проверка плана

- Бэкенд: `.venv\Scripts\python.exe -m pytest -q` (из `backend\`): зелёный.
- Фронтенд: `pnpm vitest run --maxWorkers 2`, `pnpm build`, `pnpm lint` (из `app\`): зелёные.
- Поиск длинного тире по изменённым файлам ничего не находит.
- Проверка против живого бэкенда (Task 10) пройдена.
