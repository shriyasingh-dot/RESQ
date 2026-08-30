from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_get_simulation_state():
    response = client.get("/api/simulation/state")
    assert response.status_code == 200
    data = response.json()
    assert "running" in data
    assert "metrics" in data
    assert "ambulances" in data
    assert "hospitals" in data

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

def test_get_ambulances_and_hospitals():
    amb_resp = client.get("/api/ambulances")
    assert amb_resp.status_code == 200
    assert len(amb_resp.json()) > 0
    
    hosp_resp = client.get("/api/hospitals")
    assert hosp_resp.status_code == 200
    assert len(hosp_resp.json()) > 0

def test_incident_lifecycle():
    # Create manual incident
    payload = {
        "latitude": 40.7300,
        "longitude": -73.9950,
        "incident_type": "Cardiac Arrest",
        "urgency": 9.5,
        "patient_count": 1
    }
    create_resp = client.post("/api/incidents", json=payload)
    assert create_resp.status_code == 200
    inc_data = create_resp.json()
    assert inc_data["severity"] in ["CRITICAL", "HIGH"]
    inc_id = inc_data["id"]
    
    # Get specific incident
    get_resp = client.get(f"/api/incidents/{inc_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == inc_id

def test_predictions_endpoints():
    demand_resp = client.get("/api/predictions/demand")
    assert demand_resp.status_code == 200
    assert len(demand_resp.json()) > 0

    load_resp = client.get("/api/predictions/hospital-load")
    assert load_resp.status_code == 200
    assert len(load_resp.json()) > 0

def test_analytics_and_metrics():
    ml_resp = client.get("/api/ml/metrics")
    assert ml_resp.status_code == 200
    assert "demand" in ml_resp.json()
    
    comp_resp = client.get("/api/analytics/comparison")
    assert comp_resp.status_code == 200
    assert "strategies" in comp_resp.json()
    assert len(comp_resp.json()["strategies"]) == 3

def test_what_if_scenario():
    resp = client.post("/api/scenarios/run", json={"scenario": "MASS_CASUALTY"})
    assert resp.status_code == 200
    data = resp.json()
    assert "metrics_after" in data
    assert "recommendations" in data

def test_free_ai_copilot_endpoints():
    # Test GET providers
    prov_resp = client.get("/api/ai/providers")
    assert prov_resp.status_code == 200
    providers = prov_resp.json()
    assert "active_provider" in providers
    assert len(providers["providers"]) >= 4

    # Test triage emergency transcript using free local offline parser
    transcript_payload = {
        "transcript": "Caller reports a high-speed vehicle rollover collision on Highway 9 with 3 injured passengers, severe bleeding, and trapped victims.",
        "provider": "LOCAL_OFFLINE"
    }
    triage_resp = client.post("/api/ai/triage-transcript", json=transcript_payload)
    assert triage_resp.status_code == 200
    triage_data = triage_resp.json()
    assert triage_data["incident_type"] == "Road Accident"
    assert triage_data["severity"] in ["CRITICAL", "HIGH"]
    assert triage_data["patient_count"] == 3
    assert len(triage_data["immediate_actions"]) > 0
    assert "ai_provider" in triage_data

    # Test AI dispatch explanation & SBAR hospital handoff
    explain_payload = {
        "incident": {"severity": "CRITICAL", "incident_type": "Road Accident", "patient_count": 3, "urgency": 9.5, "latitude": 40.75, "longitude": -74.0},
        "ambulance": {"name": "AMB-001", "type": "ALS"},
        "hospital": {"name": "City Trauma Center", "ed_load": 0.45, "trauma_level": "HIGH"},
        "eta_seconds": 240.0
    }
    explain_resp = client.post("/api/ai/explain-allocation", json=explain_payload)
    assert explain_resp.status_code == 200
    explain_data = explain_resp.json()
    assert "clinical_rationale" in explain_data
    assert "sbar_handoff" in explain_data
    assert "situation" in explain_data["sbar_handoff"]

