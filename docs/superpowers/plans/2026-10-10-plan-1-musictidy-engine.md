# План 1: music-tidy как библиотека (engine API)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Превратить music-tidy в устанавливаемую библиотеку с пошаговым API без консоли, сохранив CLI и все существующие тесты.

**Architecture:** Новый модуль `musictidy/engine.py` собирает стадии (scan, analyze, resolve, accept_as_is, tidy_names, predict, apply, undo) поверх существующих классов. Логика решений (пороги, запомненный выбор, готовность) выносится в `musictidy/decisions.py` и используется и CLI, и engine. Точечные правки под долгоживущий процесс: настраиваемые пути, срок предохранителя хоста, уборка папок в пределах прогона, принудительная замена обложки.

**Tech Stack:** Python 3.13, pytest, mutagen, requests, существующий код music-tidy.

**Spec:** `docs/superpowers/specs/2026-10-10-my-music-design.md`, раздел 2.

**Репозиторий:** все пути ниже относительно `E:\Claude_projects\music-files-app`. Тесты: `.\.venv\Scripts\python.exe -m pytest tests -q`.

## Global Constraints

- CLI `music_tidy.py` ведёт себя и печатает как раньше; 216 существующих тестов проходят без правок.
- Значения по умолчанию прежние: `work_dir = PROJECT_ROOT/.musictidy`, `bin_dir = PROJECT_ROOT/bin`, `dead_host_ttl = None`, `replace_existing = False`.
- Никаких длинных тире в коде, комментариях и сообщениях коммитов. Комментарии по-русски, как в остальном коде.
- Без эмодзи в коде и коммитах. Коммиты заканчиваются строкой `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Файл группы исчез между анализом и применением (пользователь удалил или переместил): `apply` не падает, путь попадает в `missing`, группа не применяется.
2. Уборка пустых папок получила путь вне библиотеки или защищённую папку `_inbox`: ничего вне корня и ничего защищённого не удаляется.
3. Вставили ссылку MusicBrainz не на релиз (на исполнителя, запись, релиз-группу): понятная ошибка `ValueError`, а не попытка скачать чужую сущность.
4. Отмена посреди разбора: следующая группа не опознаётся, бросается `Cancelled`; посреди применения журнал закрывается, результат возвращается с `cancelled=True`.
5. «Принять как есть» для файла без исполнителя или названия: `ValueError`, ничего не планируется.

---

## Файловая структура

- Create: `pyproject.toml`: метаданные пакета.
- Modify: `musictidy/__init__.py`: версия 1.1.0.
- Modify: `musictidy/config.py`: поля `work_dir`, `bin_dir`, `CoversConfig.replace_existing`.
- Modify: `musictidy/covers.py`: `needs_new_art` учитывает `replace_existing`.
- Modify: `musictidy/net.py`: `dead_host_ttl`, `_is_dead`.
- Modify: `musictidy/scan.py`: `read_tracks`.
- Modify: `musictidy/apply.py`: `cleanup_empty_dirs(only, protect)`.
- Modify: `musictidy/planner.py`: параметр `taken`, метод `claim_target`.
- Create: `musictidy/decisions.py`: `Problem`, `classify`, `remembered_choice`, `capability_problems`.
- Modify: `musictidy/pipeline.py`: использует decisions, `Services` берёт `bin_dir`.
- Create: `musictidy/engine.py`: `Clients`, `Engine`, датаклассы результатов, `parse_release_id`, `own_tags_target`, `journals`, `undo_run`.
- Create: `tests/test_library_config.py`, `tests/test_long_running.py`, `tests/test_decisions.py`, `tests/test_engine.py`.
- Modify: `README.md`: раздел про использование как библиотеки.

---

### Task 1: Пакет, настраиваемые пути, replace_existing

**Files:**
- Create: `pyproject.toml`
- Modify: `musictidy/__init__.py`, `musictidy/config.py`, `musictidy/covers.py:96-106`, `musictidy/pipeline.py:50-54`
- Test: `tests/test_library_config.py`

**Interfaces:**
- Produces: `Config(work_dir=Path, bin_dir=Path)`, `config.covers.replace_existing: bool`, `musictidy.__version__ == "1.1.0"`.

- [ ] **Step 1: Write the failing test**

```python
"""Пути и опции, нужные для работы music-tidy как библиотеки."""

from __future__ import annotations

from pathlib import Path

import musictidy
from musictidy.config import PROJECT_ROOT, Config
from musictidy.covers import CoverService
from musictidy.models import RunStats, Track
from musictidy.pipeline import Services


def test_default_paths_are_unchanged():
    config = Config()
    assert config.work_dir == PROJECT_ROOT / ".musictidy"
    assert config.bin_dir == PROJECT_ROOT / "bin"


def test_paths_can_be_overridden(tmp_path):
    config = Config(work_dir=tmp_path / "work", bin_dir=tmp_path / "tools")
    assert config.work_dir == tmp_path / "work"
    assert config.bin_dir == tmp_path / "tools"


def test_services_take_fpcalc_from_bin_dir(tmp_path):
    config = Config(work_dir=tmp_path / "work", bin_dir=tmp_path / "tools")
    services = Services(config, RunStats())
    try:
        assert services.fingerprinter.bin_dir == tmp_path / "tools"
    finally:
        services.close()


def _covers(config: Config) -> CoverService:
    return CoverService(http=None, caa=None, deezer=None, config=config)


def test_big_existing_art_is_kept_by_default():
    track = Track(path=Path("x.mp3"), art_len=1000, art_dims=(1200, 1200))
    assert _covers(Config()).needs_new_art(track) is False


def test_replace_existing_forces_new_art():
    config = Config()
    config.covers.replace_existing = True
    track = Track(path=Path("x.mp3"), art_len=1000, art_dims=(1200, 1200))
    assert _covers(config).needs_new_art(track) is True


def test_replace_existing_respects_embed_off():
    config = Config()
    config.covers.replace_existing = True
    config.covers.embed = False
    assert _covers(config).needs_new_art(Track(path=Path("x.mp3"))) is False


def test_version_bumped():
    assert musictidy.__version__ == "1.1.0"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_library_config.py -q`
Expected: FAIL (`Config.__init__() got an unexpected keyword argument 'work_dir'`, версия 1.0.0).

- [ ] **Step 3: Write minimal implementation**

`pyproject.toml`:

```toml
[build-system]
requires = ["setuptools>=69"]
build-backend = "setuptools.build_meta"

[project]
name = "music-tidy"
version = "1.1.0"
description = "Порядок в именах, тегах и обложках музыкальной библиотеки"
readme = "README.md"
requires-python = ">=3.11"
dependencies = [
    "mutagen>=1.47.0",
    "requests>=2.31.0",
    "rapidfuzz>=3.9.0",
    "rich>=13.7.0",
    "python-dotenv>=1.0.1",
    "Pillow>=10.3.0",
    "pyacoustid>=1.3.0",
]

[project.optional-dependencies]
dev = ["pytest>=8.0.0"]

[tool.setuptools]
packages = ["musictidy", "musictidy.providers"]
```

`musictidy/__init__.py`: заменить `__version__ = "1.0.0"` на `__version__ = "1.1.0"`.

`musictidy/config.py`:
- в `CoversConfig` после `jpeg_quality: int = 90` добавить:

```python
    # Заменять встроенную обложку официальной, даже если она крупная.
    # Нужно для свежескачанного: там встроена миниатюра ролика, а не
    # обложка альбома.
    replace_existing: bool = False
```

- в `Config` после `config_path: Path = DEFAULT_CONFIG_PATH` добавить поля и удалить свойство `work_dir`:

```python
    # Рабочая папка (кэш, журналы, выбор) и папка с fpcalc. CLI держит их
    # рядом с пакетом, GUI передаёт свои.
    work_dir: Path = field(default_factory=lambda: PROJECT_ROOT / WORK_DIRNAME)
    bin_dir: Path = field(default_factory=lambda: PROJECT_ROOT / "bin")
```

- в `DEFAULT_CONFIG_TOML` в секцию `[covers]` после `jpeg_quality    = 90` добавить:

```toml
# true заменяет встроенную обложку официальной, даже если она крупная.
replace_existing = false
```

`musictidy/covers.py`, метод `needs_new_art`, сразу после проверки `embed`:

```python
        if not self.config.covers.embed:
            return False
        if self.config.covers.replace_existing:
            return True
