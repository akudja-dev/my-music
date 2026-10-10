# План 3d: экран «Организация», решения и входящие

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Экран «Организация» получает вкладку «Требует решения» (список спорных групп 320 px и панель решения: файлы с текущими тегами и прослушиванием, до пяти кандидатов со скором и разбивкой, сопоставление «файл - трек релиза» с расхождением длительностей; выбрать, пропустить, указать релиз, открыть в MusicBrainz; клавиши 1-5, Enter, S, стрелки; тост «Отменить») и вкладку «Входящие» (файлы с тегами, длительностью, источником и причиной; опознать заново, по отпечатку, указать релиз, принять как есть, прослушать, показать в проводнике, в корзину). Бэкенд получает недостающее «указать релиз» для входящих и держит решения в согласии с действиями во входящих и откатом.

**Architecture:** Бэкенд: `OrganizerService.assign` и `POST /api/organize/inbox/assign`; действия входящих закрывают решения, чьи файлы ушли; откат прогона снова открывает решение, если вернул его файлы. Фронтенд: `api/organize.ts` (типы и хуки), `stores/organizer.ts` (занятость организатора из событий), чистые функции `features/organize/labels.ts` (тон и разбивка скора, факты о релизе, сопоставление файлов, разбор ID MusicBrainz, помощники входящих), общие части (кандидат, сопоставление, диалог релиза, файлы группы, тост с откатом), вкладки `DecisionsTab` и `InboxTab`, страница `OrganizePage`. Вкладки «Разбор папки» и «Журнал» добавит план 3e.

**Tech Stack:** React 19, TypeScript 6, @tanstack/react-query 5, zustand 5, shadcn/ui (Tabs, Popover, Dialog, AlertDialog, DropdownMenu, Checkbox, Tooltip, Skeleton), lucide-react, sonner, Vitest 5 + Testing Library; бэкенд FastAPI, pytest, music-tidy.

**Spec:** `docs/superpowers/specs/2026-10-10-my-music-design.md`: раздел 4 («Вкладки», «Решение по спорной группе», «Входящие», «Журнал»: откат), раздел 5 («Экраны»: Организация; «Взаимодействие и доступность»: клавиши решения), раздел 6 (API организации, ошибки).

**Окружение:** планы 3a, 3b, 3c выполнены. Команды фронтенда из `app\`: `pnpm test`, `pnpm build`, `pnpm lint`, `pnpm gen:api`. Бэкенд из `backend\`: `.venv\Scripts\python.exe -m pytest -q`.

## Global Constraints

- Вкладки организации: «Требует решения» (счётчик), «Входящие» (счётчик); «Разбор папки» и «Журнал» появятся в плане 3e.
- «Требует решения» в две колонки: список 320 px и панель решения. В панели файлы (имена, текущие теги, длительности, прослушивание) и до 5 кандидатов (обложка, исполнитель и альбом, год и год оригинала, страна, тип, статус, число треков, скор с разбивкой), сопоставление «файл - трек релиза» с расхождением длительностей, несопоставленные подсвечены.
- Действия решения: выбрать, пропустить (запоминается), указать релиз (ссылка или ID MusicBrainz), открыть в MusicBrainz. Клавиши: 1-5 кандидат, Enter подтвердить, S пропустить, стрелки по группам. Для групп из загрузок выбор применяется сразу, тост «Отменить».
- Скор: цвет по порогам `organize.auto_accept` (0.85) и `organize.ask_below` (0.55) из настроек, всегда с иконкой и процентом.
- Расхождение длительностей больше 7 с (допуск music-tidy `duration_tolerance`) подсвечивается текстом и иконкой.
- Входящие: файлы с тегами, длительностью, источником (из истории загрузок) и причиной; действия: опознать заново (в том числе только по отпечатку), указать релиз, принять как есть (недоступно, если у файла нет исполнителя или названия), прослушать, показать в проводнике, в корзину (с подтверждением, `send2trash`).
- API: `GET /organize/decisions`, `GET /organize/decisions/{gid}`, `POST /organize/decisions/{gid}/resolve`, `GET /organize/inbox`, `POST /organize/inbox/{reidentify|accept|assign|trash}`, `POST /organize/journals/{name}/undo`. События: `decisions`, `inbox`, `journals`, `organizer`, `organizer_progress`.
- Статус иконкой и текстом; иконочные кнопки с `aria-label` и подсказкой; скелетоны для загрузки дольше 300 мс; пустые состояния с пояснением и действием; у каждой сетки явные колонки (`grid-cols-*`, страж `src/test/layout.test.ts`).
- Тексты по-русски, без длинного тире и эмодзи; коммиты с `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Решение применили по ошибке: «Отменить» в тосте откатывает прогон, группа возвращается в «Требует решения». Тесты: `test_undo_reopens_decision` (Task 1), `toastWithUndo` (Task 3), `DecisionsTab` (Task 4).
2. Клавиши решения не мешают вводу: в поле «Указать релиз» цифры и S печатаются, Enter отправляет диалог, а не выбранного кандидата. Тест: `DecisionsTab` (Task 4).
3. Принято последнее решение: панель не показывает ошибку на исчезнувшую группу; выбор переходит к следующей, без групп остаётся пустое состояние. Тест: `DecisionsTab` (Task 4).
4. Файл во входящих без исполнителя или названия: «Принять как есть» недоступно и объясняет почему; если файл ждал решения и его разобрали из входящих (принять, указать релиз, в корзину), решение закрывается. Тесты: `InboxTab` (Task 5), `test_inbox_action_settles_pending_decision` (Task 1).
5. В «Указать релиз» вставили ссылку на исполнителя или запись MusicBrainz: кнопка неактивна и объясняет, что нужна ссылка на релиз; бэкенд отвечает 422 на такой текст. Тесты: `parseReleaseId` (Task 2), `ReleaseDialog` (Task 3), `test_inbox_assign` (Task 1).

---

### Task 1: Бэкенд: «указать релиз» для входящих, решения в согласии с входящими и откатом

**Files:**
- Modify: `backend/mymusic/organize/dto.py` (модель `AssignRequest`)
- Modify: `backend/mymusic/organize/store.py` (`DecisionStore.closed`)
- Modify: `backend/mymusic/organize/service.py` (`assign`, `_assign`, `_settle_decisions`, `_reopen_decisions`, подпись задачи организации загрузки)
- Modify: `backend/mymusic/api/organize_api.py` (маршрут `POST /organize/inbox/assign`)
- Test: `backend/tests/test_organizer.py`, `backend/tests/test_api_organize.py`

**Interfaces:**
- Consumes: `Engine.resolve(group, root, text)` (строка: ID или ссылка MusicBrainz, `LookupError`, если релиз не найден), `parse_release_id` из `musictidy.engine`, `group_tracks`, `choice_key`, `planned_moves`, `record_journal`, `update_items`, `_refresh_job`, `_set_job`.
- Produces:
  - `AssignRequest(PathsRequest)`: `paths: list[str]`, `release: str`.
  - `OrganizerService.assign(paths, release) -> Future[dict]` с `{"journal", "moved", "errors"}`; `ValueError`, если `release` не ID и не ссылка на релиз (проверка до файлов).
  - `POST /api/organize/inbox/assign` -> `AcceptResult` (`journal`, `moved`, `errors`); 422 на текст без ID релиза.
  - `DecisionStore.closed() -> list[DecisionRecord]` (состояния `resolved`, `skipped`).
  - Принять как есть, указать релиз, корзина и повторное опознание закрывают ожидающие решения, все файлы которых ушли из входящих (событие `decisions`, задание пересчитывает `organize_state`).
  - Откат прогона снова открывает решённые группы, все файлы которых вернулись (событие `decisions`, задание получает `needs_decision`).
  - Задача организации загрузки называется «Организация «<название задания>»» в событии `organizer`.

- [ ] **Step 1: Write the failing tests**

**Edit:** `backend/tests/test_organizer.py`: добавить в конец файла.

```python
MBID = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"


def test_assign_release_moves_inbox_file(org):
    org.fake.fetched[MBID] = release(MBID, "Meddle", track_title="Echoes", date="1971")
    path = put_audio(org.silence, org.inbox, "e.mp3", TagSet(title="Echoes", artist=PF))
    result = org.service.assign([str(path)], f"https://musicbrainz.org/release/{MBID}").result(10)
    assert result["moved"] == 1 and result["errors"] == [] and result["journal"]
    assert target(org, PF, "Meddle (1971)", "01 - Echoes.mp3").exists() and not path.exists()
    assert org.service.runs.get(result["journal"]).source == "inbox"


def test_assign_checks_release_text_and_reports_unknown_release(org):
    path = put_audio(org.silence, org.inbox, "e.mp3", TagSet(title="Echoes", artist=PF))
    with pytest.raises(ValueError):
        org.service.assign([str(path)], f"https://musicbrainz.org/artist/{MBID}")
    result = org.service.assign([str(path)], MBID).result(10)
    assert result["moved"] == 0 and "не найден" in result["errors"][0]
    assert path.exists()


def test_inbox_action_settles_pending_decision(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, (path,) = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    assert len(org.service.list_decisions()) == 1
    org.service.accept([str(path)]).result(10)
    assert org.service.list_decisions() == []
    assert org.jobs.job(job_id).organize_state == "done"
    assert any(e["type"] == "decisions" and e["data"] == {"count": 0} for e in org.events)


def test_undo_reopens_decision(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, (path,) = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    result = org.service.resolve_decision(group_id, ChoiceRequest(kind="release", value="r2")).result(10)
    org.service.undo(result.journal, dry_run=False).result(10)
    assert path.exists()
    assert [decision.group_id for decision in org.service.list_decisions()] == [group_id]
    assert org.jobs.job(job_id).organize_state == "needs_decision"


def test_organizer_task_names_the_job(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    job_id, _ = add_job(org, [("Dogs", PF)])
    org.service.enqueue_job(job_id).result(10)
    assert any(e["type"] == "organizer" and e["data"]["task"] == "Организация «Dogs»" for e in org.events)
```

**Edit:** `backend/tests/test_api_organize.py`: добавить перед `def test_runs_endpoints`.

```python
def test_inbox_assign(client, ctx, lib, silence_files):
    mbid = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"
    fake = TitleIdentifier()
    fake.fetched[mbid] = release(mbid, "Meddle", track_title="Echoes", date="1971")
    ctx.organizer.engine_factory = engine_factory(fake)
    path = put_audio(silence_files["mp3"], lib / "_inbox", "e.mp3", TagSet(title="Echoes", artist=PF))
    bad = client.post("/api/organize/inbox/assign", json={"paths": [str(path)], "release": "Meddle"})
    assert bad.status_code == 422
    assigned = client.post("/api/organize/inbox/assign", json={"paths": [str(path)], "release": mbid}).json()
    assert assigned["moved"] == 1 and assigned["errors"] == [] and assigned["journal"]
    assert (lib / PF / "Meddle (1971)" / "01 - Echoes.mp3").exists()


```

- [ ] **Step 2: Run tests to verify they fail**

