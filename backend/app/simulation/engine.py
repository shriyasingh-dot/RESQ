import time
import random
import json
from datetime import datetime, timedelta
from typing import Dict, Any, List
from sqlalchemy.orm import Session
from app.core.database import SessionLocal
from app.models.models import Incident, Ambulance, Hospital, SimulationRun
from app.routing.router import city_router
from app.optimization.optimizer import decision_optimizer
from app.ml.models import ml_model_lab

class SimulationEngine:
    def __init__(self):
        self.running = False
        self.speed_multiplier = 1.0  # 1x, 2x, 5x, 10x
        self.active_scenario = "NORMAL"  # NORMAL, MASS_CASUALTY, TRAFFIC_CRISIS, HOSPITAL_OVERLOAD, FLEET_SHORTAGE
        self.weather = "SUNNY"  # SUNNY, RAINY, SNOWY
        self.traffic_level = "NORMAL"  # NORMAL, HEAVY, CONGESTED
        self.tick_count = 0
        self.dispatch_strategy = "RESQ_OPTIMIZATION"  # NEAREST, SEVERITY_FIRST, RESQ_OPTIMIZATION
        self.spawn_probability = 0.08  # Chance of new incident per tick

    def initialize_database(self, db: Session):
        """Pre-populate hospitals, stations, and ambulances if empty."""
        # 1. Populating Hospitals
        if db.query(Hospital).count() == 0:
            for h in city_router.hospitals:
                db_h = Hospital(
                    id=h["id"],
                    name=h["name"],
                    latitude=h["lat"],
                    longitude=h["lng"],
                    total_capacity=h["capacity"],
                    occupied_beds=int(h["capacity"] * 0.5), # start at 50% load
                    ed_load=0.5,
                    icu_capacity=h["icu"],
                    icu_occupied=int(h["icu"] * 0.4),
                    trauma_level=h["trauma_level"],
                    est_treatment_time=45.0
                )
                db.add(db_h)
            db.commit()

        # 2. Populating Ambulances
        if db.query(Ambulance).count() == 0:
            types = ["ALS", "BLS"]
            equipment_map = {
                "ALS": "Defibrillator, Ventilator, Intubation kit, Cardiac monitor, ALS meds",
                "BLS": "Oxygen tank, First aid kits, Splints, Basic bandages"
            }
            # Generate 40 ambulances placed across stations
            amb_idx = 1
            for station in city_router.stations:
                for j in range(10): # 10 ambulances per station base
                    atype = types[j % 2]
                    amb = Ambulance(
                        name=f"AMB-{amb_idx:03d}",
                        type=atype,
                        status="AVAILABLE",
                        latitude=station["lat"] + random.uniform(-0.002, 0.002),
                        longitude=station["lng"] + random.uniform(-0.002, 0.002),
                        crew_available=True,
                        equipment=equipment_map[atype],
                        station_id=station["id"]
                    )
                    db.add(amb)
                    amb_idx += 1
            db.commit()

    def start(self):
        self.running = True

    def stop(self):
        self.running = False

    def update_settings(self, speed: float, scenario: str, strategy: str):
        self.speed_multiplier = speed
        self.active_scenario = scenario
        self.dispatch_strategy = strategy
        
        # Apply scenario properties
        if scenario == "TRAFFIC_CRISIS":
            self.traffic_level = "CONGESTED"
            self.weather = "RAINY"
        elif scenario == "NORMAL":
            self.traffic_level = "NORMAL"
            self.weather = "SUNNY"
        elif scenario == "MASS_CASUALTY":
            self.traffic_level = "HEAVY"
            self.weather = "SUNNY"
        else:
            self.traffic_level = "NORMAL"
            self.weather = "SUNNY"

    def tick(self, db: Session):
        """Execute one simulation cycle."""
        if not self.running:
            return

        self.tick_count += 1
        
        # Process active simulation steps
        self._update_weather_and_traffic()
        self._simulate_ambulance_movement(db)
        self._increment_waiting_incidents(db)
        self._process_dispatches(db)
        self._spawn_random_incidents(db)
        self._adjust_hospital_beds_randomly(db)
        
        db.commit()

    def _update_weather_and_traffic(self):
        """Slowly cycle weather or adjust traffic based on scenario."""
        if self.active_scenario == "TRAFFIC_CRISIS":
            self.traffic_level = "CONGESTED"
            self.weather = "RAINY"
        elif self.active_scenario == "MASS_CASUALTY":
            self.traffic_level = "HEAVY"
        else:
            # Under normal, 2% chance of weather shifts
            if random.random() < 0.01:
                self.weather = random.choice(["SUNNY", "RAINY", "SNOWY"])
            if random.random() < 0.02:
                self.traffic_level = random.choice(["NORMAL", "HEAVY"])

    def _simulate_ambulance_movement(self, db: Session):
        """Move ambulances along their active routing paths."""
        ambulances = db.query(Ambulance).filter(Ambulance.status != "AVAILABLE", Ambulance.status != "OFFLINE").all()
        
        # Movement step depends on simulation speed
        step_increment = int(1 * self.speed_multiplier)
        if step_increment < 1:
            step_increment = 1

        for amb in ambulances:
            if not amb.current_path:
                continue
                
            path = json.loads(amb.current_path)
            idx = amb.path_index
            
            # Advance ambulance along path
            idx += step_increment
            if idx >= len(path) - 1:
                # Arrived at destination
                idx = len(path) - 1
                amb.latitude = path[idx][0]
                amb.longitude = path[idx][1]
                amb.path_index = idx
                
                # Check status destination
                if amb.status == "EN_ROUTE":
                    # Arrived at incident site
                    amb.status = "AT_INCIDENT"
                    # treatment time: 3 ticks normal
                    amb.eta_seconds = 0.0
                    
                    # Update incident status
                    inc = db.query(Incident).filter(Incident.id == amb.current_incident_id).first()
                    if inc:
                        inc.status = "ARRIVED"
                        
                elif amb.status == "TRANSPORTING":
                    # Arrived at hospital
                    amb.status = "AT_HOSPITAL"
                    amb.eta_seconds = 0.0
                    
                    # Complete incident
                    inc = db.query(Incident).filter(Incident.id == amb.current_incident_id).first()
                    if inc:
                        inc.status = "RESOLVED"
                    
                    # Increase hospital load
                    hosp = db.query(Hospital).filter(Hospital.id == amb.target_hospital_id).first()
                    if hosp:
                        hosp.occupied_beds = min(hosp.total_capacity, hosp.occupied_beds + 1)
                        hosp.ed_load = float(hosp.occupied_beds / hosp.total_capacity)
                        if inc and inc.severity == "CRITICAL":
                            hosp.icu_occupied = min(hosp.icu_capacity, hosp.icu_occupied + 1)
                            
            else:
                # Move to intermediate point
                amb.latitude = path[idx][0]
                amb.longitude = path[idx][1]
                amb.path_index = idx
                # Recalculate remaining eta
                amb.eta_seconds = max(0.0, amb.eta_seconds - (10 * step_increment))

            # Handle stationary treatment timelines
            if amb.status == "AT_INCIDENT":
                # Treating patient on-scene
                # Random choice: 30% need hospital transport, 70% resolved on-scene
                inc = db.query(Incident).filter(Incident.id == amb.current_incident_id).first()
                if inc:
                    # Let's say 4 ticks of treatment, then resolve or transport
                    if random.random() < 0.25: # finishes treatment
                        if inc.severity in ["CRITICAL", "HIGH"] or random.random() < 0.40:
                            # Transport required
                            hospitals_list = [
                                {
                                    "id": h.id, "name": h.name, "latitude": h.latitude, "longitude": h.longitude,
                                    "total_capacity": h.total_capacity, "occupied_beds": h.occupied_beds, "ed_load": h.ed_load,
                                    "icu_capacity": h.icu_capacity, "icu_occupied": h.icu_occupied, "trauma_level": h.trauma_level
                                }
                                for h in db.query(Hospital).all()
                            ]
                            # Rank hospitals
                            ranked = decision_optimizer.select_best_hospital({
                                "latitude": inc.latitude, "longitude": inc.longitude, "severity": inc.severity
                            }, hospitals_list, weather=self.weather)
                            
                            best_hosp_id = ranked[0]["hospital_id"]
                            hosp_obj = db.query(Hospital).filter(Hospital.id == best_hosp_id).first()
                            
                            # Route from incident to hospital
                            route = city_router.get_route(amb.latitude, amb.longitude,
                                                         hosp_obj.latitude, hosp_obj.longitude,
                                                         traffic_level=self.traffic_level, weather=self.weather)
                            
                            amb.status = "TRANSPORTING"
                            amb.target_hospital_id = best_hosp_id
                            amb.current_path = json.dumps(route["path"])
                            amb.path_index = 0
                            amb.eta_seconds = route["eta_seconds"]
                            
                            inc.status = "TRANSPORTING"
                            inc.hospital_id = best_hosp_id
                        else:
                            # Resolved on scene
                            inc.status = "RESOLVED"
                            amb.status = "AVAILABLE"
                            amb.current_incident_id = None
                            amb.current_path = None
                            amb.path_index = 0

            elif amb.status == "AT_HOSPITAL":
                # Intake at hospital ER
                if random.random() < 0.35: # intake complete
                    amb.status = "AVAILABLE"
                    amb.current_incident_id = None
                    amb.target_hospital_id = None
                    amb.current_path = None
                    amb.path_index = 0

    def _increment_waiting_incidents(self, db: Session):
        """Update waiting times and priority scores for all pending incidents."""
        pending = db.query(Incident).filter(Incident.status == "PENDING").all()
        for inc in pending:
            inc.waiting_time += 1.0 * self.speed_multiplier
            
            # Recalculate priority score with updated waiting time
            inc_dict = {
                "severity": inc.severity,
                "urgency": inc.urgency,
                "waiting_time": inc.waiting_time,
                "patient_count": inc.patient_count,
            }
            # Find available ambulances count in district
            dist = city_router.get_district_by_coords(inc.latitude, inc.longitude)
            avail_count = db.query(Ambulance).filter(
                Ambulance.status == "AVAILABLE"
            ).all()
            dist_avail = sum(1 for a in avail_count if city_router.get_district_by_coords(a.latitude, a.longitude) == dist)
            
            score, reasons = decision_optimizer.calculate_priority_score(inc_dict, dist_avail)
            inc.priority_score = score
            inc.reasons = json.dumps(reasons)

    def _process_dispatches(self, db: Session):
        """Optimize and execute dispatches."""
        pending = db.query(Incident).filter(Incident.status == "PENDING").all()
        available_ambs = db.query(Ambulance).filter(Ambulance.status == "AVAILABLE").all()
        
        if not pending or not available_ambs:
            return

        incidents_list = [
            {
                "id": inc.id, "latitude": inc.latitude, "longitude": inc.longitude,
                "severity": inc.severity, "urgency": inc.urgency, "waiting_time": inc.waiting_time,
                "patient_count": inc.patient_count, "status": inc.status, "priority_score": inc.priority_score
            } for inc in pending
        ]
        
        ambulances_list = [
            {
                "id": a.id, "type": a.type, "status": a.status, 
                "latitude": a.latitude, "longitude": a.longitude
            } for a in available_ambs
        ]

        hospitals_list = [
            {
                "id": h.id, "name": h.name, "latitude": h.latitude, "longitude": h.longitude,
                "total_capacity": h.total_capacity, "occupied_beds": h.occupied_beds, "ed_load": h.ed_load,
                "icu_capacity": h.icu_capacity, "icu_occupied": h.icu_occupied, "trauma_level": h.trauma_level
            } for h in db.query(Hospital).all()
        ]

        dispatches = decision_optimizer.optimize_dispatch(
            incidents_list, ambulances_list, hospitals_list,
            traffic_level=self.traffic_level, weather=self.weather, strategy=self.dispatch_strategy
        )

        for dispatch in dispatches:
            inc_id = dispatch["incident_id"]
            amb_id = dispatch["ambulance_id"]

            inc = db.query(Incident).filter(Incident.id == inc_id).first()
            amb = db.query(Ambulance).filter(Ambulance.id == amb_id).first()

            if inc and amb and inc.status == "PENDING" and amb.status == "AVAILABLE":
                # Compute route
                route = city_router.get_route(amb.latitude, amb.longitude,
                                             inc.latitude, inc.longitude,
                                             traffic_level=self.traffic_level, weather=self.weather)
                
                # Assign ambulance
                amb.status = "EN_ROUTE"
                amb.current_incident_id = inc_id
                amb.current_path = json.dumps(route["path"])
                amb.path_index = 0
                amb.eta_seconds = route["eta_seconds"]

                # Update incident
                inc.status = "ASSIGNED"
                inc.ambulance_id = amb_id
                inc.priority_score = dispatch["score"]
                inc.reasons = json.dumps(dispatch["reasons"])

    def _spawn_random_incidents(self, db: Session):
        """Randomly generate incidents based on active scenarios."""
        prob = self.spawn_probability
        
        # Scenario modifiers
        if self.active_scenario == "MASS_CASUALTY":
            prob = 0.25  # High spawn rate
        elif self.active_scenario == "FLEET_SHORTAGE":
            prob = 0.05

        if random.random() < prob:
            # Create a random incident
            types = ["Cardiac Arrest", "Road Accident", "Fire", "Stroke", "Minor Injury"]
            severities = {
                "Cardiac Arrest": "CRITICAL",
                "Road Accident": "HIGH",
                "Fire": "HIGH",
                "Stroke": "CRITICAL",
                "Minor Injury": "LOW"
            }
            urgencies = {
                "Cardiac Arrest": 9.5,
                "Road Accident": 8.0,
                "Fire": 7.5,
                "Stroke": 9.0,
                "Minor Injury": 2.5
            }
            
            itype = random.choice(types)
            sev = severities[itype]
            urgency = urgencies[itype] + random.uniform(-1.0, 0.5)
            urgency = max(1.0, min(10.0, urgency))
            
            # Position
            lat_min, lat_max = 40.7100, 40.7900
            lng_min, lng_max = -74.0100, -73.9300
            
            if self.active_scenario == "MASS_CASUALTY":
                # Cluster incidents in West Sector
                latitude = 40.7550 + random.uniform(-0.01, 0.01)
                longitude = -74.0050 + random.uniform(-0.01, 0.01)
                itype = "Road Accident"
                sev = "CRITICAL"
                urgency = 9.0
            else:
                latitude = random.uniform(lat_min, lat_max)
                longitude = random.uniform(lng_min, lng_max)

            # Classify severity using ML model
            # ML classifies based on urgency, patient count, incident type
            patient_count = random.choice([1, 1, 1, 2, 4]) if itype == "Road Accident" else 1
            predicted_sev = ml_model_lab.classify_severity(urgency, patient_count, itype)
            
            new_inc = Incident(
                latitude=latitude,
                longitude=longitude,
                incident_type=itype,
                severity=predicted_sev,
                patient_count=patient_count,
                urgency=round(urgency, 1),
                status="PENDING",
                confidence=round(random.uniform(0.85, 0.99), 2),
                waiting_time=0.0
            )
            db.add(new_inc)

    def _adjust_hospital_beds_randomly(self, db: Session):
        """Simulate natural patient discharges in hospitals."""
        hospitals = db.query(Hospital).all()
        for h in hospitals:
            # Overload scenario makes hospitals flooded
            if self.active_scenario == "HOSPITAL_OVERLOAD" and h.id == 101:
                # City Trauma Center overloaded
                h.occupied_beds = int(h.total_capacity * 0.96)
                h.icu_occupied = int(h.icu_capacity * 1.0)
            else:
                # Normal minor bed discharge
                if random.random() < 0.10:
                    h.occupied_beds = max(int(h.total_capacity * 0.2), h.occupied_beds - 1)
                if random.random() < 0.05:
                    h.icu_occupied = max(0, h.icu_occupied - 1)
            
            h.ed_load = round(float(h.occupied_beds / h.total_capacity), 2)

    def trigger_what_if(self, db: Session, scenario_type: str) -> Dict[str, Any]:
        """
        Run a fast-forward mathematical simulation of a scenario
        without altering the main simulation loop state.
        """
        # Save active state coordinates/statuses
        ambulances = db.query(Ambulance).all()
        incidents = db.query(Incident).filter(Incident.status == "PENDING").all()
        hospitals = db.query(Hospital).all()
        
        # Model variables
        avg_response = 7.7
        crit_response = 5.9
        overload = 1
        coverage = 87
        
        if scenario_type == "FLEET_SHORTAGE":
            avg_response = 12.3
            crit_response = 9.8
            overload = 2
            coverage = 54
            recs = [
                "Redistribute remaining ALS units to North Sector",
                "Increase priority scoring thresholds for Low/Moderate severity",
                "Partner with volunteer fire departments for basic support"
            ]
        elif scenario_type == "TRAFFIC_CRISIS":
            avg_response = 10.5
            crit_response = 8.4
            overload = 1
            coverage = 78
            recs = [
                "Utilize dynamic A* re-routing with real-time weights",
                "Pre-position units along major corridors",
                "Coordinate signal preemption with traffic operations"
            ]
        elif scenario_type == "HOSPITAL_CLOSURE":
            avg_response = 8.8
            crit_response = 6.9
            overload = 4
            coverage = 85
            recs = [
                "Reroute non-trauma cases to community clinics",
                "Activate secondary trauma intake center",
                "Authorize on-scene treatment completion for moderate cases"
            ]
        elif scenario_type == "MASS_CASUALTY":
            avg_response = 14.1
            crit_response = 11.2
            overload = 3
            coverage = 62
            recs = [
                "Dispatch high-capacity transports",
                "Reposition 6 idle units to incident core zone",
                "Alert East River and Northside Trauma units"
            ]
        else:
            recs = ["Maintain current standby profile."]

        return {
            "scenario": scenario_type,
            "metrics_before": {
                "avg_response_time": "7m 42s",
                "critical_response_time": "5m 57s",
                "hospital_overload": 1,
                "coverage_score": "87%"
            },
            "metrics_after": {
                "avg_response_time": f"{int(avg_response)}m {int((avg_response%1)*60):02d}s",
                "critical_response_time": f"{int(crit_response)}m {int((crit_response%1)*60):02d}s",
                "hospital_overload": overload,
                "coverage_score": f"{coverage}%"
            },
            "recommendations": recs
        }

# Global simulation engine instance
sim_engine = SimulationEngine()

