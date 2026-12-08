"""Integration tests validating generated frontend case packs and manifest discovery."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator

from tests.conftest import REPO_ROOT, load_shared_schema, make_test_app


def test_generated_public_case_packs_discovered_and_validated(tmp_path: Path) -> None:
    public_packs_dir = REPO_ROOT / "frontend" / "public" / "case-packs"
    manifest_path = public_packs_dir / "manifest.json"
    assert manifest_path.is_file()

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert isinstance(manifest, list)
    assert len(manifest) >= 8

    expected_ids = {entry["caseId"] for entry in manifest}
    assert {
        "ch01_midnight_caller",
        "ch02_silent_gallery",
        "ch03_room_407",
        "ch04_echoes_of_vesper",
        "ch05_glass_witness",
        "ch06_paradox_protocol",
        "cold-case-1",
        "cold-case-2",
    }.issubset(expected_ids)

    app, _ = make_test_app(tmp_path)
    client = TestClient(app)

    list_resp = client.get("/api/v1/case-packs")
    assert list_resp.status_code == 200
    listed_ids = {item["caseId"] for item in list_resp.json()["cases"]}
    assert expected_ids.issubset(listed_ids)
    assert "ch01_clockmakers_chime" in listed_ids

    case_schema = Draft202012Validator(load_shared_schema("case.schema.json"))

    for entry in manifest:
        case_id = entry["caseId"]
        pack_file = public_packs_dir / entry["fileName"]
        assert pack_file.is_file()
        raw_pack = json.loads(pack_file.read_text(encoding="utf-8"))

        # Validate via POST /api/v1/cases/validate
        val_resp = client.post(
            "/api/v1/cases/validate",
            json={"caseData": raw_pack, "strictGraphChecks": True},
        )
        assert val_resp.status_code == 200
        val_body = val_resp.json()
        assert val_body["valid"] is True, f"{case_id} validation failed: {val_body['errors']}"
        assert val_body["errors"] == []

        # Fetch via GET /api/v1/case-packs/{case_id}
        get_resp = client.get(f"/api/v1/case-packs/{case_id}")
        assert get_resp.status_code == 200
        fetched = get_resp.json()
        assert fetched["caseId"] == case_id
        case_schema.validate(fetched)


def test_custom_case_packs_dir_does_not_auto_include_public_packs(tmp_path: Path) -> None:
    custom_dir = tmp_path / "custom_packs"
    custom_dir.mkdir()
    app, _ = make_test_app(
        tmp_path,
        case_packs_dir=custom_dir,
        shared_fixtures_dir=tmp_path / "no_fixtures",
    )
    client = TestClient(app)

    list_resp = client.get("/api/v1/case-packs")
    assert list_resp.status_code == 200
    assert list_resp.json() == {"cases": [], "total": 0}
