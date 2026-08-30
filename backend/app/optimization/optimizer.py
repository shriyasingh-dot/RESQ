import json
import math
from typing import List, Dict, Any, Tuple, Optional
import numpy as np
from scipy.optimize import linear_sum_assignment
from app.routing.router import city_router

class DecisionOptimizer:
    """
    Explainable Multi-Objective Emergency Resource Allocation Engine.
    
    Coordinates:
    1. Multi-criteria Incident Priority Scoring (P1 CRITICAL, P2 HIGH, P3 MEDIUM, P4 LOW).
    2. Transparent Resource Recommendation Ranking with human-readable rationale.
    3. Global Bipartite Matching minimizing overall latency, capability mismatch, and coverage risk.
    4. Destination Hospital Intake Load Balancing.
    """

    def __init__(self):
        # Default priority weights
        self.priority_weights = {
            "severity": 0.30,
            "urgency": 0.20,
            "waiting_time": 0.15,
            "patient_count": 0.15,
            "deterioration": 0.10,
            "scarcity": 0.10
        }

    def set_priority_weights(self, weights: Dict[str, float]):
        """Update prioritization weights dynamically from dispatch console."""
        for key in self.priority_weights:
            if key in weights:
                self.priority_weights[key] = weights[key]

    def calculate_priority_score(self, incident: Dict[str, Any], district_ambulance_count: int = 1) -> Tuple[float, str, List[str]]:
        """
        Calculate priority score (0-100), assign priority level (P1-P4), and explain rationale.
        Score = 0.30*Severity + 0.20*Urgency + 0.15*WaitingTime + 0.15*PatientCount + 0.10*Deterioration + 0.10*Scarcity
        """
        reasons = []
        score = 0.0

        # 1. Severity Score (0 - 100)
        severity_map = {"CRITICAL": 100.0, "HIGH": 75.0, "MODERATE": 50.0, "LOW": 25.0}
        sev_str = str(incident.get("severity", "HIGH")).upper()
        sev_val = severity_map.get(sev_str, 50.0)
        sev_contrib = sev_val * self.priority_weights["severity"]
        score += sev_contrib
        reasons.append(f"+ {sev_str} Severity index ({sev_contrib:.1f} pts)")

        # 2. Medical Urgency Score (1-10 -> 0-100)
        urg_val = float(incident.get("urgency", 7.0)) * 10.0
        urg_contrib = urg_val * self.priority_weights["urgency"]
        score += urg_contrib
        reasons.append(f"+ Medical Urgency {incident.get('urgency', 7.0)}/10 ({urg_contrib:.1f} pts)")

        # 3. Waiting Time Score (logarithmic scaling to prevent starvation)
        waiting_sec = float(incident.get("waiting_time", 0.0))
        waiting_min = waiting_sec / 60.0
        waiting_val = min(100.0, (math.log(waiting_min + 1) / math.log(31)) * 100.0) if waiting_min > 0 else 0.0
        wait_contrib = waiting_val * self.priority_weights["waiting_time"]
        score += wait_contrib
        if waiting_min > 0:
            reasons.append(f"+ Elapsed waiting time {waiting_min:.1f} min ({wait_contrib:.1f} pts)")

        # 4. Patient Count Score (1->20, 2->50, 3->80, >=4->100)
        p_count = int(incident.get("patient_count", 1))
        p_map = {1: 20.0, 2: 50.0, 3: 80.0}
        p_val = p_map.get(p_count, 100.0) if p_count >= 1 else 20.0
        p_contrib = p_val * self.priority_weights["patient_count"]
        score += p_contrib
        reasons.append(f"+ {p_count} affected person(s) on scene ({p_contrib:.1f} pts)")

        # 5. Deterioration Risk
        deter_val = 0.0
        if sev_str in ["CRITICAL", "HIGH"] and float(incident.get("urgency", 5.0)) >= 7.5:
            deter_val = 100.0
        elif sev_str == "CRITICAL":
            deter_val = 80.0
        elif sev_str == "HIGH":
            deter_val = 50.0
        deter_contrib = deter_val * self.priority_weights["deterioration"]
        score += deter_contrib
        if deter_val > 0:
            reasons.append(f"+ High clinical deterioration risk ({deter_contrib:.1f} pts)")

        # 6. Sector Resource Scarcity
        scarcity_val = max(0.0, min(100.0, (4 - district_ambulance_count) * 25.0))
        scar_contrib = scarcity_val * self.priority_weights["scarcity"]
        score += scar_contrib
        if scarcity_val > 0:
            reasons.append(f"+ Sector unit scarcity ({district_ambulance_count} ready) ({scar_contrib:.1f} pts)")

        final_score = round(score, 1)
        
        # Map to P1 - P4 Priority Level
        if final_score >= 80.0 or sev_str == "CRITICAL":
            level = "P1"
        elif final_score >= 60.0 or sev_str == "HIGH":
            level = "P2"
        elif final_score >= 40.0:
            level = "P3"
        else:
            level = "P4"

        return final_score, level, reasons

    def rank_resource_recommendations(self, incident: Dict[str, Any], available_resources: List[Dict[str, Any]],
                                      traffic_level: str = "NORMAL", weather: str = "SUNNY") -> List[Dict[str, Any]]:
        """
        Rank candidate emergency resources for a specific incident with transparent explainability.
        """
        ranked = []
        inc_lat = float(incident["latitude"])
        inc_lng = float(incident["longitude"])
        sev = incident.get("severity", "HIGH")
        
        for res in available_resources:
            if res.get("status") not in ["AVAILABLE", "IDLE"]:
                continue
            
            res_lat = float(res["latitude"])
            res_lng = float(res["longitude"])
            
            # 1. Travel route & ETA
            route = city_router.get_route(res_lat, res_lng, inc_lat, inc_lng,
                                         traffic_level=traffic_level, weather=weather)
            eta_mins = round(route["eta_seconds"] / 60.0, 1)
            dist_km = round(route["distance_km"], 2)
            
            # 2. Capability match
            # CRITICAL requires ALS, Trauma, or Extraction
            res_type = res.get("type", "Ambulance BLS")
            res_cap = res.get("capability", "Basic Transport")
            
            is_optimal_capability = True
            capability_notes = "Optimal resource capability match for incident type."
            
            if sev == "CRITICAL" and "BLS" in res_type:
                is_optimal_capability = False
                capability_notes = "BLS unit lacks ALS resuscitation equipment (Penalty applied)."
            elif sev == "LOW" and "ALS" in res_type:
                is_optimal_capability = False
                capability_notes = "ALS unit exceeds basic triage requirements."
                
            # 3. Sector coverage impact
            sector = city_router.get_district_by_coords(res_lat, res_lng)
            same_sector_count = sum(1 for r in available_resources if r.get("status") == "AVAILABLE" and city_router.get_district_by_coords(r["latitude"], r["longitude"]) == sector)
            coverage_risk = "LOW" if same_sector_count >= 2 else ("HIGH" if same_sector_count == 1 else "CRITICAL")
            
            # Overall score: 0 to 100 (Higher is better)
            # Base ETA score: 0 min -> 50 pts, 20 min -> 0 pts
            eta_pts = max(0.0, (20.0 - eta_mins) / 20.0 * 50.0)
            cap_pts = 30.0 if is_optimal_capability else 10.0
            cov_pts = 20.0 if coverage_risk == "LOW" else (10.0 if coverage_risk == "HIGH" else 0.0)
            match_score = round(eta_pts + cap_pts + cov_pts, 1)
            
            # Clear human-readable explainability
            justification = (
                f"Recommended because {res['name']} is {dist_km} km away with a {eta_mins} min ETA. "
                f"Unit capability ({res_type} - {res_cap}) matches {sev} priority requirements while maintaining {coverage_risk.lower()} sector coverage risk."
            )
            
            ranked.append({
                "resource_id": res["id"],
                "name": res["name"],
                "type": res_type,
                "capability": res_cap,
                "eta_minutes": eta_mins,
                "distance_km": dist_km,
                "match_score": match_score,
                "sector": sector,
                "coverage_risk": coverage_risk,
                "is_optimal_capability": is_optimal_capability,
                "justification": justification
            })

        # Sort descending by match_score
        ranked.sort(key=lambda x: x["match_score"], reverse=True)
        return ranked

    def select_best_hospital(self, incident: Dict[str, Any], hospitals: List[Dict[str, Any]], 
                             weather: str = "SUNNY") -> List[Dict[str, Any]]:
        """
        Rank receiving hospitals by ETA travel time, ED load, ICU beds, and trauma level match.
        """
        ranked_hospitals = []
        for hosp in hospitals:
            route = city_router.get_route(incident["latitude"], incident["longitude"],
                                         hosp["latitude"], hosp["longitude"],
                                         traffic_level="NORMAL", weather=weather)
            eta_mins = route["eta_seconds"] / 60.0
            eta_score = max(0.0, (30.0 - eta_mins) / 30.0 * 100.0)

            ed_load = hosp.get("ed_load", 0.0)
            ed_score = (1.0 - ed_load) * 100.0

            icu_capacity = hosp.get("icu_capacity", 5)
            icu_occupied = hosp.get("icu_occupied", 0)
            icu_free = max(0, icu_capacity - icu_occupied)
            icu_score = min(100.0, (icu_free / max(1, icu_capacity)) * 100.0)

            t_level = hosp.get("trauma_level", "LOW")
            sev = incident.get("severity", "LOW")
            
            if sev in ["CRITICAL", "HIGH"]:
                trauma_score = 100.0 if t_level == "HIGH" else (60.0 if t_level == "MEDIUM" else 20.0)
            else:
                trauma_score = 100.0

            final_score = (0.40 * eta_score) + (0.25 * ed_score) + (0.15 * icu_score) + (0.20 * trauma_score)

            explanation = [
                f"Travel ETA: {eta_mins:.1f} mins ({eta_score * 0.40:.1f} pts)",
                f"ED Load: {ed_load * 100.0:.0f}% ({(1 - ed_load) * 25.0:.1f} pts)",
                f"ICU Free Beds: {icu_free}/{icu_capacity} ({icu_score * 0.15:.1f} pts)",
                f"Trauma Capability: Level {t_level} ({trauma_score * 0.20:.1f} pts)"
            ]

            ranked_hospitals.append({
                "hospital_id": hosp["id"],
                "name": hosp["name"],
                "eta_seconds": route["eta_seconds"],
                "distance_km": route["distance_km"],
                "score": round(final_score, 1),
                "explanation": explanation,
                "trauma_level": t_level,
                "ed_load": ed_load,
                "icu_available": icu_free
            })

        ranked_hospitals.sort(key=lambda x: x["score"], reverse=True)
        return ranked_hospitals

    def optimize_dispatch(self, incidents: List[Dict[str, Any]], ambulances: List[Dict[str, Any]],
                          hospitals: List[Dict[str, Any]], traffic_level: str = "NORMAL",
                          weather: str = "SUNNY", strategy: str = "RESQ_OPTIMIZATION") -> List[Dict[str, Any]]:
        """
        Global bipartite matching assignment engine.
        """
        if not incidents or not ambulances:
            return []

        available_ambs = [a for a in ambulances if a.get("status") == "AVAILABLE"]
        if not available_ambs:
            return []

        pending_incidents = [inc for inc in incidents if inc.get("status") in ["NEW", "ACKNOWLEDGED", "TRIAGED", "PENDING"]]
        if not pending_incidents:
            return []

        # 1. NEAREST STRATEGY (Greedy Proximity)
        if strategy == "NEAREST":
            dispatches = []
            matched_ambs = set()
            for inc in pending_incidents:
                best_amb = None
                best_dist = float("inf")
                for amb in available_ambs:
                    if amb["id"] in matched_ambs:
                        continue
                    dist = city_router.haversine_distance(amb["latitude"], amb["longitude"],
                                                         inc["latitude"], inc["longitude"])
                    if dist < best_dist:
                        best_dist = dist
                        best_amb = amb
                if best_amb:
                    matched_ambs.add(best_amb["id"])
                    dispatches.append({
                        "incident_id": inc["id"],
                        "ambulance_id": best_amb["id"],
                        "score": 100.0,
                        "reasons": ["Greedy assignment based strictly on Euclidean proximity."]
                    })
            return dispatches

        # 2. SEVERITY-FIRST STRATEGY
        if strategy == "SEVERITY_FIRST":
            pending_sorted = list(pending_incidents)
            pending_sorted.sort(key=lambda x: x.get("priority_score", 0.0), reverse=True)
            
            dispatches = []
            matched_ambs = set()
            for inc in pending_sorted:
                best_amb = None
                best_dist = float("inf")
                for amb in available_ambs:
                    if amb["id"] in matched_ambs:
                        continue
                    dist = city_router.haversine_distance(amb["latitude"], amb["longitude"],
                                                         inc["latitude"], inc["longitude"])
                    if dist < best_dist:
                        best_dist = dist
                        best_amb = amb
                if best_amb:
                    matched_ambs.add(best_amb["id"])
                    dispatches.append({
                        "incident_id": inc["id"],
                        "ambulance_id": best_amb["id"],
                        "score": 100.0,
                        "reasons": [f"Severity-First dispatch. Incident priority: {inc.get('severity')}. Assigned nearest unit."]
                    })
            return dispatches

        # 3. RESQ_OPTIMIZATION (Hungarian Bipartite Solver)
        cost_matrix = []
        explanations = {}

        for inc_idx, inc in enumerate(pending_incidents):
            inc_costs = []
            for amb_idx, amb in enumerate(available_ambs):
                route = city_router.get_route(amb["latitude"], amb["longitude"],
                                             inc["latitude"], inc["longitude"],
                                             traffic_level=traffic_level, weather=weather)
                eta_mins = route["eta_seconds"] / 60.0
                
                # Capability Mismatch Penalty
                mismatch_penalty = 0.0
                if inc.get("severity") in ["CRITICAL", "HIGH"] and "BLS" in amb.get("type", ""):
                    mismatch_penalty = 50.0
                elif inc.get("severity") in ["MODERATE", "LOW"] and "ALS" in amb.get("type", ""):
                    mismatch_penalty = 15.0

                # Sector Coverage Risk Penalty
                coverage_penalty = 0.0
                amb_district = city_router.get_district_by_coords(amb["latitude"], amb["longitude"])
                district_avail = sum(1 for a in available_ambs if city_router.get_district_by_coords(a["latitude"], a["longitude"]) == amb_district)
                if district_avail <= 1:
                    coverage_penalty = 30.0

                cost = (0.50 * eta_mins) + mismatch_penalty + coverage_penalty
                inc_costs.append(cost)

                explanations[(inc_idx, amb_idx)] = {
                    "cost": cost,
                    "reasons": [
                        f"Fast arrival (ETA: {eta_mins:.1f} mins)",
                        f"Resource match: {amb.get('type', 'ALS')} assigned to {inc.get('severity', 'HIGH')} incident",
                        f"District coverage risk: {amb_district} has {district_avail} standby units"
                    ]
                }
            cost_matrix.append(inc_costs)

        cost_matrix_np = np.array(cost_matrix)
        row_ind, col_ind = linear_sum_assignment(cost_matrix_np)

        dispatches = []
        for r, c in zip(row_ind, col_ind):
            inc = pending_incidents[r]
            amb = available_ambs[c]
            exp = explanations[(r, c)]
            score = max(0.0, 100.0 - exp["cost"])

            dispatches.append({
                "incident_id": inc["id"],
                "ambulance_id": amb["id"],
                "score": round(score, 1),
                "reasons": exp["reasons"]
            })

        return dispatches

decision_optimizer = DecisionOptimizer()
