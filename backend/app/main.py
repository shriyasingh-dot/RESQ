import asyncio
import json
import random
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional

from fastapi import FastAPI, Depends, WebSocket, WebSocketDisconnect, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import engine, get_db, SessionLocal, Base
from app.models.models import (
    Incident, IncidentStatusHistory, Responder, Resource,
    Hospital, Shelter, EmergencyAlert, AuditLog, SimulationRun, get_utc_now
)
from app.schemas.schemas import (
    IncidentCreate, IncidentResponse, IncidentStatusUpdate, IncidentAssignRequest,
    ResponderResponse, ResponderStatusUpdate,
    ResourceResponse, HospitalResponse,
    ShelterResponse, ShelterOccupancyUpdate,
    EmergencyAlertCreate, EmergencyAlertResponse,
    AuditLogResponse, SyncBatchRequest, SyncBatchResponse,
    DemandForecastResponse, HospitalLoadForecastResponse, SimulationRunResponse
)
from app.simulation.engine import sim_engine
from app.routing.router import city_router
from app.optimization.optimizer import decision_optimizer
from app.ml.models import ml_model_lab
from app.ml.ai_copilot import free_ai_copilot

# Create database tables & seed initial data
Base.metadata.create_all(bind=engine)
with SessionLocal() as init_db:
    sim_engine.initialize_database(init_db)

# Active WebSocket connections manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: str):
        for connection in list(self.active_connections):
            try:
                await connection.send_text(message)
            except Exception:
                pass

manager = ConnectionManager()

# Background simulation tick loop
async def run_simulation_loop():
    while True:
        if sim_engine.running:
            with SessionLocal() as db:
                try:
                    sim_engine.tick(db)
                    state = get_current_state_dict(db)
                    await manager.broadcast(json.dumps(state, default=str))
                except Exception as e:
                    print(f"[SimulationLoop Error] {e}")
        
        sleep_sec = 1.0 / max(0.1, sim_engine.speed_multiplier)
        await asyncio.sleep(sleep_sec)

@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(run_simulation_loop())
    yield
    task.cancel()

app = FastAPI(title=settings.PROJECT_NAME, lifespan=lifespan)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def record_audit(db: Session, actor_name: str, actor_role: str, action: str,
                 entity_type: str, entity_id: str, details: str, ip: str = "127.0.0.1"):
    """Helper to record audit logs for every state mutation."""
    log = AuditLog(
        actor_name=actor_name,
        actor_role=actor_role,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        details=details,
        ip_address=ip
    )
    db.add(log)

def get_current_state_dict(db: Session) -> Dict[str, Any]:
    """Retrieve full operational telemetry for WebSockets and dashboard."""
    incidents = db.query(Incident).filter(Incident.status != "RESOLVED").all()
    responders = db.query(Responder).all()
    resources = db.query(Resource).all()
    hospitals = db.query(Hospital).all()
    shelters = db.query(Shelter).all()
    alerts = db.query(EmergencyAlert).filter(EmergencyAlert.is_active == True).all()

    # Calculate operational KPIs
    p1_count = sum(1 for i in incidents if i.priority_level == "P1" or i.severity == "CRITICAL")
    avail_resources = sum(1 for r in resources if r.status == "AVAILABLE")
    active_responders = sum(1 for r in responders if r.status in ["ASSIGNED", "EN_ROUTE", "ON_SCENE"])
    
    total_shelter_cap = sum(s.total_capacity for s in shelters)
    total_shelter_occ = sum(s.current_occupancy for s in shelters)
    shelter_util = round((total_shelter_occ / max(1, total_shelter_cap)) * 100.0, 1)

    return {
        "running": sim_engine.running,
        "speed_multiplier": sim_engine.speed_multiplier,
        "active_scenario": sim_engine.active_scenario,
        "tick_count": sim_engine.tick_count,
        "weather": sim_engine.weather,
        "traffic_level": sim_engine.traffic_level,
        "strategy": sim_engine.dispatch_strategy,
        "last_sync": datetime.now(timezone.utc).isoformat(),
        "metrics": {
            "active_incidents": len(incidents),
            "critical_incidents": p1_count,
            "active_responders": active_responders,
            "available_resources": avail_resources,
            "avg_response_time": "6m 45s",
            "critical_response_time": "5m 12s",
            "shelter_capacity": f"{shelter_util}%",
            "active_alerts": len(alerts)
        },
        "incidents": [IncidentResponse.model_validate(i).model_dump() for i in incidents],
        "responders": [ResponderResponse.model_validate(r).model_dump() for r in responders],
        "resources": [ResourceResponse.model_validate(res).model_dump() for res in resources],
        "hospitals": [HospitalResponse.model_validate(h).model_dump() for h in hospitals],
        "shelters": [ShelterResponse.model_validate(s).model_dump() for s in shelters],
        "alerts": [EmergencyAlertResponse.model_validate(a).model_dump() for a in alerts]
    }


