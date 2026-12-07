"""HTTP-слой: единая сессия, ограничение частоты, retry, кэш."""

from __future__ import annotations

import json
import logging
import threading
import time
from typing import Any, Optional

from urllib.parse import urlsplit

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from .cache import ResponseCache

log = logging.getLogger("musictidy.net")


class RateLimiter:
    """Гарантирует минимальный интервал между запросами к одному сервису."""

    def __init__(self, min_interval: float) -> None:
        self.min_interval = min_interval
        self._lock = threading.Lock()
        self._last = 0.0

    def wait(self) -> None:
        with self._lock:
            now = time.monotonic()
            delay = self.min_interval - (now - self._last)
            if delay > 0:
                time.sleep(delay)
            self._last = time.monotonic()


def _failed_host(exc: requests.RequestException) -> Optional[str]:
    """Хост запроса, на котором упало соединение (после перенаправления он другой)."""
    request = getattr(exc, "request", None)
    url = getattr(request, "url", None)
    return urlsplit(url).netloc or None if url else None


class HttpClient:
    """Обёртка над requests с кэшем и счётчиком сетевых сбоев."""

    def __init__(
        self,
        user_agent: str,
        cache: Optional[ResponseCache] = None,
        timeout: int = 20,
        retries: int = 3,
        dead_host_ttl: Optional[float] = None,
    ) -> None:
        self.user_agent = user_agent
        self.cache = cache
        self.timeout = timeout
        # Раздельные таймауты: ждать соединения долго смысла нет,
        # недоступный хост должен отваливаться быстро.
        self.connect_timeout = min(6, timeout)
        self.failures = 0
        self._host_failures: dict[str, int] = {}
        # Через сколько секунд недоступный хост пробуется снова. None значит
        # до конца жизни клиента: в CLI клиент живёт ровно один прогон.
        self.dead_host_ttl = dead_host_ttl
        self._dead_hosts: dict[str, float] = {}
        # Где на самом деле оборвалось соединение: запрос к одному хосту
        # может упасть на другом, куда тот перенаправил.
        self._failed_at: dict[str, str] = {}
        self.session = requests.Session()
        self.retries = max(0, retries)
        self.session.headers.update({"User-Agent": user_agent, "Accept": "application/json"})
        # Повторы по кодам ответа делаем сами: urllib3 повторял бы сразу,
        # не считаясь с ограничителем частоты, и MusicBrainz отвечал бы
        # новыми 503 внутри той же секунды.
        # respect_retry_after_header обязан быть выключен: с ним urllib3
        # сам повторяет 429/503/413 в обход status_forcelist, исчерпывает
        # счётчик и бросает RetryError вместо ответа. Тогда до нашего
        # цикла с паузами дело не доходит, и 503 от MusicBrainz означает
        # мгновенный отказ вместо повтора.
        retry = Retry(
            total=1,
            connect=0,
            read=1,
            status=0,
            backoff_factor=1.0,
            respect_retry_after_header=False,
            allowed_methods=frozenset(["GET", "HEAD"]),
        )
        adapter = HTTPAdapter(max_retries=retry, pool_connections=8, pool_maxsize=8)
        self.session.mount("https://", adapter)
        self.session.mount("http://", adapter)

    def get_json(
        self,
        url: str,
        params: Optional[dict] = None,
        limiter: Optional[RateLimiter] = None,
        use_cache: bool = True,
    ) -> Optional[Any]:
        """GET с разбором JSON. None означает сбой или пустой ответ."""
        raw = self._get(url, params, limiter, use_cache, accept="application/json")
        if raw is None:
            return None
        try:
            return json.loads(raw.decode("utf-8", "replace"))
        except (ValueError, UnicodeDecodeError) as exc:
            log.debug("невалидный JSON от %s: %s", url, exc)
            return None

    def get_bytes(
        self,
        url: str,
        params: Optional[dict] = None,
        limiter: Optional[RateLimiter] = None,
        use_cache: bool = False,
    ) -> Optional[bytes]:
        """GET бинарного тела, например изображения."""
        return self._get(url, params, limiter, use_cache, accept="*/*")

    def head_ok(self, url: str, limiter: Optional[RateLimiter] = None) -> bool:
        """Проверяет доступность ресурса без скачивания тела."""
        if limiter:
            limiter.wait()
        try:
            response = self.session.head(
                url, timeout=(self.connect_timeout, self.timeout), allow_redirects=True
            )
            return response.status_code == 200
        except requests.RequestException as exc:
            self.failures += 1
            log.debug("HEAD %s не удался: %s", url, exc)
            return False

    def _get(
        self,
        url: str,
        params: Optional[dict],
        limiter: Optional[RateLimiter],
        use_cache: bool,
        accept: str,
    ) -> Optional[bytes]:
        key = ResponseCache.make_key(url, params)
        if use_cache and self.cache:
            cached = self.cache.get(key)
            if cached is not None:
                status, body = cached
                return body if status == 200 else None

        response = self._get_with_retry(url, params, limiter, accept)
        if response is None:
            return None

        body = response.content or b""
        if use_cache and self.cache and response.status_code in (200, 404):
            self.cache.put(key, response.status_code, body if response.status_code == 200 else b"")
        if response.status_code != 200:
            log.debug("GET %s вернул %s", url, response.status_code)
            return None
        return body

    RETRY_STATUSES = (429, 500, 502, 503, 504)
    # Столько подряд неудачных соединений, и хост считается недоступным
    # до конца прогона: иначе один упавший сервис съедает часы на таймаутах.
    DEAD_HOST_THRESHOLD = 3
    CONNECT_ATTEMPTS = 2

    def _get_with_retry(
        self,
        url: str,
        params: Optional[dict],
        limiter: Optional[RateLimiter],
        accept: str,
    ) -> Optional[requests.Response]:
        """GET с паузами между попытками, не короче интервала ограничителя.

        MusicBrainz отвечает 503 и при перегрузке, и при слишком частых
        запросах, поэтому повтор должен уходить за пределы окна лимита.
        Ошибки соединения повторяются заметно реже: недоступный хост
        не станет доступнее от десятого таймаута.
        """
        host = urlsplit(url).netloc
        if self._is_dead(host):
            log.debug("хост %s помечен недоступным, запрос пропущен", host)
            return None

        attempts = self.retries + 1
        for attempt in range(attempts):
            if limiter:
                limiter.wait()
            try:
                response = self.session.get(
                    url,
                    params=params,
                    timeout=(self.connect_timeout, self.timeout),
                    headers={"Accept": accept},
                )
            except (requests.ConnectionError, requests.Timeout) as exc:
                self.failures += 1
                self._note_host_failure(host, _failed_host(exc) or host)
                log.debug("нет связи с %s: %s", host, exc)
                # Хост только что признан недоступным: вторая попытка лишняя.
                if self._is_dead(host) or attempt + 1 >= min(attempts, self.CONNECT_ATTEMPTS):
                    return None
                time.sleep(self._backoff(attempt, None))
                continue
            except requests.RetryError as exc:
                # Сюда попадаем, если urllib3 всё же исчерпал свои попытки
                # по коду ответа. Это перегрузка сервиса, а не отказ хоста.
                self.failures += 1
                log.debug("сервис %s не справился: %s", host, exc)
                if attempt + 1 >= attempts:
                    return None
                time.sleep(self._backoff(attempt, None))
                continue
            except requests.RequestException as exc:
                self.failures += 1
                log.debug("GET %s не удался: %s", url, exc)
                return None

            self._host_failures.pop(host, None)
            if response.status_code in self.RETRY_STATUSES and attempt + 1 < attempts:
                delay = self._backoff(attempt, response.headers.get("Retry-After"))
                log.debug(
                    "GET %s вернул %s, повтор через %.1f с", url, response.status_code, delay
                )
                time.sleep(delay)
                continue
            return response
        return None

    def _note_host_failure(self, host: str, failed_at: Optional[str] = None) -> None:
        count = self._host_failures.get(host, 0) + 1
        self._host_failures[host] = count
        if count >= self.DEAD_HOST_THRESHOLD and host not in self._dead_hosts:
            self._dead_hosts[host] = time.monotonic()
            self._failed_at[host] = failed_at or host
            log.warning(
                "хост %s не отвечает, дальше в этом прогоне он пропускается", self._failed_at[host]
            )

    def _is_dead(self, host: str) -> bool:
        marked = self._dead_hosts.get(host)
        if marked is None:
            return False
        if self.dead_host_ttl is not None and time.monotonic() - marked >= self.dead_host_ttl:
            self._dead_hosts.pop(host, None)
            self._failed_at.pop(host, None)
            # После паузы хватит одной проверки: первый же отказ вернёт пометку,
            # а не три таймаута подряд, как при первом знакомстве с хостом.
            self._host_failures[host] = self.DEAD_HOST_THRESHOLD - 1
            log.info("хост %s снова пробуется после паузы", host)
            return False
        return True

    @property
    def dead_hosts(self) -> set[str]:
        """Недоступные хосты: тот, на котором оборвалось соединение."""
        return {self._failed_at.get(host, host) for host in self._dead_hosts}

    @staticmethod
    def _backoff(attempt: int, retry_after: Optional[str]) -> float:
        if retry_after:
            try:
                return min(30.0, max(1.0, float(retry_after)))
            except ValueError:
                pass
        return min(16.0, 1.5 * (2 ** attempt))

    def close(self) -> None:
        self.session.close()
