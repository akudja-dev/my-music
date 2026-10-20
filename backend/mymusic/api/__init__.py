"""Маршруты HTTP API."""

from __future__ import annotations

from fastapi import FastAPI

from . import collection_api, downloads_api, files_api, organize_api, settings_api, system, tools_api


def register(app: FastAPI) -> None:
    for module in (system, settings_api, tools_api, downloads_api, files_api, organize_api, collection_api):
        app.include_router(module.router, prefix="/api")