Run (из `backend\`): `.venv\Scripts\python.exe -m pytest -q tests/test_organizer.py tests/test_api_organize.py`
Expected: FAIL: у `OrganizerService` нет `assign`, решение не закрывается и не открывается снова, подпись задачи другая, маршрута `/api/organize/inbox/assign` нет (404 вместо 422).

- [ ] **Step 3: Модель запроса и закрытые решения в хранилище**

**Edit:** `backend/mymusic/organize/dto.py`: после класса `ReidentifyRequest` добавить:

```python
class AssignRequest(PathsRequest):
    release: str = Field(min_length=1)
```

**Edit:** `backend/mymusic/organize/store.py`: в `DecisionStore` после `pending_for_job` добавить:

```python
    def closed(self) -> list[DecisionRecord]:
        rows = self.db.query("SELECT * FROM decisions WHERE state IN ('resolved', 'skipped') ORDER BY created_at")
        return [self._record(row) for row in rows]
```

- [ ] **Step 4: Сервис: указать релиз, закрыть и снова открыть решения, подпись задачи**

**Edit:** `backend/mymusic/organize/service.py`:

1. Импорт движка:

```python
from musictidy.engine import Clients, Engine, GroupResult, describe, journals, parse_release_id, undo_run
```

2. В `organize_files` перед строкой `self.bus.publish("inbox", {})` добавить:

```python
        self._settle_decisions(files)
```

3. `enqueue_job` целиком:

```python
    def enqueue_job(self, job_id: str) -> Future:
        job = self.jobs.job(job_id)
        label = f"Организация «{job.title}»" if job else "Организация загрузки"
        return self.queue.submit(PRIORITY_DOWNLOAD, label, lambda: self._organize_job(job_id))
```

4. В `_accept` после `self.update_items(moves, applied)` добавить:

```python
        self._settle_decisions(files)
```

5. `trash` целиком:

```python
    def trash(self, paths: Iterable[str]) -> int:
        from send2trash import send2trash

        files = self._inbox_paths(paths)
        for path in files:
            send2trash(str(path))
        self._settle_decisions(files)
        self.bus.publish("inbox", {})
        return len(files)
```

6. После `trash` добавить:

```python
    def assign(self, paths: Iterable[str], release: str) -> Future:
        """Файлы входящих по указанному релизу MusicBrainz: каждая их группа сопоставляется с ним."""
        if parse_release_id(release) is None:
            raise ValueError("нужна ссылка или ID релиза MusicBrainz, а не исполнителя или записи")
        files = self._inbox_paths(paths)
        return self.queue.submit(PRIORITY_USER, "Указанный релиз", lambda: self._assign(files, release))

    def _assign(self, files: list[Path], release: str) -> dict[str, Any]:
        root, inbox = self.library()
        config = self.config(for_downloads=False)
        resolved: list[GroupResult] = []
        errors: list[str] = []
        with self.engine(config) as engine:
            scan = engine.scan(files=files)
            for candidate in group_tracks(scan.tracks, config):
                group = GroupResult(choice_key(candidate), candidate, "unsorted")
                try:
                    resolved.append(engine.resolve(group, root, release))
                except Exception as exc:  # noqa: BLE001
                    errors.append(str(exc))
            moves = planned_moves(resolved)
            result = engine.apply(resolved, root, protect=[inbox])
        applied = set(result.applied_groups)
        journal = self.record_journal(result, source="inbox", job_id=None, title="Указанный релиз", root=root)
        self.update_items(moves, applied)
        self._settle_decisions(files)
        self.bus.publish("inbox", {})
        return {"journal": journal, "moved": result.stats.files_moved, "errors": errors}

    def _settle_decisions(self, files: Iterable[Path]) -> None:
        """Решения, чьи файлы разобрали иначе (принять, релиз, корзина), больше не ждут выбора."""
        gone = {_norm(path) for path in files if not Path(path).exists()}
        if not gone:
            return
        settled = [record for record in self.decisions.pending()
                   if any(_norm(path) in gone for path in record.files)
                   and not any(Path(path).exists() for path in record.files)]
        for record in settled:
            self.decisions.set_state(record.group_id, "resolved")
            self._cache.pop(record.group_id, None)
            if record.job_id:
                self._refresh_job(record.job_id)
        if settled:
            self.bus.publish("decisions", {"count": len(self.decisions.pending())})
```

7. В `_undo` после блока `if record is not None and record.job_id: self._after_undo(path, record.job_id)` добавить:

```python
        self._reopen_decisions(path)
```

8. После `_after_undo` добавить:

```python
    def _reopen_decisions(self, journal: Path) -> None:
        """Откат вернул файлы решённой группы во входящие: группа снова ждёт выбора."""
        back = {_norm(entry["src"]) for entry in read_entries(journal)
                if entry.get("op") == "move" and entry.get("src")}
        reopened = [record for record in self.decisions.closed()
                    if record.files and all(_norm(path) in back and Path(path).is_file() for path in record.files)]
        for record in reopened:
            self.decisions.set_state(record.group_id, "pending")
            if record.job_id:
                self._set_job(record.job_id, "needs_decision")
        if reopened:
            self.bus.publish("decisions", {"count": len(self.decisions.pending())})
```

- [ ] **Step 5: Маршрут**

**Edit:** `backend/mymusic/api/organize_api.py`:

1. В импорте моделей из `..organize.dto` добавить `AssignRequest` после `ApplyDTO`.
2. После маршрута `accept` добавить:

```python
@router.post("/organize/inbox/assign", response_model=AcceptResult)
def assign(request: AssignRequest, ctx: AppContext = Depends(get_ctx)) -> AcceptResult:
    return AcceptResult(**_call(lambda: ctx.organizer.assign(request.paths, request.release).result(timeout=WAIT)))
```

- [ ] **Step 6: Run tests to verify they pass**

Run (из `backend\`): `.venv\Scripts\python.exe -m pytest -q`
Expected: PASS, весь набор (страж схем событий проверяет новые события `decisions` и `organizer`).

- [ ] **Step 7: Commit**

```bash
git add backend/mymusic backend/tests
git commit -m "Assign a MusicBrainz release to inbox files and keep decisions in step with inbox actions and undo" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Данные организации: API, события, занятость организатора, подписи

**Files:**
- Create: `app/src/api/organize.ts`, `app/src/stores/organizer.ts`, `app/src/lib/release.ts`, `app/src/features/organize/labels.ts`
- Modify: `app/src/api/schema.d.ts` (генерация), `app/src/api/queries.ts` (ключи), `app/src/app/useEventSync.ts` (целиком), `app/src/lib/format.ts` (`DISCS`, `capitalize`), `app/src/features/download/prediction.ts` (целиком), `app/src/features/queue/status.ts` (общий `capitalize`), `app/src/test/fixtures.ts` (фабрики организации)
- Test: `app/src/features/organize/labels.test.ts`, `app/src/api/organize.test.tsx`, `app/src/app/useEventSync.test.tsx` (целиком)

**Interfaces:**
- Consumes: `api`, `call` (`@/api/client`); `keys`, `useBackendReady`, `useSettings` (`@/api/queries`); `Candidate` (`@/api/downloads`); `DecisionSummary`, `Schema`, `EventPayloads` (`@/api/types`); `StatusTone`; `countLabel`, `TRACKS`; фикстуры `makeCandidate`, `makeDecision`.
- Produces:
  - `api/organize.ts`: типы `Group`, `GroupFile`, `TrackRef`, `InboxFile`, `Choice`, `IdentifyMode` (`"normal" | "fingerprint_only" | "rename_only"`), `MoveResult` (`journal`, `moved`, `errors`), реэкспорт `Candidate`; хуки `useDecision(groupId | null)`, `useResolveDecision()` (`mutateAsync({ groupId, choice })` -> `{ group, journal }`, группа сразу уходит из `keys.decisions`), `useInbox()`, `useReidentify()` (`{ paths, mode }`), `useAcceptAsIs()` (`paths`), `useAssignRelease()` (`{ paths, release }`), `useTrash()` (`paths` -> `{ trashed }`); функция `undoRun(name, dryRun = false)`.
  - `keys.decision(groupId)`, `keys.inbox`, `keys.journals`.
  - `stores/organizer.ts`: `useOrganizer` с полями `busy`, `task`, `queued`, `progress` (`{ task, stage, current, total, message } | null`) и методами `setBusy(event)`, `setProgress(event)`.
  - `useEventSync`: `inbox` перечитывает входящие и историю, `journals` перечитывает журнал, `organizer` и `organizer_progress` пишут в `useOrganizer`.
  - `lib/release.ts`: `releaseYear(candidate) -> string | null`.
  - `lib/format.ts`: `DISCS`, `capitalize(text)`.
  - `features/organize/labels.ts`: `DURATION_TOLERANCE = 7`, `type Thresholds = { autoAccept; askBelow }`, `DEFAULT_THRESHOLDS`, `type ScoreTone`, `scoreTone(score, thresholds?)`, `type BreakdownRow = { key; label; value; signed }`, `breakdownRows(breakdown)`, `formatSigned(value)`, `candidateFacts(candidate) -> string[]`, `trackNumber(track)`, `formatDiff(seconds)`, `type MappingRow = { file; track; diff; far }`, `mapFiles(files, candidate) -> { rows, missing }`, `fileTags(file)`, `inboxTitle(file)`, `canAcceptAsIs(file)`, `inboxMatches(file, query)`, `sourceHost(url | null) -> string | null`, `parseReleaseId(text) -> string | null`.
  - Фикстуры: `makeGroupFile`, `makeTrackRef`, `makeGroup`, `makeInboxFile`.

- [ ] **Step 1: Типы API из бэкенда**

Run (из `app\`): `pnpm gen:api`
Expected: `schema.d.ts обновлён`, в нём появились `AssignRequest` и путь `/api/organize/inbox/assign`.

- [ ] **Step 2: Фикстуры организации**

**Edit:** `app/src/test/fixtures.ts`:

1. После строки `import type { DecisionSummary, Job, JobItem, Settings } from "@/api/types"` добавить:

```ts
import type { Group, GroupFile, InboxFile, TrackRef } from "@/api/organize"
```

2. В конец файла добавить:

```ts
export function makeGroupFile(overrides: Partial<GroupFile> = {}): GroupFile {
  return {
    path: "C:\\Music\\_inbox\\Band - Song.opus",
    name: "Band - Song.opus",
    title: "Song",
    artist: "Band",
    album: null,
    tracknumber: null,
    duration: 215,
    has_art: true,
    ...overrides,
  }
}

export function makeTrackRef(overrides: Partial<TrackRef> = {}): TrackRef {
  return { position: 1, disc: 1, title: "Song", length: 214, artist: "Band", ...overrides }
}

export function makeGroup(overrides: Partial<Group> = {}): Group {
  const mapping = [{ file_index: 0, track_index: 0, duration_diff: 1 }]
  return {
    group_id: "g1",
    status: "ask",
    reason: null,
    title: "Band - Album",
    source_dir: "C:\\Music\\_inbox",
    files: [makeGroupFile()],
    alternatives: [
      makeCandidate({ release_id: "r1", title: "Album", score: 0.72, tracks: [makeTrackRef()], mapping }),
      makeCandidate({ release_id: "r2", title: "Album (Deluxe)", score: 0.64, tracks: [makeTrackRef()], mapping }),
    ],
    match: null,
    plan: null,
    applicable: false,
    applied: false,
    job_id: "j1",
    ...overrides,
  }
}

export function makeInboxFile(overrides: Partial<InboxFile> = {}): InboxFile {
  return {
    path: "C:\\Music\\_inbox\\Band - Song.opus",
    relative: "Band - Song.opus",
    name: "Band - Song.opus",
    title: "Song",
    artist: "Band",
    album: null,
    duration: 215,
    size: 3_400_000,
    has_art: true,
    modified: "2026-10-10T12:00:00",
    job_id: "j1",
    source_url: "https://www.youtube.com/watch?v=x",
    note: "релиз не найден",
    pending_decision: null,
    ...overrides,
  }
}
```

- [ ] **Step 3: Write the failing tests**

**File:** `app/src/features/organize/labels.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { makeCandidate, makeGroupFile, makeInboxFile, makeTrackRef } from "@/test/fixtures"
import {
  breakdownRows,
  canAcceptAsIs,
  candidateFacts,
  fileTags,
  formatDiff,
  formatSigned,
  inboxMatches,
  inboxTitle,
  mapFiles,
  parseReleaseId,
  scoreTone,
  sourceHost,
  trackNumber,
} from "./labels"

describe("скор", () => {
  it("цвет по порогам настроек", () => {
    expect(scoreTone(0.9)).toBe("success")
    expect(scoreTone(0.85)).toBe("success")
    expect(scoreTone(0.6)).toBe("warning")
    expect(scoreTone(0.4)).toBe("destructive")
    expect(scoreTone(0.8, { autoAccept: 0.75, askBelow: 0.5 })).toBe("success")
  })

  it("разбивка по порядку, нулевая поправка скрыта, незнакомое в конце", () => {
    const rows = breakdownRows({ zeta: 0.2, bonus: 0, artist: 1, count: 0.5 })
    expect(rows.map((row) => row.label)).toEqual(["Число треков", "Исполнитель", "zeta"])
    expect(breakdownRows({ bonus: -0.05 })).toEqual([{ key: "bonus", label: "Поправка", value: -0.05, signed: true }])
    expect(formatSigned(-0.05)).toBe("-5%")
    expect(formatSigned(0.1)).toBe("+10%")
  })
})

describe("кандидат", () => {
  it("год с оригиналом, страна, тип, статус, треки и диски", () => {
    const candidate = makeCandidate({ year: 2011, original_year: 1977, disc_count: 2, track_count: 12 })
    expect(candidateFacts(candidate)).toEqual(["2011 (оригинал 1977)", "GB", "Альбом", "Официальный", "12 треков", "2 диска"])
    const bare = makeCandidate({ year: null, country: null, albumtype: "EP", status: null, track_count: 0 })
    expect(candidateFacts(bare)).toEqual(["EP"])
  })

  it("номер трека и разница длительностей", () => {
    expect(trackNumber(makeTrackRef({ position: 7 }))).toBe("7")
    expect(trackNumber(makeTrackRef({ position: 7, disc: 2 }))).toBe("2-7")
    expect(formatDiff(1.5)).toBe("+1,5\u00a0с")
    expect(formatDiff(-12)).toBe("-12\u00a0с")
    expect(formatDiff(0)).toBe("0\u00a0с")
  })

  it("сопоставление: пары, далёкая длительность, файл без трека, трек без файла", () => {
    const files = [makeGroupFile({ path: "a" }), makeGroupFile({ path: "b" }), makeGroupFile({ path: "c" })]
    const tracks = [
      makeTrackRef({ position: 1, title: "One" }),
      makeTrackRef({ position: 2, title: "Two" }),
      makeTrackRef({ position: 3, title: "Three" }),
    ]
    const candidate = makeCandidate({
      tracks,
      mapping: [
        { file_index: 0, track_index: 0, duration_diff: 1.5 },
        { file_index: 1, track_index: 2, duration_diff: -12 },
      ],
    })
    const { rows, missing } = mapFiles(files, candidate)
    expect(rows.map((row) => [row.track?.title ?? null, row.diff, row.far])).toEqual([
      ["One", 1.5, false],
      ["Three", -12, true],
      [null, null, false],
    ])
    expect(missing.map((track) => track.title)).toEqual(["Two"])
  })
})

describe("входящие", () => {
  it("название, теги, право принять как есть, поиск", () => {
    expect(inboxTitle(makeInboxFile({ title: null, name: "x.opus" }))).toBe("x.opus")
    expect(fileTags(makeGroupFile({ artist: "Band", title: "Song", album: "LP" }))).toBe("Band · Song · LP")
    expect(fileTags(makeGroupFile({ artist: null, title: null, album: null }))).toBe("Без тегов")
    expect(canAcceptAsIs(makeInboxFile())).toBe(true)
    expect(canAcceptAsIs(makeInboxFile({ artist: " " }))).toBe(false)
    expect(inboxMatches(makeInboxFile({ artist: "Pink Floyd" }), "  floyd ")).toBe(true)
    expect(inboxMatches(makeInboxFile({ name: "Track 01.opus", title: null }), "track")).toBe(true)
    expect(inboxMatches(makeInboxFile(), "zzz")).toBe(false)
    expect(sourceHost("https://www.youtube.com/watch?v=x")).toBe("youtube.com")
    expect(sourceHost(null)).toBeNull()
    expect(sourceHost("не ссылка")).toBeNull()
  })
})

describe("parseReleaseId", () => {
  const id = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"

  it("UUID и ссылка на релиз подходят, другие сущности и текст нет", () => {
    expect(parseReleaseId(` ${id.toUpperCase()} `)).toBe(id)
    expect(parseReleaseId(`https://musicbrainz.org/release/${id}`)).toBe(id)
    expect(parseReleaseId(`https://musicbrainz.org/artist/${id}`)).toBeNull()
    expect(parseReleaseId(`https://musicbrainz.org/recording/${id}`)).toBeNull()
    expect(parseReleaseId("Meddle")).toBeNull()
  })
})
```

**File:** `app/src/api/organize.test.tsx`

```tsx
import { QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"
import { mockApi } from "@/test/api"
import { makeDecision, makeGroup } from "@/test/fixtures"
import { createTestClient } from "@/test/render"
import { useAssignRelease, useResolveDecision } from "./organize"
import { keys } from "./queries"
import type { DecisionSummary } from "./types"

function wrap(client = createTestClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { client, wrapper }
}

describe("api/organize", () => {
  it("решённая группа сразу уходит из списка", async () => {
    const api = mockApi({
      "POST /api/organize/decisions/g1/resolve": () => ({ group: makeGroup({ status: "chosen" }), journal: "run-1.jsonl" }),
    })
    const { client, wrapper } = wrap()
    client.setQueryData(keys.decisions, [makeDecision(), makeDecision({ group_id: "g2" })])
    const { result } = renderHook(() => useResolveDecision(), { wrapper })
    const outcome = await act(() =>
      result.current.mutateAsync({ groupId: "g1", choice: { kind: "release", value: "r1" } }),
    )
    expect(outcome.journal).toBe("run-1.jsonl")
    expect(api.calls[0].body).toEqual({ kind: "release", value: "r1" })
    expect(client.getQueryData<DecisionSummary[]>(keys.decisions)?.map((item) => item.group_id)).toEqual(["g2"])
  })

  it("действие во входящих перечитывает список", async () => {
    const api = mockApi({ "POST /api/organize/inbox/assign": () => ({ journal: null, moved: 1, errors: [] }) })
    const { client, wrapper } = wrap()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    const { result } = renderHook(() => useAssignRelease(), { wrapper })
    await act(() => result.current.mutateAsync({ paths: ["C:\\in\\a.opus"], release: "id" }))
    expect(api.calls[0].body).toEqual({ paths: ["C:\\in\\a.opus"], release: "id" })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.inbox })
  })
})
```

**File:** `app/src/app/useEventSync.test.tsx`

```tsx
import { QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { EventSocket } from "@/api/events"
import { keys } from "@/api/queries"
import type { Job } from "@/api/types"
import { notifyInBackground } from "@/lib/platform"
import { useOrganizer } from "@/stores/organizer"
import { makeItem, makeJob } from "@/test/fixtures"
import { FakeSocket } from "@/test/fake-socket"
import { createTestClient } from "@/test/render"
import { useEventSync } from "./useEventSync"

vi.mock("sonner", () => ({ toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/platform", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/platform")>()),
  notifyInBackground: vi.fn(async () => undefined),
}))

