"""Акустический фингерпринт: fpcalc (Chromaprint) плюс AcoustID.

Используется как запасной путь, когда теги и имя файла не дают
надёжного совпадения.
"""

from __future__ import annotations

import io
import logging
import os
import platform
import shutil
import zipfile
from pathlib import Path
from typing import Any, Optional

log = logging.getLogger("musictidy.fingerprint")

CHROMAPRINT_VERSION = "1.5.1"
RELEASE_URL = (
    "https://github.com/acoustid/chromaprint/releases/download/"
    f"v{CHROMAPRINT_VERSION}/chromaprint-fpcalc-{CHROMAPRINT_VERSION}-{{platform}}.zip"
)

_PLATFORM_SUFFIX = {
    ("Windows", "AMD64"): "windows-x86_64",
    ("Windows", "x86"): "windows-i686",
    ("Linux", "x86_64"): "linux-x86_64",
    ("Darwin", "x86_64"): "macos-x86_64",
    ("Darwin", "arm64"): "macos-x86_64",
}

ACOUSTID_SIGNUP_URL = "https://acoustid.org/new-application"


class Fingerprinter:
    """Обёртка над fpcalc и AcoustID."""

    def __init__(self, api_key: str, bin_dir: Path, enabled: bool = True) -> None:
        self.api_key = (api_key or "").strip()
        self.bin_dir = bin_dir
        self.enabled = enabled
        self._fpcalc: Optional[str] = None
        self._checked = False
        # Считаем именно посчитанные отпечатки, а не удачные ответы AcoustID:
        # иначе неизвестный базе трек выглядит как несработавший fpcalc.
        self.computed = 0
        self.matched = 0
        self.api_error: Optional[str] = None
        # Один файл опрашивается дважды: при перегруппировке и при
        # опознании. Отпечаток стоит секунд, ответ AcoustID стоит запроса.
        self._lookup_cache: dict[str, list[dict[str, Any]]] = {}

    # --- fpcalc ----------------------------------------------------------

    @staticmethod
    def _binary_name() -> str:
        return "fpcalc.exe" if os.name == "nt" else "fpcalc"

    def find_fpcalc(self) -> Optional[str]:
        """Ищет fpcalc в переменной окружения, локальной папке bin и PATH."""
        if self._checked:
            return self._fpcalc

        self._checked = True
        candidates: list[Optional[str]] = [
            os.environ.get("FPCALC"),
            str(self.bin_dir / self._binary_name()),
            shutil.which("fpcalc"),
        ]
        for candidate in candidates:
            if candidate and Path(candidate).is_file():
                self._fpcalc = str(Path(candidate).resolve())
                os.environ["FPCALC"] = self._fpcalc
                return self._fpcalc
        return None

    def download_url(self) -> Optional[str]:
        key = (platform.system(), platform.machine())
        suffix = _PLATFORM_SUFFIX.get(key)
        if not suffix and key[0] == "Windows":
            suffix = "windows-x86_64"
        if not suffix:
            return None
        return RELEASE_URL.format(platform=suffix)

    def install_fpcalc(self, http) -> Optional[str]:
        """Скачивает и распаковывает fpcalc в локальную папку bin."""
        url = self.download_url()
        if not url:
            log.warning("нет сборки fpcalc для %s", platform.platform())
            return None

        log.info("скачиваю fpcalc: %s", url)
        payload = http.get_bytes(url)
        if not payload:
            log.warning("не удалось скачать fpcalc")
            return None

        self.bin_dir.mkdir(parents=True, exist_ok=True)
        try:
            with zipfile.ZipFile(io.BytesIO(payload)) as archive:
                for member in archive.namelist():
                    name = Path(member).name
                    if name.lower() in ("fpcalc", "fpcalc.exe"):
                        target = self.bin_dir / name
                        with archive.open(member) as source, open(target, "wb") as dest:
                            shutil.copyfileobj(source, dest)
                        target.chmod(0o755)
                        self._fpcalc = str(target.resolve())
                        self._checked = True
                        os.environ["FPCALC"] = self._fpcalc
                        return self._fpcalc
        except (zipfile.BadZipFile, OSError) as exc:
            log.warning("архив fpcalc повреждён: %s", exc)
        return None

    # --- AcoustID --------------------------------------------------------

    @property
    def ready(self) -> bool:
        return bool(self.enabled and self.api_key and self.find_fpcalc())

    def missing_reason(self) -> Optional[str]:
        if not self.enabled:
            return "фингерпринт выключен"
        if not self.api_key:
            return f"нет ACOUSTID_API_KEY (получить бесплатно: {ACOUSTID_SIGNUP_URL})"
        if not self.find_fpcalc():
            return "не найден fpcalc (запустите с флагом --setup)"
        return None

    def fingerprint(self, path: Path) -> Optional[tuple[float, str]]:
        """Считает фингерпринт файла. None при любой ошибке."""
        if not self.ready:
            return None
        try:
            import acoustid
        except ImportError:  # pragma: no cover
            log.warning("пакет pyacoustid не установлен")
            return None
        try:
            duration, fp = acoustid.fingerprint_file(str(path))
        except Exception as exc:  # noqa: BLE001
            log.warning("fpcalc не смог обработать %s: %s", path.name, exc)
            return None
        self.computed += 1
        return float(duration), fp.decode("ascii") if isinstance(fp, bytes) else str(fp)

    def lookup(self, path: Path, min_score: float = 0.5) -> list[dict[str, Any]]:
        """Возвращает записи AcoustID, отсортированные по убыванию score.

        Каждый элемент: recording_id, title, artist, artist_id, release_ids, score.
        """
        cached = self._lookup_cache.get(str(path))
        if cached is not None:
            return [item for item in cached if item["score"] >= min_score]
        if not self.ready:
            return []
        try:
            import acoustid
        except ImportError:  # pragma: no cover
            return []

        computed = self.fingerprint(path)
        if not computed:
            return []
        duration, fp = computed

        try:
            response = acoustid.lookup(
                self.api_key, fp, duration, meta="recordings releaseids"
            )
        except Exception as exc:  # noqa: BLE001
            log.debug("AcoustID не ответил для %s: %s", path.name, exc)
            return []

        if not isinstance(response, dict) or response.get("status") != "ok":
            self._report_api_error(response)
            return []

        results: list[dict[str, Any]] = []
        for entry in response.get("results") or []:
            score = float(entry.get("score") or 0.0)
            for recording in entry.get("recordings") or []:
                artists = recording.get("artists") or []
                results.append(
                    {
                        "recording_id": recording.get("id"),
                        "title": recording.get("title"),
                        "artist": artists[0].get("name") if artists else None,
                        "artist_id": artists[0].get("id") if artists else None,
                        "release_ids": [
                            r.get("id") for r in (recording.get("releases") or []) if r.get("id")
                        ],
                        "score": score,
                    }
                )
        results.sort(key=lambda item: item["score"], reverse=True)
        self._lookup_cache[str(path)] = results
        if results:
            self.matched += 1
        else:
            log.debug("AcoustID не знает %s", path.name)
        return [item for item in results if item["score"] >= min_score]

    def _report_api_error(self, response: Any) -> None:
        """Отличает отказ сервиса от честного отсутствия совпадения.

        Молчаливый возврат пустого списка выглядел бы как неизвестный
        трек, и неверный ключ нельзя было бы отличить от редкой записи.
        """
        error = (response or {}).get("error") if isinstance(response, dict) else None
        message = (error or {}).get("message") if isinstance(error, dict) else None
        code = (error or {}).get("code") if isinstance(error, dict) else None

        if self.api_error is None:
            self.api_error = message or "AcoustID вернул неизвестную ошибку"
            if code == 4 or (message and "invalid api key" in message.lower()):
                log.warning(
                    "AcoustID отклонил ключ: %s. Нужен ключ приложения "
                    "(https://acoustid.org/new-application), а не ключ пользователя из профиля. "
                    "Фингерпринт отключён до конца прогона.",
                    message,
                )
                # Дальнейшие запросы дадут ту же ошибку, а стоят они
                # по отпечатку на файл.
                self.enabled = False
            else:
                log.warning("AcoustID вернул ошибку: %s", self.api_error)
