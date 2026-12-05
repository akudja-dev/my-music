"""Организация: решения, входящие, разбор папки, журнал, прогноз."""

from __future__ import annotations

from concurrent.futures import TimeoutError as FutureTimeout
from typing import Any, Callable

from fastapi import APIRouter, Depends, Response

from ..context import AppContext
from ..organize.dto import (
    ApplyDTO,
    AssignRequest,
    ChoiceRequest,
    DecisionSummary,
    GroupDTO,
    InboxFileDTO,
    JournalDetailDTO,
    JournalDTO,
    PathsRequest,
    PredictionDTO,
    PredictRequest,
    ProblemDTO,
    ReidentifyRequest,
    ResolveResultDTO,
    RunApplyRequest,
    RunDTO,
    RunRequest,
    RunResolveRequest,
    UndoRequest,
)
from ..organize.queue import WAIT
from .deps import get_ctx
from .errors import fail
from .schemas import AcceptResult, QueuedResult, RemovedResult, TrashedResult, UndoResult

router = APIRouter(tags=["organize"])


def _call(action: Callable[[], Any]) -> Any:
    try:
        return action()
    except LookupError as exc:
        raise fail(404, "not_found", str(exc)) from exc
    except RuntimeError as exc:
        raise fail(409, "conflict", str(exc)) from exc
    except ValueError as exc:
        raise fail(422, "invalid", str(exc)) from exc
    except (FutureTimeout, TimeoutError) as exc:
        raise fail(504, "timeout", "организация не успела ответить, попробуйте ещё раз", "retry") from exc


@router.get("/organize/decisions", response_model=list[DecisionSummary])
def decisions(ctx: AppContext = Depends(get_ctx)):
    return ctx.organizer.list_decisions()


@router.get("/organize/decisions/{group_id}", response_model=GroupDTO)
def decision(group_id: str, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.decision_detail(group_id))


@router.post("/organize/decisions/{group_id}/resolve", response_model=ResolveResultDTO)
def resolve(group_id: str, choice: ChoiceRequest, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.resolve_decision(group_id, choice).result(timeout=WAIT))


@router.get("/organize/inbox", response_model=list[InboxFileDTO])
def inbox(ctx: AppContext = Depends(get_ctx)):
    return _call(ctx.organizer.inbox_files)


@router.post("/organize/inbox/reidentify", status_code=202, response_model=QueuedResult)
def reidentify(request: ReidentifyRequest, ctx: AppContext = Depends(get_ctx)) -> QueuedResult:
    _call(lambda: ctx.organizer.reidentify(request.paths, request.mode))
    return QueuedResult(queued=True)


@router.post("/organize/inbox/accept", response_model=AcceptResult)
def accept(request: PathsRequest, ctx: AppContext = Depends(get_ctx)) -> AcceptResult:
    return AcceptResult(**_call(lambda: ctx.organizer.accept(request.paths).result(timeout=WAIT)))


@router.post("/organize/inbox/assign", response_model=AcceptResult)
def assign(request: AssignRequest, ctx: AppContext = Depends(get_ctx)) -> AcceptResult:
    return AcceptResult(**_call(lambda: ctx.organizer.assign(request.paths, request.release).result(timeout=WAIT)))


@router.post("/organize/inbox/trash", response_model=TrashedResult)
def trash(request: PathsRequest, ctx: AppContext = Depends(get_ctx)) -> TrashedResult:
    return TrashedResult(trashed=_call(lambda: ctx.organizer.trash(request.paths)))


@router.post("/organize/runs", response_model=RunDTO)
def start_run(request: RunRequest, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.manual.start(request))


@router.get("/organize/runs", response_model=list[RunDTO])
def list_runs(ctx: AppContext = Depends(get_ctx)):
    return ctx.organizer.manual.all()


@router.get("/organize/runs/{run_id}", response_model=RunDTO)
def get_run(run_id: str, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.manual.get(run_id))


@router.post("/organize/runs/{run_id}/resolve", response_model=GroupDTO)
def resolve_in_run(run_id: str, request: RunResolveRequest, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.manual.resolve(run_id, request))


@router.post("/organize/runs/{run_id}/apply", response_model=ApplyDTO)
def apply_run(run_id: str, request: RunApplyRequest, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.manual.apply(run_id, request.group_ids))


@router.post("/organize/runs/{run_id}/cancel", response_model=RunDTO)
def cancel_run(run_id: str, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.manual.cancel(run_id))


@router.delete("/organize/runs/{run_id}", status_code=204)
def dispose_run(run_id: str, ctx: AppContext = Depends(get_ctx)) -> Response:
    _call(lambda: ctx.organizer.manual.dispose(run_id))
    return Response(status_code=204)


@router.get("/organize/journals", response_model=list[JournalDTO])
def journals(ctx: AppContext = Depends(get_ctx)):
    return _call(ctx.organizer.journals)


@router.get("/organize/journals/{name}", response_model=JournalDetailDTO)
def journal(name: str, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.journal_detail(name))


@router.post("/organize/journals/{name}/undo", response_model=UndoResult)
def undo(name: str, request: UndoRequest, ctx: AppContext = Depends(get_ctx)) -> UndoResult:
    return UndoResult(**_call(lambda: ctx.organizer.undo(name, request.dry_run).result(timeout=WAIT)))


@router.post("/organize/choices/clear", response_model=RemovedResult)
def clear_choices(ctx: AppContext = Depends(get_ctx)) -> RemovedResult:
    return RemovedResult(removed=_call(lambda: ctx.organizer.clear_choices().result(timeout=WAIT)))


@router.get("/organize/check", response_model=list[ProblemDTO])
def check(ctx: AppContext = Depends(get_ctx)):
    return _call(ctx.organizer.check)


@router.post("/organize/predict", response_model=PredictionDTO)
def predict(request: PredictRequest, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.predict(request))