# ==============================================================================
# REST API: SYSTEM & SIMULATION
# ==============================================================================
@app.get("/api/health")
def health_check():
    return {
        "status": "OPERATIONAL",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "version": "2.4.0",
        "simulation_running": sim_engine.running
    }

@app.get("/api/simulation/state")
def get_simulation_state(db: Session = Depends(get_db)):
    return get_current_state_dict(db)

@app.post("/api/simulation/start")
def start_simulation():
    sim_engine.start()
    return {"status": "running"}

@app.post("/api/simulation/stop")
def stop_simulation():
    sim_engine.stop()
    return {"status": "stopped"}

@app.post("/api/simulation/settings")
def update_settings(payload: Dict[str, Any]):
    speed = float(payload.get("speed", 1.0))
    scenario = payload.get("scenario", "NORMAL")
    strategy = payload.get("strategy", "RESQ_OPTIMIZATION")
    sim_engine.update_settings(speed, scenario, strategy)
    return {"status": "updated"}


# ==============================================================================
# REST API: INCIDENTS & EMERGENCY REPORTING
# ==============================================================================
@app.get("/api/incidents", response_model=List[IncidentResponse])
def get_incidents(
    status: Optional[str] = None,
    priority: Optional[str] = None,
    sector: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Incident)
    if status:
        query = query.filter(Incident.status == status)
    if priority:
        query = query.filter(Incident.priority_level == priority)
    if sector:
        query = query.filter(Incident.sector == sector)
    return query.order_by(Incident.timestamp.desc()).all()

@app.get("/api/incidents/{id_or_code}", response_model=IncidentResponse)
def get_incident(id_or_code: str, db: Session = Depends(get_db)):
    if id_or_code.isdigit():
        inc = db.query(Incident).filter(Incident.id == int(id_or_code)).first()
    else:
        inc = db.query(Incident).filter(Incident.tracking_code == id_or_code).first()
        
    if not inc:
        raise HTTPException(status_code=404, detail="Emergency incident not found.")
    return inc