```

`musictidy/pipeline.py`, в `Services.__init__`: `bin_dir=Path(config.work_dir).parent / "bin"` заменить на `bin_dir=Path(config.bin_dir)`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `.\.venv\Scripts\python.exe -m pytest tests -q`
Expected: все тесты проходят (216 + 7).

- [ ] **Step 5: Check packaging**

Run: `.\.venv\Scripts\python.exe -m pip install -e . -q` и `.\.venv\Scripts\python.exe -c "import musictidy; print(musictidy.__version__)"`
Expected: `1.1.0`.

- [ ] **Step 6: Commit**

```bash
git add pyproject.toml musictidy/__init__.py musictidy/config.py musictidy/covers.py musictidy/pipeline.py tests/test_library_config.py
git commit -m "Make music-tidy installable, paths configurable, add replace_existing"
```

---

### Task 2: Правки под долгоживущий процесс

**Files:**
- Modify: `musictidy/net.py` (`__init__`, `_get_with_retry`, `_note_host_failure`, `dead_hosts`)
- Modify: `musictidy/scan.py` (`read_tracks`, `scan_library`)
- Modify: `musictidy/apply.py` (`cleanup_empty_dirs`)
- Test: `tests/test_long_running.py`

**Interfaces:**
- Produces: `HttpClient(..., dead_host_ttl: float | None = None)`, `HttpClient._is_dead(host) -> bool`; `read_tracks(paths, config, on_progress=None) -> tuple[list[Track], list[Track]]`; `Applier.cleanup_empty_dirs(only: Iterable[Path] | None = None, protect: Iterable[Path] = ()) -> int`.

- [ ] **Step 1: Write the failing test**

```python
"""Поведение, которое нужно долгоживущему процессу (GUI)."""

from __future__ import annotations

import shutil
import time

from musictidy.apply import Applier
from musictidy.config import Config
from musictidy.journal import Journal, read_entries
from musictidy.models import RunStats
from musictidy.net import HttpClient
from musictidy.scan import read_tracks, scan_library


class TestDeadHostTtl:
    def test_dead_host_stays_dead_without_ttl(self):
        http = HttpClient(user_agent="test")
        for _ in range(3):
            http._note_host_failure("example.org")
        assert http._is_dead("example.org")
        assert "example.org" in http.dead_hosts

    def test_dead_host_revives_after_ttl(self):
        http = HttpClient(user_agent="test", dead_host_ttl=0.05)
        for _ in range(3):
            http._note_host_failure("example.org")
        assert http._is_dead("example.org")
        time.sleep(0.08)
        assert not http._is_dead("example.org")
        assert "example.org" not in http.dead_hosts


class TestReadTracks:
    def test_reads_only_given_files(self, silence_files, tmp_path):
        files = [silence_files["mp3"], silence_files["flac"]]
        seen = []
        good, bad = read_tracks(files, Config(work_dir=tmp_path), lambda i, p: seen.append(p))
        assert sorted(t.path for t in good) == sorted(files)
        assert bad == []
        assert len(seen) == 2

    def test_unreadable_file_is_reported(self, tmp_path):
        broken = tmp_path / "broken.mp3"
        broken.write_bytes(b"not audio at all")
        good, bad = read_tracks([broken], Config(work_dir=tmp_path))
        assert good == []
        assert bad[0].path == broken and bad[0].error

    def test_scan_library_still_walks_tree(self, silence_files, tmp_path):
        root = tmp_path / "lib"
        (root / "a").mkdir(parents=True)
        shutil.copy(silence_files["mp3"], root / "a" / "one.mp3")
        good, _ = scan_library(root, Config(work_dir=tmp_path / "w"))
        assert [t.path.name for t in good] == ["one.mp3"]


def make_applier(root, tmp_path):
    config = Config(work_dir=tmp_path / "work")
    config.dry_run = False
    journal = Journal(config.work_dir)
    journal.start(root)
    return Applier(root, config, journal, None, RunStats()), journal


class TestScopedCleanup:
    def test_only_run_dirs_and_parents_are_removed(self, tmp_path):
        root = tmp_path / "lib"
        run_dir = root / "_inbox" / "Playlist" / "CD1"
        run_dir.mkdir(parents=True)
        unrelated = root / "Empty Artist"
        unrelated.mkdir()
        applier, journal = make_applier(root, tmp_path)
        removed = applier.cleanup_empty_dirs(only=[run_dir], protect=[root / "_inbox"])
        journal.close()
        assert removed == 2
        assert not (root / "_inbox" / "Playlist").exists()
        assert (root / "_inbox").is_dir()
        assert unrelated.is_dir()

    def test_dirs_outside_root_are_ignored(self, tmp_path):
        root = tmp_path / "lib"
        root.mkdir()
        outside = tmp_path / "elsewhere"
        outside.mkdir()
        applier, journal = make_applier(root, tmp_path)
        assert applier.cleanup_empty_dirs(only=[outside]) == 0
        journal.close()
        assert outside.is_dir()

    def test_non_empty_dir_is_kept(self, tmp_path):
        root = tmp_path / "lib"
        keep = root / "Album"
        keep.mkdir(parents=True)
        (keep / "cover.jpg").write_bytes(b"x")
        applier, journal = make_applier(root, tmp_path)
        assert applier.cleanup_empty_dirs(only=[keep]) == 0
        journal.close()

    def test_full_walk_without_arguments_is_unchanged(self, tmp_path):
        root = tmp_path / "lib"
        (root / "a" / "b").mkdir(parents=True)
        applier, journal = make_applier(root, tmp_path)
        assert applier.cleanup_empty_dirs() == 2
        journal.close()

    def test_removed_dirs_are_journaled(self, tmp_path):
        root = tmp_path / "lib"
        folder = root / "x"
        folder.mkdir(parents=True)
        applier, journal = make_applier(root, tmp_path)
        applier.cleanup_empty_dirs(only=[folder])
        journal.close()
        assert "rmdir" in [e["op"] for e in read_entries(journal.path)]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_long_running.py -q`
Expected: FAIL (`ImportError: cannot import name 'read_tracks'`).

- [ ] **Step 3: Write minimal implementation**

`musictidy/net.py`:
- сигнатура `HttpClient.__init__` получает последний параметр `dead_host_ttl: Optional[float] = None`;
- в теле `self._dead_hosts: set[str] = set()` заменить на:

```python
        # Через сколько секунд недоступный хост пробуется снова. None значит
        # до конца жизни клиента: в CLI клиент живёт ровно один прогон.
        self.dead_host_ttl = dead_host_ttl
        self._dead_hosts: dict[str, float] = {}
```

- в `_get_with_retry` условие `if host in self._dead_hosts:` заменить на `if self._is_dead(host):`;
- `_note_host_failure` и `dead_hosts`:

```python
    def _note_host_failure(self, host: str) -> None:
        count = self._host_failures.get(host, 0) + 1
        self._host_failures[host] = count
        if count >= self.DEAD_HOST_THRESHOLD and host not in self._dead_hosts:
            self._dead_hosts[host] = time.monotonic()
            log.warning(
                "хост %s не отвечает, дальше в этом прогоне он пропускается", host
            )

    def _is_dead(self, host: str) -> bool:
        marked = self._dead_hosts.get(host)
        if marked is None:
            return False
        if self.dead_host_ttl is not None and time.monotonic() - marked >= self.dead_host_ttl:
            self._dead_hosts.pop(host, None)
            self._host_failures.pop(host, None)
            log.info("хост %s снова пробуется после паузы", host)
            return False
        return True

    @property
    def dead_hosts(self) -> set[str]:
        return set(self._dead_hosts)
```

`musictidy/scan.py`: в импорт `typing` добавить `Iterable`, заменить `scan_library` на пару функций:

```python
def read_tracks(
    paths: Iterable[Path],
    config: Config,
    on_progress: Optional[Callable[[int, Path], None]] = None,
) -> tuple[list[Track], list[Track]]:
    """Читает явный список файлов.

    Возвращает пару: прочитанные треки и файлы с ошибками чтения.
    """
    files = list(paths)
    good: list[Track] = []
    bad: list[Track] = []
    workers = max(1, int(config.behavior.workers))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for index, track in enumerate(pool.map(read_track, files), start=1):
            if on_progress:
                on_progress(index, track.path)
            if track.error:
                bad.append(track)
            else:
                good.append(track)
    return good, bad


def scan_library(
    root: Path,
    config: Config,
    on_progress: Optional[Callable[[int, Path], None]] = None,
) -> tuple[list[Track], list[Track]]:
    """Сканирует библиотеку.

    Возвращает пару: прочитанные треки и файлы с ошибками чтения.
    """
    files = list(iter_audio_files(root, config))
    log.info("найдено файлов: %d", len(files))
    good, bad = read_tracks(files, config, on_progress)
    log.info("прочитано %d, с ошибками %d", len(good), len(bad))
    return good, bad
```

`musictidy/apply.py`: в импорт `typing` добавить `Iterable`, из `.naming` дополнительно импортировать `iter_parents_until`; метод `cleanup_empty_dirs` заменить на:

```python
    def cleanup_empty_dirs(
        self,
        only: Optional[Iterable[Path]] = None,
        protect: Iterable[Path] = (),
    ) -> int:
        """Удаляет папки, в которых после переноса не осталось ничего.

        Без only обходит всю библиотеку, как в CLI. С only проверяет только
        переданные папки и их родителей до корня: в долгоживущем процессе
        полный обход медленный и задел бы чужие пустые папки.
        """
        if not self.config.behavior.cleanup_empty_dirs or self.dry_run:
            return 0
        if only is None:
            return self._cleanup_everywhere()
        return self._cleanup_only(only, protect)

    def _cleanup_everywhere(self) -> int:
        removed = 0
        for dirpath, dirnames, filenames in os.walk(self.root, topdown=False):
            folder = Path(dirpath)
            if same_path(folder, self.root):
                continue
            if filenames or dirnames:
                continue
            try:
                self.journal.record({"op": "rmdir", "path": str(folder)})
                folder.rmdir()
                removed += 1
            except OSError:
                continue
        return removed

    def _cleanup_only(self, only: Iterable[Path], protect: Iterable[Path]) -> int:
        protected = {_norm(self.root)} | {_norm(Path(p)) for p in protect}
        folders: dict[str, Path] = {}
        for start in only:
            start = Path(start)
            if not _inside(start, self.root):
                continue
            for folder in iter_parents_until(start, self.root):
                folders.setdefault(_norm(folder), folder)

        removed = 0
        # Сначала самые глубокие: родитель пустеет, только когда ушли дети.
        for key, folder in sorted(folders.items(), key=lambda item: len(item[1].parts), reverse=True):
            if key in protected or not folder.is_dir():
                continue
            try:
                if any(folder.iterdir()):
                    continue
                self.journal.record({"op": "rmdir", "path": str(folder)})
                folder.rmdir()
                removed += 1
            except OSError:
                continue
        return removed
