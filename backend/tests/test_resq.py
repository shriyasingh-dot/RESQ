import pytest
from app.routing.router import city_router
from app.optimization.optimizer import decision_optimizer
from app.ml.models import ml_model_lab

def test_city_router_initialization():
    """Verify that intersections, hospitals, and stations are loaded in the graph."""
    assert len(city_router.graph.nodes) > 40
    # Check that hospitals are mapped correctly
    h_nodes = [node for node, data in city_router.graph.nodes(data=True) if data.get("type") == "hospital"]
    assert len(h_nodes) == 4
    
    # Check stations
    s_nodes = [node for node, data in city_router.graph.nodes(data=True) if data.get("type") == "station"]
    assert len(s_nodes) == 4

def test_haversine_distance():
    """Verify distance math matches expected values."""
    # NY coordinates
    lat1, lon1 = 40.7128, -74.0060  # NYC
    lat2, lon2 = 40.7061, -73.9969  # Brooklyn Bridge
    dist = city_router.haversine_distance(lat1, lon1, lat2, lon2)
    assert 1.0 <= dist <= 2.0  # Approx 1.1 km

def test_routing_pathfinding():
    """Verify pathfinding computes correct routes and changes on traffic level."""
    # Find route between station 201 and hospital 101
    route_normal = city_router.get_route(40.7100, -73.9950, 40.7180, -74.0050, traffic_level="NORMAL")
    route_congested = city_router.get_route(40.7100, -73.9950, 40.7180, -74.0050, traffic_level="CONGESTED")
    
    assert len(route_normal["path"]) >= 2
    assert route_congested["eta_seconds"] > route_normal["eta_seconds"]

def test_priority_scoring():
    """Verify emergency priority scoring math with configurable weights."""
    incident = {
        "severity": "CRITICAL",
        "urgency": 9.0,
        "waiting_time": 600.0, # 10 mins waiting
        "patient_count": 3
    }
    score, level, reasons = decision_optimizer.calculate_priority_score(incident, district_ambulance_count=1)
    
    # Priority score should be very high
    assert score >= 70.0
    assert level == "P1"
    assert len(reasons) > 3
    assert any("CRITICAL" in r for r in reasons)

def test_ml_predictions():
    """Verify that ML models evaluate and forecast correctly."""
    # Pre-trained on start
    assert ml_model_lab.is_trained
    
    # Predict demand
    pred_30m, pred_60m, pred_120m = ml_model_lab.predict_demand(
        district_id=0, hour=18, day_of_week=4, weather=0, traffic=1.0
    )
    assert pred_30m >= 0.0
    assert pred_60m >= 0.0
    
    # Check ML metrics dict populated
    assert "demand" in ml_model_lab.metrics
    assert ml_model_lab.metrics["demand"]["mae"] >= 0.0

def test_dispatch_optimization():
    """Verify multi-objective matching minimizes global cost."""
    incidents = [
        {"id": 1, "latitude": 40.7150, "longitude": -74.0010, "severity": "CRITICAL", "urgency": 9.0, "waiting_time": 10.0, "patient_count": 1, "status": "PENDING", "priority_score": 0.0}
    ]
    # Two ambulances: A is closer (100m) but is BLS. B is farther (500m) but is ALS.
    # CRITICAL requires ALS, so optimized dispatch should select B instead of nearest A!
    ambulances = [
        {"id": 10, "name": "AMB-010", "type": "BLS", "status": "AVAILABLE", "latitude": 40.7151, "longitude": -74.0011},
        {"id": 11, "name": "AMB-011", "type": "ALS", "status": "AVAILABLE", "latitude": 40.7180, "longitude": -74.0040}
    ]
    hospitals = [
        {"id": 101, "name": "City Trauma Center", "latitude": 40.7180, "longitude": -74.0050, "total_capacity": 50, "occupied_beds": 25, "ed_load": 0.5, "icu_capacity": 10, "icu_occupied": 5, "trauma_level": "HIGH"}
    ]
    
    dispatches = decision_optimizer.optimize_dispatch(
        incidents, ambulances, hospitals, traffic_level="NORMAL", weather="SUNNY", strategy="RESQ_OPTIMIZATION"
    )
    
    assert len(dispatches) == 1
    # Should select AMB-011 (ALS unit) due to mismatch penalty
    assert dispatches[0]["ambulance_id"] == 11