const idleOrganizer = useOrganizer.getState()

function setup() {
  const client = createTestClient()
  const socket = new EventSocket((url) => new FakeSocket(url), [100])
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  renderHook(() => useEventSync(socket), { wrapper })
  socket.connect({ url: "http://127.0.0.1:1", token: "t" })
  const server = FakeSocket.all[FakeSocket.all.length - 1]
  server.open()
  return { client, server }
}

beforeEach(() => {
  FakeSocket.all = []
  useOrganizer.setState(idleOrganizer, true)
})

describe("useEventSync", () => {
  it("прогресс и смена состояния задания попадают в кэш", () => {
    const { client, server } = setup()
    client.setQueryData(keys.activeJobs, [makeJob({ state: "running", items: [makeItem({ state: "downloading" })] })])
    server.send({
      type: "job_progress",
      data: {
        id: "i1",
        job_id: "j1",
        state: "downloading",
        progress: 0.5,
        downloaded_bytes: 5,
        total_bytes: 10,
        speed: 1,
        eta: 5,
      },
      ts: 1,
    })
    expect(client.getQueryData<Job[]>(keys.activeJobs)?.[0].progress).toBe(0.5)
    server.send({ type: "job", data: makeJob({ state: "done" }), ts: 2 })
    expect(client.getQueryData<Job[]>(keys.activeJobs)).toEqual([])
  })

  it("событие без загруженного списка не создаёт кэш", () => {
    const { client, server } = setup()
    server.send({ type: "job", data: makeJob({ id: "new", state: "queued" }), ts: 1 })
    expect(client.getQueryData(keys.activeJobs)).toBeUndefined()
  })

  it("завершённое задание перечитывает историю", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "job", data: makeJob({ state: "done" }), ts: 1 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.history })
  })

  it("убранное из очереди задание не возвращается в список, история обновляется", () => {
    const { client, server } = setup()
    client.setQueryData(keys.jobs, [makeJob({ state: "done" }), makeJob({ id: "other", state: "done" })])
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done", hidden: true }), ts: 1 })
    expect(client.getQueryData<Job[]>(keys.jobs)?.map((job) => job.id)).toEqual(["other"])
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.history })
    expect(notifyInBackground).not.toHaveBeenCalled()
  })

  it("решения перечитываются по событию", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "decisions", data: { count: 2 }, ts: 1 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.decisions })
  })

  it("входящие и журнал перечитываются, организатор сообщает, чем занят", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "inbox", data: {}, ts: 1 })
    server.send({ type: "journals", data: {}, ts: 2 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.inbox })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.history })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.journals })
    server.send({ type: "organizer", data: { busy: true, task: "Опознаю входящие", queued: 2 }, ts: 3 })
    server.send({
      type: "organizer_progress",
      data: { task: "Входящие", stage: "identify", current: 1, total: 3, message: "Band - Song" },
      ts: 4,
    })
    expect(useOrganizer.getState()).toMatchObject({
      busy: true,
      task: "Опознаю входящие",
      queued: 2,
      progress: { current: 1, total: 3, message: "Band - Song" },
    })
    server.send({ type: "organizer", data: { busy: false, task: null, queued: 0 }, ts: 5 })
    expect(useOrganizer.getState()).toMatchObject({ busy: false, task: null, progress: null })
  })

  it("итог задания даёт уведомление Windows один раз", () => {
    const { client, server } = setup()
    client.setQueryData(keys.jobs, [makeJob({ state: "running" })])
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "pending" }), ts: 1 })
    expect(notifyInBackground).not.toHaveBeenCalled()
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done" }), ts: 2 })
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done" }), ts: 3 })
    expect(notifyInBackground).toHaveBeenCalledTimes(1)
    expect(notifyInBackground).toHaveBeenCalledWith("Загрузка готова", "«Song» в библиотеке")
  })

  it("о задании, которое уже было готово до открытия, уведомления нет", () => {
    const { server } = setup()
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done" }), ts: 1 })
    expect(notifyInBackground).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 4: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находятся `./labels`, `./organize`, `@/stores/organizer`.

- [ ] **Step 5: Общие помощники: год релиза, диски, заглавная буква**

**File:** `app/src/lib/release.ts`

```ts
import type { Candidate } from "@/api/downloads"

/** Год релиза; год оригинала в скобках, если отличается: «2011 (оригинал 1977)». */
export function releaseYear(candidate: Pick<Candidate, "year" | "original_year">): string | null {
  if (candidate.year && candidate.original_year && candidate.original_year !== candidate.year) {
    return `${candidate.year} (оригинал ${candidate.original_year})`
  }
  return candidate.year ? String(candidate.year) : null
}
```

**File:** `app/src/features/download/prediction.ts`

```ts
import type { Candidate } from "@/api/downloads"
import { releaseYear } from "@/lib/release"

export type PredictionTone = "success" | "warning" | "muted"

/** Статус прогноза music-tidy: auto, ask, unsorted. */
export function predictionStatus(status: string): { label: string; tone: PredictionTone; description: string } {
  if (status === "auto") {
    return { label: "Надёжное совпадение", tone: "success", description: "Файл сразу ляжет в библиотеку" }
  }
  if (status === "ask") {
    return { label: "Спорное совпадение", tone: "warning", description: "После загрузки попросим выбрать релиз" }
  }
  return {
    label: "Не опознано",
    tone: "muted",
    description: "Файл останется во «Входящих» с аккуратным именем",
  }
}

/** «Band · Album · 2001 · GB», год оригинала в скобках, если отличается. */
export function candidateLine(candidate: Candidate): string {
  return [candidate.artist, candidate.title, releaseYear(candidate), candidate.country].filter(Boolean).join(" · ")
}

/** Строка под названием релиза: «Band · 2001 · GB», название уже стоит выше. */
export function candidateMeta(candidate: Candidate): string {
  return [candidate.artist, releaseYear(candidate), candidate.country].filter(Boolean).join(" · ")
}
```

**Edit:** `app/src/lib/format.ts`:

1. После строки `export const CHAPTERS: PluralForms = ["глава", "главы", "глав"]` добавить:

```ts
export const DISCS: PluralForms = ["диск", "диска", "дисков"]
```

2. После функции `countLabel` добавить:

```ts
/** Первая буква заглавная: заметки бэкенда приходят строчными. */
export function capitalize(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase("ru") + text.slice(1) : text
}
```

**Edit:** `app/src/features/queue/status.ts`:

1. Удалить локальную функцию:

```ts
function capitalize(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase("ru") + text.slice(1) : text
}

```

2. После строки `import type { StatusTone } from "@/components/common/StatusBadge"` добавить:

```ts
import { capitalize } from "@/lib/format"
```

- [ ] **Step 6: API организации, ключи, занятость организатора**

**Edit:** `app/src/api/queries.ts`: в объекте `keys` строку `decisions: ["decisions"] as const,` заменить на:

```ts
  decisions: ["decisions"] as const,
  decision: (groupId: string) => ["decision", groupId] as const,
  inbox: ["inbox"] as const,
  journals: ["journals"] as const,
```

**File:** `app/src/api/organize.ts`

```ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api, call } from "./client"
import type { Candidate } from "./downloads"
import { keys, useBackendReady } from "./queries"
import type { components } from "./schema"
import type { DecisionSummary, Schema } from "./types"

export type { Candidate }
export type Group = Schema<"GroupDTO">
export type GroupFile = Schema<"FileDTO">
export type TrackRef = Schema<"TrackRefDTO">
export type InboxFile = Schema<"InboxFileDTO">
export type MoveResult = Schema<"AcceptResult">
export type Choice = components["schemas"]["ChoiceRequest"]
export type IdentifyMode = NonNullable<components["schemas"]["ReidentifyRequest"]["mode"]>

/** Детали спорной группы. Бэкенд может разбирать её заново, поэтому без повторов и надолго. */
export function useDecision(groupId: string | null) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.decision(groupId ?? ""),
    queryFn: () =>
      call(() =>
        api().GET("/api/organize/decisions/{group_id}", { params: { path: { group_id: groupId ?? "" } } }),
      ),
    enabled: ready && groupId !== null,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
}

/** Решение по группе. Группа сразу уходит из списка, не дожидаясь события decisions. */
export function useResolveDecision() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ groupId, choice }: { groupId: string; choice: Choice }) =>
      call(() =>
        api().POST("/api/organize/decisions/{group_id}/resolve", {
          params: { path: { group_id: groupId } },
          body: choice,
        }),
      ),
    onSuccess: (_result, { groupId }) => {
      client.setQueryData<DecisionSummary[]>(keys.decisions, (list) =>
        list?.filter((item) => item.group_id !== groupId),
      )
      client.removeQueries({ queryKey: keys.decision(groupId) })
    },
  })
}

export function useInbox() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.inbox,
    queryFn: () => call(() => api().GET("/api/organize/inbox")),
    enabled: ready,
  })
}

/** Действие во входящих: после него список перечитывается, событие inbox придёт следом. */
function useInboxAction<TBody, TResult>(request: (body: TBody) => Promise<TResult>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: request,
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.inbox }),
  })
}

export function useReidentify() {
  return useInboxAction((body: { paths: string[]; mode: IdentifyMode }) =>
    call(() => api().POST("/api/organize/inbox/reidentify", { body })),
  )
}

export function useAcceptAsIs() {
  return useInboxAction((paths: string[]) =>
    call(() => api().POST("/api/organize/inbox/accept", { body: { paths } })),
  )
}

export function useAssignRelease() {
  return useInboxAction((body: { paths: string[]; release: string }) =>
    call(() => api().POST("/api/organize/inbox/assign", { body })),
  )
}

export function useTrash() {
  return useInboxAction((paths: string[]) =>
    call(() => api().POST("/api/organize/inbox/trash", { body: { paths } })),
  )
}

/** Откат прогона по журналу; dryRun только считает, что вернётся. Обычная функция: тост живёт дольше экрана. */
export function undoRun(name: string, dryRun = false) {
  return call(() =>
    api().POST("/api/organize/journals/{name}/undo", { params: { path: { name } }, body: { dry_run: dryRun } }),
  )
}
```

**File:** `app/src/stores/organizer.ts`

```ts
import { create } from "zustand"
import type { EventPayloads } from "@/api/types"

type BusyEvent = EventPayloads["organizer"]
type ProgressEvent = EventPayloads["organizer_progress"]

interface OrganizerState {
  busy: boolean
  /** Задача очереди организатора: «Опознаю входящие», «Организация «...»». */
  task: string | null
  queued: number
  progress: ProgressEvent | null
  setBusy: (event: BusyEvent) => void
  setProgress: (event: ProgressEvent) => void
}

/** Чем занят организатор: задача, очередь и ход текущей задачи из событий бэкенда. */
export const useOrganizer = create<OrganizerState>()((set) => ({
  busy: false,
  task: null,
  queued: 0,
  progress: null,
  setBusy: ({ busy, task, queued }) => set(busy ? { busy, task, queued } : { busy, task, queued, progress: null }),
  setProgress: (progress) => set({ progress }),
}))
```

**File:** `app/src/app/useEventSync.ts`

```ts
import { type QueryClient, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { type ItemPatch, patchJobItem, removeJob, upsertJob } from "@/api/cache"
import { type EventSocket, events } from "@/api/events"
import { keys } from "@/api/queries"
import type { Job } from "@/api/types"
import { jobMilestone, milestoneKey } from "@/features/queue/status"
import { notifyInBackground } from "@/lib/platform"
import { useNavigation } from "@/stores/navigation"
import { useOrganizer } from "@/stores/organizer"
import { showNotice } from "./notices"

function patchLists(client: QueryClient, patch: ItemPatch): void {
  client.setQueryData<Job[]>(keys.jobs, (list) => patchJobItem(list, patch))
  client.setQueryData<Job[]>(keys.activeJobs, (list) => patchJobItem(list, patch))
}

function dropJob(client: QueryClient, id: string): void {
  client.setQueryData<Job[]>(keys.jobs, (list) => removeJob(list, id))
  client.setQueryData<Job[]>(keys.activeJobs, (list) => removeJob(list, id))
}

function cachedMilestone(client: QueryClient, id: string): string | undefined {
  const cached =
    client.getQueryData<Job[]>(keys.jobs)?.find((job) => job.id === id) ??
    client.getQueryData<Job[]>(keys.activeJobs)?.find((job) => job.id === id)
  return cached ? milestoneKey(cached) : undefined
}

/**
 * События бэкенда обновляют кэш запросов: списки не перечитываются целиком.
 * Итог задания при окне в фоне даёт уведомление Windows.
 */
export function useEventSync(socket: EventSocket = events): void {
  const client = useQueryClient()
  useEffect(() => {
    const seen = new Map<string, string>()
    const stops = [
      socket.on("settings", (settings) => client.setQueryData(keys.settings, settings)),
      socket.on("job", (job) => {
        if (job.state === "done" || job.state === "partial") void client.invalidateQueries({ queryKey: keys.history })
        // Убранное из очереди задание ещё меняется организацией: история да, список нет.
        if (job.hidden) return dropJob(client, job.id)
        const milestone = jobMilestone(seen.get(job.id) ?? cachedMilestone(client, job.id), job)
        seen.set(job.id, milestoneKey(job))
        client.setQueryData<Job[]>(keys.jobs, (list) => upsertJob(list, job))
        client.setQueryData<Job[]>(keys.activeJobs, (list) => upsertJob(list, job, true))
        if (milestone) void notifyInBackground(milestone.title, milestone.body)
      }),
      socket.on("job_item", (item) => patchLists(client, item)),
      socket.on("job_progress", (progress) => patchLists(client, progress)),
      socket.on("job_removed", ({ id }) => dropJob(client, id)),
      socket.on("decisions", () => void client.invalidateQueries({ queryKey: keys.decisions })),
      // Разбор входящих двигает файлы: пути в истории тоже меняются.
      socket.on("inbox", () => {
        void client.invalidateQueries({ queryKey: keys.inbox })
        void client.invalidateQueries({ queryKey: keys.history })
      }),
      socket.on("journals", () => void client.invalidateQueries({ queryKey: keys.journals })),
      socket.on("organizer", (event) => useOrganizer.getState().setBusy(event)),
      socket.on("organizer_progress", (event) => useOrganizer.getState().setProgress(event)),
      socket.on("notice", (notice) => showNotice(notice, useNavigation.getState().navigate)),
    ]
    return () => {
      for (const stop of stops) stop()
    }
  }, [client, socket])
}
```

- [ ] **Step 7: Подписи и вычисления организации**

**File:** `app/src/features/organize/labels.ts`

```ts
import type { Candidate, GroupFile, InboxFile, TrackRef } from "@/api/organize"
import type { StatusTone } from "@/components/common/StatusBadge"
import { DISCS, TRACKS, countLabel } from "@/lib/format"
import { releaseYear } from "@/lib/release"

/** Допуск music-tidy на расхождение длительностей файла и трека релиза, секунды. */
export const DURATION_TOLERANCE = 7

export interface Thresholds {
  autoAccept: number
  askBelow: number
}

/** Пороги по умолчанию из настроек организации. */
export const DEFAULT_THRESHOLDS: Thresholds = { autoAccept: 0.85, askBelow: 0.55 }

export type ScoreTone = Extract<StatusTone, "success" | "warning" | "destructive">

/** Цвет скора: от auto_accept надёжно, от ask_below спорно, ниже слабо. */
export function scoreTone(score: number, thresholds: Thresholds = DEFAULT_THRESHOLDS): ScoreTone {
  if (score >= thresholds.autoAccept) return "success"
  if (score >= thresholds.askBelow) return "warning"
  return "destructive"
}

const BREAKDOWN: Record<string, string> = {
  count: "Число треков",
  titles: "Названия треков",
  artist: "Исполнитель",
  duration: "Длительности",
  album: "Название альбома",
  coverage: "Покрытие отпечатками",
  acoustid: "Отпечаток AcoustID",
  various: "Сборник",
  bonus: "Поправка",
}

/** Поправки прибавляются к скору, а не оценивают совпадение. */
const SIGNED = new Set(["bonus", "various"])

export interface BreakdownRow {
  key: string
  label: string
  value: number
  signed: boolean
}

/** Части скора в постоянном порядке; нулевые поправки скрыты, незнакомые части в конце. */
export function breakdownRows(breakdown: Record<string, number>): BreakdownRow[] {
  const known = Object.keys(BREAKDOWN).filter((key) => key in breakdown)
  const unknown = Object.keys(breakdown)
    .filter((key) => !(key in BREAKDOWN))
    .sort()
  return [...known, ...unknown]
    .map((key) => ({ key, label: BREAKDOWN[key] ?? key, value: breakdown[key], signed: SIGNED.has(key) }))
    .filter((row) => !(row.signed && row.value === 0))
}

/** Поправка в процентных пунктах со знаком: 0.05 -> «+5%», -0.1 -> «-10%». */
export function formatSigned(value: number): string {
  const points = Math.round(Math.abs(value) * 100)
  if (points === 0) return "0%"
  return `${value > 0 ? "+" : "-"}${points}%`
}

const ALBUM_TYPES: Record<string, string> = {
  album: "Альбом",
  single: "Сингл",
  ep: "EP",
  compilation: "Сборник",
  soundtrack: "Саундтрек",
  live: "Концерт",
  broadcast: "Трансляция",
  other: "Другое",
}

const RELEASE_STATUS: Record<string, string> = {
  official: "Официальный",
  promotion: "Промо",
  bootleg: "Бутлег",
  "pseudo-release": "Псевдорелиз",
}

function translate(names: Record<string, string>, value: string | null): string | null {
  if (!value) return null
  return names[value.toLowerCase()] ?? value
}

/** Факты о релизе для карточки кандидата: год, страна, тип, статус, треки, диски. */
export function candidateFacts(candidate: Candidate): string[] {
  return [
    releaseYear(candidate),
    candidate.country,
    translate(ALBUM_TYPES, candidate.albumtype),
    translate(RELEASE_STATUS, candidate.status),
    candidate.track_count ? countLabel(candidate.track_count, TRACKS) : null,
    candidate.disc_count > 1 ? countLabel(candidate.disc_count, DISCS) : null,
  ].filter((fact): fact is string => Boolean(fact))
}

/** Номер трека релиза: «7», на многодисковом релизе «2-7». */
export function trackNumber(track: TrackRef): string {
  return track.disc > 1 ? `${track.disc}-${track.position}` : String(track.position)
}

const DIFF_FORMAT = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 })

/** Разница длительностей файла и трека: «+1,5 с», «-12 с». */
export function formatDiff(seconds: number): string {
  const sign = seconds > 0 ? "+" : seconds < 0 ? "-" : ""
  return `${sign}${DIFF_FORMAT.format(Math.abs(seconds))}\u00a0с`
}

export interface MappingRow {
  file: GroupFile
  track: TrackRef | null
  /** Длительность файла минус длительность трека, секунды; null, если сравнить не с чем. */
  diff: number | null
  /** Расхождение больше допуска music-tidy. */
  far: boolean
}

/** Сопоставление файлов группы с треками кандидата: пары, расхождения, треки без файла. */
export function mapFiles(files: GroupFile[], candidate: Candidate): { rows: MappingRow[]; missing: TrackRef[] } {
  const pairs = new Map(candidate.mapping.map((pair) => [pair.file_index, pair]))
  const used = new Set<number>()
  const rows = files.map((file, index) => {
    const pair = pairs.get(index)
    const track = pair ? (candidate.tracks[pair.track_index] ?? null) : null
    if (pair && track) used.add(pair.track_index)
    const diff = pair && track ? pair.duration_diff : null
    return { file, track, diff, far: diff !== null && Math.abs(diff) > DURATION_TOLERANCE }
  })
  return { rows, missing: candidate.tracks.filter((_, index) => !used.has(index)) }
}

/** Текущие теги файла одной строкой или «Без тегов». */
export function fileTags(file: Pick<GroupFile, "artist" | "title" | "album">): string {
  return [file.artist, file.title, file.album].filter(Boolean).join(" · ") || "Без тегов"
}

/** Название файла входящих: тег, а без него имя файла. */
export function inboxTitle(file: InboxFile): string {
  return file.title?.trim() || file.name
}

/** «Принять как есть» строит путь по исполнителю и названию: без них нельзя. */
export function canAcceptAsIs(file: InboxFile): boolean {
  return Boolean(file.title?.trim() && file.artist?.trim())
}

/** Поиск во входящих по тегам и имени файла без учёта регистра. */
export function inboxMatches(file: InboxFile, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase("ru")
  if (!needle) return true
  return [file.title, file.artist, file.album, file.name]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("ru")
    .includes(needle)
}

/** Домен источника для подписи: «youtube.com», «soundcloud.com». */
export function sourceHost(url: string | null): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return null
  }
}

const MBID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

/** ID релиза MusicBrainz из UUID или ссылки на релиз; ссылка на исполнителя или запись не подходит. */
export function parseReleaseId(text: string): string | null {
  const value = text.trim()
  const found = MBID.exec(value)
  if (!found) return null
  const id = found[0].toLowerCase()
  if (value.includes("/") && !value.toLowerCase().includes(`/release/${id}`)) return null
  return id
}
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 9: Commit**

```bash
git add app/src
git commit -m "Add organize data hooks, organizer activity and decision labels" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 3: Общие части: скор, кандидат, сопоставление, диалог релиза, файлы группы, тост с откатом

**Files:**
- Create: `app/src/features/organize/useThresholds.ts`, `ScoreBadge.tsx`, `CandidateCard.tsx`, `MappingTable.tsx`, `ReleaseDialog.tsx`, `GroupFiles.tsx`, `tracks.ts`, `undo.ts` (все в `app/src/features/organize/`)
- Test: `app/src/features/organize/CandidateCard.test.tsx`, `MappingTable.test.tsx`, `ReleaseDialog.test.tsx`, `GroupFiles.test.tsx`, `undo.test.ts`

**Interfaces:**
- Consumes: из Task 2 `Candidate`, `GroupFile`, `undoRun` (`@/api/organize`), `useSettings`, функции `labels.ts` (`scoreTone`, `breakdownRows`, `formatSigned`, `candidateFacts`, `mapFiles`, `trackNumber`, `formatDiff`, `fileTags`, `parseReleaseId`, `DURATION_TOLERANCE`, `DEFAULT_THRESHOLDS`); `StatusBadge`, `ProgressBar`, `CoverArt`, `IconAction`, `Kbd`, `PlayButton`; `fileAudioUrl`, `fileCoverUrl`; `openUrl`; фикстуры `makeCandidate`, `makeGroupFile`, `makeTrackRef`.
- Produces:
  - `useThresholds() -> Thresholds` (из настроек, до их прихода значения по умолчанию).
  - `ScoreBadge({ score, breakdown })`: кнопка с подписью «Совпадение N%, надёжно|спорно|слабо: разбивка», по нажатию поповер с частями скора.
  - `CandidateCard({ candidate, index, selected, onSelect })`: кнопка выбора с `aria-pressed` и `data-candidate`, клавиша `index + 1`, скор, «Открыть в MusicBrainz».
  - `MappingTable({ files, candidate })`.
  - `ReleaseDialog({ open, onOpenChange, description, pending, onSubmit(releaseId) })`: поле «Ссылка или ID релиза», кнопка «Применить» активна только для ссылки или ID релиза; состояние сбрасывается при каждом открытии.
  - `GroupFiles({ files })`.
  - `fileTrack(path, title, artist, hasArt) -> PlayerTrack | null`.
  - `toastWithUndo(message, journal)`: `toast.success` с действием «Отменить» (если журнал есть), которое вызывает `undoRun(journal)` и сообщает итог.

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/features/organize/CandidateCard.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { makeCandidate } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { CandidateCard } from "./CandidateCard"

describe("CandidateCard", () => {
  it("релиз с фактами и клавишей, выбор нажатием, разбивка скора", async () => {
    const onSelect = vi.fn()
    const candidate = makeCandidate({
      title: "Animals",
      artist: "Pink Floyd",
      year: 2011,
      original_year: 1977,
      score: 0.72,
      breakdown: { titles: 0.9, bonus: -0.05 },
    })
    renderWithProviders(<CandidateCard candidate={candidate} index={1} selected={false} onSelect={onSelect} />)
    const choose = screen.getByRole("button", { pressed: false })
    expect(choose).toHaveTextContent("2")
    expect(choose).toHaveTextContent("Animals")
    expect(choose).toHaveTextContent("2011 (оригинал 1977) · GB · Альбом · Официальный · 10 треков")
    await userEvent.click(choose)
    expect(onSelect).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole("button", { name: "Совпадение 72%, спорно: разбивка" }))
    expect(await screen.findByText("Названия треков")).toBeInTheDocument()
    expect(screen.getByText("-5%")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Открыть в MusicBrainz" })).toBeInTheDocument()
  })

  it("выбранный кандидат отмечен для экранных дикторов", () => {
    renderWithProviders(<CandidateCard candidate={makeCandidate()} index={0} selected onSelect={() => {}} />)
    expect(screen.getByRole("button", { pressed: true })).toHaveTextContent("Album")
  })
})
```

**File:** `app/src/features/organize/MappingTable.test.tsx`

```tsx
import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { makeCandidate, makeGroupFile, makeTrackRef } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { MappingTable } from "./MappingTable"

describe("MappingTable", () => {
  it("подсвечивает далёкую длительность, несопоставленный файл и трек без файла", () => {
    const files = [makeGroupFile({ path: "a", name: "a.mp3" }), makeGroupFile({ path: "b", name: "b.mp3" })]
    const candidate = makeCandidate({
      tracks: [
        makeTrackRef({ title: "One" }),
        makeTrackRef({ position: 2, title: "Two" }),
        makeTrackRef({ position: 3, title: "Three" }),
      ],
      mapping: [{ file_index: 0, track_index: 0, duration_diff: -12 }],
    })
    renderWithProviders(<MappingTable files={files} candidate={candidate} />)
    const [, first, second] = screen.getAllByRole("row")
    expect(within(first).getByText("1. One")).toBeInTheDocument()
    expect(within(first).getByText(/^-12.с$/)).toBeInTheDocument()
    expect(within(first).getByLabelText("Расхождение больше 7 с")).toBeInTheDocument()
    expect(within(second).getByText("Не сопоставлен")).toBeInTheDocument()
    expect(screen.getByText("Без файла: 2. Two, 3. Three")).toBeInTheDocument()
  })
})
```

**File:** `app/src/features/organize/ReleaseDialog.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { renderWithProviders } from "@/test/render"
import { ReleaseDialog } from "./ReleaseDialog"

const RELEASE = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"

describe("ReleaseDialog", () => {
  it("ссылку на исполнителя не принимает, ссылку на релиз отправляет по Enter", async () => {
    const onSubmit = vi.fn()
    renderWithProviders(
      <ReleaseDialog open onOpenChange={() => {}} description="Релиз для группы" pending={false} onSubmit={onSubmit} />,
    )
    const input = screen.getByLabelText("Ссылка или ID релиза")
    await userEvent.type(input, `https://musicbrainz.org/artist/${RELEASE}`)
    expect(screen.getByText(/Нужна ссылка на релиз/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Применить" })).toBeDisabled()
    await userEvent.clear(input)
    await userEvent.type(input, `https://musicbrainz.org/release/${RELEASE}{Enter}`)
    expect(onSubmit).toHaveBeenCalledWith(RELEASE)
  })
})
```

**File:** `app/src/features/organize/GroupFiles.test.tsx`

```tsx
import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { mockApi } from "@/test/api"
import { makeGroupFile } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { GroupFiles } from "./GroupFiles"

describe("GroupFiles", () => {
  it("имя, теги или «Без тегов», длительность и прослушивание", () => {
    mockApi({})
    const untagged = makeGroupFile({ path: "C:\\in\\x.mp3", name: "x.mp3", title: null, artist: null, duration: 61 })
    renderWithProviders(<GroupFiles files={[makeGroupFile(), untagged]} />)
    const [first, second] = screen.getAllByRole("listitem")
    expect(within(first).getByText("Band · Song")).toBeInTheDocument()
    expect(within(second).getByText("Без тегов")).toBeInTheDocument()
    expect(within(second).getByText("1:01")).toBeInTheDocument()
    expect(within(second).getByRole("button", { name: "Слушать: x.mp3" })).toBeEnabled()
  })
})
```

**File:** `app/src/features/organize/undo.test.ts`

```ts
import { toast } from "sonner"
import { describe, expect, it, vi } from "vitest"
import { mockApi } from "@/test/api"
import { toastWithUndo } from "./undo"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function undoAction(): { label: string; onClick: () => void } | undefined {
  const options = vi.mocked(toast.success).mock.calls[0]?.[1]
  return options?.action as unknown as { label: string; onClick: () => void } | undefined
}

describe("toastWithUndo", () => {
  it("«Отменить» откатывает прогон и сообщает итог", async () => {
    const api = mockApi({
      "POST /api/organize/journals/run-1.jsonl/undo": () => ({ moves: 1, tags: 0, covers: 0, dirs: 0, errors: 0 }),
    })
    toastWithUndo("Готово", "run-1.jsonl")
    expect(undoAction()?.label).toBe("Отменить")
    undoAction()?.onClick()
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Отменено: файлы вернулись во входящие"))
    expect(api.calls[0].body).toEqual({ dry_run: false })
  })

  it("без журнала отменять нечего", () => {
    toastWithUndo("Готово", null)
    expect(undoAction()).toBeUndefined()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находятся `./CandidateCard`, `./MappingTable`, `./ReleaseDialog`, `./GroupFiles`, `./undo`.

- [ ] **Step 3: Пороги, скор, кандидат**

**File:** `app/src/features/organize/useThresholds.ts`

```ts
import { useSettings } from "@/api/queries"
import { DEFAULT_THRESHOLDS, type Thresholds } from "./labels"

/** Пороги скора из настроек организации; пока настройки не пришли, значения по умолчанию. */
export function useThresholds(): Thresholds {
  const organize = useSettings().data?.organize
  return organize ? { autoAccept: organize.auto_accept, askBelow: organize.ask_below } : DEFAULT_THRESHOLDS
}
```

**File:** `app/src/features/organize/ScoreBadge.tsx`

```tsx
import { CircleAlert, CircleCheck, CircleHelp } from "lucide-react"
import { ProgressBar } from "@/components/common/ProgressBar"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatPercent } from "@/lib/format"
import { breakdownRows, formatSigned, scoreTone } from "./labels"
import { useThresholds } from "./useThresholds"

const ICONS = { success: CircleCheck, warning: CircleHelp, destructive: CircleAlert } as const
const VERDICT = { success: "надёжно", warning: "спорно", destructive: "слабо" } as const

interface ScoreBadgeProps {
  score: number
  breakdown: Record<string, number>
}

/** Скор совпадения иконкой, цветом и процентом; по нажатию разбивка по частям. */
export function ScoreBadge({ score, breakdown }: ScoreBadgeProps) {
  const tone = scoreTone(score, useThresholds())
  const percent = formatPercent(score)
  const rows = breakdownRows(breakdown)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Совпадение ${percent}, ${VERDICT[tone]}: разбивка`}
          className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <StatusBadge tone={tone} icon={ICONS[tone]} className="tabular-nums">
            {percent}
          </StatusBadge>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <p className="text-small font-medium">Из чего сложился скор</p>
        {rows.length ? (
          <ul className="mt-3 grid grid-cols-1 gap-2.5">
            {rows.map((row) => (
              <li key={row.key}>
                <div className="flex items-baseline justify-between gap-3 text-caption">
                  <span className="truncate text-muted-foreground">{row.label}</span>
                  <span className="font-medium tabular-nums">
                    {row.signed ? formatSigned(row.value) : formatPercent(row.value)}
                  </span>
                </div>
                {!row.signed && <ProgressBar value={row.value} label={row.label} className="mt-1" />}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-caption text-muted-foreground">Разбивки нет: релиз указан вручную</p>
        )}
      </PopoverContent>
    </Popover>
  )
}
```

**File:** `app/src/features/organize/CandidateCard.tsx`

```tsx
import { ExternalLink } from "lucide-react"
import type { Candidate } from "@/api/organize"
import { CoverArt } from "@/components/common/CoverArt"
import { IconAction } from "@/components/common/IconAction"
import { Kbd } from "@/components/common/Kbd"
import { openUrl } from "@/lib/platform"
import { cn } from "@/lib/utils"
import { candidateFacts } from "./labels"
import { ScoreBadge } from "./ScoreBadge"

interface CandidateCardProps {
  candidate: Candidate
  /** Место в списке с нуля: клавиша выбора на единицу больше. */
  index: number
  selected: boolean
  onSelect: () => void
}

/** Кандидат-релиз: обложка, альбом и исполнитель, факты, скор с разбивкой, ссылка на MusicBrainz. */
export function CandidateCard({ candidate, index, selected, onSelect }: CandidateCardProps) {
  const musicbrainz = candidate.musicbrainz_url
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-xl border p-1.5 pr-2.5 transition-colors duration-120",
        selected ? "border-primary bg-primary/8" : "border-border bg-card hover:bg-accent/60",
      )}
    >
      <button
        type="button"
        data-candidate=""
        aria-pressed={selected}
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Kbd className={cn("w-5 justify-center", selected && "border-primary/40 text-primary")}>{index + 1}</Kbd>
        <CoverArt src={candidate.cover_url} className="size-14" rounded="lg" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{candidate.title}</span>
          <span className="block truncate text-small text-muted-foreground">{candidate.artist}</span>
          <span className="mt-0.5 block truncate text-caption text-muted-foreground">
            {candidateFacts(candidate).join(" · ")}
          </span>
        </span>
      </button>
      <ScoreBadge score={candidate.score} breakdown={candidate.breakdown} />
      {musicbrainz && (
        <IconAction label="Открыть в MusicBrainz" icon={ExternalLink} onClick={() => void openUrl(musicbrainz)} />
      )}
    </div>
  )
}
```

- [ ] **Step 4: Сопоставление, диалог релиза, файлы группы, тост с откатом**

**File:** `app/src/features/organize/MappingTable.tsx`

```tsx
import { TriangleAlert } from "lucide-react"
import type { Candidate, GroupFile } from "@/api/organize"
import { cn } from "@/lib/utils"
import { DURATION_TOLERANCE, formatDiff, mapFiles, trackNumber } from "./labels"

/** Какой файл ляжет на какой трек выбранного релиза; далёкие длительности и пропуски подсвечены. */
export function MappingTable({ files, candidate }: { files: GroupFile[]; candidate: Candidate }) {
  const { rows, missing } = mapFiles(files, candidate)
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <table className="w-full table-fixed text-small">
        <caption className="sr-only">Сопоставление файлов с треками релиза</caption>
        <thead className="bg-muted/50 text-caption text-muted-foreground">
          <tr>
            <th scope="col" className="w-1/2 px-3 py-2 text-left font-medium">
              Файл
            </th>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              Трек релиза
            </th>
            <th scope="col" className="w-24 px-3 py-2 text-right font-medium">
              Разница
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.file.path} className={cn("border-t border-border", !row.track && "bg-warning/8")}>
              <td className="truncate px-3 py-1.5" title={row.file.name}>
                {row.file.name}
              </td>
              <td className="truncate px-3 py-1.5">
                {row.track ? (
                  `${trackNumber(row.track)}. ${row.track.title}`
                ) : (
                  <span className="font-medium text-warning">Не сопоставлен</span>
                )}
              </td>
              <td
                className={cn(
                  "px-3 py-1.5 text-right tabular-nums",
                  row.far ? "font-medium text-warning" : "text-muted-foreground",
                )}
              >
                {row.diff !== null && (
                  <span className="inline-flex items-center justify-end gap-1">
                    {row.far && (
                      <TriangleAlert
                        role="img"
                        aria-label={`Расхождение больше ${DURATION_TOLERANCE} с`}
                        className="size-3.5"
                        strokeWidth={1.75}
                      />
                    )}
                    {formatDiff(row.diff)}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {missing.length > 0 && (
        <p className="border-t border-border px-3 py-2 text-caption text-muted-foreground">
          Без файла: {missing.map((track) => `${trackNumber(track)}. ${track.title}`).join(", ")}
        </p>
      )}
    </div>
  )
}
```

**File:** `app/src/features/organize/ReleaseDialog.tsx`

```tsx
import { LoaderCircle } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { parseReleaseId } from "./labels"

interface ReleaseDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  description: string
  pending: boolean
  onSubmit: (releaseId: string) => void
}

/** «Указать релиз»: ссылка или ID релиза MusicBrainz, проверка до отправки. */
export function ReleaseDialog({ open, onOpenChange, description, pending, onSubmit }: ReleaseDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Указать релиз</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ReleaseForm pending={pending} onCancel={() => onOpenChange(false)} onSubmit={onSubmit} />
      </DialogContent>
    </Dialog>
  )
}

interface ReleaseFormProps {
  pending: boolean
  onCancel: () => void
  onSubmit: (releaseId: string) => void
}

/** Форма живёт, пока диалог открыт: при следующем открытии поле снова пустое. */
function ReleaseForm({ pending, onCancel, onSubmit }: ReleaseFormProps) {
  const [text, setText] = useState("")
  const releaseId = parseReleaseId(text)
  const invalid = text.trim() !== "" && releaseId === null
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (releaseId && !pending) onSubmit(releaseId)
      }}
      className="grid grid-cols-1 gap-4"
    >
      <div className="grid grid-cols-1 gap-1.5">
        <Label htmlFor="release-id">Ссылка или ID релиза</Label>
        <Input
          id="release-id"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="https://musicbrainz.org/release/..."
          aria-invalid={invalid}
          aria-describedby="release-hint"
        />
        <p id="release-hint" className={cn("text-caption", invalid ? "text-destructive" : "text-muted-foreground")}>
          {invalid
            ? "Нужна ссылка на релиз: musicbrainz.org/release/..., а не на исполнителя или запись"
            : "Откройте релиз на musicbrainz.org и скопируйте адрес страницы"}
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Отмена
        </Button>
        <Button type="submit" disabled={!releaseId || pending}>
          {pending && <LoaderCircle className="animate-spin" />}
          Применить
        </Button>
      </DialogFooter>
    </form>
  )
}
```

**File:** `app/src/features/organize/tracks.ts`

```ts
import { fileAudioUrl, fileCoverUrl } from "@/api/client"
import type { PlayerTrack } from "@/features/player/store"

