import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field


class JsonFormatter(logging.Formatter):
    """Structured JSON log formatter for DriveMind AI Python services."""

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname.lower(),
            "service": "template-python",
            "trace_id": getattr(record, "trace_id", "none"),
            "user_id": getattr(record, "user_id", "anonymous"),
            "message": record.getMessage(),
        }
        return json.dumps(payload)


logger = logging.getLogger("drivemind.template_python")
handler = logging.StreamHandler()
handler.setFormatter(JsonFormatter())
logger.addHandler(handler)
logger.setLevel(logging.INFO)

app = FastAPI(title="DriveMind AI Python Service Template", version="1.0.0")


class HealthResponse(BaseModel):
    status: str = Field(default="ok")
    service: str = Field(default="template-python")
    trace_id: str


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Return RFC 7807 Problem Details for Pydantic validation errors."""
    return JSONResponse(
        status_code=422,
        media_type="application/problem+json",
        content={
            "type": "https://drivemind.ai/errors/validation",
            "title": "Validation Error",
            "status": 422,
            "detail": "Request payload failed schema validation",
            "errors": exc.errors(),
        },
    )


@app.get("/healthz", response_model=HealthResponse)
async def healthz(request: Request, vehicle_id: Optional[uuid.UUID] = None):
    trace_id = request.headers.get("x-trace-id", str(uuid.uuid4()))
    logger.info("Health check OK", extra={"trace_id": trace_id})
    return HealthResponse(status="ok", service="template-python", trace_id=trace_id)

