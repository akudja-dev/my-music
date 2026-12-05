"""FastAPI-приложение: авторизация, CORS, маршруты, WebSocket событий."""

from __future__ import annotations

import asyncio
import hmac
import json
import time
from contextlib import asynccontextmanager
from urllib.parse import parse_qs

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from . import __version__
from .api import register
from .context import AppContext
from .event_schemas import install_event_schemas


class AuthMiddleware:
    """Пропускает только запросы с токеном и только из окна приложения.

    Токен приходит в заголовке Authorization или в параметре t: аудио и
    WebSocket в браузере заголовок задать не могут. Запрос с чужим Origin
    отклоняется, даже если токен верный.
    """

    def __init__(self, app, token: str, origins: frozenset[str]) -> None:
        self.app = app
        self.token = token.encode()
        self.origins = origins

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket"):
            return await self.app(scope, receive, send)
        headers = {key.decode("latin-1").lower(): value.decode("latin-1")
                   for key, value in scope.get("headers", [])}
        # Без токена пропускается только настоящий CORS-preflight, не любой OPTIONS.
        if (scope["type"] == "http" and scope["method"] == "OPTIONS"
                and "access-control-request-method" in headers):
            return await self.app(scope, receive, send)
        origin = headers.get("origin")
        if origin and origin not in self.origins:
            return await self._reject(scope, receive, send, 403, "origin not allowed")
        if not self._token_ok(scope, headers):
            return await self._reject(scope, receive, send, 401, "unauthorized")
        return await self.app(scope, receive, send)

    def _token_ok(self, scope, headers: dict[str, str]) -> bool:
        supplied = ""
        authorization = headers.get("authorization", "")
        if authorization.lower().startswith("bearer "):
            supplied = authorization[7:].strip()
        if not supplied:
            query = parse_qs(scope.get("query_string", b"").decode("latin-1"))
            supplied = (query.get("t") or [""])[0]
        return bool(supplied) and hmac.compare_digest(supplied.encode(), self.token)

    async def _reject(self, scope, receive, send, status: int, detail: str) -> None:
        if scope["type"] == "websocket":
            await receive()
            await send({"type": "websocket.close", "code": 4401 if status == 401 else 4403})
            return
        body = json.dumps({"detail": detail}).encode()
        await send({
            "type": "http.response.start",
            "status": status,
            "headers": [(b"content-type", b"application/json"),
                        (b"content-length", str(len(body)).encode())],
        })
        await send({"type": "http.response.body", "body": body})


def create_app(ctx: AppContext) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        ctx.bus.bind(asyncio.get_running_loop())
        ctx.start()
        try:
            yield
        finally:
            ctx.stop()

    app = FastAPI(title="My Music", version=__version__, lifespan=lifespan,
                  docs_url=None, redoc_url=None)
    app.state.ctx = ctx
    # Порядок важен: добавленная позже мидлварь внешняя. CORS снаружи
    # отвечает на preflight, авторизация внутри проверяет остальное.
    app.add_middleware(AuthMiddleware, token=ctx.token, origins=ctx.origins)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=sorted(ctx.origins),
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Range", "Accept-Ranges", "Content-Length"],
    )
    register(app)
    install_event_schemas(app)

    @app.websocket("/ws")
    async def events(websocket: WebSocket) -> None:
        await websocket.accept()
        queue = ctx.bus.subscribe()
        receiver = asyncio.create_task(_drain(websocket))
        try:
            await websocket.send_json({"type": "hello", "data": {"version": __version__}, "ts": time.time()})
            while True:
                getter = asyncio.create_task(queue.get())
                done, _ = await asyncio.wait({getter, receiver}, return_when=asyncio.FIRST_COMPLETED)
                # Событие, готовое одновременно с отключением, всё равно отправляем.
                if getter in done:
                    await websocket.send_json(getter.result())
                if receiver in done:
                    getter.cancel()
                    break
        except (WebSocketDisconnect, RuntimeError):
            pass
        finally:
            receiver.cancel()
            ctx.bus.unsubscribe(queue)

    return app


async def _drain(websocket: WebSocket) -> None:
    """Читает входящие сообщения, пока клиент не отключится."""
    try:
        while True:
            message = await websocket.receive()
            if message["type"] == "websocket.disconnect":
                return
    except Exception:  # noqa: BLE001
        return
