import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor, RandomForestClassifier
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error, f1_score, precision_score, recall_score
from typing import Dict, Any, Tuple, List
import pickle
import os

class MLModelLab:
    def __init__(self):
        self.demand_model = RandomForestRegressor(n_estimators=20, random_state=42)
        self.eta_model = LinearRegression()
        self.hospital_load_model = Ridge()
        self.severity_classifier = RandomForestClassifier(n_estimators=10, random_state=42)
        
        # In-memory metrics logs
        self.metrics: Dict[str, Dict[str, float]] = {
            "demand": {"mae": 0.0, "rmse": 0.0, "r2": 0.0},
            "eta": {"mae": 0.0, "rmse": 0.0, "r2": 0.0},
            "hospital_load": {"mae": 0.0, "rmse": 0.0, "r2": 0.0},
            "severity": {"precision": 0.0, "recall": 0.0, "f1": 0.0}
        }
        self.is_trained = False

    def generate_synthetic_training_data(self) -> Dict[str, pd.DataFrame]:
        """Generate realistic synthetic history datasets representing 10,000+ operations."""
        np.random.seed(42)
        size = 5000
        
        # 1. Demand Data: predicting incident counts per hour/district
        hours = np.random.randint(0, 24, size=size)
        days = np.random.randint(0, 7, size=size)  # 0: Monday, 6: Sunday
        districts = np.random.randint(0, 6, size=size)  # 6 districts
        weather = np.random.choice([0, 1, 2], size=size, p=[0.7, 0.2, 0.1])  # 0: Sunny, 1: Rainy, 2: Snowy
        traffic = np.random.choice([1.0, 2.5, 4.0], size=size, p=[0.6, 0.3, 0.1])
        
        # Demand: higher in downtown (1), during rush hour (8-10, 17-19), and bad weather
        base_demand = 2.0
        demand = (
            base_demand +
            (districts == 1) * 3.0 +  # Downtown bonus
            ((hours >= 8) & (hours <= 10)) * 2.5 +
            ((hours >= 17) & (hours <= 19)) * 3.0 +
            (weather == 1) * 1.5 +  # Rain
            (weather == 2) * 3.0 +  # Snow
            np.random.poisson(lam=1.5, size=size)
        )
        
        df_demand = pd.DataFrame({
            "district_id": districts,
            "hour": hours,
            "day_of_week": days,
            "weather": weather,
            "traffic": traffic,
            "incident_count": demand
        })

        # 2. ETA Data: predicting real travel time (seconds)
        distance = np.random.uniform(0.1, 15.0, size=size)
        # Travel time: depends on distance, traffic levels, weather, and traffic lights delay
        base_speed = 40.0  # km/h
        raw_time = (distance / base_speed) * 3600.0
        traffic_multiplier = np.random.choice([1.0, 2.5, 4.0], size=size, p=[0.6, 0.3, 0.1])
        weather_multiplier = np.random.choice([1.0, 1.2, 1.6], size=size, p=[0.7, 0.2, 0.1])
        
        eta = raw_time * traffic_multiplier * weather_multiplier + np.random.normal(30, 15, size=size)
        eta = np.maximum(eta, 10.0)  # Min 10 seconds
        
        df_eta = pd.DataFrame({
            "distance_km": distance,
            "hour": hours,
            "traffic_multiplier": traffic_multiplier,
            "weather_multiplier": weather_multiplier,
            "eta_seconds": eta
        })

        # 3. Hospital Load Data: predicting load in 90 minutes
        current_load = np.random.uniform(0.1, 0.9, size=size)
        admissions = np.random.randint(0, 15, size=size)
        # Future load: correlated with current load, admissions, and time of day (rush hours fill ERs)
        future_load = current_load + (admissions * 0.02) + (hours >= 18) * 0.05 + np.random.normal(0.0, 0.03, size=size)
        future_load = np.clip(future_load, 0.0, 1.0)
        
        df_load = pd.DataFrame({
            "current_load": current_load,
            "admissions": admissions,
            "hour": hours,
            "future_load": future_load
        })

        # 4. Severity Data: classifying incident severity (Low, Moderate, High, Critical)
        # Inputs: urgency (1-10), patient count, incident type mapping
        urgency = np.random.uniform(1.0, 10.0, size=size)
        patients = np.random.randint(1, 6, size=size)
        inc_type_code = np.random.randint(0, 5, size=size) # Cardiac, Accident, Fire, Stroke, Minor
        
        # Severity targets (0: Low, 1: Moderate, 2: High, 3: Critical)
        severity = np.zeros(size)
        for i in range(size):
            score = urgency[i] * 0.6 + patients[i] * 0.4
            if score >= 8.0:
                severity[i] = 3  # Critical
            elif score >= 6.0:
                severity[i] = 2  # High
            elif score >= 3.5:
                severity[i] = 1  # Moderate
            else:
                severity[i] = 0  # Low
                
        df_severity = pd.DataFrame({
            "urgency": urgency,
            "patient_count": patients,
            "incident_type_code": inc_type_code,
            "severity_class": severity.astype(int)
        })

        return {
            "demand": df_demand,
            "eta": df_eta,
            "hospital_load": df_load,
            "severity": df_severity
        }

    def train_all_models(self):
        """Train all scikit-learn models and store metrics."""
        data = self.generate_synthetic_training_data()

        # A. Train Demand Model
        X_dem = data["demand"][["district_id", "hour", "day_of_week", "weather", "traffic"]]
        y_dem = data["demand"]["incident_count"]
        X_train, X_test, y_train, y_test = train_test_split(X_dem, y_dem, test_size=0.2, random_state=42)
        self.demand_model.fit(X_train, y_train)
        preds = self.demand_model.predict(X_test)
        self.metrics["demand"] = {
            "mae": float(mean_absolute_error(y_test, preds)),
            "rmse": float(np.sqrt(mean_squared_error(y_test, preds))),
            "r2": float(self.demand_model.score(X_test, y_test))
        }

        # B. Train ETA Model
        X_eta = data["eta"][["distance_km", "hour", "traffic_multiplier", "weather_multiplier"]]
        y_eta = data["eta"]["eta_seconds"]
        X_train, X_test, y_train, y_test = train_test_split(X_eta, y_eta, test_size=0.2, random_state=42)
        self.eta_model.fit(X_train, y_train)
        preds = self.eta_model.predict(X_test)
        self.metrics["eta"] = {
            "mae": float(mean_absolute_error(y_test, preds)),
            "rmse": float(np.sqrt(mean_squared_error(y_test, preds))),
            "r2": float(self.eta_model.score(X_test, y_test))
        }

        # C. Train Hospital Load Model
        X_load = data["hospital_load"][["current_load", "admissions", "hour"]]
        y_load = data["hospital_load"]["future_load"]
        X_train, X_test, y_train, y_test = train_test_split(X_load, y_load, test_size=0.2, random_state=42)
        self.hospital_load_model.fit(X_train, y_train)
        preds = self.hospital_load_model.predict(X_test)
        self.metrics["hospital_load"] = {
            "mae": float(mean_absolute_error(y_test, preds)),
            "rmse": float(np.sqrt(mean_squared_error(y_test, preds))),
            "r2": float(self.hospital_load_model.score(X_test, y_test))
        }

        # D. Train Severity Classifier
        X_sev = data["severity"][["urgency", "patient_count", "incident_type_code"]]
        y_sev = data["severity"]["severity_class"]
        X_train, X_test, y_train, y_test = train_test_split(X_sev, y_sev, test_size=0.2, random_state=42)
        self.severity_classifier.fit(X_train, y_train)
        preds = self.severity_classifier.predict(X_test)
        self.metrics["severity"] = {
            "precision": float(precision_score(y_test, preds, average="macro")),
            "recall": float(recall_score(y_test, preds, average="macro")),
            "f1": float(f1_score(y_test, preds, average="macro"))
        }

        self.is_trained = True

    def predict_demand(self, district_id: int, hour: int, day_of_week: int, weather: int, traffic: float) -> Tuple[float, float, float]:
        """Predict expected incident demand for next 30m, 60m, and 120m."""
        if not self.is_trained:
            self.train_all_models()
            
        features = pd.DataFrame(
            [[district_id, hour, day_of_week, weather, traffic]],
            columns=["district_id", "hour", "day_of_week", "weather", "traffic"]
        )
        base_demand = float(self.demand_model.predict(features)[0])
        
        # Scaling demand for periods (30m, 60m, 120m)
        pred_30m = max(0.0, base_demand * 0.5)
        pred_60m = max(0.0, base_demand)
        pred_120m = max(0.0, base_demand * 2.0)
        
        return round(pred_30m, 2), round(pred_60m, 2), round(pred_120m, 2)

    def predict_eta(self, distance_km: float, hour: int, traffic_multiplier: float, weather_multiplier: float) -> float:
        """Predict corrected travel time ETA (seconds)."""
        if not self.is_trained:
            self.train_all_models()
        features = pd.DataFrame(
            [[distance_km, hour, traffic_multiplier, weather_multiplier]],
            columns=["distance_km", "hour", "traffic_multiplier", "weather_multiplier"]
        )
        eta_sec = float(self.eta_model.predict(features)[0])
        return max(10.0, round(eta_sec, 1))

    def predict_hospital_load(self, current_load: float, admissions: int, hour: int) -> Tuple[float, float, float]:
        """Predict future hospital emergency load in 30, 60, and 90 minutes."""
        if not self.is_trained:
            self.train_all_models()
            
        # Linear projections for shorter time horizons, ML model for 90m
        features = pd.DataFrame(
            [[current_load, admissions, hour]],
            columns=["current_load", "admissions", "hour"]
        )
        pred_90m = float(self.hospital_load_model.predict(features)[0])
        pred_90m = np.clip(pred_90m, 0.0, 1.0)
        
        diff = pred_90m - current_load
        pred_30m = np.clip(current_load + (diff * 0.33), 0.0, 1.0)
        pred_60m = np.clip(current_load + (diff * 0.66), 0.0, 1.0)
        
        return round(float(pred_30m), 2), round(float(pred_60m), 2), round(float(pred_90m), 2)

    def classify_severity(self, urgency: float, patient_count: int, incident_type: str) -> str:
        """Predict severity class based on medical features."""
        if not self.is_trained:
            self.train_all_models()
            
        # Simple label encoder mock mapping
        inc_types = ["cardiac arrest", "road accident", "fire", "stroke", "minor injury"]
        try:
            type_code = inc_types.index(incident_type.lower())
        except ValueError:
            type_code = 4  # Default to minor injury
            
        features = pd.DataFrame(
            [[urgency, patient_count, type_code]],
            columns=["urgency", "patient_count", "incident_type_code"]
        )
        cls_id = int(self.severity_classifier.predict(features)[0])
        
        classes = ["LOW", "MODERATE", "HIGH", "CRITICAL"]
        return classes[cls_id]

# Instantiate global ML model lab
ml_model_lab = MLModelLab()
# Pre-train models immediately on load
ml_model_lab.train_all_models()
