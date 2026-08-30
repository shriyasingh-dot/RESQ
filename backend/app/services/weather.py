from typing import Dict, Any

class WeatherService:
    """
    Weather Context & Disaster Risk Assessment Adapter.
    Correlates meteorological telemetry with incident hazards.
    """

    def __init__(self):
        self.condition = "Heavy Rain"
        self.temperature_c = 28
        self.precipitation_prob = 84 # %
        self.wind_speed_kmh = 26
        self.visibility_km = 2.4
        self.flood_risk_multiplier = 1.42

    def set_condition(self, condition: str):
        self.condition = condition
        if "rain" in condition.lower() or "flood" in condition.lower():
            self.precipitation_prob = 88
            self.visibility_km = 2.2
            self.flood_risk_multiplier = 1.42
        elif "snow" in condition.lower() or "blizzard" in condition.lower():
            self.precipitation_prob = 92
            self.visibility_km = 1.1
            self.flood_risk_multiplier = 1.15
        else:
            self.precipitation_prob = 10
            self.visibility_km = 10.0
            self.flood_risk_multiplier = 1.0

    def get_current_weather(self) -> Dict[str, Any]:
        return {
            "temperature_c": self.temperature_c,
            "condition": self.condition,
            "precipitation_probability": f"{self.precipitation_prob}%",
            "wind_speed": f"{self.wind_speed_kmh} km/h",
            "visibility": f"{self.visibility_km} km",
            "status": "MONITORING"
        }

    def get_weather_pressure_assessment(self) -> Dict[str, Any]:
        is_adverse = self.precipitation_prob > 50 or self.visibility_km < 5.0
        return {
            "weather_summary": f"{self.temperature_c}°C • {self.condition}",
            "is_adverse": is_adverse,
            "flood_incident_pressure": f"+{int((self.flood_risk_multiplier - 1.0) * 100)}%" if is_adverse else "NORMAL",
            "road_accident_risk": "ELEVATED (Slippery Corridors)" if is_adverse else "NORMAL",
            "recommended_dispatch_delay_factor": 1.25 if is_adverse else 1.0,
            "advisory": (
                "Heavy precipitation detected across Eastern Waterfront sectors. Proactively staging high-water rescue vehicles at Shelter 301."
                if is_adverse
                else "Normal meteorological operating profile."
            )
        }

weather_service = WeatherService()
