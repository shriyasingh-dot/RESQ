from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.core.database import Base

def get_utc_now():
    return datetime.now(timezone.utc)

class Incident(Base):
    """
    Emergency incident representation with strict lifecycle states:
    NEW -> ACKNOWLEDGED -> TRIAGED -> ASSIGNED -> EN_ROUTE -> ARRIVED -> IN_PROGRESS -> RESOLVED
    Optional states: ESCALATED, CANCELLED
    """
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tracking_code = Column(String, unique=True, index=True, nullable=False) # e.g. REQ-2026-0830-1842
    timestamp = Column(DateTime, default=get_utc_now)
    updated_at = Column(DateTime, default=get_utc_now, onupdate=get_utc_now)
    
    # Classification & Medical Urgency
    incident_type = Column(String, nullable=False) # Medical Emergency, Fire, Road Accident, Natural Disaster, Missing Person, Infrastructure Failure, Violence / Security, Flood, Earthquake, Other
    priority_level = Column(String, default="P2") # P1, P2, P3, P4
    severity = Column(String, nullable=False, default="HIGH") # CRITICAL, HIGH, MODERATE, LOW
    urgency = Column(Float, default=7.0) # 1.0 - 10.0
    patient_count = Column(Integer, default=1)
    
    # Location
    address = Column(String, nullable=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    sector = Column(String, default="Downtown")
    
    # Accessibility & Special Needs
    accessibility_needs = Column(String, nullable=True) # e.g. "Wheelchair user, Hearing impaired, Elderly"
    description = Column(Text, nullable=True)
    contact_phone = Column(String, nullable=True)
    
    # State Machine
    status = Column(String, default="NEW", index=True) # NEW, ACKNOWLEDGED, TRIAGED, ASSIGNED, EN_ROUTE, ARRIVED, IN_PROGRESS, RESOLVED, CANCELLED, ESCALATED
    is_escalated = Column(Boolean, default=False)
    confidence = Column(Float, default=0.95)
    priority_score = Column(Float, default=75.0) # 0 - 100 calculated score
    waiting_time = Column(Float, default=0.0) # seconds
    reasons = Column(Text, nullable=True) # JSON explainability breakdown
    
    # Assignments
    assigned_responder_id = Column(Integer, ForeignKey("responders.id"), nullable=True)
    assigned_resource_id = Column(Integer, ForeignKey("resources.id"), nullable=True)
    hospital_id = Column(Integer, ForeignKey("hospitals.id"), nullable=True)
    created_by = Column(String, default="PUBLIC_PORTAL") # PUBLIC_PORTAL, DISPATCHER, 911_AI_STREAM
    resolved_at = Column(DateTime, nullable=True)

    # Relationships
    responder = relationship("Responder", back_populates="incidents", foreign_keys=[assigned_responder_id])
    resource = relationship("Resource", back_populates="incidents", foreign_keys=[assigned_resource_id])
    hospital = relationship("Hospital", back_populates="incidents")
    status_history = relationship("IncidentStatusHistory", back_populates="incident", cascade="all, delete-orphan")


class IncidentStatusHistory(Base):
    """Immutable audit trail for every incident state transition."""
    __tablename__ = "incident_status_history"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    incident_id = Column(Integer, ForeignKey("incidents.id"), nullable=False)
    from_status = Column(String, nullable=True)
    to_status = Column(String, nullable=False)
    actor_name = Column(String, nullable=False, default="SYSTEM")
    actor_role = Column(String, nullable=False, default="DISPATCHER") # COMMANDER, DISPATCHER, RESPONDER, SYSTEM
    notes = Column(Text, nullable=True)
    timestamp = Column(DateTime, default=get_utc_now)

    incident = relationship("Incident", back_populates="status_history")


class Responder(Base):
    """Field medical officer, firefighter, search & rescue captain."""
    __tablename__ = "responders"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, nullable=False)
    role = Column(String, nullable=False) # Paramedic, Trauma Officer, Rescue Captain, Fire Officer, Police Lead
    unit = Column(String, nullable=False) # Unit M-12, Rescue Alpha, Squad 4
    phone = Column(String, nullable=True)
    
    status = Column(String, default="AVAILABLE", index=True) # AVAILABLE, ASSIGNED, EN_ROUTE, ON_SCENE, BUSY, OFFLINE
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    battery_level = Column(Integer, default=95) # 0 - 100%
    connectivity = Column(String, default="ONLINE") # ONLINE, WEAK, OFFLINE
    
    current_incident_id = Column(Integer, nullable=True)
    last_seen = Column(DateTime, default=get_utc_now)

    incidents = relationship("Incident", back_populates="responder", foreign_keys=[Incident.assigned_responder_id])


