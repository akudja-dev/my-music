"""Единая форма ошибки API: detail всегда code/message/action.

Раньше часть эндпоинтов отдавала строку, часть словарь ErrorInfo, и клиенту
приходилось различать типы. Теперь строка только внутри message.
"""

from __future__ import annotations

from typing import Optional

from fastapi import HTTPException

from ..downloads.models import ErrorInfo


def fail(status: int, code: str, message: str, action: Optional[str] = None) -> HTTPException:
    """HTTPException с detail в форме ErrorInfo: её понимает ErrorNotice на клиенте."""
    return HTTPException(status, detail=ErrorInfo(code=code, message=message, action=action).model_dump())