```

и в конец модуля:

```python
def _norm(path: Path) -> str:
    return os.path.normcase(os.path.abspath(str(path)))


def _inside(path: Path, root: Path) -> bool:
    """Лежит ли path внутри root (или совпадает с ним)."""
    child = _norm(path)
    parent = _norm(root).rstrip("\\/")
    return child == parent or child.startswith(parent + os.sep)
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `.\.venv\Scripts\python.exe -m pytest tests -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add musictidy/net.py musictidy/scan.py musictidy/apply.py tests/test_long_running.py
git commit -m "Add dead host TTL, read_tracks and scoped empty dir cleanup"
```

---

### Task 3: Общая логика решений и CLI на ней

**Files:**
- Create: `musictidy/decisions.py`
- Modify: `musictidy/pipeline.py` (`_identify_all`, `_remembered_choice`, `_report_capabilities`)
- Test: `tests/test_decisions.py`

**Interfaces:**
- Produces:
  - `Problem(code: str, message: str, fatal: bool = False)`
  - `classify(ranked: list[ReleaseMatch], matching: MatchingConfig, assume_yes: bool) -> tuple[str, ReleaseMatch | None, str | None]`; лучший релиз возвращается только для `auto` и `ask`.
  - `remembered_choice(candidate, ranked, choices: ChoiceStore | None, fetcher) -> tuple[ReleaseMatch | None, bool] | None`; `fetcher` имеет `fetch_release(release_id, candidate)`.
  - `capability_problems(config: Config, lastfm_enabled: bool, fingerprinter) -> list[Problem]`; коды `no_lastfm_key`, `fingerprint_unavailable`.

- [ ] **Step 1: Write the failing test**

```python
"""Решения по группам, общие для CLI и engine."""

from __future__ import annotations

from pathlib import Path

from musictidy.choices import ChoiceStore
from musictidy.config import Config
from musictidy.decisions import capability_problems, classify, remembered_choice
from musictidy.models import AlbumCandidate, ReleaseMatch, TagSet, Track


def rel(score: float, rid: str = "r1") -> ReleaseMatch:
    return ReleaseMatch(
        release_id=rid, releasegroup_id=None, title="T", artist="A", artist_id=None,
        date="2000", country=None, status="Official", score=score,
    )


def candidate(tmp_path: Path) -> AlbumCandidate:
    track = Track(path=tmp_path / "a.mp3", duration=100.0, tags=TagSet(title="X", artist="A"))
    return AlbumCandidate(key="k", tracks=[track], source_dir=tmp_path)


class TestClassify:
    def test_auto_above_threshold(self):
        status, best, reason = classify([rel(0.9)], Config().matching, assume_yes=False)
        assert status == "auto" and best.score == 0.9 and reason is None

    def test_exact_threshold_is_auto(self):
        assert classify([rel(0.85)], Config().matching, False)[0] == "auto"

    def test_ask_between_thresholds_keeps_best(self):
        status, best, reason = classify([rel(0.7)], Config().matching, assume_yes=False)
        assert status == "ask" and best is not None and reason is None

    def test_assume_yes_skips_doubtful(self):
        status, best, reason = classify([rel(0.7)], Config().matching, assume_yes=True)
        assert status == "skipped" and best is None and "auto_accept" in reason

    def test_unsorted_below_threshold(self):
        status, best, reason = classify([rel(0.3)], Config().matching, assume_yes=False)
        assert (status, best, reason) == ("unsorted", None, "нет релиза с достаточным скором")

    def test_nothing_found(self):
        assert classify([], Config().matching, False) == ("unsorted", None, "релиз не найден")


class FakeFetcher:
    def __init__(self, found=None):
        self.found = found

    def fetch_release(self, release_id, candidate):
        return self.found


class TestRememberedChoice:
    def test_without_store_asks(self, tmp_path):
        assert remembered_choice(candidate(tmp_path), [rel(0.7)], None, None) is None

    def test_skip_is_remembered(self, tmp_path):
        group = candidate(tmp_path)
        store = ChoiceStore(tmp_path / "c.json")
        store.remember(group, None)
        assert remembered_choice(group, [rel(0.7)], store, None) == (None, True)

    def test_release_from_ranked(self, tmp_path):
        group = candidate(tmp_path)
        store = ChoiceStore(tmp_path / "c.json")
        store.remember(group, rel(0.6, "r2"))
        ranked = [rel(0.7, "r1"), rel(0.6, "r2")]
        match, skipped = remembered_choice(group, ranked, store, None)
        assert match is ranked[1] and skipped is False

    def test_release_fetched_when_missing(self, tmp_path):
        group = candidate(tmp_path)
        store = ChoiceStore(tmp_path / "c.json")
        store.remember(group, rel(0.6, "r9"))
        fetched = rel(0.6, "r9")
        assert remembered_choice(group, [rel(0.7)], store, FakeFetcher(fetched)) == (fetched, False)

    def test_unknown_release_without_fetcher_asks(self, tmp_path):
        group = candidate(tmp_path)
        store = ChoiceStore(tmp_path / "c.json")
        store.remember(group, rel(0.6, "r9"))
        assert remembered_choice(group, [rel(0.7)], store, None) is None


class FakeFingerprinter:
    def __init__(self, reason):
        self.reason = reason

    def missing_reason(self):
        return self.reason


class TestCapabilityProblems:
    def test_rename_only_has_no_problems(self):
        config = Config()
        config.rename_only = True
        assert capability_problems(config, False, FakeFingerprinter("нет ключа")) == []

    def test_missing_lastfm_key(self):
        config = Config()
        config.use_fingerprint = False
        codes = [p.code for p in capability_problems(config, False, None)]
        assert codes == ["no_lastfm_key"]

    def test_fingerprint_problem_fatal_only_in_fingerprint_only(self):
        config = Config()
        config.use_lastfm = False
        soft = capability_problems(config, True, FakeFingerprinter("нет ключа"))
        assert [(p.code, p.fatal) for p in soft] == [("fingerprint_unavailable", False)]
        config.fingerprint_only = True
        hard = capability_problems(config, True, FakeFingerprinter("нет ключа"))
        assert hard[0].fatal is True

    def test_all_good(self):
        assert capability_problems(Config(), True, FakeFingerprinter(None)) == []
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_decisions.py -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'musictidy.decisions'`).

- [ ] **Step 3: Write minimal implementation**

`musictidy/decisions.py`:

```python
"""Решения по группам, общие для CLI и GUI.

Пороги уверенности, запомненный ручной выбор и проверка готовности
окружения. Модуль не печатает и не спрашивает: это делает интерфейс.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Optional, Protocol

from .choices import ChoiceStore
from .config import Config, MatchingConfig
from .models import AlbumCandidate, ReleaseMatch


@dataclass
class Problem:
    """Что мешает работе. fatal: выбранный режим без этого невозможен."""

    code: str
    message: str
    fatal: bool = False


class ReleaseFetcher(Protocol):
    def fetch_release(
        self, release_id: str, candidate: AlbumCandidate
    ) -> Optional[ReleaseMatch]: ...


def classify(
    ranked: list[ReleaseMatch], matching: MatchingConfig, assume_yes: bool
) -> tuple[str, Optional[ReleaseMatch], Optional[str]]:
    """Статус группы по лучшему скору.

    Возвращает (статус, лучший релиз, причина). Лучший релиз есть только
    у auto и ask: у остальных применять нечего.
    """
    best = ranked[0] if ranked else None
    if best and best.score >= matching.auto_accept:
        return "auto", best, None
    if best and best.score >= matching.ask_below:
        if assume_yes:
            # --yes снимает вопросы, но не превращает спорное совпадение
            # в надёжное: раньше он применял всё выше ask_below и
            # переписывал теги наугад.
            return (
                "skipped",
                None,
                f"скор {best.score:.2f} ниже auto_accept={matching.auto_accept:.2f}, "
                "с --yes спорные группы не применяются",
            )
        return "ask", best, None
    reason = "нет релиза с достаточным скором" if best else "релиз не найден"
    return "unsorted", None, reason


def remembered_choice(
    candidate: AlbumCandidate,
    ranked: list[ReleaseMatch],
    choices: Optional[ChoiceStore],
    fetcher: Optional[ReleaseFetcher],
) -> Optional[tuple[Optional[ReleaseMatch], bool]]:
    """Ранее сохранённое решение по группе, если оно есть.

    Возвращает пару (релиз, это_пропуск) или None, если спрашивать надо.
    """
    if choices is None:
        return None
    if choices.is_skipped(candidate):
        return None, True

    release_id = choices.release_id(candidate)
    if not release_id:
        return None

    for match in ranked:
        if match.release_id == release_id:
            return match, False

    # Релиз мог выпасть из выдачи: ранжирование меняется от прогона
    # к прогону. Тянем его напрямую, иначе выбор пропал бы зря.
    if fetcher:
        fetched = fetcher.fetch_release(release_id, candidate)
        if fetched:
            return fetched, False
    return None


def capability_problems(
    config: Config, lastfm_enabled: bool, fingerprinter: Optional[Any]
) -> list[Problem]:
    """Чего не хватает для выбранного режима."""
    if config.rename_only:
        return []
    problems: list[Problem] = []
    if config.use_lastfm and not lastfm_enabled:
        problems.append(
            Problem(
                "no_lastfm_key",
                "LASTFM_API_KEY не задан: жанры из Last.fm подтягиваться не будут",
            )
        )
    if config.use_fingerprint and fingerprinter is not None:
        reason = fingerprinter.missing_reason()
        if reason:
            # Без отпечатка режим «только отпечаток» не имеет запасного пути:
            # молча свалиться в текстовый поиск значит сделать ровно то,
            # от чего он и защищает.
            problems.append(
                Problem(
                    "fingerprint_unavailable",
                    f"Фингерпринт недоступен: {reason}",
                    fatal=config.fingerprint_only,
                )
            )
    return problems
```

