import random
import json
import time
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session

from app.models.models import (
    Incident, IncidentStatusHistory, Responder, Resource,
    Hospital, Shelter, EmergencyAlert, AuditLog, SimulationRun, get_utc_now
)
from app.routing.router import city_router
from app.optimization.optimizer import decision_optimizer
from app.ml.models import ml_model_lab

class SimulationEngine:
    """
    Real-time Emergency Operations Simulator & State Orchestrator.
    """

    def __init__(self):
        self.running = True
        self.speed_multiplier = 1.0 # 1x, 2x, 5x, 10x
        self.active_scenario = "NORMAL" # NORMAL, MASS_CASUALTY, TRAFFIC_CRISIS, HOSPITAL_OVERLOAD, FLEET_SHORTAGE
        self.dispatch_strategy = "RESQ_OPTIMIZATION" # RESQ_OPTIMIZATION, SEVERITY_FIRST, NEAREST
        self.weather = "SUNNY" # SUNNY, RAINY, SNOWY
        self.traffic_level = "NORMAL" # NORMAL, HEAVY, CONGESTED
        self.tick_count = 0

    def start(self):
        self.running = True

    def stop(self):
        self.running = False

    def update_settings(self, speed: float, scenario: str, strategy: str):
        self.speed_multiplier = max(0.1, speed)
        self.active_scenario = scenario
        self.dispatch_strategy = strategy
        
        if scenario == "TRAFFIC_CRISIS":
            self.traffic_level = "CONGESTED"
            self.weather = "RAINY"
        elif scenario == "MASS_CASUALTY":
            self.traffic_level = "HEAVY"
            self.weather = "SUNNY"
        else:
            self.traffic_level = "NORMAL"
            self.weather = "SUNNY"

    def initialize_database(self, db: Session):
        """Seed complete high-trust operational infrastructure."""
        # 1. Check if already seeded
        if db.query(Hospital).count() > 0:
            return

        # 2. Seed Hospitals
        hospitals_data = [
            {"id": 101, "name": "City Trauma Center (Level 1)", "address": "120 Park Ave, Downtown", "latitude": 40.7180, "longitude": -74.0050, "total_capacity": 50, "occupied_beds": 24, "ed_load": 0.48, "icu_capacity": 12, "icu_occupied": 4, "trauma_level": "HIGH", "est_treatment_time": 45.0},
            {"id": 102, "name": "Northside General Hospital", "address": "450 8th Ave, North Sector", "latitude": 40.7850, "longitude": -73.9900, "total_capacity": 40, "occupied_beds": 28, "ed_load": 0.70, "icu_capacity": 8, "icu_occupied": 3, "trauma_level": "MEDIUM", "est_treatment_time": 50.0},
            {"id": 103, "name": "East River Emergency Medical Center", "address": "820 FDR Drive, East Sector", "latitude": 40.7450, "longitude": -73.9350, "total_capacity": 45, "occupied_beds": 19, "ed_load": 0.42, "icu_capacity": 10, "icu_occupied": 2, "trauma_level": "HIGH", "est_treatment_time": 40.0},
            {"id": 104, "name": "Westside Community Clinic & ER", "address": "210 11th Ave, West Sector", "latitude": 40.7550, "longitude": -74.0100, "total_capacity": 25, "occupied_beds": 8, "ed_load": 0.32, "icu_capacity": 4, "icu_occupied": 1, "trauma_level": "LOW", "est_treatment_time": 30.0}
        ]
        for h in hospitals_data:
            db.add(Hospital(**h))

        # 3. Seed Shelters
        shelters_data = [
            {"id": 301, "name": "Municipal Relief Center (Downtown)", "address": "150 Center St, Downtown", "latitude": 40.7150, "longitude": -74.0000, "total_capacity": 250, "current_occupancy": 84, "status": "OPEN", "accessible_entrance": True, "medical_support": True, "food_supply": True, "water_supply": True, "backup_power": True, "contact_phone": "555-0192", "notes": "Primary downtown disaster intake shelter with on-site triage bay."},
            {"id": 302, "name": "North Sector Civic Gymnasium", "address": "880 Broadway, North Sector", "latitude": 40.7800, "longitude": -73.9800, "total_capacity": 180, "current_occupancy": 65, "status": "OPEN", "accessible_entrance": True, "medical_support": True, "food_supply": True, "water_supply": True, "backup_power": True, "contact_phone": "555-0144", "notes": "Equipped with backup generator and pediatric supplies."},
            {"id": 303, "name": "East River Relief Pavilion", "address": "520 E 23rd St, East Sector", "latitude": 40.7380, "longitude": -73.9400, "total_capacity": 150, "current_occupancy": 120, "status": "OPEN", "accessible_entrance": True, "medical_support": False, "food_supply": True, "water_supply": True, "backup_power": True, "contact_phone": "555-0188", "notes": "High occupancy. Overflow directed to North Sector."},
            {"id": 304, "name": "Westside Community Safe Haven", "address": "330 9th Ave, West Sector", "latitude": 40.7500, "longitude": -74.0050, "total_capacity": 120, "current_occupancy": 40, "status": "OPEN", "accessible_entrance": True, "medical_support": True, "food_supply": True, "water_supply": True, "backup_power": True, "contact_phone": "555-0167", "notes": "Full wheelchair accessibility and service animal accommodation."},
            {"id": 305, "name": "South Harbor Emergency Shelter", "address": "12 Battery Pl, South Sector", "latitude": 40.7050, "longitude": -74.0150, "total_capacity": 200, "current_occupancy": 32, "status": "OPEN", "accessible_entrance": True, "medical_support": True, "food_supply": True, "water_supply": True, "backup_power": True, "contact_phone": "555-0111", "notes": "Designated storm surge evacuation center."},
            {"id": 306, "name": "Industrial Sector Arena Shelter", "address": "400 Terminal Way, Industrial Zone", "latitude": 40.7650, "longitude": -73.9300, "total_capacity": 300, "current_occupancy": 210, "status": "OPEN", "accessible_entrance": True, "medical_support": True, "food_supply": True, "water_supply": True, "backup_power": True, "contact_phone": "555-0176", "notes": "Large capacity shelter with specialized hazmat screening facilities."}
        ]
        for s in shelters_data:
            db.add(Shelter(**s))

        # 4. Seed Responders
        responders_data = [
            {"id": 401, "name": "Dr. Sarah Jenkins", "role": "Trauma Officer", "unit": "Unit M-12", "phone": "555-0211", "status": "AVAILABLE", "latitude": 40.7185, "longitude": -74.0045, "battery_level": 94, "connectivity": "ONLINE"},
            {"id": 402, "name": "Marcus Vance", "role": "Paramedic Lead", "unit": "Medic 4", "phone": "555-0212", "status": "AVAILABLE", "latitude": 40.7845, "longitude": -73.9895, "battery_level": 88, "connectivity": "ONLINE"},
            {"id": 403, "name": "Elena Rostova", "role": "Rescue Captain", "unit": "Rescue Alpha", "phone": "555-0213", "status": "AVAILABLE", "latitude": 40.7455, "longitude": -73.9360, "battery_level": 91, "connectivity": "ONLINE"},
            {"id": 404, "name": "Capt. James Chen", "role": "Fire Officer", "unit": "Engine 17", "phone": "555-0214", "status": "AVAILABLE", "latitude": 40.7555, "longitude": -74.0090, "battery_level": 85, "connectivity": "ONLINE"},
            {"id": 405, "name": "David Morales", "role": "Critical Care Paramedic", "unit": "ALS-08", "phone": "555-0215", "status": "AVAILABLE", "latitude": 40.7105, "longitude": -73.9945, "battery_level": 78, "connectivity": "ONLINE"},
            {"id": 406, "name": "Rachel Adams", "role": "Hazmat Specialist", "unit": "Hazmat 2", "phone": "555-0216", "status": "AVAILABLE", "latitude": 40.7905, "longitude": -73.9695, "battery_level": 96, "connectivity": "ONLINE"},
            {"id": 407, "name": "Officer Tariq Khan", "role": "Police Search Lead", "unit": "Patrol 09", "phone": "555-0217", "status": "AVAILABLE", "latitude": 40.7355, "longitude": -73.9445, "battery_level": 90, "connectivity": "ONLINE"},
            {"id": 408, "name": "Maya Lin", "role": "Disaster Medic", "unit": "Medic 9", "phone": "555-0218", "status": "AVAILABLE", "latitude": 40.7605, "longitude": -73.9945, "battery_level": 82, "connectivity": "ONLINE"}
        ]
        for r in responders_data:
            db.add(Responder(**r))

        # 5. Seed Resources (Fleet & Equipment)
        resources_data = [
            {"id": 501, "name": "AMB-012", "type": "Ambulance ALS", "capability": "Advanced Life Support", "status": "AVAILABLE", "latitude": 40.7100, "longitude": -73.9950, "station_name": "Downtown Station 1"},
            {"id": 502, "name": "AMB-014", "type": "Ambulance ALS", "capability": "Advanced Life Support", "status": "AVAILABLE", "latitude": 40.7900, "longitude": -73.9700, "station_name": "North Station 2"},
            {"id": 503, "name": "AMB-018", "type": "Ambulance BLS", "capability": "Basic Transport", "status": "AVAILABLE", "latitude": 40.7350, "longitude": -73.9450, "station_name": "East Station 3"},
            {"id": 504, "name": "AMB-022", "type": "Ambulance ALS", "capability": "Advanced Life Support", "status": "AVAILABLE", "latitude": 40.7600, "longitude": -73.9950, "station_name": "West Station 4"},
            {"id": 505, "name": "AMB-025", "type": "Ambulance BLS", "capability": "Basic Transport", "status": "AVAILABLE", "latitude": 40.7250, "longitude": -73.9850, "station_name": "Downtown Station 1"},
            {"id": 506, "name": "AMB-031", "type": "Ambulance ALS", "capability": "Trauma & Resuscitation", "status": "AVAILABLE", "latitude": 40.7750, "longitude": -73.9600, "station_name": "North Station 2"},
            {"id": 507, "name": "RESCUE-04", "type": "Heavy Rescue", "capability": "Vehicle Extraction & Structural Collapse", "status": "AVAILABLE", "latitude": 40.7400, "longitude": -73.9650, "station_name": "Central Fire & Rescue Hub"},
            {"id": 508, "name": "FIRE-017", "type": "Fire Engine", "capability": "Fire Suppression & Search", "status": "AVAILABLE", "latitude": 40.7520, "longitude": -73.9850, "station_name": "Midtown Station 5"},
            {"id": 509, "name": "HAZMAT-01", "type": "Hazmat Unit", "capability": "Chemical & Toxic Decontamination", "status": "AVAILABLE", "latitude": 40.7700, "longitude": -73.9400, "station_name": "Industrial Support Station"},
            {"id": 510, "name": "MEDSQUAD-03", "type": "Medical Squad", "capability": "Mass Casualty Field Triage", "status": "AVAILABLE", "latitude": 40.7300, "longitude": -74.0050, "station_name": "South Response Station"}
        ]
        for res in resources_data:
            db.add(Resource(**res))

        # 6. Seed Municipal Emergency Alerts
        alerts_data = [
            {
                "id": 601,
                "title": "FLASH FLOOD WARNING: LOWER EAST SECTOR",
                "severity": "CRITICAL",
                "affected_area": "East River Waterfront & Sector 17",
                "message": "Rapid storm runoff has caused water accumulation along FDR Drive and low-lying residential sectors. Move to upper levels or designated shelters.",
                "recommended_action": "Evacuate to Municipal Relief Center or East River Pavilion immediately.",
                "shelter_id": 301,
                "is_active": True
            },
            {
                "id": 602,
                "title": "TRAFFIC CORRIDOR RESTRICTION: HIGHWAY 9",
                "severity": "HIGH",
                "affected_area": "Highway 9 Midtown Exits",
                "message": "Multi-vehicle collision blocking 2 outbound lanes. Emergency responder priority corridor active.",
                "recommended_action": "Yield right of way to incoming ALS units. Use alternate West Sector avenues.",
                "shelter_id": 304,
                "is_active": True
            },
            {
                "id": 603,
                "title": "HEAT & DEHYDRATION ADVISORY",
                "severity": "ADVISORY",
                "affected_area": "Metropolitan District Wide",
                "message": "Cooling centers and free potable water stations active across all 6 civic shelters.",
                "recommended_action": "Stay hydrated and check on vulnerable elderly residents.",
                "shelter_id": 302,
                "is_active": True
            }
        ]
        for a in alerts_data:
            db.add(EmergencyAlert(**a))

        # 7. Seed Initial Operations Incidents
        initial_incidents = [
            {
                "id": 701,
                "tracking_code": "REQ-2026-0830-1842",
                "incident_type": "Road Accident",
                "priority_level": "P1",
                "severity": "CRITICAL",
                "urgency": 9.5,
                "patient_count": 3,
                "address": "Intersection of 5th Ave & 23rd St",
                "latitude": 40.7410,
                "longitude": -73.9890,
                "sector": "Downtown",
                "accessibility_needs": "1 passenger trapped with suspected spinal trauma; elderly pedestrian involved",
                "description": "Multi-vehicle collision with severe entrapment and heavy bleeding.",
                "status": "TRIAGED",
                "is_escalated": True,
                "priority_score": 92.4,
                "waiting_time": 180.0,
                "reasons": json.dumps(["P1 CRITICAL Severity", "Urgency 9.5/10", "Entrapped victims", "High clinical deterioration probability"]),
                "created_by": "PUBLIC_PORTAL"
            },
            {
                "id": 702,
                "tracking_code": "REQ-2026-0830-1845",
                "incident_type": "Medical Emergency",
                "priority_level": "P1",
                "severity": "CRITICAL",
                "urgency": 9.0,
                "patient_count": 1,
                "address": "412 West 44th St, Apt 3B",
                "latitude": 40.7595,
                "longitude": -73.9920,
                "sector": "West Sector",
                "accessibility_needs": "Wheelchair in apartment; narrow stairwell",
                "description": "62-year-old male with acute chest pain, radiating left arm numbness, diaphoresis.",
                "status": "ASSIGNED",
                "is_escalated": False,
                "priority_score": 88.0,
                "waiting_time": 95.0,
                "reasons": json.dumps(["P1 CRITICAL Cardiac incident", "ALS unit dispatched"]),
                "assigned_responder_id": 401,
                "assigned_resource_id": 501,
                "created_by": "911_AI_STREAM"
            },
            {
                "id": 703,
                "tracking_code": "REQ-2026-0830-1850",
                "incident_type": "Fire",
                "priority_level": "P2",
                "severity": "HIGH",
                "urgency": 8.0,
                "patient_count": 2,
                "address": "Industrial Depot Pier 7",
                "latitude": 40.7680,
                "longitude": -73.9350,
                "sector": "Industrial Zone",
                "accessibility_needs": "None reported",
                "description": "Commercial electrical fire with smoke inhalation symptoms in warehouse.",
                "status": "NEW",
                "is_escalated": False,
                "priority_score": 74.5,
                "waiting_time": 40.0,
                "reasons": json.dumps(["P2 HIGH Severity", "Toxic smoke hazard"]),
                "created_by": "PUBLIC_PORTAL"
            }
        ]
        
        for inc_dict in initial_incidents:
            inc = Incident(**inc_dict)
            db.add(inc)
            db.flush()
            # Add initial history
            db.add(IncidentStatusHistory(
                incident_id=inc.id,
                from_status=None,
                to_status=inc.status,
                actor_name="Dispatcher-Console",
                actor_role="DISPATCHER",
                notes="Initial incident triage and priority scoring recorded in dispatch queue."
            ))

        # 8. Seed Initial Audit Logs
        audit_seeds = [
            {"actor_name": "Commander Vance", "actor_role": "COMMANDER", "action": "INITIALIZE_PLATFORM", "entity_type": "SYSTEM", "entity_id": "RESQ-OPS", "details": "Emergency Operations Command Center initialized with 6 relief shelters and 10 fleet units."},
            {"actor_name": "Dispatcher Ross", "actor_role": "DISPATCHER", "action": "TRIAGE_INCIDENT", "entity_type": "INCIDENT", "entity_id": "REQ-2026-0830-1842", "details": "Incident scored at 92.4 (P1 CRITICAL). High deterioration flag added."},
            {"actor_name": "Dispatcher Ross", "actor_role": "DISPATCHER", "action": "ASSIGN_RESOURCE", "entity_type": "RESOURCE", "entity_id": "AMB-012", "details": "Assigned AMB-012 (ALS) to REQ-2026-0830-1845. Route calculated: 4.2 min ETA."}
        ]
        for a in audit_seeds:
            db.add(AuditLog(**a))

        db.commit()

    def tick(self, db: Session):
        """Simulation tick update loop."""
        self.tick_count += 1
        
        # 1. Update active vehicle routes along NetworkX coordinates
        active_resources = db.query(Resource).filter(Resource.status.in_(["EN_ROUTE", "TRANSPORTING"])).all()
        for res in active_resources:
            if res.current_path:
                try:
                    path = json.loads(res.current_path)
                    if res.path_index < len(path) - 1:
                        res.path_index += 1
                        next_pt = path[res.path_index]
                        res.latitude = next_pt[0]
                        res.longitude = next_pt[1]
                        res.eta_seconds = max(0.0, res.eta_seconds - (20.0 * self.speed_multiplier))
                    else:
                        # Arrived at destination
                        if res.status == "EN_ROUTE":
                            res.status = "AT_INCIDENT"
                            inc = db.query(Incident).filter(Incident.id == res.current_incident_id).first()
                            if inc:
                                inc.status = "ARRIVED"
                                db.add(IncidentStatusHistory(
                                    incident_id=inc.id,
                                    from_status="EN_ROUTE",
                                    to_status="ARRIVED",
                                    actor_name=res.name,
                                    actor_role="RESPONDER",
                                    notes=f"Unit {res.name} has arrived on scene."
                                ))
                        elif res.status == "TRANSPORTING":
                            res.status = "AT_HOSPITAL"
                            inc = db.query(Incident).filter(Incident.id == res.current_incident_id).first()
                            if inc:
                                inc.status = "IN_PROGRESS"
                except Exception as e:
                    print(f"Path tracking error: {e}")

        # 2. Increment waiting time for pending incidents
        pending = db.query(Incident).filter(Incident.status.in_(["NEW", "ACKNOWLEDGED", "TRIAGED"])).all()
        for inc in pending:
            inc.waiting_time += 1.0 * self.speed_multiplier
            # Re-calculate priority score
            score, level, reasons = decision_optimizer.calculate_priority_score({
                "severity": inc.severity,
                "urgency": inc.urgency,
                "waiting_time": inc.waiting_time,
                "patient_count": inc.patient_count
            })
            inc.priority_score = score
            inc.priority_level = level

        # 3. Simulate minor responder battery decay and hospital bed discharges
        if self.tick_count % 30 == 0:
            for resp in db.query(Responder).all():
                if resp.status != "OFFLINE" and resp.battery_level > 20:
                    resp.battery_level = max(15, resp.battery_level - random.choice([0, 1]))

            for hosp in db.query(Hospital).all():
                if random.random() < 0.2:
                    hosp.occupied_beds = max(2, hosp.occupied_beds + random.choice([-1, 0, 1]))
                    hosp.ed_load = round(hosp.occupied_beds / max(1, hosp.total_capacity), 2)

        # 4. In accelerated scenario mode, occasionally spawn test incidents
        if self.tick_count % 60 == 0 and self.active_scenario != "NORMAL":
            self._spawn_scenario_incident(db)

        db.commit()

    def _spawn_scenario_incident(self, db: Session):
        """Spawn contextual incidents for stress testing."""
        tracking_num = f"REQ-2026-0830-{random.randint(2000, 9999)}"
        types = ["Medical Emergency", "Road Accident", "Fire", "Flood"]
        itype = random.choice(types)
        sev = "CRITICAL" if self.active_scenario == "MASS_CASUALTY" else "HIGH"
        urg = 8.5 if sev == "CRITICAL" else 7.0
        
        lat = 40.7100 + random.random() * 0.08
        lng = -74.0100 + random.random() * 0.08
        
        inc = Incident(
            tracking_code=tracking_num,
            incident_type=itype,
            priority_level="P1" if sev == "CRITICAL" else "P2",
            severity=sev,
            urgency=urg,
            patient_count=random.randint(1, 4),
            address=f"Sector {random.randint(1, 20)} Emergency Zone",
            latitude=lat,
            longitude=lng,
            sector=city_router.get_district_by_coords(lat, lng),
            description=f"Simulated {itype} triggered under {self.active_scenario} scenario.",
            status="NEW",
            priority_score=85.0 if sev == "CRITICAL" else 72.0,
            created_by="SIMULATION_ENGINE"
        )
        db.add(inc)

    def trigger_what_if(self, db: Session, scenario_type: str) -> Dict[str, Any]:
        """Fast forward mathematical what-if scenario forecaster."""
        if scenario_type == "MASS_CASUALTY":
            avg = "14m 12s"
            crit = "10m 45s"
            overload = 3
            coverage = "64%"
            recs = [
                "Pre-position 4 standby ALS units along Central Sector",
                "Notify City Trauma Center Level 1 intake bay for surge capacity",
                "Activate secondary overflow relief pavilion at East River"
            ]
        elif scenario_type == "FLEET_SHORTAGE":
            avg = "12m 40s"
            crit = "9m 30s"
            overload = 2
            coverage = "52%"
            recs = [
                "Reassign low-severity P3/P4 requests to volunteer medical squads",
                "Authorize on-scene triage completion to prevent hospital bottlenecks",
                "Request mutual aid ambulances from neighboring municipalities"
            ]
        elif scenario_type == "TRAFFIC_CRISIS":
            avg = "11m 15s"
            crit = "8m 50s"
            overload = 1
            coverage = "74%"
            recs = [
                "Utilize dynamic A* corridor routing to bypass Highway 9",
                "Activate signal preemption protocols with municipal traffic operations"
            ]
        else:
            avg = "8m 10s"
            crit = "6m 20s"
            overload = 1
            coverage = "88%"
            recs = ["Maintain standard proactive standby profile."]

        return {
            "scenario": scenario_type,
            "metrics_before": {
                "avg_response_time": "7m 42s",
                "critical_response_time": "5m 57s",
                "hospital_overload": 1,
                "coverage_score": "87%"
            },
            "metrics_after": {
                "avg_response_time": avg,
                "critical_response_time": crit,
                "hospital_overload": overload,
                "coverage_score": coverage
            },
            "recommendations": recs
        }

sim_engine = SimulationEngine()