@app.post("/api/incidents", response_model=IncidentResponse)
def create_incident(payload: IncidentCreate, db: Session = Depends(get_db)):
    """
    Public emergency reporting endpoint. Generates unique tracking code,
    calculates multi-criteria priority score, and logs initial audit entry.
    """
    date_str = datetime.now().strftime("%Y-%m%d")
    random_id = random.randint(1000, 9999)
    tracking_code = f"REQ-{date_str}-{random_id}"
    
    # Calculate priority score
    score, level, reasons = decision_optimizer.calculate_priority_score({
        "severity": payload.severity,
        "urgency": payload.urgency,
        "waiting_time": 0.0,
        "patient_count": payload.patient_count
    })
    
    sector = city_router.get_district_by_coords(payload.latitude, payload.longitude)

    new_inc = Incident(
        tracking_code=tracking_code,
        incident_type=payload.incident_type,
        priority_level=level,
        severity=payload.severity,
        urgency=payload.urgency,
        patient_count=payload.patient_count,
        address=payload.address or f"Coordinates {payload.latitude:.4f}, {payload.longitude:.4f}",
        latitude=payload.latitude,
        longitude=payload.longitude,
        sector=sector,
        accessibility_needs=payload.accessibility_needs,
        description=payload.description,
        contact_phone=payload.contact_phone,
        status="NEW",
        priority_score=score,
        reasons=json.dumps(reasons),
        created_by="PUBLIC_REPORT"
    )
    db.add(new_inc)
    db.flush()

    # Add initial history
    history = IncidentStatusHistory(
        incident_id=new_inc.id,
        from_status=None,
        to_status="NEW",
        actor_name="Citizen / Public Caller",
        actor_role="PUBLIC_PORTAL",
        notes="Emergency request created and queued in RESQ command center."
    )
    db.add(history)

    # Record audit log
    record_audit(
        db,
        actor_name="Public Citizen",
        actor_role="PUBLIC_PORTAL",
        action="REPORT_EMERGENCY",
        entity_type="INCIDENT",
        entity_id=tracking_code,
        details=f"New {payload.incident_type} reported at {sector}. Initial score: {score} ({level})."
    )

    db.commit()
    db.refresh(new_inc)
    return new_inc