`musictidy/pipeline.py`:
- импорт: `from .decisions import capability_problems, classify, remembered_choice`;
- в `_identify_all` блок от `best = ranked[0] if ranked else None` до `decided.append(...)` заменить на:

```python
            status, best, reason = classify(ranked, config.matching, config.assume_yes)
            if status == "auto":
                stats.auto_matched += 1
            elif status in ("skipped", "unsorted"):
                stats.unsorted += 1

            decided.append((candidate, best, ranked, status, reason))
            progress.advance(task)
```

  (локальные `auto_accept` и `ask_below` удалить);
- тело `_remembered_choice` заменить на `return remembered_choice(candidate, ranked, choices, identifier)` (сигнатуру и docstring оставить);
- `_report_capabilities` заменить на:

```python
def _report_capabilities(config: Config, services: Services) -> None:
    if config.rename_only:
        ui.info(
            "Режим [bold]только имена[/bold]: сеть не используется, теги и обложки не трогаются"
        )
        return
    fingerprinter = services.fingerprinter if config.use_fingerprint else None
    for problem in capability_problems(config, services.lastfm.enabled, fingerprinter):
        ui.warn(problem.message)
        if problem.fatal:
            raise SystemExit("--fingerprint-only без работающего AcoustID выполнить нечем")
    if config.fingerprint_only:
        ui.info(
            "Режим [bold]только отпечаток[/bold]: теги и имена файлов в поиске не участвуют"
        )
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `.\.venv\Scripts\python.exe -m pytest tests -q`
Expected: все тесты проходят, включая `test_pipeline_choices.py` без правок.

- [ ] **Step 5: Commit**

```bash
git add musictidy/decisions.py musictidy/pipeline.py tests/test_decisions.py
git commit -m "Extract shared decision logic used by CLI and engine"
```

---

### Task 4: Engine

**Files:**
- Modify: `musictidy/planner.py` (параметр `taken`, метод `claim_target`, `_target_path` и `_plan_unmatched` через него)
- Create: `musictidy/engine.py`
- Test: `tests/test_engine.py`

**Interfaces:**
- Consumes: `classify`, `remembered_choice`, `capability_problems`, `Problem` (Task 3); `read_tracks`, `cleanup_empty_dirs(only, protect)`, `dead_host_ttl` (Task 2); `Config.work_dir/bin_dir`, `replace_existing` (Task 1).
- Produces (используется бэкендом в Плане 2):
  - `Planner(root, config, covers=None, lastfm=None, stats=None, taken: set[str] | None = None)`, `Planner.claim_target(target: Path, current: Path) -> Path`
  - `Clients(config, dead_host_ttl=None)` с полями `cache, http, mb, lastfm, caa, deezer`, методы `set_lastfm_key(key)`, `close()`
  - `Event(kind, stage=None, current=0, total=None, message="", group=None)`; `kind`: `stage | progress | warning | group`; `stage`: `scan | fingerprint | identify | apply`
  - `ScanResult(tracks, unreadable)`
  - `GroupResult(group_id, candidate, status, reason=None, alternatives=[], plan=None)`, свойства `match`, `applicable`; статусы `auto | ask | chosen | accepted | unsorted | error | skipped`
  - `ApplyResult(journal, stats, removed_dirs, applied_groups, missing, cancelled)`
  - `Prediction(status, match, alternatives, plan)`
  - `Cancelled(Exception)`
  - `Engine(config, clients=None, on_event=None, cancel=None, choices=None)` с методами `check() -> list[Problem]`, `scan(root=None, files=None) -> ScanResult`, `analyze(scan, library_root) -> Iterator[GroupResult]`, `resolve(group, library_root, choice, remember=True) -> GroupResult`, `accept_as_is(group, library_root) -> GroupResult`, `tidy_names(group, library_root) -> GroupResult`, `predict(tracks, library_root) -> Prediction`, `apply(groups, library_root, protect=()) -> ApplyResult`, `close()`; контекстный менеджер
  - `parse_release_id(text) -> str | None`, `own_tags_target(root, config, track) -> Path`, `journals(config) -> list[Path]`, `undo_run(config, journal, dry_run=False) -> dict[str, int]`

- [ ] **Step 1: Write the failing test**

`tests/test_engine.py`:

```python
"""Engine: пошаговый прогон без консоли."""

from __future__ import annotations

import dataclasses
import shutil
from pathlib import Path

import pytest

from musictidy.choices import ChoiceStore, choice_key
from musictidy.config import Config
from musictidy.engine import Cancelled, Engine, journals, parse_release_id, undo_run
from musictidy.models import MBTrack, ReleaseMatch, TagSet, Track
from musictidy.tags import read_file, write_file

PF = "Pink Floyd"
MBID = "6a9a2a4f-3e3e-4c4a-9d6e-0a1b2c3d4e5f"


def release(rid, title="Animals", score=0.95, date="1977", track_title="Dogs"):
    tracks = [
        MBTrack(position=1, disc=1, title=track_title, length_ms=2000,
                recording_id="rec", artist=PF, artist_id="a")
    ]
    return ReleaseMatch(
        release_id=rid, releasegroup_id=f"g-{rid}", title=title, artist=PF,
        artist_id="a", date=date, country="GB", status="Official",
        track_count=1, tracks=tracks, score=score, mapping={0: 0},
    )


def make_config(tmp_path: Path) -> Config:
    config = Config(work_dir=tmp_path / "work", bin_dir=tmp_path / "bin")
    config.use_covers = False
    config.use_lastfm = False
    config.use_fingerprint = False
    config.dry_run = False
    return config


@pytest.fixture()
def library(tmp_path):
    root = tmp_path / "Music"
    (root / "_inbox").mkdir(parents=True)
    return root


def put_track(silence_files, folder: Path, name: str, tags: TagSet) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / name
    shutil.copy(silence_files["mp3"], target)
    write_file(target, tags)
    return target


class FakeIdentifier:
    """Отдаёт заранее заданных кандидатов на любую группу."""

    def __init__(self, ranked=None, error=None, fetched=None):
        self.ranked = ranked or []
        self.error = error
        self.fetched = fetched or {}

    def identify(self, candidate):
        if self.error:
            raise self.error
        return [dataclasses.replace(m) for m in self.ranked]

    def fetch_release(self, release_id, candidate):
        return self.fetched.get(release_id)


def make_engine(config, fake, **kwargs) -> Engine:
    engine = Engine(config, **kwargs)
    engine.identifier = fake
    engine._text_identifier = lambda: fake
    return engine


def analyze_files(engine, files, library):
    return list(engine.analyze(engine.scan(files=files), library))