/** Трек для плеера по файлу во входящих или библиотеке; null, пока сервис не готов. */
export function fileTrack(path: string, title: string, artist: string | null, hasArt: boolean): PlayerTrack | null {
  const src = fileAudioUrl(path)
  if (!src) return null
  return { id: `file:${path}`, src, title, subtitle: artist, cover: hasArt ? fileCoverUrl(path) : null }
}
```

**File:** `app/src/features/organize/GroupFiles.tsx`

```tsx
import type { GroupFile } from "@/api/organize"
import { PlayButton } from "@/features/player/PlayButton"
import { formatDuration } from "@/lib/format"
import { fileTags } from "./labels"
import { fileTrack } from "./tracks"

/** Файлы спорной группы: имя, текущие теги, длительность, прослушивание. */
export function GroupFiles({ files }: { files: GroupFile[] }) {
  return (
    <ol aria-label="Файлы группы" className="overflow-hidden rounded-xl border border-border bg-card">
      {files.map((file, index) => (
        <li key={file.path} className="flex items-center gap-3 border-b border-border px-3 py-2 last:border-b-0">
          <span className="w-5 shrink-0 text-right text-caption text-muted-foreground tabular-nums">{index + 1}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-small font-medium" title={file.name}>
              {file.name}
            </p>
            <p className="truncate text-caption text-muted-foreground">{fileTags(file)}</p>
          </div>
          <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
            {formatDuration(file.duration)}
          </span>
          <PlayButton size="sm" track={fileTrack(file.path, file.title ?? file.name, file.artist, file.has_art)} />
        </li>
      ))}
    </ol>
  )
}
```

**File:** `app/src/features/organize/undo.ts`

```ts
import { toast } from "sonner"
import { undoRun } from "@/api/organize"