class Resource(Base):
    """Physical emergency assets (Ambulances, Rescue Engines, Heavy Equipment)."""
    __tablename__ = "resources"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, unique=True, index=True, nullable=False) # AMB-012, RESCUE-04, FIRE-07
    type = Column(String, nullable=False) # Ambulance ALS, Ambulance BLS, Fire Engine, Heavy Rescue, Hazmat Unit, Medical Squad
    capability = Column(String, nullable=False) # Advanced Life Support, Trauma, Extraction, Basic Transport, Fire Suppression, Hazmat Containment
    status = Column(String, default="AVAILABLE", index=True) # AVAILABLE, ASSIGNED, EN_ROUTE, AT_INCIDENT, TRANSPORTING, AT_HOSPITAL, MAINTENANCE, OFFLINE
    
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    station_name = Column(String, default="Downtown Hub")
    equipment_manifest = Column(Text, nullable=True)
    
    current_incident_id = Column(Integer, nullable=True)
    target_hospital_id = Column(Integer, nullable=True)
    current_path = Column(Text, nullable=True) # JSON coordinates list
    path_index = Column(Integer, default=0)
    eta_seconds = Column(Float, default=0.0)

    incidents = relationship("Incident", back_populates="resource", foreign_keys=[Incident.assigned_resource_id])


class Hospital(Base):
    """Receiving trauma centers and community emergency clinics."""
    __tablename__ = "hospitals"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, unique=True, index=True, nullable=False)
    address = Column(String, nullable=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    
    total_capacity = Column(Integer, nullable=False)
    occupied_beds = Column(Integer, default=0)
    ed_load = Column(Float, default=0.0) # 0.0 to 1.0
    icu_capacity = Column(Integer, default=10)
    icu_occupied = Column(Integer, default=2)
    trauma_level = Column(String, default="HIGH") # HIGH (Level 1), MEDIUM (Level 2), LOW (Clinic)
    est_treatment_time = Column(Float, default=45.0)

    incidents = relationship("Incident", back_populates="hospital")


class Shelter(Base):
    """Emergency relief centers, community shelters, and evacuation hubs."""
    __tablename__ = "shelters"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, unique=True, index=True, nullable=False)
    address = Column(String, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    
    total_capacity = Column(Integer, nullable=False)
    current_occupancy = Column(Integer, default=0)
    status = Column(String, default="OPEN", index=True) # OPEN, FULL, EVACUATING, CLOSED
    
    # Amenities & Accessibility
    accessible_entrance = Column(Boolean, default=True)
    medical_support = Column(Boolean, default=True)
    food_supply = Column(Boolean, default=True)
    water_supply = Column(Boolean, default=True)
    backup_power = Column(Boolean, default=True)
    contact_phone = Column(String, nullable=True)
    notes = Column(Text, nullable=True)


class EmergencyAlert(Base):
    """Public emergency alerts and municipal broadcast warnings."""
    __tablename__ = "emergency_alerts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String, nullable=False)
    severity = Column(String, nullable=False) # CRITICAL, HIGH, ADVISORY
    affected_area = Column(String, nullable=False) # e.g. "Sector 17 & Downtown"
    message = Column(Text, nullable=False)
    recommended_action = Column(Text, nullable=False)
    shelter_id = Column(Integer, ForeignKey("shelters.id"), nullable=True)
    
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=get_utc_now)
    expires_at = Column(DateTime, nullable=True)


class AuditLog(Base):
    """Immutable audit trail for all operational, allocation, and override actions."""
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    timestamp = Column(DateTime, default=get_utc_now, index=True)
    actor_name = Column(String, nullable=False)
    actor_role = Column(String, nullable=False) # COMMANDER, DISPATCHER, RESPONDER, RESOURCE_MGR, SYSTEM
    action = Column(String, nullable=False) # ASSIGN_RESOURCE, UPDATE_STATUS, ESCALATE, CREATE_ALERT, OVERRIDE_ALLOCATION
    entity_type = Column(String, nullable=False) # INCIDENT, RESOURCE, RESPONDER, SHELTER, ALERT
    entity_id = Column(String, nullable=False)
    details = Column(Text, nullable=True)
    ip_address = Column(String, default="127.0.0.1")


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    scenario_name = Column(String, nullable=False)
    strategy = Column(String, nullable=False) # NEAREST, SEVERITY_FIRST, RESQ_OPTIMIZATION
    timestamp = Column(DateTime, default=get_utc_now)
    
    avg_response_time = Column(Float, default=0.0)
    critical_response_time = Column(Float, default=0.0)
    fleet_utilization = Column(Float, default=0.0)
    coverage_score = Column(Float, default=0.0)
    hospital_overload_count = Column(Integer, default=0)
