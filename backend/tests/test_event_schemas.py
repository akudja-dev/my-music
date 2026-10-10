"""Схемы событий WebSocket и типизированные ответы в OpenAPI."""

from __future__ import annotations

from mymusic.event_schemas import EVENT_PAYLOADS, validate_event


def test_known_event_passes():
    assert validate_event({"type": "decisions", "data": {"count": 2}, "ts": 1.0}) is None


def test_unknown_type_reported():
    problem = validate_event({"type": "nope", "data": {}, "ts": 1.0})
    assert problem is not None and "неизвестный тип" in problem


def test_bad_payload_reported():
    problem = validate_event({"type": "decisions", "data": {"count": "много"}, "ts": 1.0})
    assert problem is not None and problem.startswith("decisions")


def test_progress_payload_shape():
    data = {"id": "i1", "job_id": "j1", "state": "downloading", "progress": 0.5,
            "downloaded_bytes": 10, "total_bytes": 20.0, "speed": 1.5, "eta": 3}
    assert validate_event({"type": "job_progress", "data": data, "ts": 1.0}) is None


def test_guard_sees_published_events(event_schema_guard):
    from mymusic.events import EventBus

    bus = EventBus()
    bus.publish("nope", {})
    bus.close()
    assert event_schema_guard == ["неизвестный тип события: 'nope'"]
    event_schema_guard.clear()


def test_openapi_has_event_payloads(ctx):
    from mymusic.app import create_app

    schema = create_app(ctx).openapi()
    components = schema["components"]["schemas"]
    payloads = components["EventPayloads"]
    assert set(payloads["properties"]) == set(EVENT_PAYLOADS)
    assert set(payloads["required"]) == set(EVENT_PAYLOADS)
    for reference in payloads["properties"].values():
        assert reference["$ref"].rsplit("/", 1)[1] in components


def test_openapi_has_typed_responses(ctx):
    from mymusic.app import create_app

    paths = create_app(ctx).openapi()["paths"]

    def response(path: str, method: str) -> str:
        content = paths[path][method]["responses"]
        status = "200" if "200" in content else "202"
        return content[status]["content"]["application/json"]["schema"]["$ref"].rsplit("/", 1)[1]

    assert response("/api/health", "get") == "Health"
    assert response("/api/tools", "get") == "ToolsDTO"
    assert response("/api/youtube/check", "post") == "YoutubeCheck"
    assert response("/api/organize/journals/{name}/undo", "post") == "UndoResult"
    assert response("/api/onboarding/suggestions", "get") == "Suggestions"