/** Тост об итоге с «Отменить»: откат прогона по журналу, если тот записан. */
export function toastWithUndo(message: string, journal: string | null): void {
  toast.success(message, {
    action: journal
      ? {
          label: "Отменить",
          onClick: () => {
            undoRun(journal).then(
              () => toast.success("Отменено: файлы вернулись во входящие"),
              (error: unknown) => toast.error(error instanceof Error ? error.message : "Не удалось отменить"),
            )
          },
        }
      : undefined,
  })
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 6: Commit**

```bash
git add app/src
git commit -m "Add candidate, score, mapping, release dialog and group file building blocks" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Вкладка «Требует решения»

**Files:**
- Create: `app/src/features/organize/DecisionList.tsx`, `DecisionPanel.tsx`, `DecisionsTab.tsx`
- Test: `app/src/features/organize/DecisionsTab.test.tsx`

**Interfaces:**
- Consumes: `useDecisions` (`@/api/queries`), `useDecision`, `useResolveDecision`, `Choice` (Task 2), `CandidateCard`, `MappingTable`, `GroupFiles`, `ReleaseDialog`, `toastWithUndo` (Task 3), `isInteractiveTarget` (`@/app/useGlobalHotkeys`), `useHotkeys`, `HotkeyMap`, `useDelayedFlag`, `EmptyState`, `ErrorNotice`, `IconAction`, `Kbd`, `revealPath`, `useNavigation`; фикстуры `makeDecision`, `makeGroup`, `makeSettings`.
- Produces:
  - `DecisionList({ items, selectedId, onSelect(groupId) })`.
  - `DecisionPanel({ summary, onMove(step) })`: клавиши 1-5 (и цифры на цифровом блоке) выбирают кандидата, Enter применяет (кроме фокуса на других кнопках), S пропускает, стрелки вверх и вниз зовут `onMove`; клавиши выключены, пока открыт «Указать релиз».
  - `DecisionsTab()`: выбор держит место в списке, поэтому после решения панель встаёт на следующую группу, а с конца на предыдущую; без групп пустое состояние с переходом во «Входящие».

- [ ] **Step 1: Write the failing test**

**File:** `app/src/features/organize/DecisionsTab.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeDecision, makeGroup, makeSettings } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { DecisionsTab } from "./DecisionsTab"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const RELEASE = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"
const TITLES: Record<string, string> = { g1: "Band - Album", g2: "Other - Record" }
const initialNavigation = useNavigation.getState()