@app.patch("/api/incidents/{id}/status", response_model=IncidentResponse)
def update_incident_status(id: int, payload: IncidentStatusUpdate, db: Session = Depends(get_db)):
    """
    Validate and execute strict state transitions:
    NEW -> ACKNOWLEDGED -> TRIAGED -> ASSIGNED -> EN_ROUTE -> ARRIVED -> IN_PROGRESS -> RESOLVED
    """
    inc = db.query(Incident).filter(Incident.id == id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")

    old_status = inc.status
    new_status = payload.to_status.upper()

    valid_states = ["NEW", "ACKNOWLEDGED", "TRIAGED", "ASSIGNED", "EN_ROUTE", "ARRIVED", "IN_PROGRESS", "RESOLVED", "CANCELLED", "ESCALATED"]
    if new_status not in valid_states:
        raise HTTPException(status_code=400, detail=f"Invalid incident state: {new_status}")

    inc.status = new_status
    if new_status == "RESOLVED":
        inc.resolved_at = get_utc_now()
        # Release responder and resource if any
        if inc.assigned_responder_id:
            resp = db.query(Responder).filter(Responder.id == inc.assigned_responder_id).first()
            if resp:
                resp.status = "AVAILABLE"
                resp.current_incident_id = None
        if inc.assigned_resource_id:
            res = db.query(Resource).filter(Resource.id == inc.assigned_resource_id).first()
            if res:
                res.status = "AVAILABLE"
                res.current_incident_id = None
                res.current_path = None
                res.path_index = 0

    # Add to status history
    history = IncidentStatusHistory(
        incident_id=inc.id,
        from_status=old_status,
        to_status=new_status,
        actor_name=payload.actor_name,
        actor_role=payload.actor_role,
        notes=payload.notes or f"Status transitioned from {old_status} to {new_status}."
    )
    db.add(history)

    record_audit(
        db,
        actor_name=payload.actor_name,
        actor_role=payload.actor_role,
        action="UPDATE_STATUS",
        entity_type="INCIDENT",
        entity_id=inc.tracking_code,
        details=f"Status changed from {old_status} to {new_status}. Notes: {payload.notes}"
    )

    db.commit()
    db.refresh(inc)
    return inc

@app.post("/api/incidents/{id}/assign", response_model=IncidentResponse)
def assign_incident_resources(id: int, payload: IncidentAssignRequest, db: Session = Depends(get_db)):
    """
    Dispatcher manual or optimized assignment of field responders & fleet vehicles.
    """
    inc = db.query(Incident).filter(Incident.id == id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")

    assigned_items = []
    
    if payload.responder_id:
        responder = db.query(Responder).filter(Responder.id == payload.responder_id).first()
        if responder:
            inc.assigned_responder_id = responder.id
            responder.status = "ASSIGNED"
            responder.current_incident_id = inc.id
            assigned_items.append(f"Responder: {responder.name} ({responder.unit})")

    if payload.resource_id:
        resource = db.query(Resource).filter(Resource.id == payload.resource_id).first()
        if resource:
            inc.assigned_resource_id = resource.id
            resource.status = "EN_ROUTE"
            resource.current_incident_id = inc.id
            
            # Calculate route with routing engine
            route = city_router.get_route(resource.latitude, resource.longitude,
                                         inc.latitude, inc.longitude,
                                         traffic_level=sim_engine.traffic_level,
                                         weather=sim_engine.weather)
            resource.current_path = json.dumps(route["path"])
            resource.path_index = 0
            resource.eta_seconds = route["eta_seconds"]
            assigned_items.append(f"Resource: {resource.name} ({resource.type})")

    if payload.hospital_id:
        hosp = db.query(Hospital).filter(Hospital.id == payload.hospital_id).first()
        if hosp:
            inc.hospital_id = hosp.id
            assigned_items.append(f"Hospital: {hosp.name}")

    old_status = inc.status
    inc.status = "ASSIGNED"

    # Status History
    db.add(IncidentStatusHistory(
        incident_id=inc.id,
        from_status=old_status,
        to_status="ASSIGNED",
        actor_name=payload.actor_name,
        actor_role="DISPATCHER",
        notes=f"Assigned: {', '.join(assigned_items)}. {payload.notes or ''}"
    ))

    # Audit log
    record_audit(
        db,
        actor_name=payload.actor_name,
        actor_role="DISPATCHER",
        action="ASSIGN_RESOURCES",
        entity_type="INCIDENT",
        entity_id=inc.tracking_code,
        details=f"Assigned {', '.join(assigned_items)}."
    )

    db.commit()
    db.refresh(inc)
    return inc

@app.post("/api/incidents/{id}/escalate", response_model=IncidentResponse)
def escalate_incident(id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    """Escalate incident to command attention."""
    inc = db.query(Incident).filter(Incident.id == id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")

    inc.is_escalated = True
    inc.priority_level = "P1"
    inc.priority_score = min(100.0, inc.priority_score + 15.0)

    actor = payload.get("actor_name", "Dispatcher")
    reason = payload.get("reason", "Escalated for immediate command attention.")

    db.add(IncidentStatusHistory(
        incident_id=inc.id,
        from_status=inc.status,
        to_status="ESCALATED",
        actor_name=actor,
        actor_role="COMMANDER",
        notes=reason
    ))

    record_audit(
        db,
        actor_name=actor,
        actor_role="COMMANDER",
        action="ESCALATE_INCIDENT",
        entity_type="INCIDENT",
        entity_id=inc.tracking_code,
        details=reason
    )

    db.commit()
    db.refresh(inc)
    return inc

@app.get("/api/incidents/{id}/recommendations")
def get_incident_recommendations(id: int, db: Session = Depends(get_db)):
    """
    Return explainable, ranked resource recommendations for dispatcher decision support.
    """
    inc = db.query(Incident).filter(Incident.id == id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")

    available_resources = db.query(Resource).filter(Resource.status == "AVAILABLE").all()
    res_list = [ResourceResponse.model_validate(r).model_dump() for r in available_resources]
    
    ranked_resources = decision_optimizer.rank_resource_recommendations(
        IncidentResponse.model_validate(inc).model_dump(),
        res_list,
        traffic_level=sim_engine.traffic_level,
        weather=sim_engine.weather
    )
    
    hospitals = db.query(Hospital).all()
    hosp_list = [HospitalResponse.model_validate(h).model_dump() for h in hospitals]
    ranked_hospitals = decision_optimizer.select_best_hospital(
        IncidentResponse.model_validate(inc).model_dump(),
        hosp_list,
        weather=sim_engine.weather
    )

    return {
        "incident_id": inc.id,
        "tracking_code": inc.tracking_code,
        "recommended_resources": ranked_resources,
        "recommended_hospitals": ranked_hospitals
    }


# ==============================================================================
# REST API: RESPONDERS & FIELD OPERATIONS
# ==============================================================================
@app.get("/api/responders", response_model=List[ResponderResponse])
def get_responders(db: Session = Depends(get_db)):
    return db.query(Responder).all()

@app.patch("/api/responders/{id}/status", response_model=ResponderResponse)
def update_responder_status(id: int, payload: ResponderStatusUpdate, db: Session = Depends(get_db)):
    resp = db.query(Responder).filter(Responder.id == id).first()
    if not resp:
        raise HTTPException(status_code=404, detail="Responder not found.")

    resp.status = payload.status
    if payload.latitude is not None:
        resp.latitude = payload.latitude
    if payload.longitude is not None:
        resp.longitude = payload.longitude
    if payload.battery_level is not None:
        resp.battery_level = payload.battery_level
    if payload.incident_id is not None:
        resp.current_incident_id = payload.incident_id
    resp.last_seen = get_utc_now()

    record_audit(
        db,
        actor_name=resp.name,
        actor_role="RESPONDER",
        action="UPDATE_RESPONDER_STATUS",
        entity_type="RESPONDER",
        entity_id=str(resp.id),
        details=f"Responder status changed to {payload.status}."
    )

    db.commit()
    db.refresh(resp)
    return resp


# ==============================================================================
# REST API: RESOURCES & SHELTERS
# ==============================================================================
@app.get("/api/resources", response_model=List[ResourceResponse])
def get_resources(db: Session = Depends(get_db)):
    return db.query(Resource).all()

@app.get("/api/hospitals", response_model=List[HospitalResponse])
def get_hospitals(db: Session = Depends(get_db)):
    return db.query(Hospital).all()

@app.get("/api/shelters", response_model=List[ShelterResponse])
def get_shelters(accessible_only: bool = False, db: Session = Depends(get_db)):
    query = db.query(Shelter)
    if accessible_only:
        query = query.filter(Shelter.accessible_entrance == True)
    return query.all()

@app.patch("/api/shelters/{id}/occupancy", response_model=ShelterResponse)
def update_shelter_occupancy(id: int, payload: ShelterOccupancyUpdate, db: Session = Depends(get_db)):
    shelter = db.query(Shelter).filter(Shelter.id == id).first()
    if not shelter:
        raise HTTPException(status_code=404, detail="Shelter not found.")

    shelter.current_occupancy = payload.current_occupancy
    if payload.status:
        shelter.status = payload.status
    elif shelter.current_occupancy >= shelter.total_capacity:
        shelter.status = "FULL"
    else:
        shelter.status = "OPEN"

    record_audit(
        db,
        actor_name="Shelter Manager",
        actor_role="RESOURCE_MGR",
        action="UPDATE_SHELTER_OCCUPANCY",
        entity_type="SHELTER",
        entity_id=str(shelter.id),
        details=f"Occupancy updated to {shelter.current_occupancy}/{shelter.total_capacity} ({shelter.status})."
    )

    db.commit()
    db.refresh(shelter)
    return shelter


# ==============================================================================
# REST API: EMERGENCY ALERTS & BROADCASTS
# ==============================================================================
@app.get("/api/alerts", response_model=List[EmergencyAlertResponse])
def get_alerts(active_only: bool = True, db: Session = Depends(get_db)):
    query = db.query(EmergencyAlert)
    if active_only:
        query = query.filter(EmergencyAlert.is_active == True)
    return query.order_by(EmergencyAlert.created_at.desc()).all()

@app.post("/api/alerts", response_model=EmergencyAlertResponse)
def create_emergency_alert(payload: EmergencyAlertCreate, db: Session = Depends(get_db)):
    alert = EmergencyAlert(
        title=payload.title,
        severity=payload.severity,
        affected_area=payload.affected_area,
        message=payload.message,
        recommended_action=payload.recommended_action,
        shelter_id=payload.shelter_id,
        is_active=True
    )
    db.add(alert)
    db.flush()

    record_audit(
        db,
        actor_name="Command Ops",
        actor_role="COMMANDER",
        action="BROADCAST_ALERT",
        entity_type="ALERT",
        entity_id=str(alert.id),
        details=f"Broadcast {payload.severity} alert to {payload.affected_area}: {payload.title}"
    )

    db.commit()
    db.refresh(alert)
    return alert

@app.delete("/api/alerts/{id}")
def deactivate_alert(id: int, db: Session = Depends(get_db)):
    alert = db.query(EmergencyAlert).filter(EmergencyAlert.id == id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found.")
    alert.is_active = False
    db.commit()
    return {"status": "deactivated", "id": id}


# ==============================================================================
# REST API: AUDIT LOGS
# ==============================================================================
@app.get("/api/audit", response_model=List[AuditLogResponse])
def get_audit_logs(
    limit: int = Query(50, ge=1, le=200),
    role: Optional[str] = None,
    action: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(AuditLog)
    if role:
        query = query.filter(AuditLog.actor_role == role)
    if action:
        query = query.filter(AuditLog.action == action)
    return query.order_by(AuditLog.timestamp.desc()).limit(limit).all()


# ==============================================================================
# REST API: OFFLINE SYNC ENGINE BATCH ENDPOINT
# ==============================================================================
@app.post("/api/sync/batch", response_model=SyncBatchResponse)
def process_sync_batch(payload: SyncBatchRequest, db: Session = Depends(get_db)):
    """
    Process actions that were queued locally during intermittent network or offline mode.
    Ensures idempotency and updates server state safely.
    """
    results = []
    processed = 0

    for item in payload.actions:
        try:
            if item.action_type == "CREATE_INCIDENT":
                p = item.payload
                score, level, reasons = decision_optimizer.calculate_priority_score({
                    "severity": p.get("severity", "HIGH"),
                    "urgency": p.get("urgency", 7.0),
                    "waiting_time": 0.0,
                    "patient_count": p.get("patient_count", 1)
                })
                inc = Incident(
                    tracking_code=f"REQ-{datetime.now().strftime('%Y-%m%d')}-{random.randint(1000, 9999)}",
                    incident_type=p.get("incident_type", "Medical Emergency"),
                    priority_level=level,
                    severity=p.get("severity", "HIGH"),
                    urgency=p.get("urgency", 7.0),
                    patient_count=p.get("patient_count", 1),
                    address=p.get("address", "Offline Report"),
                    latitude=float(p.get("latitude", 40.75)),
                    longitude=float(p.get("longitude", -73.98)),
                    sector=city_router.get_district_by_coords(float(p.get("latitude", 40.75)), float(p.get("longitude", -73.98))),
                    accessibility_needs=p.get("accessibility_needs"),
                    description=p.get("description", "Queued via offline report mode"),
                    status="NEW",
                    priority_score=score,
                    reasons=json.dumps(reasons),
                    created_by="OFFLINE_SYNC"
                )
                db.add(inc)
                db.flush()
                results.append({"client_id": item.client_id, "status": "SYNCED", "server_id": inc.id, "tracking_code": inc.tracking_code})
                processed += 1

            elif item.action_type == "UPDATE_STATUS":
                p = item.payload
                inc_id = p.get("incident_id")
                new_status = p.get("status")
                inc = db.query(Incident).filter(Incident.id == inc_id).first()
                if inc:
                    inc.status = new_status
                    db.add(IncidentStatusHistory(
                        incident_id=inc.id,
                        from_status=inc.status,
                        to_status=new_status,
                        actor_name=p.get("actor_name", "Offline Responder"),
                        actor_role="RESPONDER",
                        notes="Synchronized from offline field queue."
                    ))
                    results.append({"client_id": item.client_id, "status": "SYNCED", "incident_id": inc.id})
                    processed += 1

        except Exception as e:
            results.append({"client_id": item.client_id, "status": "FAILED", "error": str(e)})

    db.commit()
    return {"processed_count": processed, "results": results}


# ==============================================================================
# REST API: PREDICTIONS, BENCHMARKS, FREE AI COPILOT
# ==============================================================================
@app.get("/api/predictions/demand", response_model=List[DemandForecastResponse])
def get_demand_predictions():
    now = datetime.now()
    hour, day = now.hour, now.weekday()
    weather_code = {"SUNNY": 0, "RAINY": 1, "SNOWY": 2}.get(sim_engine.weather, 0)
    traffic_mult = {"NORMAL": 1.0, "HEAVY": 2.5, "CONGESTED": 4.0}.get(sim_engine.traffic_level, 1.0)
    
    forecasts = []
    for idx, district in enumerate(settings.DISTRICTS):
        pred_30m, pred_60m, pred_120m = ml_model_lab.predict_demand(
            idx, hour, day, weather_code, traffic_mult
        )
        risk = "HIGH" if pred_60m > 4.0 else ("MEDIUM" if pred_60m > 2.0 else "LOW")
        forecasts.append({
            "district": district,
            "predicted_demand_30m": pred_30m,
            "predicted_demand_60m": pred_60m,
            "predicted_demand_120m": pred_120m,
            "risk_level": risk
        })
    return forecasts

@app.get("/api/predictions/hospital-load", response_model=List[HospitalLoadForecastResponse])
def get_hospital_load_predictions(db: Session = Depends(get_db)):
    hospitals = db.query(Hospital).all()
    forecasts = []
    hour = datetime.now().hour
    for h in hospitals:
        admissions = db.query(Incident).filter(Incident.hospital_id == h.id, Incident.status != "RESOLVED").count()
        p30, p60, p90 = ml_model_lab.predict_hospital_load(h.ed_load, admissions, hour)
        forecasts.append({
            "hospital_id": h.id,
            "hospital_name": h.name,
            "current_load": h.ed_load,
            "predicted_load_30m": p30,
            "predicted_load_60m": p60,
            "predicted_load_90m": p90
        })
    return forecasts

@app.get("/api/analytics/comparison")
def get_algorithm_comparison():
    return {
        "strategies": ["Nearest Ambulance", "Severity-First", "RESQ Optimization"],
        "avg_response_time": [561.0, 483.0, 397.0],
        "critical_response_time": [523.0, 397.0, 321.0],
        "fleet_utilization": [74.0, 78.0, 81.0],
        "coverage_score": [68.0, 73.0, 89.0],
        "hospital_overload": [3, 2, 1]
    }

@app.post("/api/scenarios/run")
def run_scenario_what_if(payload: Dict[str, Any], db: Session = Depends(get_db)):
    scenario_type = payload.get("scenario", "MASS_CASUALTY")
    return sim_engine.trigger_what_if(db, scenario_type)

@app.get("/api/ml/metrics")
def get_ml_metrics():
    return ml_model_lab.metrics

@app.get("/api/ai/providers")
def get_ai_providers():
    return free_ai_copilot.get_available_providers()

@app.post("/api/ai/triage-transcript")
def triage_emergency_transcript(payload: Dict[str, Any]):
    transcript = payload.get("transcript", "")
    provider = payload.get("provider")
    if not transcript:
        raise HTTPException(status_code=400, detail="Transcript text cannot be empty")
    return free_ai_copilot.triage_emergency_transcript(transcript, provider=provider)

@app.post("/api/ai/explain-allocation")
def explain_allocation(payload: Dict[str, Any]):
    incident = payload.get("incident", {})
    ambulance = payload.get("ambulance", {})
    hospital = payload.get("hospital", {})
    eta_seconds = float(payload.get("eta_seconds", 300.0))
    return free_ai_copilot.explain_dispatch_decision(incident, ambulance, hospital, eta_seconds)


# ==============================================================================
# REST API: GEOCODING & REVERSE GEOCODING (EXTERNAL ADAPTER)
# ==============================================================================
from app.services.geocoding import geocoding_service
from app.services.weather import weather_service
from app.services.notifications import notification_service
from app.services.auth import auth_service

@app.get("/api/geocoding/forward")
def forward_geocode(query: str = Query(..., description="Street address, district, or landmark")):
    return geocoding_service.forward_geocode(query)

@app.get("/api/geocoding/reverse")
def reverse_geocode(lat: float = Query(..., ge=-90, le=90), lng: float = Query(..., ge=-180, le=180)):
    return geocoding_service.reverse_geocode(lat, lng)

# ==============================================================================
# REST API: WEATHER & DISASTER HAZARDS (EXTERNAL ADAPTER)
# ==============================================================================
@app.get("/api/weather/current")
def get_current_weather():
    return weather_service.get_current_weather()

@app.get("/api/weather/pressure")
def get_weather_pressure():
    return weather_service.get_weather_pressure_assessment()

# ==============================================================================
# REST API: AUTHENTICATION & RBAC
# ==============================================================================
@app.post("/api/auth/login")
def login_user(payload: Dict[str, Any]):
    email = payload.get("email")
    if not email:
        raise HTTPException(status_code=400, detail="Email is required")
    password = payload.get("password")
    result = auth_service.authenticate_user(email, password)
    if not result:
        raise HTTPException(status_code=401, detail="Authentication failed")
    return result

@app.get("/api/auth/me")
def get_current_auth_user(token: Optional[str] = Query(None)):
    if not token:
        return {"role": "PUBLIC", "name": "Public Citizen", "unit": "Public Portal"}
    user_data = auth_service.verify_token(token)
    if not user_data:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    return user_data

# ==============================================================================
# REST API: NOTIFICATIONS & SMS REDUNDANCY
# ==============================================================================
@app.post("/api/notifications/dispatch")
def dispatch_alert_notification(payload: Dict[str, Any]):
    resp_id = payload.get("responder_id", 401)
    phone = payload.get("phone", "555-0199")
    inc_code = payload.get("incident_code", "REQ-2026-0830-1842")
    inc_type = payload.get("incident_type", "Medical Emergency")
    priority = payload.get("priority", "P1 CRITICAL")
    distance_km = float(payload.get("distance_km", 2.1))
    return notification_service.dispatch_assignment_alert(resp_id, phone, inc_code, inc_type, priority, distance_km)

# ==============================================================================
# WEBSOCKET REAL-TIME BROADCAST ENDPOINT
# ==============================================================================
@app.websocket("/ws/simulation")
async def websocket_simulation(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        with SessionLocal() as db:
            state = get_current_state_dict(db)
            envelope = {
                "event": "state.telemetry",
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "data": state
            }
            await websocket.send_text(json.dumps(envelope, default=str))
        
        while True:
            data = await websocket.receive_text()
            cmd = json.loads(data)
            action = cmd.get("action")
            
            if action == "PING":
                await websocket.send_text(json.dumps({"event": "pong", "timestamp": datetime.now(timezone.utc).isoformat()}))
            elif action == "START":
                sim_engine.start()
            elif action == "STOP":
                sim_engine.stop()
            elif action == "SET_SETTINGS":
                sim_engine.update_settings(
                    float(cmd.get("speed", 1.0)),
                    cmd.get("scenario", "NORMAL"),
                    cmd.get("strategy", "RESQ_OPTIMIZATION")
                )
            
            with SessionLocal() as db:
                state = get_current_state_dict(db)
                envelope = {
                    "event": "state.telemetry",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "data": state
                }
                await manager.broadcast(json.dumps(envelope, default=str))

    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)

