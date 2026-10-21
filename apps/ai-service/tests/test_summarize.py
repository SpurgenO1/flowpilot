import json
from types import SimpleNamespace

from app import summarize as s

FACTS = s.CaseFacts(
    institution="Kaveri College of Engineering, Tiruchirappalli",
    applicationType="Increase in Intake",
    intake="120 → 180",
    submittedOn="25 Sept 2026",
    route="Scrutiny + EVC",
    status="IN_STAGE",
    stage="Scrutiny",
    daysInStage=27,
    slaDays=15,
    openIssues=["“Renew the Fire NOC before it lapses” undertaking overdue by 12 days."],
    documents=s.Documents(total=3, verified=2),
)


def no_credentials(monkeypatch):
    for k in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE"):
        monkeypatch.delenv(k, raising=False)


def test_cached_without_credentials(monkeypatch):
    no_credentials(monkeypatch)
    out = s.summarize(FACTS)
    assert out["source"] == "CACHED"
    assert out["paragraphs"][0].startswith("Kaveri College of Engineering, Tiruchirappalli applied for increase in intake (intake 120 → 180)")
    assert "Scrutiny for 27 days against a 15-day SLA" in out["paragraphs"][1]
    assert "2 of 3 documents" in out["paragraphs"][-1]


class FakeMessages:
    def __init__(self, response):
        self.response = response
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return self.response


def fake_client(response):
    messages = FakeMessages(response)
    return SimpleNamespace(beta=SimpleNamespace(messages=messages)), messages


def test_llm_summary(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test")
    s._cache.clear()
    body = {"paragraphs": ["One.", "Two.", "Three."]}
    response = SimpleNamespace(stop_reason="end_turn", content=[SimpleNamespace(type="text", text=json.dumps(body))], _request_id="req_1")
    client, messages = fake_client(response)
    monkeypatch.setattr(s, "get_client", lambda: client)
    out = s.summarize(FACTS)
    assert out == {"paragraphs": ["One.", "Two.", "Three."], "source": "LLM"}
    call = messages.calls[0]
    assert call["model"] == s.MODEL
    assert call["fallbacks"] == "default"
    assert call["output_config"]["format"]["type"] == "json_schema"
    assert json.loads(call["messages"][0]["content"])["daysInStage"] == 27
    # the same facts again are served from the cache, without a new call
    s.summarize(FACTS)
    assert len(messages.calls) == 1


def test_refusal_falls_back_to_cached(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test")
    s._cache.clear()
    client, _ = fake_client(SimpleNamespace(stop_reason="refusal", content=[], _request_id="req_2", stop_details=None))
    monkeypatch.setattr(s, "get_client", lambda: client)
    assert s.summarize(FACTS)["source"] == "CACHED"