function setup(groups = ["g1", "g2"]) {
  const routes: Parameters<typeof mockApi>[0] = {
    "GET /api/organize/decisions": () => groups.map((id) => makeDecision({ group_id: id, title: TITLES[id] })),
    "GET /api/settings": () => makeSettings(),
    "POST /api/organize/journals/run-1.jsonl/undo": () => ({ moves: 1, tags: 1, covers: 0, dirs: 0, errors: 0 }),
  }
  for (const id of groups) {
    routes[`GET /api/organize/decisions/${id}`] = () => makeGroup({ group_id: id, title: TITLES[id] })
    routes[`POST /api/organize/decisions/${id}/resolve`] = () => ({
      group: makeGroup({ group_id: id, status: "chosen", applied: true }),
      journal: "run-1.jsonl",
    })
  }
  const api = mockApi(routes)
  renderWithProviders(<DecisionsTab />)
  return api
}

function resolveCall(api: ReturnType<typeof mockApi>) {
  return api.calls.find((call) => call.path.endsWith("/resolve"))
}

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("DecisionsTab", () => {
  it("2 выбирает второго кандидата, Enter применяет, «Отменить» откатывает, выбор идёт дальше", async () => {
    const api = setup()
    expect(await screen.findByText("Album (Deluxe)")).toBeInTheDocument()
    await userEvent.keyboard("2")
    expect(screen.getByRole("button", { pressed: true })).toHaveTextContent("Album (Deluxe)")
    expect(screen.getByRole("heading", { name: "Сопоставление с «Album (Deluxe)»" })).toBeInTheDocument()
    await userEvent.keyboard("{Enter}")
    await vi.waitFor(() => expect(resolveCall(api)?.body).toEqual({ kind: "release", value: "r2" }))
    expect(await screen.findByRole("heading", { name: "Other - Record" })).toBeInTheDocument()
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
    const [message, options] = vi.mocked(toast.success).mock.calls[0]
    expect(message).toBe("«Band - Album» в библиотеке как «Album (Deluxe)»")
    ;(options?.action as unknown as { onClick: () => void }).onClick()
    await vi.waitFor(() =>
      expect(api.calls.some((call) => call.path === "/api/organize/journals/run-1.jsonl/undo")).toBe(true),
    )
  })

  it("стрелки переходят между группами, S пропускает", async () => {
    const api = setup()
    await screen.findByText("Album (Deluxe)")
    await userEvent.keyboard("{ArrowDown}")
    expect(await screen.findByRole("heading", { name: "Other - Record" })).toBeInTheDocument()
    await userEvent.keyboard("{ArrowUp}")
    expect(await screen.findByRole("heading", { name: "Band - Album" })).toBeInTheDocument()
    await userEvent.keyboard("s")
    await vi.waitFor(() => expect(resolveCall(api)?.body).toEqual({ kind: "skip" }))
  })

  it("в поле релиза цифры и S печатаются, Enter отправляет ссылку", async () => {
    const api = setup()
    await screen.findByText("Album (Deluxe)")
    await userEvent.click(screen.getByRole("button", { name: "Указать релиз..." }))
    const input = screen.getByLabelText("Ссылка или ID релиза")
    await userEvent.type(input, "2s")
    expect(input).toHaveValue("2s")
    expect(resolveCall(api)).toBeUndefined()
    await userEvent.clear(input)
    await userEvent.type(input, `https://musicbrainz.org/release/${RELEASE}{Enter}`)
    await vi.waitFor(() => expect(resolveCall(api)?.body).toEqual({ kind: "musicbrainz", value: RELEASE }))
  })

  it("после последнего решения пустое состояние без ошибки", async () => {
    setup(["g1"])
    await screen.findByText("Album (Deluxe)")
    await userEvent.keyboard("s")
    expect(await screen.findByText("Решать нечего")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test`
Expected: FAIL: не находится `./DecisionsTab`.

- [ ] **Step 3: Список, панель и вкладка**

**File:** `app/src/features/organize/DecisionList.tsx`

```tsx
import type { DecisionSummary } from "@/api/types"
import { CoverArt } from "@/components/common/CoverArt"
import { FILES, countLabel, formatRelative } from "@/lib/format"
import { cn } from "@/lib/utils"

interface DecisionListProps {
  items: DecisionSummary[]
  selectedId: string | null
  onSelect: (groupId: string) => void
}

/** Спорные группы слева: обложка загрузки, название, сколько файлов и когда появилась. */
export function DecisionList({ items, selectedId, onSelect }: DecisionListProps) {
  return (
    <nav aria-label="Спорные группы" className="sticky top-0 grid grid-cols-1 gap-1">
      {items.map((item) => {
        const selected = item.group_id === selectedId
        return (
          <button
            key={item.group_id}
            type="button"
            aria-current={selected ? "true" : undefined}
            onClick={() => onSelect(item.group_id)}
            className={cn(
              "flex items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              selected ? "bg-primary/10" : "hover:bg-accent",
            )}
          >
            <CoverArt src={item.thumbnail} className="size-10" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-small font-medium">{item.title}</span>
              <span className="block truncate text-caption text-muted-foreground">
                {countLabel(item.files.length, FILES)} · {formatRelative(item.created_at)}
              </span>
            </span>
          </button>
        )
      })}
    </nav>
  )
}
```

**File:** `app/src/features/organize/DecisionPanel.tsx`

```tsx
import { Check, FolderOpen, LoaderCircle, SkipForward } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { type Choice, useDecision, useResolveDecision } from "@/api/organize"
import type { DecisionSummary } from "@/api/types"
import { isInteractiveTarget } from "@/app/useGlobalHotkeys"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { IconAction } from "@/components/common/IconAction"
import { Kbd } from "@/components/common/Kbd"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { type HotkeyMap, useHotkeys } from "@/hooks/useHotkeys"
import { FILES, countLabel } from "@/lib/format"
import { revealPath } from "@/lib/platform"
import { CandidateCard } from "./CandidateCard"
import { GroupFiles } from "./GroupFiles"
import { MappingTable } from "./MappingTable"
import { ReleaseDialog } from "./ReleaseDialog"
import { toastWithUndo } from "./undo"

const MAX_CANDIDATES = 5

interface DecisionPanelProps {
  summary: DecisionSummary
  /** Перейти к соседней группе: -1 вверх, 1 вниз. */
  onMove: (step: number) => void
}

function onCandidate(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("[data-candidate]") !== null
}

/** Решение по спорной группе: файлы, кандидаты, сопоставление и действия с клавишами 1-5, Enter, S, стрелки. */
export function DecisionPanel({ summary, onMove }: DecisionPanelProps) {
  const detail = useDecision(summary.group_id)
  const resolve = useResolveDecision()
  const [picked, setPicked] = useState(0)
  const [manual, setManual] = useState(false)
  const slow = useDelayedFlag(detail.isPending, 300)
  const candidates = detail.data?.alternatives.slice(0, MAX_CANDIDATES) ?? []
  const chosen = candidates[picked] ?? null

  // Обещание, а не колбэки mutate: панель размонтируется, как только группа уйдёт из списка.
  const decide = (choice: Choice, done: string) => {
    if (resolve.isPending) return
    resolve.mutateAsync({ groupId: summary.group_id, choice }).then(
      (result) => {
        setManual(false)
        toastWithUndo(done, result.journal)
      },
      (error: unknown) => toast.error(error instanceof Error ? error.message : "Не удалось применить решение"),
    )
  }
  const apply = () => {
    if (chosen) {
      decide({ kind: "release", value: chosen.release_id }, `«${summary.title}» в библиотеке как «${chosen.title}»`)
    }
  }
  const skip = () => decide({ kind: "skip" }, `«${summary.title}» пропущено и запомнено: файлы остались во входящих`)

  const hotkeys: HotkeyMap = {
    Enter: (event) => {
      if (isInteractiveTarget(event.target) && !onCandidate(event.target)) return false
      apply()
    },
    KeyS: skip,
    ArrowDown: () => onMove(1),
    ArrowUp: () => onMove(-1),
  }
  for (let index = 0; index < MAX_CANDIDATES; index += 1) {
    const pick = () => {
      if (index < candidates.length) setPicked(index)
    }
    hotkeys[`Digit${index + 1}`] = pick
    hotkeys[`Numpad${index + 1}`] = pick
  }
  useHotkeys(hotkeys, !manual)

  if (detail.isPending) return slow ? <PanelSkeleton /> : null
  if (detail.isError) return <ErrorNotice error={detail.error} onRetry={() => void detail.refetch()} />
  const group = detail.data

  return (
    <section aria-labelledby="decision-title" className="grid grid-cols-1 gap-6">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="decision-title" className="truncate text-title font-semibold">
            {group.title}
          </h2>
          <p className="mt-1 text-small text-muted-foreground">
            {countLabel(group.files.length, FILES)} во входящих{group.reason ? `: ${group.reason}` : ""}
          </p>
        </div>
        <IconAction
          label="Показать в проводнике"
          icon={FolderOpen}
          onClick={() => void revealPath(group.files[0]?.path ?? group.source_dir)}
        />
      </header>
      <div className="grid grid-cols-1 items-start gap-6 2xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-labelledby="decision-files" className="grid grid-cols-1 gap-2">
          <h3 id="decision-files" className="text-subtitle font-semibold">
            Файлы
          </h3>
          <GroupFiles files={group.files} />
        </section>
        <section aria-labelledby="decision-candidates" className="grid grid-cols-1 gap-2">
          <h3 id="decision-candidates" className="text-subtitle font-semibold">
            Кандидаты
          </h3>
          {candidates.length ? (
            <div className="grid grid-cols-1 gap-2">
              {candidates.map((candidate, index) => (
                <CandidateCard
                  key={candidate.release_id}
                  candidate={candidate}
                  index={index}
                  selected={index === picked}
                  onSelect={() => setPicked(index)}
                />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border p-4 text-small text-muted-foreground">
              Кандидатов нет: укажите релиз вручную или пропустите группу.
            </p>
          )}
        </section>
      </div>
      {chosen && (
        <section aria-labelledby="decision-mapping" className="grid grid-cols-1 gap-2">
          <h3 id="decision-mapping" className="text-subtitle font-semibold">
            Сопоставление с «{chosen.title}»
          </h3>
          <MappingTable files={group.files} candidate={chosen} />
        </section>
      )}
      <div className="sticky bottom-0 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-popover/95 p-2.5 shadow-lg backdrop-blur">
        <Button disabled={!chosen || resolve.isPending} onClick={apply}>
          {resolve.isPending ? <LoaderCircle className="animate-spin" /> : <Check />}
          Применить
          <Kbd className="border-primary-foreground/25 bg-primary-foreground/15 text-primary-foreground">Enter</Kbd>
        </Button>
        <Button variant="outline" disabled={resolve.isPending} onClick={skip}>
          <SkipForward />
          Пропустить
          <Kbd>S</Kbd>
        </Button>
        <Button variant="ghost" disabled={resolve.isPending} onClick={() => setManual(true)}>
          Указать релиз...
        </Button>
        <p className="ml-auto hidden items-center gap-1 text-caption text-muted-foreground xl:flex">
          <Kbd>1</Kbd>-<Kbd>5</Kbd> кандидат, <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> группы
        </p>
      </div>
      <ReleaseDialog
        open={manual}
        onOpenChange={setManual}
        description={`Релиз для «${group.title}»: файлы лягут по его трекам и тегам.`}
        pending={resolve.isPending}
        onSubmit={(releaseId) =>
          decide({ kind: "musicbrainz", value: releaseId }, `«${summary.title}» в библиотеке по указанному релизу`)
        }
      />
    </section>
  )
}

function PanelSkeleton() {
  return (
    <div aria-busy="true" aria-label="Разбираю группу" className="grid grid-cols-1 gap-4">
      <Skeleton className="h-7 w-2/3" />
      <div className="grid grid-cols-1 gap-2">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-[74px] rounded-xl" />
        ))}
      </div>
    </div>
  )
}
```

**File:** `app/src/features/organize/DecisionsTab.tsx`

```tsx
import { CircleCheck } from "lucide-react"
import { useState } from "react"
import { useDecisions } from "@/api/queries"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { useNavigation } from "@/stores/navigation"
import { DecisionList } from "./DecisionList"
import { DecisionPanel } from "./DecisionPanel"

interface Selection {
  id: string | null
  /** Место в списке: когда группа решена и ушла, на её место встаёт следующая. */
  index: number
}

/** Вкладка «Требует решения»: список спорных групп и панель решения по выбранной. */
export function DecisionsTab() {
  const decisions = useDecisions()
  const setTab = useNavigation((state) => state.setTab)
  const [selection, setSelection] = useState<Selection>({ id: null, index: 0 })
  const slow = useDelayedFlag(decisions.isPending, 300)

  if (decisions.isPending) return slow ? <DecisionsSkeleton /> : null
  if (decisions.isError) return <ErrorNotice error={decisions.error} onRetry={() => void decisions.refetch()} />
  const list = decisions.data
  if (!list.length) {
    return (
      <EmptyState
        icon={CircleCheck}
        title="Решать нечего"
        description="Здесь появятся загрузки, для которых нашлось несколько похожих релизов"
        action={
          <Button variant="outline" onClick={() => setTab("organize", "inbox")}>
            Открыть входящие
          </Button>
        }
      />
    )
  }

  const current =
    list.find((item) => item.group_id === selection.id) ?? list[Math.min(selection.index, list.length - 1)]
  const position = list.indexOf(current)
  const select = (index: number) => {
    const item = list[index]
    if (item) setSelection({ id: item.group_id, index })
  }

  return (
    <div className="grid grid-cols-[320px_minmax(0,1fr)] items-start gap-6">
      <DecisionList
        items={list}
        selectedId={current.group_id}
        onSelect={(groupId) => select(list.findIndex((item) => item.group_id === groupId))}
      />
      <DecisionPanel key={current.group_id} summary={current} onMove={(step) => select(position + step)} />
    </div>
  )
}

function DecisionsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Загружаю решения" className="grid grid-cols-[320px_minmax(0,1fr)] gap-6">
      <div className="grid grid-cols-1 gap-1">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-14 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Commit**

```bash
git add app/src
git commit -m "Add the decisions tab with keyboard choices and undo toasts" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 5: Вкладка «Входящие»

**Files:**
- Create: `app/src/features/organize/InboxRow.tsx`, `app/src/features/organize/InboxTab.tsx`
- Modify: `app/src/test/setup.ts` (заглушки захвата указателя для меню Radix)
- Test: `app/src/features/organize/InboxTab.test.tsx`

**Interfaces:**
- Consumes: `useInbox`, `useReidentify`, `useAcceptAsIs`, `useAssignRelease`, `useTrash`, `IdentifyMode`, `InboxFile`, `MoveResult` (Task 2); `inboxTitle`, `canAcceptAsIs`, `inboxMatches`, `sourceHost` (Task 2); `ReleaseDialog`, `fileTrack`, `toastWithUndo` (Task 3); `capitalize`, `countLabel`, `FILES`, `formatDuration`, `formatRelative`; `fileCoverUrl`; `revealPath`, `openUrl`; shadcn `Checkbox`, `DropdownMenu`, `AlertDialog`, `Input`; `useNavigation`; фикстура `makeInboxFile`.
- Produces:
  - `type InboxAction = "identify" | "fingerprint" | "release" | "accept" | "trash"`.
  - `InboxRow({ file, selected, onSelect(selected), onAction(action), onDecide })`: флажок «Выбрать: <название>», причина («Требует решения» ведёт к решению), меню «Действия: <название>».
  - `InboxTab()`: поиск, «Выбрать все», панель выбранного («Опознать заново», «По отпечатку», «Указать релиз...», «Принять как есть» с объяснением, когда недоступно, «В корзину», «Снять выбор»), подтверждение корзины, тосты с откатом.

- [ ] **Step 1: Write the failing test**

**File:** `app/src/features/organize/InboxTab.test.tsx`

```tsx
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeInboxFile } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { InboxTab } from "./InboxTab"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const RELEASE = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"
const initialNavigation = useNavigation.getState()
const FILES = [
  makeInboxFile({ path: "C:\\in\\a.opus", name: "a.opus", title: "Song A", artist: "Band" }),
  makeInboxFile({ path: "C:\\in\\b.opus", name: "b.opus", title: null, artist: null, note: null }),
  makeInboxFile({ path: "C:\\in\\c.opus", name: "c.opus", title: "Song C", note: "требует решения", pending_decision: "g1" }),
]

function sent(api: ReturnType<typeof mockApi>, path: string) {
  return api.calls.find((call) => call.path === path)?.body
}

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("InboxTab", () => {
  it("причины, выбор, без тегов принять нельзя, опознание по отпечатку", async () => {
    const api = mockApi({
      "GET /api/organize/inbox": () => FILES,
      "POST /api/organize/inbox/reidentify": () => ({ queued: true }),
    })
    renderWithProviders(<InboxTab />)
    expect(await screen.findByText("Song A")).toBeInTheDocument()
    expect(screen.getByText("Релиз не найден")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("checkbox", { name: "Выбрать: Song A" }))
    await userEvent.click(screen.getByRole("checkbox", { name: "Выбрать: b.opus" }))
    expect(screen.getByText("Выбрано: 2")).toBeInTheDocument()
    const accept = screen.getByRole("button", { name: "Принять как есть" })
    expect(accept).toBeDisabled()
    expect(accept).toHaveAccessibleDescription(
      "Принять как есть можно, когда у каждого выбранного файла есть исполнитель и название",
    )
    await userEvent.click(screen.getByRole("button", { name: "По отпечатку" }))
    await vi.waitFor(() =>
      expect(sent(api, "/api/organize/inbox/reidentify")).toEqual({
        paths: ["C:\\in\\a.opus", "C:\\in\\b.opus"],
        mode: "fingerprint_only",
      }),
    )
    await vi.waitFor(() => expect(screen.queryByText("Выбрано: 2")).not.toBeInTheDocument())
  })

  it("файл, ждущий решения, ведёт к нему; поиск сужает список", async () => {
    mockApi({ "GET /api/organize/inbox": () => FILES })
    renderWithProviders(<InboxTab />)
    await userEvent.click(await screen.findByRole("button", { name: "Требует решения" }))
    expect(useNavigation.getState()).toMatchObject({ section: "organize", tabs: { organize: "decisions" } })
    await userEvent.type(screen.getByRole("searchbox", { name: "Поиск во входящих" }), "song c")
    expect(screen.getAllByRole("listitem")).toHaveLength(1)
    expect(screen.getByText("Найдено: 1 из 3")).toBeInTheDocument()
  })

  it("указать релиз из меню строки: тост с откатом", async () => {
    const api = mockApi({
      "GET /api/organize/inbox": () => FILES,
      "POST /api/organize/inbox/assign": () => ({ journal: "run-2.jsonl", moved: 1, errors: [] }),
    })
    renderWithProviders(<InboxTab />)
    await userEvent.click(await screen.findByRole("button", { name: "Действия: Song A" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Указать релиз..." }))
    await userEvent.type(await screen.findByLabelText("Ссылка или ID релиза"), `${RELEASE}{Enter}`)
    await vi.waitFor(() =>
      expect(sent(api, "/api/organize/inbox/assign")).toEqual({ paths: ["C:\\in\\a.opus"], release: RELEASE }),
    )
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "По указанному релизу: 1 файл в библиотеке",
        expect.objectContaining({ action: expect.objectContaining({ label: "Отменить" }) }),
      ),
    )
  })

  it("в корзину только после подтверждения", async () => {
    const api = mockApi({
      "GET /api/organize/inbox": () => FILES,
      "POST /api/organize/inbox/trash": () => ({ trashed: 1 }),
    })
    renderWithProviders(<InboxTab />)
    await userEvent.click(await screen.findByRole("button", { name: "Действия: Song A" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "В корзину" }))
    const dialog = await screen.findByRole("alertdialog")
    expect(sent(api, "/api/organize/inbox/trash")).toBeUndefined()
    await userEvent.click(within(dialog).getByRole("button", { name: "В корзину" }))
    await vi.waitFor(() => expect(sent(api, "/api/organize/inbox/trash")).toEqual({ paths: ["C:\\in\\a.opus"] }))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("В корзине: 1 файл"))
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test`
Expected: FAIL: не находится `./InboxTab`.

- [ ] **Step 3: Заглушки для меню Radix в jsdom**

**Edit:** `app/src/test/setup.ts`: после строки `Element.prototype.scrollIntoView ??= function scrollIntoView() {}` добавить:

```ts
// Меню и списки Radix спрашивают захват указателя, которого в jsdom нет.
Element.prototype.hasPointerCapture ??= function hasPointerCapture() {
  return false
}
Element.prototype.setPointerCapture ??= function setPointerCapture() {}
Element.prototype.releasePointerCapture ??= function releasePointerCapture() {}
```

- [ ] **Step 4: Строка и вкладка входящих**

**File:** `app/src/features/organize/InboxRow.tsx`

```tsx
import {
  Check,
  CircleHelp,
  Disc3,
  ExternalLink,
  Fingerprint,
  FolderOpen,
  Info,
  MoreHorizontal,
  ScanSearch,
  Trash2,
} from "lucide-react"
import { fileCoverUrl } from "@/api/client"
import type { InboxFile } from "@/api/organize"
import { CoverArt } from "@/components/common/CoverArt"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PlayButton } from "@/features/player/PlayButton"
import { capitalize, formatDuration, formatRelative } from "@/lib/format"
import { openUrl, revealPath } from "@/lib/platform"
import { cn } from "@/lib/utils"
import { canAcceptAsIs, inboxTitle, sourceHost } from "./labels"
import { fileTrack } from "./tracks"

export type InboxAction = "identify" | "fingerprint" | "release" | "accept" | "trash"

interface InboxRowProps {
  file: InboxFile
  selected: boolean
  onSelect: (selected: boolean) => void
  onAction: (action: InboxAction) => void
  onDecide: () => void
}

/** Строка входящих: флажок, обложка, теги или имя файла, причина, длительность, прослушивание, меню действий. */
export function InboxRow({ file, selected, onSelect, onAction, onDecide }: InboxRowProps) {
  const title = inboxTitle(file)
  const meta = [file.artist, file.album].filter(Boolean).join(" · ")
  const source = file.source_url
  const details = [meta || file.relative, sourceHost(source)].filter(Boolean).join(" · ")
  const acceptable = canAcceptAsIs(file)
  return (
    <li
      className={cn(
        "flex items-center gap-3 border-b border-border px-3 py-2 last:border-b-0",
        selected && "bg-primary/5",
      )}
    >
      <Checkbox
        aria-label={`Выбрать: ${title}`}
        checked={selected}
        onCheckedChange={(value) => onSelect(value === true)}
      />
      <CoverArt src={file.has_art ? fileCoverUrl(file.path) : null} className="size-10" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{title}</p>
        <p className="truncate text-small text-muted-foreground" title={file.relative}>
          {details}
        </p>
      </div>
      {file.pending_decision ? (
        <button
          type="button"
          onClick={onDecide}
          className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <StatusBadge tone="warning" icon={CircleHelp}>
            Требует решения
          </StatusBadge>
        </button>
      ) : file.note ? (
        <StatusBadge tone="muted" icon={Info} className="max-w-56">
          <span className="min-w-0 truncate">{capitalize(file.note)}</span>
        </StatusBadge>
      ) : null}
      <span className="w-12 shrink-0 text-right text-caption text-muted-foreground tabular-nums">
        {formatDuration(file.duration)}
      </span>
      <span className="hidden w-28 shrink-0 text-right text-caption text-muted-foreground xl:block">
        {formatRelative(file.modified)}
      </span>
      <PlayButton size="sm" track={fileTrack(file.path, title, file.artist, file.has_art)} />
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label={`Действия: ${title}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuItem onSelect={() => onAction("identify")}>
            <ScanSearch />
            Опознать заново
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onAction("fingerprint")}>
            <Fingerprint />
            Опознать по отпечатку
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onAction("release")}>
            <Disc3 />
            Указать релиз...
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!acceptable} onSelect={() => onAction("accept")}>
            <Check />
            {acceptable ? "Принять как есть" : "Принять как есть: нет исполнителя или названия"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void revealPath(file.path)}>
            <FolderOpen />
            Показать в проводнике
          </DropdownMenuItem>
          {source && (
            <DropdownMenuItem onSelect={() => void openUrl(source)}>
              <ExternalLink />
              Открыть источник
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => onAction("trash")}>
            <Trash2 />В корзину
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
```

**File:** `app/src/features/organize/InboxTab.tsx`

```tsx
import { Check, Disc3, Fingerprint, Inbox, RefreshCw, ScanSearch, Search, Trash2, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import {
  type IdentifyMode,
  type InboxFile,
  type MoveResult,
  useAcceptAsIs,
  useAssignRelease,
  useInbox,
  useReidentify,
  useTrash,
} from "@/api/organize"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { IconAction } from "@/components/common/IconAction"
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
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { FILES, countLabel } from "@/lib/format"
import { useNavigation } from "@/stores/navigation"
import { type InboxAction, InboxRow } from "./InboxRow"
import { canAcceptAsIs, inboxMatches } from "./labels"
import { ReleaseDialog } from "./ReleaseDialog"
import { toastWithUndo } from "./undo"

/** Действие, ждущее диалога; bulk: над выбранными, после успеха выбор снимается. */
type Pending = { kind: "release" | "trash"; paths: string[]; bulk: boolean } | null

function failed(fallback: string) {
  return (error: unknown) => {
    toast.error(error instanceof Error ? error.message : fallback)
    return false
  }
}

/** Итог перемещения: тост с откатом, если что-то легло в библиотеку, и первая ошибка, если были. */
function report(result: MoveResult, what: string): boolean {
  if (result.moved > 0) toastWithUndo(`${what}: ${countLabel(result.moved, FILES)} в библиотеке`, result.journal)
  const [first, ...rest] = result.errors
  if (first) toast.error(rest.length ? `${first} (и ещё ${rest.length})` : first)
  else if (result.moved === 0) toast.info(`${what}: ничего не перемещено`)
  return result.moved > 0
}

/** Вкладка «Входящие»: неопознанные файлы с причиной, поиск, выбор и действия над выбранными. */
export function InboxTab() {
  const inbox = useInbox()
  const reidentify = useReidentify()
  const accept = useAcceptAsIs()
  const assign = useAssignRelease()
  const trash = useTrash()
  const navigate = useNavigation((state) => state.navigate)
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [pending, setPending] = useState<Pending>(null)
  const slow = useDelayedFlag(inbox.isPending, 300)
  const busy = reidentify.isPending || accept.isPending || assign.isPending || trash.isPending

  const run = {
    identify: (paths: string[], mode: IdentifyMode) =>
      reidentify.mutateAsync({ paths, mode }).then(() => {
        const what = mode === "fingerprint_only" ? "Опознаю по отпечатку" : "Опознаю заново"
        toast.info(`${what}: ${countLabel(paths.length, FILES)}`)
        return true
      }, failed("Не удалось поставить опознание")),
    accept: (paths: string[]) =>
      accept.mutateAsync(paths).then((result) => report(result, "Принято как есть"), failed("Не удалось принять файлы")),
    assign: (paths: string[], release: string) =>
      assign
        .mutateAsync({ paths, release })
        .then((result) => report(result, "По указанному релизу"), failed("Не удалось применить релиз")),
    trash: (paths: string[]) =>
      trash.mutateAsync(paths).then((result) => {
        toast.success(`В корзине: ${countLabel(result.trashed, FILES)}`)
        return true
      }, failed("Не удалось убрать в корзину")),
  }

  if (inbox.isPending) return slow ? <InboxSkeleton /> : null
  if (inbox.isError) return <ErrorNotice error={inbox.error} onRetry={() => void inbox.refetch()} />
  const files = inbox.data
  if (!files.length) {
    return (
      <EmptyState
        icon={Inbox}
        title="Во входящих пусто"
        description="Сюда попадают загрузки, которые не удалось опознать: их можно опознать заново, указать релиз или принять как есть"
        action={
          <Button variant="outline" onClick={() => navigate("download")}>
            Перейти к загрузке
          </Button>
        }
      />
    )
  }

  const visible = files.filter((file) => inboxMatches(file, search))
  const chosen = files.filter((file) => selected.has(file.path))
  const paths = chosen.map((file) => file.path)
  const acceptable = chosen.every(canAcceptAsIs)
  const shown = visible.filter((file) => selected.has(file.path)).length

  const clear = () => setSelected(new Set())
  const toggle = (path: string, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      if (on) next.add(path)
      else next.delete(path)
      return next
    })
  const toggleVisible = (on: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      for (const file of visible) {
        if (on) next.add(file.path)
        else next.delete(file.path)
      }
      return next
    })
  const bulk = (outcome: Promise<boolean>) => void outcome.then((ok) => ok && clear())
  const finish = (outcome: Promise<boolean>, fromSelection: boolean) =>
    void outcome.then((ok) => {
      if (!ok) return
      setPending(null)
      if (fromSelection) clear()
    })
  const act = (file: InboxFile, action: InboxAction) => {
    const one = [file.path]
    if (action === "identify") void run.identify(one, "normal")
    else if (action === "fingerprint") void run.identify(one, "fingerprint_only")
    else if (action === "accept") void run.accept(one)
    else setPending({ kind: action, paths: one, bulk: false })
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      {chosen.length ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/6 px-3 py-2">
          <span className="mr-1 text-small font-medium">Выбрано: {chosen.length}</span>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => bulk(run.identify(paths, "normal"))}>
            <ScanSearch />
            Опознать заново
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => bulk(run.identify(paths, "fingerprint_only"))}
          >
            <Fingerprint />
            По отпечатку
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => setPending({ kind: "release", paths, bulk: true })}
          >
            <Disc3 />
            Указать релиз...
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || !acceptable}
            aria-describedby={acceptable ? undefined : "inbox-accept-reason"}
            onClick={() => bulk(run.accept(paths))}
          >
            <Check />
            Принять как есть
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-destructive"
            disabled={busy}
            onClick={() => setPending({ kind: "trash", paths, bulk: true })}
          >
            <Trash2 />В корзину
          </Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={clear}>
            <X />
            Снять выбор
          </Button>
          {!acceptable && (
            <p id="inbox-accept-reason" className="w-full text-caption text-muted-foreground">
              Принять как есть можно, когда у каждого выбранного файла есть исполнитель и название
            </p>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="relative w-full max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Поиск во входящих"
              placeholder="Название, исполнитель или файл"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-8"
            />
          </div>
          <span className="text-small text-muted-foreground">{countLabel(files.length, FILES)}</span>
          <div className="ml-auto">
            <IconAction label="Перечитать входящие" icon={RefreshCw} onClick={() => void inbox.refetch()} />
          </div>
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center gap-3 border-b border-border bg-muted/40 px-3 py-2 text-caption text-muted-foreground">
          <Checkbox
            aria-label="Выбрать все"
            checked={shown === 0 ? false : shown === visible.length ? true : "indeterminate"}
            disabled={!visible.length}
            onCheckedChange={(value) => toggleVisible(value === true)}
          />
          <span>{search.trim() ? `Найдено: ${visible.length} из ${files.length}` : "Все файлы во входящих"}</span>
        </div>
        {visible.length ? (
          <ul aria-label="Файлы во входящих">
            {visible.map((file) => (
              <InboxRow
                key={file.path}
                file={file}
                selected={selected.has(file.path)}
                onSelect={(on) => toggle(file.path, on)}
                onAction={(action) => act(file, action)}
                onDecide={() => navigate("organize", "decisions")}
              />
            ))}
          </ul>
        ) : (
          <p className="px-3 py-10 text-center text-small text-muted-foreground">Ничего не нашлось</p>
        )}
      </div>
      <ReleaseDialog
        open={pending?.kind === "release"}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        description={`Выбрано: ${countLabel(pending?.paths.length ?? 0, FILES)}. Файлы лягут по трекам и тегам этого релиза MusicBrainz.`}
        pending={assign.isPending}
        onSubmit={(release) => {
          if (pending) finish(run.assign(pending.paths, release), pending.bulk)
        }}
      />
      <AlertDialog
        open={pending?.kind === "trash"}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Отправить в корзину?</AlertDialogTitle>
            <AlertDialogDescription>
              В корзину Windows: {countLabel(pending?.paths.length ?? 0, FILES)}. Оттуда файлы можно восстановить.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={trash.isPending}
              onClick={(event) => {
                event.preventDefault()
                if (pending) finish(run.trash(pending.paths), pending.bulk)
              }}
            >
              В корзину
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function InboxSkeleton() {
  return (
    <div aria-busy="true" aria-label="Загружаю входящие" className="overflow-hidden rounded-xl border border-border">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
          <Skeleton className="size-4 rounded" />
          <Skeleton className="size-10 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 6: Commit**

```bash
git add app/src
git commit -m "Add the inbox tab with bulk and per-file actions" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Страница «Организация», занятость организатора, палитра команд, проверка вживую

**Files:**
- Create: `app/src/features/organize/OrganizerStatus.tsx`
- Modify: `app/src/features/organize/OrganizePage.tsx` (целиком), `app/src/components/shell/CommandPalette.tsx` (группа «Организация»)
- Test: `app/src/features/organize/OrganizePage.test.tsx`, `app/src/components/shell/CommandPalette.test.tsx`

**Interfaces:**
- Consumes: `useDecisions`, `useInbox`, `useOrganizer`, `DecisionsTab` (Task 4), `InboxTab` (Task 5), `CountBadge`, `Page`, `PageHeader`, shadcn `Tabs`, `CommandGroup`, `CommandItem`, `useNavigation`.
- Produces:
  - `OrganizerStatus()`: `role="status"` с задачей, текущей группой, «N из M» и «ещё N в очереди», пока организатор занят.
  - `OrganizePage()`: вкладки «Требует решения» (счётчик решений) и «Входящие» (счётчик файлов), выбранная вкладка хранится в `useNavigation().tabs.organize` (по умолчанию `decisions`).
  - Палитра команд: группа «Организация» с командами «Требует решения» и «Входящие».

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/features/organize/OrganizePage.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { useOrganizer } from "@/stores/organizer"
import { mockApi } from "@/test/api"
import { makeDecision, makeGroup, makeInboxFile, makeSettings } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { OrganizePage } from "./OrganizePage"

const initialNavigation = useNavigation.getState()
const idleOrganizer = useOrganizer.getState()

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
  useOrganizer.setState(idleOrganizer, true)
})

describe("OrganizePage", () => {
  it("вкладки со счётчиками, выбор запоминается, видно, чем занят организатор", async () => {
    mockApi({
      "GET /api/organize/decisions": () => [makeDecision()],
      "GET /api/organize/decisions/g1": () => makeGroup(),
      "GET /api/organize/inbox": () => [makeInboxFile(), makeInboxFile({ path: "C:\\in\\b.opus", name: "b.opus" })],
      "GET /api/settings": () => makeSettings(),
    })
    useOrganizer.getState().setBusy({ busy: true, task: "Опознаю входящие", queued: 1 })
    useOrganizer
      .getState()
      .setProgress({ task: "Входящие", stage: "identify", current: 2, total: 5, message: "Band - Song" })
    renderWithProviders(<OrganizePage />)
    await vi.waitFor(() => expect(screen.getByRole("tab", { name: /Требует решения/ })).toHaveTextContent("1"))
    await vi.waitFor(() => expect(screen.getByRole("tab", { name: /Входящие/ })).toHaveTextContent("2"))
    const status = screen.getByRole("status")
    expect(status).toHaveTextContent("Опознаю входящие")
    expect(status).toHaveTextContent("Band - Song")
    expect(status).toHaveTextContent("2 из 5")
    expect(status).toHaveTextContent("ещё 1 в очереди")
    await userEvent.click(screen.getByRole("tab", { name: /Входящие/ }))
    expect(useNavigation.getState().tabs.organize).toBe("inbox")
    expect(await screen.findByRole("checkbox", { name: "Выбрать все" })).toBeInTheDocument()
  })

  it("свободный организатор не показывает статус", () => {
    mockApi({ "GET /api/organize/decisions": () => [], "GET /api/organize/inbox": () => [] })
    renderWithProviders(<OrganizePage />)
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })
})
```

**File:** `app/src/components/shell/CommandPalette.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { renderWithProviders } from "@/test/render"
import { CommandPalette } from "./CommandPalette"

const initialNavigation = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("CommandPalette", () => {
  it("команды организации открывают нужную вкладку", async () => {
    useNavigation.setState({ paletteOpen: true })
    renderWithProviders(<CommandPalette />)
    await userEvent.click(screen.getByRole("option", { name: "Входящие" }))
    expect(useNavigation.getState()).toMatchObject({
      section: "organize",
      paletteOpen: false,
      tabs: { organize: "inbox" },
    })
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: в `OrganizePage` нет вкладок и статуса, в палитре нет команды «Входящие».

- [ ] **Step 3: Статус организатора и страница**

**File:** `app/src/features/organize/OrganizerStatus.tsx`

```tsx
import { LoaderCircle } from "lucide-react"
import { useOrganizer } from "@/stores/organizer"

/** Чем занят организатор: задача, текущая группа, ход и очередь. Пока он свободен, ничего. */
export function OrganizerStatus() {
  const busy = useOrganizer((state) => state.busy)
  const task = useOrganizer((state) => state.task)
  const queued = useOrganizer((state) => state.queued)
  const progress = useOrganizer((state) => state.progress)
  if (!busy) return null
  const step = progress?.total ? `${progress.current} из ${progress.total}` : null
  return (
    <div
      role="status"
      className="flex max-w-md items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-caption text-muted-foreground"
    >
      <LoaderCircle
        className="size-3.5 shrink-0 animate-spin text-primary motion-reduce:animate-none"
        aria-hidden="true"
      />
      <span className="truncate font-medium text-foreground">{task ?? "Организатор работает"}</span>
      {progress?.message && <span className="min-w-0 truncate">{progress.message}</span>}
      {step && <span className="shrink-0 tabular-nums">{step}</span>}
      {queued > 0 && <span className="shrink-0">ещё {queued} в очереди</span>}
    </div>
  )
}
```

**File:** `app/src/features/organize/OrganizePage.tsx`

```tsx
import { useInbox } from "@/api/organize"
import { useDecisions } from "@/api/queries"
import { CountBadge } from "@/components/common/CountBadge"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useNavigation } from "@/stores/navigation"
import { DecisionsTab } from "./DecisionsTab"
import { InboxTab } from "./InboxTab"
import { OrganizerStatus } from "./OrganizerStatus"

/** Экран «Организация»: спорные релизы и входящие. */
export function OrganizePage() {
  const tab = useNavigation((state) => state.tabs.organize ?? "decisions")
  const setTab = useNavigation((state) => state.setTab)
  const decisions = useDecisions().data?.length ?? 0
  const inbox = useInbox().data?.length ?? 0
  return (
    <Page width="wide">
      <PageHeader
        title="Организация"
        description="Спорные релизы и входящие: выберите релиз, укажите свой или примите файлы как есть."
        actions={<OrganizerStatus />}
      />
      <Tabs value={tab} onValueChange={(value) => setTab("organize", value)}>
        <TabsList>
          <TabsTrigger value="decisions" className="gap-2 px-3">
            Требует решения
            {decisions > 0 && <CountBadge value={decisions} />}
          </TabsTrigger>
          <TabsTrigger value="inbox" className="gap-2 px-3">
            Входящие
            {inbox > 0 && <CountBadge value={inbox} className="bg-muted text-muted-foreground" />}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="decisions" className="mt-4">
          <DecisionsTab />
        </TabsContent>
        <TabsContent value="inbox" className="mt-4">
          <InboxTab />
        </TabsContent>
      </Tabs>
    </Page>
  )
}
```

- [ ] **Step 4: Команды организации в палитре**

**Edit:** `app/src/components/shell/CommandPalette.tsx`:

1. Импорт иконок заменить на:

```tsx
import { CircleHelp, Inbox, Monitor, Moon, PanelLeft, Sun } from "lucide-react"
```

2. После закрывающего `</CommandGroup>` группы «Разделы» добавить:

```tsx
          <CommandGroup heading="Организация">
            <CommandItem value="Требует решения" onSelect={run(() => navigate("organize", "decisions"))}>
              <CircleHelp strokeWidth={1.75} />
              Требует решения
            </CommandItem>
            <CommandItem value="Входящие" onSelect={run(() => navigate("organize", "inbox"))}>
              <Inbox strokeWidth={1.75} />
              Входящие
            </CommandItem>
          </CommandGroup>
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 6: Проверка против живого бэкенда**

Перезапустить `backend-dev` (новый маршрут и миграции), собрать интерфейс (`pnpm vite build --mode development --outDir ../.dev-data/ui`, `app-static`; при достатке памяти можно `app-dev`). Проверить на файлах, оставшихся от проверок планов 3b и 3c:
- «Требует решения»: список и панель, обложки и скоры кандидатов, разбивка скора, сопоставление с расхождениями, клавиши 1-5, стрелки, Enter и S, «Указать релиз» с проверкой ссылки, «Открыть в MusicBrainz» (в браузере открывает вкладку), тост «Отменить» возвращает группу в список.
- «Входящие»: причины, поиск, выбор и «Выбрать все», «Опознать заново» и «По отпечатку» (статус организатора в шапке), «Указать релиз» для файла с известным альбомом (ссылку на релиз взять на musicbrainz.org), «Принять как есть» (недоступно без тегов), «В корзину» с подтверждением, тост «Отменить».
- Нет горизонтальной прокрутки на ширине окна 1024 и шире, тёмная и светлая темы.
Найденные расхождения исправляются с тестом.

- [ ] **Step 7: Commit**

```bash
git add app/src
git commit -m "Assemble the organize screen with tabs, organizer status and palette commands" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Финальная проверка плана

- Бэкенд: `.venv\Scripts\python.exe -m pytest -q` (из `backend\`): зелёный.
- Фронтенд: `pnpm test`, `pnpm build`, `pnpm lint` (из `app\`): зелёные.
- Поиск длинного тире по изменённым файлам ничего не находит.
- Проверка против живого бэкенда (Task 6) пройдена.
