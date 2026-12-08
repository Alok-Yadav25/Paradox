"""Credential checks use metadata only, hide credentials, and cache upstream calls."""


import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import REPO_ROOT, Settings
from tests.conftest import make_test_app


@pytest.mark.parametrize(
    ("code", "models", "status"),
    [
        (200, [{"id": "openai/gpt-oss-20b"}], "ready"),
        (200, [{"id": "another-model"}], "model_unavailable"),
        (200, [{"id": "openai/gpt-oss-20b", "active": False}], "model_unavailable"),
        (401, [], "invalid_key"),
        (403, [], "invalid_key"),
        (429, [], "rate_limited"),
        (503, [], "unavailable"),
    ],
)
def test_connection_status_and_cache(tmp_path, monkeypatch, code, models, status):
    secret = "gsk_connection_test_secret"
    calls = []

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def get(self, url, headers):
            assert url == "https://api.groq.com/openai/v1/models"
            assert headers["Authorization"] == "Bearer " + secret
            calls.append(url)
            return httpx.Response(code, json={"data": models})

    monkeypatch.setattr(
        "app.services.connection_service.httpx.AsyncClient", lambda **kw: FakeClient()
    )
    app, _ = make_test_app(tmp_path, groq_api_key=secret, groq_model="openai/gpt-oss-20b")
    client = TestClient(app)
    for _ in range(2):
        response = client.post("/api/v1/ai/check")
        assert response.status_code == 200
        assert response.json()["status"] == status
        assert secret not in response.text
    assert len(calls) == 1


def test_missing_key_avoids_upstream(tmp_path, monkeypatch):
    def fail(**kwargs):
        raise AssertionError("No network request should occur without a key")

    monkeypatch.setattr("app.services.connection_service.httpx.AsyncClient", fail)
    app, _ = make_test_app(tmp_path, groq_api_key=None)
    assert TestClient(app).post("/api/v1/ai/check").json()["status"] == "missing_key"


def test_relative_database_is_independent_of_working_directory(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    settings = Settings(_env_file=None, database_url="sqlite:///./backend/paradox.db")
    assert settings.database_url == "sqlite:///" + str(REPO_ROOT / "backend/paradox.db")
    assert Settings(_env_file=None).groq_model == "openai/gpt-oss-20b"
