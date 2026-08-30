import json
import math
from typing import List, Dict, Any, Tuple, Optional
import numpy as np
from scipy.optimize import linear_sum_assignment
from app.routing.router import city_router

class DecisionOptimizer:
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
        """Update prioritization weights dynamically."""
        for key in self.priority_weights:
            if key in weights:
                self.priority_weights[key] = weights[key]

    def calculate_priority_score(self, incident: Dict[str, Any], district_ambulance_count: int = 1) -> Tuple[float, List[str]]:
        """
        Calculate priority score (0-100) and provide details.
        Priority Score = 0.30 * Severity + 0.20 * Urgency + 0.15 * WaitingTime + 0.15 * AffectedPeople + 0.10 * Deterioration + 0.10 * Scarcity
        """
        reasons = []
        score = 0.0

        # 1. Severity Score (0 - 100)
        severity_map = {"CRITICAL": 100.0, "HIGH": 75.0, "MODERATE": 50.0, "LOW": 25.0}
        sev_val = severity_map.get(incident.get("severity", "LOW").upper(), 25.0)
        sev_contrib = sev_val * self.priority_weights["severity"]
        score += sev_contrib
        reasons.append(f"+ {incident.get('severity')} incident severity ({sev_contrib:.1f} pts)")

        # 2. Medical Urgency Score (urgency 1-10 -> scale to 0-100)
        urg_val = float(incident.get("urgency", 5.0)) * 10.0
        urg_contrib = urg_val * self.priority_weights["urgency"]
        score += urg_contrib
        reasons.append(f"+ Medical urgency {incident.get('urgency')}/10 ({urg_contrib:.1f} pts)")

        # 3. Waiting Time Score (0 to 100, logarithmic scaling capped at 30 mins)
        waiting_sec = float(incident.get("waiting_time", 0.0))
        waiting_min = waiting_sec / 60.0
        waiting_val = min(100.0, (math.log(waiting_min + 1) / math.log(31)) * 100.0) if waiting_min > 0 else 0.0
        wait_contrib = waiting_val * self.priority_weights["waiting_time"]
        score += wait_contrib
        reasons.append(f"+ Waiting time {waiting_min:.1f} min ({wait_contrib:.1f} pts)")

        # 4. Patient Count Score (Affected population: 1 pt -> 20 pts, 2 -> 50 pts, 3 -> 80, >=4 -> 100)
        p_count = int(incident.get("patient_count", 1))
        p_map = {1: 20.0, 2: 50.0, 3: 80.0}
        p_val = p_map.get(p_count, 100.0) if p_count >= 1 else 0.0
        p_contrib = p_val * self.priority_weights["patient_count"]
        score += p_contrib
        reasons.append(f"+ Affected people: {p_count} ({p_contrib:.1f} pts)")

        # 5. Predicted Deterioration (Critical/High & high urgency implies fast deterioration)
        deter_val = 0.0
        if incident.get("severity") in ["CRITICAL", "HIGH"] and incident.get("urgency", 5.0) >= 7.0:
            deter_val = 100.0
        elif incident.get("severity") == "CRITICAL":
            deter_val = 80.0
        elif incident.get("severity") == "HIGH" or incident.get("urgency", 5.0) >= 5.0:
            deter_val = 50.0
        deter_contrib = deter_val * self.priority_weights["deterioration"]
        score += deter_contrib
        if deter_val > 0:
            reasons.append(f"+ High deterioration probability ({deter_contrib:.1f} pts)")

        # 6. Resource Scarcity in District
        # Less available ambulances in district -> higher scarcity score
        scarcity_val = max(0.0, min(100.0, (5 - district_ambulance_count) * 20.0))
        scar_contrib = scarcity_val * self.priority_weights["scarcity"]
        score += scar_contrib
        if scarcity_val > 0:
            reasons.append(f"+ Resource scarcity in district ({district_ambulance_count} unit available) ({scar_contrib:.1f} pts)")

        return round(score, 1), reasons

    def select_best_hospital(self, incident: Dict[str, Any], hospitals: List[Dict[str, Any]], 
                             weather: str = "SUNNY") -> List[Dict[str, Any]]:
        """
        Rank hospitals based on:
        - ETA travel time (weight 0.40)
        - ED load (weight 0.25)
        - ICU availability (weight 0.15)
        - Trauma compatibility (weight 0.20)
        """
        ranked_hospitals = []
        for hosp in hospitals:
            # 1. Travel ETA from routing engine
            route = city_router.get_route(incident["latitude"], incident["longitude"],
                                         hosp["latitude"], hosp["longitude"],
                                         traffic_level="NORMAL", weather=weather)
            eta_mins = route["eta_seconds"] / 60.0
            
            # Score ETA: 0 mins = 100 pts, 30 mins = 0 pts
            eta_score = max(0.0, (30.0 - eta_mins) / 30.0 * 100.0)

            # 2. ED Load (0.0 to 1.0, lower is better)
            ed_load = hosp.get("ed_load", 0.0)
            ed_score = (1.0 - ed_load) * 100.0

            # 3. ICU availability
            icu_capacity = hosp.get("icu_capacity", 5)
            icu_occupied = hosp.get("icu_occupied", 0)
            icu_free = icu_capacity - icu_occupied
            icu_score = min(100.0, (icu_free / 5.0) * 100.0) if icu_free > 0 else 0.0

            # 4. Trauma Level Capability Match
            t_level = hosp.get("trauma_level", "LOW")
            sev = incident.get("severity", "LOW")
            
            # CRITICAL/HIGH incidents need HIGH trauma centers
            if sev in ["CRITICAL", "HIGH"]:
                trauma_score = 100.0 if t_level == "HIGH" else (60.0 if t_level == "MEDIUM" else 20.0)
            else:
                trauma_score = 100.0  # Minor incidents can go anywhere

            # Weighted sum
            final_score = (
                0.40 * eta_score +
                0.25 * ed_score +
                0.15 * icu_score +
                0.20 * trauma_score
            )

            explanation = [
                f"ETA: {eta_mins:.1f} mins ({eta_score * 0.40:.1f} pts)",
                f"ED Load: {ed_load * 100.0:.0f}% ({(1 - ed_load) * 25.0:.1f} pts)",
                f"ICU Available: {icu_free} ({icu_score * 0.15:.1f} pts)",
                f"Trauma Level: {t_level} ({trauma_score * 0.20:.1f} pts)"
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

        # Sort descending
        ranked_hospitals.sort(key=lambda x: x["score"], reverse=True)
        return ranked_hospitals

    def optimize_dispatch(self, incidents: List[Dict[str, Any]], ambulances: List[Dict[str, Any]],
                          hospitals: List[Dict[str, Any]], traffic_level: str = "NORMAL",
                          weather: str = "SUNNY", strategy: str = "RESQ_OPTIMIZATION") -> List[Dict[str, Any]]:
        """
        Determine ambulance dispatches based on the strategy.
        Strategies:
        - NEAREST: Simple greedy matching on distance.
        - SEVERITY_FIRST: Dispatch highest priority incident first, using nearest ambulance.
        - RESQ_OPTIMIZATION: Global assignment minimizing multi-objective cost.
        """
        if not incidents or not ambulances:
            return []

        available_ambs = [a for a in ambulances if a["status"] == "AVAILABLE"]
        if not available_ambs:
            return []

        # 1. NEAREST STRATEGY (Greedy)
        if strategy == "NEAREST":
            dispatches = []
            matched_ambs = set()
            for inc in incidents:
                if inc["status"] != "PENDING":
                    continue
                # Find nearest available ambulance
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

        # 2. SEVERITY-FIRST STRATEGY (Greedy sorting by severity/urgency)
        if strategy == "SEVERITY_FIRST":
            # Sort pending incidents by severity score
            pending_incidents = [inc for inc in incidents if inc["status"] == "PENDING"]
            pending_incidents.sort(key=lambda x: x.get("priority_score", 0.0), reverse=True)
            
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
                        "reasons": [f"Severity-First dispatch. Incident priority: {inc.get('severity')}. Assigned nearest unit."]
                    })
            return dispatches

        # 3. RESQ_OPTIMIZATION (Global optimization: Bipartite Matching)
        # Minimize global cost matrix
        # Cost = 0.50 * TravelETA + 0.20 * CapabilityMismatch + 0.30 * FleetImbalance / CoverageRisk
        pending_incidents = [inc for inc in incidents if inc["status"] == "PENDING"]
        if not pending_incidents:
            return []

        cost_matrix = []
        explanations = {}  # Store explanations for each (inc_idx, amb_idx) pair

        for inc_idx, inc in enumerate(pending_incidents):
            inc_costs = []
            for amb_idx, amb in enumerate(available_ambs):
                # A. Travel ETA
                route = city_router.get_route(amb["latitude"], amb["longitude"],
                                             inc["latitude"], inc["longitude"],
                                             traffic_level=traffic_level, weather=weather)
                eta_mins = route["eta_seconds"] / 60.0
                
                # B. Capability Mismatch
                # Critical/High incidents require Advanced Life Support (ALS)
                mismatch_penalty = 0.0
                if inc["severity"] in ["CRITICAL", "HIGH"] and amb["type"] == "BLS":
                    mismatch_penalty = 50.0  # Large penalty for sending BLS to critical
                elif inc["severity"] in ["MODERATE", "LOW"] and amb["type"] == "ALS":
                    mismatch_penalty = 15.0  # Moderate penalty for wasting ALS on minor incidents

                # C. Fleet Imbalance / District Coverage Risk
                # If we remove this ambulance, does it leave its district with no coverage?
                coverage_penalty = 0.0
                amb_district = city_router.get_district_by_coords(amb["latitude"], amb["longitude"])
                
                # Count available ambulances in this district
                district_avail = sum(1 for a in available_ambs if city_router.get_district_by_coords(a["latitude"], a["longitude"]) == amb_district)
                if district_avail <= 1:
                    # If this is the last available ambulance in the district, penalize taking it
                    coverage_penalty = 30.0

                # Multi-objective total cost
                cost = (0.50 * eta_mins) + mismatch_penalty + coverage_penalty
                inc_costs.append(cost)

                # Build explanation breakdown
                explanations[(inc_idx, amb_idx)] = {
                    "cost": cost,
                    "reasons": [
                        f"Fast arrival (ETA: {eta_mins:.1f} mins)",
                        f"Resource match: {amb['type']} unit assigned to {inc['severity']} incident" + 
                        (" (Correct Level)" if mismatch_penalty == 0 else f" (Penalty: {mismatch_penalty:.0f} pts)"),
                        f"District coverage risk: {amb_district} has {district_avail} units" +
                        (" (High risk penalty applied)" if coverage_penalty > 0 else " (Secure)")
                    ]
                }
            cost_matrix.append(inc_costs)

        # Pad matrix to make it square if necessary (linear_sum_assignment handles rectangular, but let's convert to np array)
        cost_matrix_np = np.array(cost_matrix)
        row_ind, col_ind = linear_sum_assignment(cost_matrix_np)

        dispatches = []
        for r, c in zip(row_ind, col_ind):
            inc = pending_incidents[r]
            amb = available_ambs[c]
            exp = explanations[(r, c)]
            
            # Map cost to 0-100 score: cost 0 -> 100, cost >= 100 -> 0
            score = max(0.0, 100.0 - exp["cost"])

            dispatches.append({
                "incident_id": inc["id"],
                "ambulance_id": amb["id"],
                "score": round(score, 1),
                "reasons": exp["reasons"]
            })

        return dispatches

decision_optimizer = DecisionOptimizer()