class TestAnalyze:
    def test_auto_group_gets_plan_inside_library(self, tmp_path, library, silence_files):
        path = put_track(silence_files, library / "_inbox", "Pink Floyd - Dogs [abcdefghijk].mp3",
                         TagSet(title="Dogs", artist=PF))
        with make_engine(make_config(tmp_path), FakeIdentifier([release("r1")])) as engine:
            groups = analyze_files(engine, [path], library)
        assert [g.status for g in groups] == ["auto"]
        target = groups[0].plan.track_plans[0].target_path
        assert target == library / PF / "Animals (1977)" / "01 - Dogs.mp3"
        assert groups[0].group_id == choice_key(groups[0].candidate)

    def test_doubtful_group_waits_for_decision(self, tmp_path, library, silence_files):
        path = put_track(silence_files, library / "_inbox", "a.mp3", TagSet(title="Dogs", artist=PF))
        ranked = [release("r1", score=0.7), release("r2", "Other", score=0.6)]
        with make_engine(make_config(tmp_path), FakeIdentifier(ranked)) as engine:
            groups = analyze_files(engine, [path], library)
        assert groups[0].status == "ask"
        assert groups[0].plan is None
        assert [m.release_id for m in groups[0].alternatives] == ["r1", "r2"]

    def test_remembered_choice_is_applied(self, tmp_path, library, silence_files):
        path = put_track(silence_files, library / "_inbox", "a.mp3", TagSet(title="Dogs", artist=PF))
        ranked = [release("r1", score=0.7), release("r2", "Other", score=0.6)]
        config = make_config(tmp_path)
        with make_engine(config, FakeIdentifier(ranked)) as engine:
            group = analyze_files(engine, [path], library)[0]
            engine.resolve(group, library, group.alternatives[1])
        with make_engine(config, FakeIdentifier(ranked)) as engine:
            again = analyze_files(engine, [path], library)[0]
        assert again.status == "chosen"
        assert again.match.release_id == "r2"
        assert again.reason == "выбрано в прошлый раз"

    def test_low_score_is_unsorted_and_untouched(self, tmp_path, library, silence_files):
        path = put_track(silence_files, library / "_inbox", "a.mp3", TagSet(title="Dogs", artist=PF))
        with make_engine(make_config(tmp_path), FakeIdentifier([release("r1", score=0.3)])) as engine:
            group = analyze_files(engine, [path], library)[0]
        assert group.status == "unsorted"
        assert group.plan.track_plans == []
        assert group.applicable is False

    def test_identify_error_marks_group(self, tmp_path, library, silence_files):
        path = put_track(silence_files, library / "_inbox", "a.mp3", TagSet(title="Dogs", artist=PF))
        with make_engine(make_config(tmp_path), FakeIdentifier(error=RuntimeError("boom"))) as engine:
            group = analyze_files(engine, [path], library)[0]
        assert group.status == "error" and group.reason == "boom"

    def test_events_are_reported(self, tmp_path, library, silence_files):
        path = put_track(silence_files, library / "_inbox", "a.mp3", TagSet(title="Dogs", artist=PF))
        events = []
        with make_engine(make_config(tmp_path), FakeIdentifier([release("r1")]),
                         on_event=events.append) as engine:
            analyze_files(engine, [path], library)
        stages = [e.stage for e in events if e.kind == "stage"]
        assert stages == ["scan", "identify"]
        assert [e.kind for e in events].count("group") == 1

    def test_cancel_stops_between_groups(self, tmp_path, library, silence_files):
        first = put_track(silence_files, library / "_inbox" / "one", "a.mp3",
                          TagSet(title="Dogs", artist=PF, album="A1"))
        second = put_track(silence_files, library / "_inbox" / "two", "b.mp3",
                           TagSet(title="Pigs", artist=PF, album="A2"))
        engine = make_engine(make_config(tmp_path), FakeIdentifier([release("r1")]))

        def stop_after_first(event):
            if event.kind == "group":
                engine.cancel.set()

        engine.on_event = stop_after_first
        seen = []
        with engine, pytest.raises(Cancelled):
            for group in engine.analyze(engine.scan(files=[first, second]), library):
                seen.append(group)
        assert len(seen) == 1


class TestParseReleaseId:
    def test_bare_uuid(self):
        assert parse_release_id(MBID.upper()) == MBID

    def test_release_url(self):
        assert parse_release_id(f"https://musicbrainz.org/release/{MBID}?tab=x") == MBID

    def test_other_entities_are_rejected(self):
        assert parse_release_id(f"https://musicbrainz.org/artist/{MBID}") is None
        assert parse_release_id(f"https://musicbrainz.org/release-group/{MBID}") is None
        assert parse_release_id(f"https://musicbrainz.org/recording/{MBID}") is None

    def test_garbage(self):
        assert parse_release_id("hello") is None
        assert parse_release_id("") is None


class TestResolve:
    def ask_group(self, tmp_path, library, silence_files, fake):
        path = put_track(silence_files, library / "_inbox", "a.mp3", TagSet(title="Dogs", artist=PF))
        engine = make_engine(make_config(tmp_path), fake)
        return engine, analyze_files(engine, [path], library)[0]

    def test_choose_alternative_is_remembered(self, tmp_path, library, silence_files):
        fake = FakeIdentifier([release("r1", score=0.7), release("r2", "Other", score=0.6)])
        engine, group = self.ask_group(tmp_path, library, silence_files, fake)
        with engine:
            resolved = engine.resolve(group, library, group.alternatives[1])
        assert resolved.status == "chosen"
        assert resolved.match.release_id == "r2"
        assert resolved.applicable
        store = ChoiceStore(tmp_path / "work" / "choices.json")
        assert store.release_id(group.candidate) == "r2"

    def test_skip_is_remembered(self, tmp_path, library, silence_files):
        fake = FakeIdentifier([release("r1", score=0.7)])
        engine, group = self.ask_group(tmp_path, library, silence_files, fake)
        with engine:
            resolved = engine.resolve(group, library, None)
        assert resolved.status == "skipped"
        assert ChoiceStore(tmp_path / "work" / "choices.json").is_skipped(group.candidate)

    def test_musicbrainz_link_is_fetched(self, tmp_path, library, silence_files):
        fake = FakeIdentifier([release("r1", score=0.7)], fetched={MBID: release(MBID, "Meddle", 0.5)})
        engine, group = self.ask_group(tmp_path, library, silence_files, fake)
        with engine:
            resolved = engine.resolve(group, library, f"https://musicbrainz.org/release/{MBID}")
        assert resolved.match.release_id == MBID
        assert resolved.alternatives[0].release_id == MBID

    def test_link_to_other_entity_is_rejected(self, tmp_path, library, silence_files):
        engine, group = self.ask_group(tmp_path, library, silence_files,
                                       FakeIdentifier([release("r1", score=0.7)]))
        with engine, pytest.raises(ValueError):
            engine.resolve(group, library, f"https://musicbrainz.org/artist/{MBID}")

    def test_unknown_release_raises(self, tmp_path, library, silence_files):
        engine, group = self.ask_group(tmp_path, library, silence_files,
                                       FakeIdentifier([release("r1", score=0.7)]))
        with engine, pytest.raises(LookupError):
            engine.resolve(group, library, MBID)


class TestApply:
    def test_apply_moves_tags_and_undo_restores(self, tmp_path, library, silence_files):
        inbox = library / "_inbox"
        path = put_track(silence_files, inbox / "Playlist", "a.mp3", TagSet(title="Dogs", artist=PF))
        config = make_config(tmp_path)
        with make_engine(config, FakeIdentifier([release("r1")])) as engine:
            groups = analyze_files(engine, [path], library)
            result = engine.apply(groups, library, protect=[inbox])
        target = library / PF / "Animals (1977)" / "01 - Dogs.mp3"
        assert target.exists() and not path.exists()
        assert read_file(target)[0].album == "Animals"
        assert not (inbox / "Playlist").exists()
        assert inbox.is_dir()
        assert result.applied_groups == [groups[0].group_id]
        assert result.journal in journals(config)

        counters = undo_run(config, result.journal)
        assert counters["errors"] == 0
        assert path.exists() and not target.exists()
        tags = read_file(path)[0]
        assert tags.title == "Dogs" and tags.album is None

    def test_missing_file_is_reported(self, tmp_path, library, silence_files):
        path = put_track(silence_files, library / "_inbox", "a.mp3", TagSet(title="Dogs", artist=PF))
        with make_engine(make_config(tmp_path), FakeIdentifier([release("r1")])) as engine:
            groups = analyze_files(engine, [path], library)
            path.unlink()
            result = engine.apply(groups, library)
        assert result.missing == [str(path)]
        assert result.applied_groups == []

    def test_ask_group_is_not_applied(self, tmp_path, library, silence_files):
        path = put_track(silence_files, library / "_inbox", "a.mp3", TagSet(title="Dogs", artist=PF))
        with make_engine(make_config(tmp_path), FakeIdentifier([release("r1", score=0.7)])) as engine:
            groups = analyze_files(engine, [path], library)
            result = engine.apply(groups, library)
        assert result.applied_groups == []
        assert path.exists()

    def test_dry_run_writes_nothing(self, tmp_path, library, silence_files):
        path = put_track(silence_files, library / "_inbox", "a.mp3", TagSet(title="Dogs", artist=PF))
        config = make_config(tmp_path)
        config.dry_run = True
        with make_engine(config, FakeIdentifier([release("r1")])) as engine:
            result = engine.apply(analyze_files(engine, [path], library), library)
        assert path.exists()
        assert result.journal is None
        assert result.stats.files_moved == 1

    def test_cancel_during_apply_closes_journal(self, tmp_path, library, silence_files):
        path = put_track(silence_files, library / "_inbox", "a.mp3", TagSet(title="Dogs", artist=PF))
        with make_engine(make_config(tmp_path), FakeIdentifier([release("r1")])) as engine:
            groups = analyze_files(engine, [path], library)
            engine.cancel.set()
            result = engine.apply(groups, library)
        assert result.cancelled is True
        assert result.applied_groups == []
        assert path.exists()


