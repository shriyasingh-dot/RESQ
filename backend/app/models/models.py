from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.core.database import Base

def get_utc_now():
    return datetime.now(timezone.utc)

class Incident(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    timestamp = Column(DateTime, default=get_utc_now)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    incident_type = Column(String, nullable=False)  # Cardiac Arrest, Road Accident, Fire, Stroke, Minor Injury
    severity = Column(String, nullable=False)  # CRITICAL, HIGH, MODERATE, LOW
    patient_count = Column(Integer, default=1)
    urgency = Column(Float, default=5.0)  # Medical urgency score (1-10)
    status = Column(String, default="PENDING")  # PENDING, ASSIGNED, EN_ROUTE, ARRIVED, TRANSPORTING, RESOLVED
    confidence = Column(Float, default=1.0)
    priority_score = Column(Float, default=0.0)
    waiting_time = Column(Float, default=0.0)  # in seconds
    reasons = Column(String, nullable=True)  # JSON-serialized string of scoring explanations
    
    # Allocations
    ambulance_id = Column(Integer, ForeignKey("ambulances.id"), nullable=True)
    hospital_id = Column(Integer, ForeignKey("hospitals.id"), nullable=True)

    ambulance = relationship("Ambulance", back_populates="incidents", foreign_keys=[ambulance_id])
    hospital = relationship("Hospital", back_populates="incidents")


class Ambulance(Base):
    __tablename__ = "ambulances"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, unique=True, index=True, nullable=False)
    type = Column(String, nullable=False)  # ALS, BLS
    status = Column(String, default="AVAILABLE")  # AVAILABLE, EN_ROUTE, AT_INCIDENT, TRANSPORTING, AT_HOSPITAL, OFFLINE
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    crew_available = Column(Boolean, default=True)
    equipment = Column(String, nullable=True)  # Comma separated standard list
    
    # Tracking current operation
    current_incident_id = Column(Integer, nullable=True)
    target_hospital_id = Column(Integer, nullable=True)
    
    # Path coordinates: JSON list of [lat, lng]
    current_path = Column(String, nullable=True)
    path_index = Column(Integer, default=0)
    eta_seconds = Column(Float, default=0.0)
    station_id = Column(Integer, nullable=True)

    incidents = relationship("Incident", back_populates="ambulance", foreign_keys=[Incident.ambulance_id])



class Hospital(Base):
    __tablename__ = "hospitals"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, unique=True, index=True, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    total_capacity = Column(Integer, nullable=False)
    occupied_beds = Column(Integer, default=0)
    ed_load = Column(Float, default=0.0)  # ED load percentage (0.0 to 1.0)
    icu_capacity = Column(Integer, default=5)
    icu_occupied = Column(Integer, default=0)
    trauma_level = Column(String, default="MEDIUM")  # HIGH, MEDIUM, LOW
    est_treatment_time = Column(Float, default=45.0)  # estimated ER treatment/intake time in minutes

    incidents = relationship("Incident", back_populates="hospital")


class Route(Base):
    __tablename__ = "routes"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    ambulance_id = Column(Integer, nullable=False)
    incident_id = Column(Integer, nullable=False)
    path_points = Column(String, nullable=False)  # JSON-serialized list of [[lat, lng], ...]
    eta = Column(Float, nullable=False)  # Estimated travel time in seconds
    distance = Column(Float, nullable=False)  # in km
    traffic_level = Column(String, default="NORMAL")  # NORMAL, HEAVY, CONGESTED


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    scenario_name = Column(String, nullable=False)
    strategy = Column(String, nullable=False)  # NEAREST, SEVERITY_FIRST, RESQ_OPTIMIZATION
    timestamp = Column(DateTime, default=get_utc_now)
    
    # Metrics
    avg_response_time = Column(Float, default=0.0)
    critical_response_time = Column(Float, default=0.0)
    fleet_utilization = Column(Float, default=0.0)
    coverage_score = Column(Float, default=0.0)
    hospital_overload_count = Column(Integer, default=0)
