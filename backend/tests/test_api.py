import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_get_simulation_state():
    response = client.get("/api/simulation/state")
    assert response.status_code == 200
    data = response.json()
    assert "running" in data
    assert "metrics" in data
    assert "incidents" in data
    assert "responders" in data
    assert "resources" in data
    assert "hospitals" in data
    assert "shelters" in data
    assert "alerts" in data

def test_health_check():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "OPERATIONAL"

def test_simulation_controls():
    # Test start
    resp = client.post("/api/simulation/start")
    assert resp.status_code == 200
    assert resp.json()["status"] == "running"
    
    # Test settings update
    resp = client.post("/api/simulation/settings", json={"speed": 2.0, "scenario": "NORMAL", "strategy": "RESQ_OPTIMIZATION"})
    assert resp.status_code == 200
    assert resp.json()["status"] == "updated"

    # Test stop
    resp = client.post("/api/simulation/stop")
    assert resp.status_code == 200
    assert resp.json()["status"] == "stopped"

def test_incident_lifecycle_and_state_machine():
    # 1. Report emergency (Public Portal)
    payload = {
        "incident_type": "Road Accident",
        "severity": "CRITICAL",
        "urgency": 9.5,
        "patient_count": 2,
        "address": "450 7th Ave & 34th St",
        "latitude": 40.7510,
        "longitude": -73.9910,
        "accessibility_needs": "Elderly passenger with walker",
        "description": "Two vehicle collision, heavy impact"
    }
    create_resp = client.post("/api/incidents", json=payload)
    assert create_resp.status_code == 200
    inc_data = create_resp.json()
    assert inc_data["status"] == "NEW"
    assert inc_data["tracking_code"].startswith("REQ-")
    assert inc_data["priority_level"] == "P1"
    inc_id = inc_data["id"]
    tracking_code = inc_data["tracking_code"]
    
    # 2. Get by tracking code (Public Request Tracking)
    track_resp = client.get(f"/api/incidents/{tracking_code}")
    assert track_resp.status_code == 200
    assert track_resp.json()["id"] == inc_id

    # 3. Transition status: NEW -> ACKNOWLEDGED
    patch_resp = client.patch(f"/api/incidents/{inc_id}/status", json={
        "to_status": "ACKNOWLEDGED",
        "actor_name": "Dispatcher Smith",
        "actor_role": "DISPATCHER",
        "notes": "Call acknowledged and logged in queue."
    })
    assert patch_resp.status_code == 200
    assert patch_resp.json()["status"] == "ACKNOWLEDGED"

    # 4. Transition status: ACKNOWLEDGED -> TRIAGED
    patch_resp = client.patch(f"/api/incidents/{inc_id}/status", json={
        "to_status": "TRIAGED",
        "actor_name": "Dispatcher Smith",
        "actor_role": "DISPATCHER",
        "notes": "Triaged as P1 Critical."
    })
    assert patch_resp.status_code == 200
    assert patch_resp.json()["status"] == "TRIAGED"

    # 5. Get recommendations
    rec_resp = client.get(f"/api/incidents/{inc_id}/recommendations")
    assert rec_resp.status_code == 200
    rec_data = rec_resp.json()
    assert len(rec_data["recommended_resources"]) > 0

    # 6. Assign responder & resource
    assign_resp = client.post(f"/api/incidents/{inc_id}/assign", json={
        "responder_id": 401,
        "resource_id": 501,
        "hospital_id": 101,
        "actor_name": "Dispatcher Smith",
        "notes": "Assigned Unit M-12 and AMB-012."
    })
    assert assign_resp.status_code == 200
    assert assign_resp.json()["status"] == "ASSIGNED"
    assert assign_resp.json()["assigned_responder_id"] == 401

    # 7. Escalate incident
    esc_resp = client.post(f"/api/incidents/{inc_id}/escalate", json={
        "actor_name": "Commander Vance",
        "reason": "Critical trauma with traffic blockage"
    })
    assert esc_resp.status_code == 200
    assert esc_resp.json()["is_escalated"] == True

    # 8. Resolve incident
    resolve_resp = client.patch(f"/api/incidents/{inc_id}/status", json={
        "to_status": "RESOLVED",
        "actor_name": "Medic 4",
        "actor_role": "RESPONDER",
        "notes": "Patient admitted to City Trauma Center."
    })
    assert resolve_resp.status_code == 200
    assert resolve_resp.json()["status"] == "RESOLVED"

def test_shelters_and_occupancy():
    # Get shelters
    resp = client.get("/api/shelters")
    assert resp.status_code == 200
    shelters = resp.json()
    assert len(shelters) >= 6
    shelter_id = shelters[0]["id"]

    # Accessible filter
    acc_resp = client.get("/api/shelters?accessible_only=true")
    assert acc_resp.status_code == 200

    # Update occupancy
    patch_resp = client.patch(f"/api/shelters/{shelter_id}/occupancy", json={"current_occupancy": 95})
    assert patch_resp.status_code == 200
    assert patch_resp.json()["current_occupancy"] == 95