class TestAcceptAsIs:
    def unsorted_group(self, tmp_path, library, silence_files, tags, name="a.mp3"):
        path = put_track(silence_files, library / "_inbox", name, tags)
        engine = make_engine(make_config(tmp_path), FakeIdentifier([]))
        return engine, analyze_files(engine, [path], library)[0], path

    def test_album_track_goes_to_album_dir(self, tmp_path, library, silence_files):
        tags = TagSet(title="Dogs", artist=PF, album="Animals", tracknumber=3, date="1977")
        engine, group, path = self.unsorted_group(tmp_path, library, silence_files, tags)
        with engine:
            accepted = engine.accept_as_is(group, library)
            engine.apply([accepted], library)
        target = library / PF / "Animals (1977)" / "03 - Dogs.mp3"
        assert accepted.status == "accepted"
        assert target.exists()
        assert read_file(target)[0].title == "Dogs"

    def test_single_goes_to_singles(self, tmp_path, library, silence_files):
        engine, group, _ = self.unsorted_group(tmp_path, library, silence_files,
                                               TagSet(title="Song", artist="Band"))
        with engine:
            accepted = engine.accept_as_is(group, library)
        assert accepted.plan.track_plans[0].target_path == library / "Band" / "Singles" / "Band - Song.mp3"

    def test_requires_artist_and_title(self, tmp_path, library, silence_files):
        engine, group, _ = self.unsorted_group(tmp_path, library, silence_files, TagSet(title="Song"))
        with engine, pytest.raises(ValueError):
            engine.accept_as_is(group, library)


class TestTidyNames:
    def test_renames_in_place(self, tmp_path, library, silence_files):
        path = put_track(silence_files, library / "_inbox", "Band - Song [abcdefghijk].mp3",
                         TagSet(title="Song", artist="Band"))
        with make_engine(make_config(tmp_path), FakeIdentifier([])) as engine:
            group = analyze_files(engine, [path], library)[0]
            tidy = engine.tidy_names(group, library)
            engine.apply([tidy], library, protect=[library / "_inbox"])
        assert (library / "_inbox" / "Band - Song.mp3").exists()
        assert not path.exists()


class TestPredict:
    def test_plans_virtual_track_without_touching_disk(self, tmp_path, library):
        track = Track(path=library / "_predict" / "x.opus", duration=2.0,
                      tags=TagSet(title="Dogs", artist=PF))
        with make_engine(make_config(tmp_path), FakeIdentifier([release("r1")])) as engine:
            prediction = engine.predict([track], library)
        assert prediction.status == "auto"
        assert prediction.plan.track_plans[0].target_path == (
            library / PF / "Animals (1977)" / "01 - Dogs.opus"
        )
        assert not (library / PF).exists()

    def test_nothing_found(self, tmp_path, library):
        track = Track(path=library / "_predict" / "x.opus", duration=2.0, tags=TagSet(title="Zzz"))
        with make_engine(make_config(tmp_path), FakeIdentifier([])) as engine:
            prediction = engine.predict([track], library)
        assert (prediction.status, prediction.match, prediction.plan) == ("unsorted", None, None)


class TestCheck:
    def test_problems_listed(self, tmp_path):
        config = make_config(tmp_path)
        config.use_lastfm = True
        config.use_fingerprint = True
        with Engine(config) as engine:
            problems = engine.check()
        assert {p.code for p in problems} == {"no_lastfm_key", "fingerprint_unavailable"}
        assert not any(p.fatal for p in problems)

    def test_fingerprint_only_is_fatal(self, tmp_path):
        config = make_config(tmp_path)
        config.use_fingerprint = True
        config.fingerprint_only = True
        with Engine(config) as engine:
            assert any(p.fatal for p in engine.check())
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_engine.py -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'musictidy.engine'`).

- [ ] **Step 3: Planner: общий набор занятых путей**

`musictidy/planner.py`:
- `__init__` получает последний параметр `taken: Optional[set[str]] = None`, и `self._taken: set[str] = set()` заменяется на `self._taken: set[str] = taken if taken is not None else set()`;
- новый публичный метод после `plan`:

```python
    def claim_target(self, target: Path, current: Path) -> Path:
        """Занимает целевой путь в этом прогоне, при конфликте с суффиксом."""
        if not same_path(target, current):
            target = unique_target(target, self._taken)
        self._taken.add(str(target).lower())
        return target
```

- в `_target_path` три последние строки (`if not same_path...`, `self._taken.add(...)`, `return target`) заменить на `return self.claim_target(target, track.path)`;
- в `_plan_unmatched` строки `if not same_path(target, track.path): target = unique_target(target, self._taken)` и `self._taken.add(str(target).lower())` заменить на `target = self.claim_target(target, track.path)`.

Run: `.\.venv\Scripts\python.exe -m pytest tests -q --ignore=tests/test_engine.py`
Expected: всё проходит.

- [ ] **Step 4: Write engine**

`musictidy/engine.py`:

```python
"""Пошаговый прогон без консоли.

CLI печатает прогресс и задаёт вопросы сам, GUI показывает то же в окне.
Здесь стадии прогона собраны в виде, удобном любому интерфейсу: события
идут через колбэк, отмена через threading.Event, а спорные группы
возвращаются вызывающему вместо вопроса в консоли.
"""

from __future__ import annotations

import copy
import logging
import os
import re
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Iterable, Iterator, Optional, Union

from .apply import APPLICABLE, Applier
from .cache import ResponseCache
from .choices import ChoiceStore, choice_key
from .config import Config
from .covers import CoverService
from .decisions import Problem, capability_problems, classify, remembered_choice
from .fingerprint import Fingerprinter
from .grouping import group_tracks
from .identify import Identifier, split_by_fingerprint
from .journal import Journal, list_journals
from .journal import undo as undo_journal
from .models import AlbumCandidate, AlbumPlan, ReleaseMatch, RunStats, Track, TrackPlan
from .naming import build_target
from .net import HttpClient
from .planner import Planner
from .providers.coverart import CoverArtArchiveClient
from .providers.deezer import DeezerClient
from .providers.lastfm import LastFmClient
from .providers.musicbrainz import MusicBrainzClient
from .scan import iter_audio_files, read_tracks

log = logging.getLogger("musictidy.engine")

# Больше пяти вариантов человек всё равно не сравнит.
ALTERNATIVES = 5

_MBID_RE = re.compile(
    r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.IGNORECASE
)


class Cancelled(Exception):
    """Прогон отменён вызывающим."""


@dataclass
class Event:
    """Событие прогона.

    kind: stage (началась стадия), progress (шаг внутри стадии),
    warning (предупреждение), group (группа разобрана).
    """

    kind: str
    stage: Optional[str] = None
    current: int = 0
    total: Optional[int] = None
    message: str = ""
    group: Optional["GroupResult"] = None


@dataclass
class ScanResult:
    tracks: list[Track]
    unreadable: list[Track]


@dataclass
class GroupResult:
    """Разобранная группа: статус, альтернативы и план, если решение есть."""

    group_id: str
    candidate: AlbumCandidate
    status: str  # auto | ask | chosen | accepted | unsorted | error | skipped
    reason: Optional[str] = None
    alternatives: list[ReleaseMatch] = field(default_factory=list)
    plan: Optional[AlbumPlan] = None

    @property
    def match(self) -> Optional[ReleaseMatch]:
        return self.plan.match if self.plan else None

    @property
    def applicable(self) -> bool:
        """Есть ли что записывать на диск."""
        if self.plan is None:
            return False
        return self.plan.status in APPLICABLE or bool(self.plan.track_plans)


@dataclass
class ApplyResult:
    journal: Optional[Path]
    stats: RunStats
    removed_dirs: int = 0
    applied_groups: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)
    cancelled: bool = False


@dataclass
class Prediction:
    """Прогноз для ещё не скачанного: куда ляжет и с какими тегами."""

    status: str
    match: Optional[ReleaseMatch]
    alternatives: list[ReleaseMatch]
    plan: Optional[AlbumPlan]


EventSink = Callable[[Event], None]


class Clients:
    """Сетевые клиенты, общие для всех прогонов процесса.

    Ограничитель MusicBrainz живёт в клиенте, поэтому один экземпляр
    на процесс означает один лимит на все одновременные операции.
    """

    def __init__(self, config: Config, dead_host_ttl: Optional[float] = None) -> None:
        work = Path(config.work_dir)
        work.mkdir(parents=True, exist_ok=True)
        self.cache = ResponseCache(work / "cache.sqlite", config.network.cache_days)
        self.http = HttpClient(
            user_agent=config.user_agent,
            cache=self.cache,
            timeout=config.network.timeout,
            retries=config.network.retries,
            dead_host_ttl=dead_host_ttl,
        )
        self.mb = MusicBrainzClient(self.http)
        self.lastfm = LastFmClient(self.http, config.credentials.lastfm_api_key)
        self.caa = CoverArtArchiveClient(self.http)
        self.deezer = DeezerClient(self.http)

    def set_lastfm_key(self, key: str) -> None:
        self.lastfm = LastFmClient(self.http, key)

    def close(self) -> None:
        self.http.close()
        self.cache.close()


