from pydantic import BaseModel, ConfigDict
from datetime import datetime
from typing import Optional, List, Dict, Any

# Hospital Schemas
class HospitalBase(BaseModel):
    name: str
    latitude: float
    longitude: float
    total_capacity: int
    occupied_beds: int
    ed_load: float
    icu_capacity: int
    icu_occupied: int
    trauma_level: str
    est_treatment_time: float

class HospitalCreate(HospitalBase):
    pass

class HospitalResponse(HospitalBase):
    id: int
    model_config = ConfigDict(from_attributes=True)


# Ambulance Schemas
class AmbulanceBase(BaseModel):
    name: str
    type: str  # ALS, BLS
    status: str  # AVAILABLE, EN_ROUTE, AT_INCIDENT, TRANSPORTING, AT_HOSPITAL, OFFLINE
    latitude: float
    longitude: float
    crew_available: bool
    equipment: Optional[str] = None
    current_incident_id: Optional[int] = None
    target_hospital_id: Optional[int] = None
    current_path: Optional[str] = None
    path_index: Optional[int] = 0
    eta_seconds: Optional[float] = 0.0
    station_id: Optional[int] = None


class AmbulanceCreate(AmbulanceBase):
    pass

class AmbulanceResponse(AmbulanceBase):
    id: int
    model_config = ConfigDict(from_attributes=True)


# Incident Schemas
class IncidentBase(BaseModel):
    latitude: float
    longitude: float
    incident_type: str
    severity: str
    patient_count: int
    urgency: float
    status: str
    confidence: float
    priority_score: float
    waiting_time: float
    reasons: Optional[str] = None
    ambulance_id: Optional[int] = None
    hospital_id: Optional[int] = None

class IncidentCreate(BaseModel):
    latitude: float
    longitude: float
    incident_type: str
    severity: str
    patient_count: int
    urgency: float

class IncidentResponse(IncidentBase):
    id: int
    timestamp: datetime
    model_config = ConfigDict(from_attributes=True)


# Simulation Controls
class SimulationControlSchema(BaseModel):
    running: bool
    speed_multiplier: float  # 1.0, 2.0, 5.0, 10.0
    active_scenario: str  # NORMAL, MASS_CASUALTY, TRAFFIC_CRISIS, HOSPITAL_OVERLOAD, FLEET_SHORTAGE
    incident_spawn_rate: float  # Scale factor

class SimulationStateResponse(BaseModel):
    running: bool
    speed_multiplier: float
    active_scenario: str
    tick_count: int
    incidents: List[IncidentResponse]
    ambulances: List[AmbulanceResponse]
    hospitals: List[HospitalResponse]
    metrics: Dict[str, Any]


# Route Schemas
class RouteResponse(BaseModel):
    id: int
    ambulance_id: int
    incident_id: int
    path_points: str  # JSON list
    eta: float
    distance: float
    traffic_level: str
    model_config = ConfigDict(from_attributes=True)


# Simulation Run metrics for comparative analytics
class SimulationRunResponse(BaseModel):
    id: int
    scenario_name: str
    strategy: str
    timestamp: datetime
    avg_response_time: float
    critical_response_time: float
    fleet_utilization: float
    coverage_score: float
    hospital_overload_count: int
    model_config = ConfigDict(from_attributes=True)


# ML Forecast Responses
class DemandForecastResponse(BaseModel):
    district: str
    predicted_demand_30m: float
    predicted_demand_60m: float
    predicted_demand_120m: float
    risk_level: str  # LOW, MEDIUM, HIGH

class HospitalLoadForecastResponse(BaseModel):
    hospital_id: int
    hospital_name: str
    current_load: float
    predicted_load_30m: float
    predicted_load_60m: float
    predicted_load_90m: float