def test_emergency_alerts():
    # Create broadcast alert
    alert_payload = {
        "title": "URGENT TEST WARNING: SECTOR 12",
        "severity": "CRITICAL",
        "affected_area": "Sector 12",
        "message": "Water main break causing local flooding.",
        "recommended_action": "Evacuate to nearby shelter."
    }
    create_resp = client.post("/api/alerts", json=alert_payload)
    assert create_resp.status_code == 200
    alert_id = create_resp.json()["id"]

    # List alerts
    get_resp = client.get("/api/alerts")
    assert get_resp.status_code == 200
    assert any(a["id"] == alert_id for a in get_resp.json())

    # Deactivate alert
    del_resp = client.delete(f"/api/alerts/{alert_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["status"] == "deactivated"

def test_audit_logs():
    resp = client.get("/api/audit?limit=10")
    assert resp.status_code == 200
    logs = resp.json()
    assert len(logs) > 0
    assert "actor_name" in logs[0]
    assert "action" in logs[0]

def test_offline_sync_batch():
    batch_payload = {
        "actions": [
            {
                "client_id": "draft-101",
                "action_type": "CREATE_INCIDENT",
                "payload": {
                    "incident_type": "Medical Emergency",
                    "severity": "HIGH",
                    "urgency": 8.0,
                    "patient_count": 1,
                    "latitude": 40.7350,
                    "longitude": -73.9900,
                    "description": "Queued in offline mode by field responder"
                },
                "queued_at": "2026-08-30T04:30:00Z"
            }
        ]
    }
    sync_resp = client.post("/api/sync/batch", json=batch_payload)
    assert sync_resp.status_code == 200
    data = sync_resp.json()
    assert data["processed_count"] == 1
    assert data["results"][0]["status"] == "SYNCED"
    assert "tracking_code" in data["results"][0]

def test_free_ai_copilot_endpoints():
    prov_resp = client.get("/api/ai/providers")
    assert prov_resp.status_code == 200
    providers = prov_resp.json()
    assert "active_provider" in providers

    transcript_payload = {
        "transcript": "Caller reports a 3-car pileup on Highway 9 with 2 victims trapped and severe bleeding.",
        "provider": "LOCAL_OFFLINE"
    }
    triage_resp = client.post("/api/ai/triage-transcript", json=transcript_payload)
    assert triage_resp.status_code == 200
    triage_data = triage_resp.json()
    assert triage_data["incident_type"] == "Road Accident"
    assert triage_data["severity"] in ["CRITICAL", "HIGH"]

def test_geocoding_service_endpoints():
    # Forward geocode
    fwd_resp = client.get("/api/geocoding/forward?query=Sector%2062")
    assert fwd_resp.status_code == 200
    fwd_data = fwd_resp.json()
    assert "latitude" in fwd_data
    assert "longitude" in fwd_data
    assert fwd_data["latitude"] > 0

    # Reverse geocode
    rev_resp = client.get("/api/geocoding/reverse?lat=40.7410&lng=-73.9890")
    assert rev_resp.status_code == 200
    rev_data = rev_resp.json()
    assert "address" in rev_data
    assert "sector" in rev_data

def test_weather_service_endpoints():
    curr_resp = client.get("/api/weather/current")
    assert curr_resp.status_code == 200
    curr_data = curr_resp.json()
    assert "temperature_c" in curr_data
    assert "condition" in curr_data

    press_resp = client.get("/api/weather/pressure")
    assert press_resp.status_code == 200
    press_data = press_resp.json()
    assert "weather_summary" in press_data
    assert "flood_incident_pressure" in press_data

def test_auth_service_endpoints():
    # Login as commander
    login_resp = client.post("/api/auth/login", json={"email": "commander@resq.gov"})
    assert login_resp.status_code == 200
    login_data = login_resp.json()
    assert "access_token" in login_data
    assert login_data["user"]["role"] == "COMMANDER"
    token = login_data["access_token"]

    # Verify session
    me_resp = client.get(f"/api/auth/me?token={token}")
    assert me_resp.status_code == 200
    assert me_resp.json()["role"] == "COMMANDER"

def test_notification_service_endpoint():
    notify_resp = client.post("/api/notifications/dispatch", json={
        "responder_id": 401,
        "phone": "555-0199",
        "incident_code": "REQ-2026-0830-1842",
        "incident_type": "Road Accident",
        "priority": "P1 CRITICAL",
        "distance_km": 2.1
    })
    assert notify_resp.status_code == 200
    notify_data = notify_resp.json()
    assert notify_data["status"] == "DISPATCHED"
    assert "PUSH" in notify_data["channels"]