class Engine:
    """Один прогон: сканирование, разбор, решения, запись."""

    def __init__(
        self,
        config: Config,
        clients: Optional[Clients] = None,
        on_event: Optional[EventSink] = None,
        cancel: Optional[threading.Event] = None,
        choices: Optional[ChoiceStore] = None,
    ) -> None:
        self.config = config
        self._own_clients = clients is None
        self.clients = clients or Clients(config)
        self.on_event = on_event
        self.cancel = cancel or threading.Event()
        self.stats = RunStats()
        # Отпечатки живут один прогон: ошибка AcoustID выключает их только
        # до конца этого прогона, а не до перезапуска процесса.
        self.fingerprinter = Fingerprinter(
            api_key=config.credentials.acoustid_api_key,
            bin_dir=Path(config.bin_dir),
            enabled=config.use_fingerprint,
        )
        self.covers = CoverService(
            self.clients.http, self.clients.caa, self.clients.deezer, config, self.stats
        )
        self.lastfm = self.clients.lastfm if config.use_lastfm else None
        self.identifier = Identifier(
            self.clients.mb, self.lastfm, self.fingerprinter, config, self.stats
        )
        self.choices = (
            choices
            if choices is not None
            else ChoiceStore(
                Path(config.work_dir) / "choices.json", enabled=config.remember_choices
            )
        )
        self._planners: dict[str, Planner] = {}
        self._taken: dict[str, set[str]] = {}

    # --- Жизненный цикл ---------------------------------------------------

    def close(self) -> None:
        self.choices.save()
        if self._own_clients:
            self.clients.close()

    def __enter__(self) -> "Engine":
        return self

    def __exit__(self, *exc_info) -> None:
        self.close()

    # --- Готовность -------------------------------------------------------

    def check(self) -> list[Problem]:
        """Чего не хватает для выбранного режима."""
        fingerprinter = self.fingerprinter if self.config.use_fingerprint else None
        lastfm_enabled = bool(self.clients.lastfm and self.clients.lastfm.enabled)
        return capability_problems(self.config, lastfm_enabled, fingerprinter)

    # --- Сканирование -----------------------------------------------------

    def scan(
        self, root: Optional[Path] = None, files: Optional[Iterable[Path]] = None
    ) -> ScanResult:
        """Читает файлы папки или явного списка."""
        if (root is None) == (files is None):
            raise ValueError("нужен ровно один источник: root или files")
        if root is not None:
            paths = list(iter_audio_files(Path(root), self.config))
        else:
            paths = [Path(p) for p in files]
        total = len(paths)
        self._emit(Event("stage", stage="scan", total=total))

        def progress(index: int, path: Path) -> None:
            self._emit(
                Event("progress", stage="scan", current=index, total=total, message=path.name)
            )

        tracks, unreadable = read_tracks(paths, self.config, progress)
        self._check_cancel()
        self.stats.scanned = len(tracks) + len(unreadable)
        self.stats.unreadable = len(unreadable)
        return ScanResult(tracks=tracks, unreadable=unreadable)

    # --- Разбор -----------------------------------------------------------

    def analyze(self, scan: ScanResult, library_root: Path) -> Iterator[GroupResult]:
        """Группирует и опознаёт. Отдаёт группы по мере готовности."""
        planner = self._planner(library_root)
        candidates = group_tracks(scan.tracks, self.config)
        if self.config.fingerprint_only and not self.config.rename_only:
            self._emit(Event("stage", stage="fingerprint", total=len(candidates)))
            candidates = split_by_fingerprint(candidates, self.identifier)

        total = len(candidates)
        self.stats.groups = total
        self._emit(Event("stage", stage="identify", total=total))
        for index, candidate in enumerate(candidates, start=1):
            self._check_cancel()
            result = self._analyze_one(candidate, planner)
            self._emit(
                Event(
                    "group",
                    stage="identify",
                    current=index,
                    total=total,
                    message=describe(candidate),
                    group=result,
                )
            )
            yield result
        self._report_network()

    def _analyze_one(self, candidate: AlbumCandidate, planner: Planner) -> GroupResult:
        group_id = choice_key(candidate)
        if self.config.rename_only:
            plan = planner.plan(candidate, None, "unsorted")
            plan.reason = "режим только переименования"
            self.stats.unsorted += 1
            return GroupResult(group_id, candidate, "unsorted", plan.reason, [], plan)

        try:
            ranked = self.identifier.identify(candidate)
        except Exception as exc:  # noqa: BLE001
            log.warning("опознание группы %s не удалось: %s", candidate.source_dir, exc)
            self.stats.errors += 1
            plan = planner.plan(candidate, None, "error")
            plan.reason = str(exc)
            return GroupResult(group_id, candidate, "error", plan.reason, [], plan)

        alternatives = ranked[:ALTERNATIVES]
        status, best, reason = classify(ranked, self.config.matching, self.config.assume_yes)
        if status == "ask":
            remembered = remembered_choice(candidate, ranked, self.choices, self.identifier)
            if remembered is None:
                return GroupResult(group_id, candidate, "ask", None, alternatives, None)
            match, was_skip = remembered
            self.choices.applied += 1
            if was_skip:
                status, best, reason = "skipped", None, "пропущено ранее, решение запомнено"
            else:
                status, best, reason = "chosen", match, "выбрано в прошлый раз"
                self.stats.manually_matched += 1
                alternatives = _with_first(alternatives, match)

        if status == "auto":
            self.stats.auto_matched += 1
        elif status in ("skipped", "unsorted"):
            self.stats.unsorted += 1

        plan = planner.plan(candidate, best, status, alternatives=alternatives)
        if reason:
            plan.reason = reason
        return GroupResult(group_id, candidate, status, plan.reason, alternatives, plan)

    # --- Решения ----------------------------------------------------------

    def resolve(
        self,
        group: GroupResult,
        library_root: Path,
        choice: Union[ReleaseMatch, str, None],
        remember: bool = True,
    ) -> GroupResult:
        """Решение по группе: релиз, ID или ссылка MusicBrainz, None для пропуска."""
        candidate = group.candidate
        planner = self._planner(library_root)
        alternatives = list(group.alternatives)

        if choice is None:
            plan = planner.plan(candidate, None, "skipped", alternatives=alternatives)
            plan.reason = "пропущено пользователем"
            if remember:
                self.choices.remember(candidate, None)
                self.choices.save()
            self.stats.unsorted += 1
            return GroupResult(group.group_id, candidate, "skipped", plan.reason, alternatives, plan)

        match = choice if isinstance(choice, ReleaseMatch) else self._fetch_choice(
            choice, candidate, alternatives
        )
        alternatives = _with_first(alternatives, match)
        plan = planner.plan(candidate, match, "chosen", alternatives=alternatives)
        if remember:
            self.choices.remember(candidate, match)
            self.choices.save()
        self.stats.manually_matched += 1
        return GroupResult(group.group_id, candidate, "chosen", None, alternatives, plan)

    def _fetch_choice(
        self, text: str, candidate: AlbumCandidate, alternatives: list[ReleaseMatch]
    ) -> ReleaseMatch:
        release_id = parse_release_id(text)
        if not release_id:
            raise ValueError(f"не похоже на ID или ссылку релиза MusicBrainz: {text}")
        for match in alternatives:
            if match.release_id == release_id:
                return match
        fetched = self.identifier.fetch_release(release_id, candidate)
        if fetched is None:
            raise LookupError(f"релиз {release_id} не найден в MusicBrainz")
        return fetched

    def accept_as_is(self, group: GroupResult, library_root: Path) -> GroupResult:
        """План по собственным тегам файлов: пути по шаблонам, теги не трогаются."""
        planner = self._planner(library_root)
        plan = AlbumPlan(
            candidate=group.candidate,
            match=None,
            status="accepted",
            alternatives=list(group.alternatives),
        )
        plan.reason = "принято по собственным тегам"
        for track in group.candidate.tracks:
            title = (track.tags.title or "").strip()
            artist = (track.tags.artist or track.tags.albumartist or "").strip()
            if not title or not artist:
                raise ValueError(f"у файла {track.path.name} нет исполнителя или названия")
            target = planner.claim_target(
                own_tags_target(Path(library_root), self.config, track), track.path
            )
            plan.track_plans.append(
                TrackPlan(track=track, target_path=target, new_tags=track.tags, changes={})
            )
        return GroupResult(
            group.group_id, group.candidate, "accepted", plan.reason, plan.alternatives, plan
        )

    def tidy_names(self, group: GroupResult, library_root: Path) -> GroupResult:
        """Чистые имена для неопознанной группы. Файлы остаются в своей папке."""
        tidy_config = copy.deepcopy(self.config)
        tidy_config.rename_only = True
        tidy_config.behavior.move_unmatched = False
        planner = Planner(
            Path(library_root), tidy_config, None, None, self.stats,
            taken=self._taken_for(library_root),
        )
        plan = planner.plan(group.candidate, None, group.status)
        plan.reason = group.reason
        return GroupResult(
            group.group_id, group.candidate, group.status, group.reason, group.alternatives, plan
        )

    def predict(self, tracks: list[Track], library_root: Path) -> Prediction:
        """Прогноз для файлов, которых ещё нет: только текстовый поиск."""
        candidates = group_tracks(tracks, self.config)
        if not candidates:
            return Prediction("unsorted", None, [], None)
        candidate = max(candidates, key=lambda c: c.size)
        ranked = self._text_identifier().identify(candidate)
        status, best, _ = classify(ranked, self.config.matching, assume_yes=False)
        if best is None:
            return Prediction(status, None, ranked[:ALTERNATIVES], None)
        planner = Planner(Path(library_root), self.config, self.covers, self.lastfm, self.stats)
        plan = planner.plan(candidate, best, status, alternatives=ranked[:ALTERNATIVES])
        return Prediction(status, best, ranked[:ALTERNATIVES], plan)

    def _text_identifier(self) -> Identifier:
        # У ещё не скачанного файла нет звука: отпечаток считать не из чего.
        text_config = copy.deepcopy(self.config)
        text_config.fingerprint_only = False
        text_config.use_fingerprint = False
        return Identifier(self.clients.mb, self.lastfm, None, text_config, self.stats)

    # --- Запись -----------------------------------------------------------

    def apply(
        self,
        groups: Iterable[GroupResult],
        library_root: Path,
        protect: Iterable[Path] = (),
    ) -> ApplyResult:
        """Записывает планы групп с журналом. Отмена проверяется между группами."""
        root = Path(library_root)
        todo = [group for group in groups if group.applicable]
        journal = Journal(Path(self.config.work_dir), enabled=not self.config.dry_run)
        journal_path = journal.start(root) if not self.config.dry_run else None
        applier = Applier(root, self.config, journal, self.covers, self.stats)
        result = ApplyResult(journal=journal_path, stats=self.stats)
        touched: list[Path] = []
        total = len(todo)
        self._emit(Event("stage", stage="apply", total=total))
        try:
            for index, group in enumerate(todo, start=1):
                if self.cancel.is_set():
                    result.cancelled = True
                    break
                plan = group.plan
                absent = [str(tp.track.path) for tp in plan.track_plans if not tp.track.path.exists()]
                if absent:
                    result.missing.extend(absent)
                    self.stats.errors += 1
                    self._emit(
                        Event("warning", stage="apply",
                              message=f"{describe(group.candidate)}: файлы не найдены ({len(absent)})")
                    )
                    continue
                touched.extend(tp.track.path.parent for tp in plan.track_plans if tp.moves)
                applier.apply(plan)
                result.applied_groups.append(group.group_id)
                self._emit(
                    Event("progress", stage="apply", current=index, total=total,
                          message=describe(group.candidate))
                )
            result.removed_dirs = applier.cleanup_empty_dirs(only=touched, protect=list(protect))
        finally:
            journal.close()
        return result

    # --- Вспомогательное --------------------------------------------------

    def _taken_for(self, library_root: Path) -> set[str]:
        key = os.path.normcase(os.path.abspath(str(library_root)))
        return self._taken.setdefault(key, set())

    def _planner(self, library_root: Path) -> Planner:
        key = os.path.normcase(os.path.abspath(str(library_root)))
        planner = self._planners.get(key)
        if planner is None:
            planner = Planner(
                Path(library_root), self.config, self.covers, self.lastfm, self.stats,
                taken=self._taken_for(library_root),
            )
            self._planners[key] = planner
        return planner

    def _emit(self, event: Event) -> None:
        if not self.on_event:
            return
        try:
            self.on_event(event)
        except Exception:  # noqa: BLE001
            log.exception("обработчик события упал")

    def _check_cancel(self) -> None:
        if self.cancel.is_set():
            raise Cancelled()

    def _report_network(self) -> None:
        if self.fingerprinter.api_error:
            self._emit(Event("warning", message=f"AcoustID: {self.fingerprinter.api_error}"))
        dead = self.clients.http.dead_hosts
        if dead:
            self._emit(
                Event("warning", message="Не отвечали и были пропущены: " + ", ".join(sorted(dead)))
            )


