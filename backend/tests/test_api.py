from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from main import app  

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db_before_each_test() -> None:
    """Keep tests isolated by resetting the SQLite seed data before each test."""
    response = client.post("/api/reset")
    assert response.status_code == 200


def test_health_check() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_list_tags_returns_twenty_seeded_tags() -> None:
    response = client.get("/api/tags")
    assert response.status_code == 200
    tags = response.json()
    assert len(tags) == 20
    assert tags[0]["id"] == "SP-001"
    assert tags[0]["pet_name"] == "Milo"


def test_clinic_register_valid_belgian_phone() -> None:
    payload = {
        "tag_id": "SP-004",
        "pet_name": "Charlie",
        "pet_type": "Dog",
        "phone": "+32 470 55 44 33",
        "clinic_id": "ixelles",
    }
    response = client.post("/api/clinic/register", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["id"] == "SP-004"
    assert data["status"] == "Pending GDPR"
    assert data["pet_name"] == "Charlie"


def test_clinic_register_rejects_invalid_phone() -> None:
    payload = {
        "tag_id": "SP-005",
        "pet_name": "Bella",
        "pet_type": "Cat",
        "phone": "+32 047 01 23 45",  
        "clinic_id": "ixelles",
    }
    response = client.post("/api/clinic/register", json=payload)
    assert response.status_code == 422


def test_create_and_dismiss_scan_alert() -> None:
    alert_payload = {
        "lat": 50.8467,
        "lng": 4.3525,
        "timestamp": "14:20",
        "fallback": True,
    }
    create_res = client.post("/api/tags/SP-001/scan-alert", json=alert_payload)
    assert create_res.status_code == 201
    alert = create_res.json()
    assert alert["lat"] == 50.8467

    delete_res = client.delete(f"/api/tags/SP-001/scan-alert/{alert['id']}")
    assert delete_res.status_code == 200
    assert delete_res.json()["scan_alerts"] == []


def test_qr_endpoint_returns_png() -> None:
    response = client.get("/api/tags/SP-001/qr")
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/png"


def test_admin_stats_calculation() -> None:
    response = client.get("/api/admin/stats")
    assert response.status_code == 200
    stats = response.json()
    assert stats["tags_sold"] == 3
    assert stats["gross_revenue"] == pytest.approx(20.97)
    assert stats["clinic_payouts"] == pytest.approx(7.50)
    assert stats["net_profit"] == pytest.approx(13.47)


def test_get_tag_not_found_returns_404() -> None:
    response = client.get("/api/tags/SP-999")
    assert response.status_code == 404


def test_get_tag_case_insensitive() -> None:
    response = client.get("/api/tags/sp-001")
    assert response.status_code == 200
    assert response.json()["id"] == "SP-001"


def test_update_tag_lost_mode_toggles_status() -> None:
    response = client.patch("/api/tags/SP-001", json={"lost_mode": True})
    assert response.status_code == 200
    data = response.json()
    assert data["lost_mode"] is True
    assert data["status"] == "Lost"


def test_qr_endpoint_not_found_returns_404() -> None:
    response = client.get("/api/tags/SP-999/qr")
    assert response.status_code == 404


def test_reset_restores_initial_seed() -> None:
    client.patch("/api/tags/SP-001", json={"pet_name": "Renamed"})
    reset_res = client.post("/api/reset")
    assert reset_res.status_code == 200
    assert reset_res.json()[0]["pet_name"] == "Milo"



