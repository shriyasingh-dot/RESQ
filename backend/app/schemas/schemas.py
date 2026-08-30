from pydantic import BaseModel, ConfigDict, Field
from datetime import datetime
from typing import Optional, List, Dict, Any

# ==============================================================================
# INCIDENT SCHEMAS
# ==============================================================================
class IncidentStatusHistoryResponse(BaseModel):
    id: int
    incident_id: int
    from_status: Optional[str] = None
    to_status: str
    actor_name: str
    actor_role: str
    notes: Optional[str] = None
    timestamp: datetime
    model_config = ConfigDict(from_attributes=True)


class IncidentBase(BaseModel):
    incident_type: str
    priority_level: str = "P2" # P1, P2, P3, P4
    severity: str = "HIGH" # CRITICAL, HIGH, MODERATE, LOW
    urgency: float = 7.0
    patient_count: int = 1
    address: Optional[str] = None
    latitude: float
    longitude: float
    sector: str = "Downtown"
    accessibility_needs: Optional[str] = None
    description: Optional[str] = None
    contact_phone: Optional[str] = None


class IncidentCreate(IncidentBase):
    pass


class IncidentStatusUpdate(BaseModel):
    to_status: str # NEW, ACKNOWLEDGED, TRIAGED, ASSIGNED, EN_ROUTE, ARRIVED, IN_PROGRESS, RESOLVED, CANCELLED, ESCALATED
    actor_name: str = "Dispatcher"
    actor_role: str = "DISPATCHER"
    notes: Optional[str] = None


class IncidentAssignRequest(BaseModel):
    responder_id: Optional[int] = None
    resource_id: Optional[int] = None
    hospital_id: Optional[int] = None
    actor_name: str = "Dispatcher"
    notes: Optional[str] = None


class IncidentResponse(IncidentBase):
    id: int
    tracking_code: str
    timestamp: datetime
    updated_at: datetime
    status: str
    is_escalated: bool
    confidence: float
    priority_score: float
    waiting_time: float
    reasons: Optional[str] = None
    assigned_responder_id: Optional[int] = None
    assigned_resource_id: Optional[int] = None
    hospital_id: Optional[int] = None
    created_by: str
    resolved_at: Optional[datetime] = None
    status_history: List[IncidentStatusHistoryResponse] = []
    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# RESPONDER SCHEMAS
# ==============================================================================
class ResponderBase(BaseModel):
    name: str
    role: str
    unit: str
    phone: Optional[str] = None
    status: str = "AVAILABLE" # AVAILABLE, ASSIGNED, EN_ROUTE, ON_SCENE, BUSY, OFFLINE
    latitude: float
    longitude: float
    battery_level: int = 95
    connectivity: str = "ONLINE"
    current_incident_id: Optional[int] = None


class ResponderStatusUpdate(BaseModel):
    status: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    battery_level: Optional[int] = None
    incident_id: Optional[int] = None


class ResponderResponse(ResponderBase):
    id: int
    last_seen: datetime
    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# RESOURCE (FLEET & ASSETS) SCHEMAS
# ==============================================================================
class ResourceBase(BaseModel):
    name: str
    type: str # Ambulance ALS, Ambulance BLS, Fire Engine, Heavy Rescue, Medical Squad
    capability: str
    status: str = "AVAILABLE"
    latitude: float
    longitude: float
    station_name: str = "Downtown Hub"
    equipment_manifest: Optional[str] = None
    current_incident_id: Optional[int] = None
    target_hospital_id: Optional[int] = None
    current_path: Optional[str] = None
    path_index: int = 0
    eta_seconds: float = 0.0


class ResourceResponse(ResourceBase):
    id: int
    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# HOSPITAL SCHEMAS
# ==============================================================================
class HospitalBase(BaseModel):
    name: str
    address: Optional[str] = None
    latitude: float
    longitude: float
    total_capacity: int
    occupied_beds: int
    ed_load: float
    icu_capacity: int
    icu_occupied: int
    trauma_level: str
    est_treatment_time: float


class HospitalResponse(HospitalBase):
    id: int
    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# SHELTER SCHEMAS
# ==============================================================================
class ShelterBase(BaseModel):
    name: str
    address: str
    latitude: float
    longitude: float
    total_capacity: int
    current_occupancy: int = 0
    status: str = "OPEN"
    accessible_entrance: bool = True
    medical_support: bool = True
    food_supply: bool = True
    water_supply: bool = True
    backup_power: bool = True
    contact_phone: Optional[str] = None
    notes: Optional[str] = None


class ShelterOccupancyUpdate(BaseModel):
    current_occupancy: int
    status: Optional[str] = None


class ShelterResponse(ShelterBase):
    id: int
    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# EMERGENCY ALERT SCHEMAS
# ==============================================================================
class EmergencyAlertCreate(BaseModel):
    title: str
    severity: str = "HIGH" # CRITICAL, HIGH, ADVISORY
    affected_area: str
    message: str
    recommended_action: str
    shelter_id: Optional[int] = None
    expires_in_hours: Optional[int] = 24


class EmergencyAlertResponse(BaseModel):
    id: int
    title: str
    severity: str
    affected_area: str
    message: str
    recommended_action: str
    shelter_id: Optional[int] = None
    is_active: bool
    created_at: datetime
    expires_at: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# AUDIT LOG SCHEMAS
# ==============================================================================
class AuditLogResponse(BaseModel):
    id: int
    timestamp: datetime
    actor_name: str
    actor_role: str
    action: str
    entity_type: str
    entity_id: str
    details: Optional[str] = None
    ip_address: str
    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# OFFLINE SYNC BATCH SCHEMAS
# ==============================================================================
class SyncActionItem(BaseModel):
    client_id: str # UUID or timestamp key
    action_type: str # CREATE_INCIDENT, UPDATE_STATUS, UPDATE_RESPONDER
    payload: Dict[str, Any]
    queued_at: datetime


class SyncBatchRequest(BaseModel):
    actions: List[SyncActionItem]


class SyncBatchResponse(BaseModel):
    processed_count: int
    results: List[Dict[str, Any]]


# ==============================================================================
# ANALYTICS & SIMULATION SCHEMAS
# ==============================================================================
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


class DemandForecastResponse(BaseModel):
    district: str
    predicted_demand_30m: float
    predicted_demand_60m: float
    predicted_demand_120m: float
    risk_level: str


class HospitalLoadForecastResponse(BaseModel):
    hospital_id: int
    hospital_name: str
    current_load: float
    predicted_load_30m: float
    predicted_load_60m: float
    predicted_load_90m: float