def describe(candidate: AlbumCandidate) -> str:
    """Короткое имя группы для прогресса и предупреждений."""
    artist = candidate.guessed_artist or "исполнитель неизвестен"
    if candidate.guessed_album:
        what = candidate.guessed_album
    elif candidate.size == 1 and candidate.tracks[0].tags.title:
        what = candidate.tracks[0].tags.title
    else:
        what = candidate.source_dir.name
    return f"{artist} - {what}"


def parse_release_id(text: str) -> Optional[str]:
    """ID релиза из голого UUID или ссылки musicbrainz.org/release/<id>."""
    text = (text or "").strip()
    found = _MBID_RE.search(text)
    if not found:
        return None
    mbid = found.group(0).lower()
    if "/" in text and f"/release/{mbid}" not in text.lower():
        # Ссылка на другую сущность: исполнителя, запись, релиз-группу.
        return None
    return mbid


def own_tags_target(root: Path, config: Config, track: Track) -> Path:
    """Путь в библиотеке по собственным тегам файла и шаблонам из конфига."""
    tags = track.tags
    paths = config.paths
    values = {
        "albumartist": tags.albumartist or tags.artist or "Unknown Artist",
        "artist": tags.artist or tags.albumartist or "Unknown Artist",
        "album": tags.album or "",
        "title": tags.title or "Unknown Title",
        "year": tags.year or "",
        "date": tags.date or "",
        "track": tags.tracknumber,
        "disc": tags.discnumber,
        "genre": tags.genre or "",
        "albumtype": tags.albumtype or "",
        "country": tags.country or "",
        "label": tags.label or "",
        "catalognumber": tags.catalognumber or "",
    }
    if tags.album:
        dir_template = paths.album_dir
        if not tags.tracknumber:
            file_template = paths.loose_file
        elif (tags.disctotal or 1) > 1:
            file_template = paths.multidisc_file
        else:
            file_template = paths.track_file
    else:
        dir_template, file_template = paths.loose_dir, paths.loose_file
    return build_target(root, dir_template, file_template, values, track.ext)


def journals(config: Config) -> list[Path]:
    """Журналы прогонов, от старых к новым."""
    return list_journals(Path(config.work_dir))


def undo_run(config: Config, journal: Path, dry_run: bool = False) -> dict[str, int]:
    """Откатывает прогон по журналу. Счётчики: moves, tags, covers, dirs, errors."""
    return undo_journal(Path(journal), Path(config.work_dir), dry_run=dry_run)


def _with_first(alternatives: list[ReleaseMatch], match: ReleaseMatch) -> list[ReleaseMatch]:
    """Список альтернатив, где выбранный релиз стоит первым."""
    rest = [m for m in alternatives if m.release_id != match.release_id]
    return [match] + rest[: ALTERNATIVES - 1]
```

Неиспользуемые импорты (`ResponseCache` используется в `Clients`, `HttpClient` тоже) оставить только те, что реально нужны; flake-проверки в проекте нет, но мусор не оставлять.

- [ ] **Step 5: Run tests to verify they pass**

Run: `.\.venv\Scripts\python.exe -m pytest tests -q`
Expected: все тесты проходят.

- [ ] **Step 6: Commit**

```bash
git add musictidy/planner.py musictidy/engine.py tests/test_engine.py
git commit -m "Add engine: step-by-step run API without console"
```

---

### Task 5: Документация и финальная проверка

**Files:**
- Modify: `README.md` (новый раздел перед «Тесты»), `docs/specs/2026-09-08-music-tidy-design.md` (пункт в «Отличия реализации»)

- [ ] **Step 1: README**

Добавить раздел:

````markdown
## Использование как библиотеки

С версии 1.1 music-tidy ставится пакетом (`pip install -e .`) и даёт пошаговый
API без консоли: `musictidy.engine`. На нём работает GUI My Music.

```python
from pathlib import Path
from musictidy.config import Config
from musictidy.engine import Engine

config = Config(work_dir=Path("work"), bin_dir=Path("tools"))
config.dry_run = False
with Engine(config, on_event=print) as engine:
    scan = engine.scan(files=[Path("E:/Music/_inbox/track.opus")])
    groups = list(engine.analyze(scan, Path("E:/Music")))
    ready = [g for g in groups if g.status == "auto"]
    result = engine.apply(ready, Path("E:/Music"), protect=[Path("E:/Music/_inbox")])
```

Спорные группы (`status == "ask"`) решаются через `engine.resolve(group, root, choice)`,
где `choice` это релиз из `group.alternatives`, ID или ссылка релиза MusicBrainz,
либо `None` для пропуска. Решение запоминается так же, как в CLI.
````

- [ ] **Step 2: Spec of music-tidy**

В `docs/specs/2026-09-08-music-tidy-design.md` в конец списка «Отличия реализации от плана» добавить пункт 18:

```markdown
18. **Библиотека для GUI (1.1).** Пакет ставится через pyproject, рабочая папка и
    папка fpcalc настраиваются, пошаговый API `musictidy.engine` используется
    приложением My Music. Логика решений вынесена в `decisions.py` и общая с CLI.
```

- [ ] **Step 3: Full verification**

Run: `.\.venv\Scripts\python.exe -m pytest tests -q`
Expected: все тесты проходят (216 старых и новые).

Run: `.\.venv\Scripts\python.exe music_tidy.py --path tests --rename-only`
Expected: CLI работает как раньше (просмотр, ничего не меняется).

Run: `git grep -n "—"`
Expected: пусто.

- [ ] **Step 4: Commit**

```bash
git add README.md docs/specs/2026-09-08-music-tidy-design.md
git commit -m "Document library usage of music-tidy"
```
