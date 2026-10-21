"""Case summaries for officials.

Claude writes 2-4 short paragraphs from the case facts the API sends. When no
key is configured, the call fails, or the model declines, the service answers
with the cached template instead and says so (source: CACHED), so the case
page never waits on the network.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
from collections import OrderedDict
from typing import Optional

import anthropic
from pydantic import BaseModel, ConfigDict

log = logging.getLogger("ai.summary")

MODEL = os.environ.get("LLM_MODEL", "claude-opus-5-5")

SYSTEM = """You write case summaries for officials of AICTE (All India Council for Technical Education), who review approval applications from technical institutions.

You receive the facts of one case as JSON. Write 2 to 4 short paragraphs in plain English that a busy official can take in within 20 seconds: who applied for what, where the case stands now and for how long against its SLA, what is holding it up and who has to act next, and how many of the institution's documents are verified.

Use only the facts given. Do not guess at causes, add facts, or suggest whether the application should be approved; that decision belongs to the competent authority. Keep dates and numbers exactly as given. No headings, bullet points or markdown."""

OUTPUT_SCHEMA = {
    "type": "object",
    "properties": {"paragraphs": {"type": "array", "items": {"type": "string"}}},
    "required": ["paragraphs"],
    "additionalProperties": False,
}


class Documents(BaseModel):
    total: int = 0
    verified: int = 0


class CaseFacts(BaseModel):
    """What apps/api sends (caseFacts in modules/applications/mapper.ts)."""

    model_config = ConfigDict(extra="ignore")

    institution: str
    applicationType: str
    intake: Optional[str] = None
    submittedOn: str
    route: str
    status: str
    stage: Optional[str] = None
    daysInStage: Optional[int] = None
    slaDays: Optional[int] = None
    decision: Optional[str] = None
    openIssues: list[str] = []
    documents: Documents = Documents()


def cached_summary(f: CaseFacts) -> list[str]:
    """The same facts as plain sentences. Mirrors cachedSummary() in the API."""
    p = [f"{f.institution} applied for {f.applicationType.lower()}{f' (intake {f.intake})' if f.intake else ''} on {f.submittedOn}. The type maps to the “{f.route}” route."]
    if f.decision:
        p.append(f"Outcome: {f.decision}")
    elif f.status == "RETURNED":
        p.append(f"It is with the institution for corrections after a return at {f.stage}.")
    elif f.stage:
        p.append(f"It has been at {f.stage} for {f.daysInStage} days against a {f.slaDays}-day SLA.")
    if f.openIssues:
        p.append("Open issues: " + "; ".join(x.rstrip(".") for x in f.openIssues) + ".")
    elif not f.decision:
        p.append("No open blockers.")
    total, verified = f.documents.total, f.documents.verified
    if total == 1:
        p.append(f"The one document on file is {'verified' if verified else 'not yet verified'} by an officer.")
    elif total:
        p.append(f"{verified} of {total} documents on file are verified by an officer.")
    return p


_client: anthropic.Anthropic | None = None
_cache: OrderedDict[str, list[str]] = OrderedDict()


def get_client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        # credentials from the environment (ANTHROPIC_API_KEY in Docker)
        _client = anthropic.Anthropic(timeout=25.0, max_retries=1)
    return _client


def llm_configured() -> bool:
    return bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN") or os.environ.get("ANTHROPIC_PROFILE"))


def _ask_claude(facts: CaseFacts) -> list[str] | None:
    response = get_client().beta.messages.create(
        model=MODEL,
        max_tokens=8000,
        # a short, factual summary: low effort is enough and keeps the case page quick
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": OUTPUT_SCHEMA}},
        # if a safety classifier declines, retry on Anthropic's recommended model for that category
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        system=SYSTEM,
        messages=[{"role": "user", "content": json.dumps(facts.model_dump(), ensure_ascii=False, indent=2)}],
    )
    if response.stop_reason != "end_turn":
        log.warning("summary not used: stop_reason=%s request=%s", response.stop_reason, response._request_id)
        return None
    text = next((b.text for b in response.content if b.type == "text"), None)
    if not text:
        return None
    paragraphs = [p.strip() for p in json.loads(text)["paragraphs"] if p.strip()]
    return paragraphs[:4] or None


def summarize(facts: CaseFacts) -> dict:
    key = hashlib.sha256(facts.model_dump_json().encode()).hexdigest()
    if key in _cache:
        _cache.move_to_end(key)
        return {"paragraphs": _cache[key], "source": "LLM"}

    paragraphs: list[str] | None = None
    if llm_configured():
        try:
            paragraphs = _ask_claude(facts)
        except anthropic.RateLimitError as e:
            log.warning("rate limited (request %s)", e.request_id)
        except anthropic.APIStatusError as e:
            log.warning("Claude API error %s: %s (request %s)", e.status_code, e.message, e.request_id)
        except anthropic.APIConnectionError as e:
            log.warning("Claude API unreachable: %s", e)
        except (json.JSONDecodeError, KeyError, TypeError) as e:
            log.warning("unexpected summary shape: %s", e)

    if not paragraphs:
        return {"paragraphs": cached_summary(facts), "source": "CACHED"}
    _cache[key] = paragraphs
    if len(_cache) > 512:
        _cache.popitem(last=False)
    return {"paragraphs": paragraphs, "source": "LLM"}
