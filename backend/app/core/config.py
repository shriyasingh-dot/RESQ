import os
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "RESQ Emergency Ops Command Center"
    API_V1_STR: str = "/api"
    
    # Database settings: default to SQLite for instant local portability
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./resq.db")
    
    # Simulation settings
    SIMULATION_TICK_RATE_MS: int = 1000  # Default tick update rate in milliseconds
    
    # City sectors/districts for routing and demand forecasting
    DISTRICTS: list[str] = [
        "Downtown", 
        "North Sector", 
        "East Sector", 
        "South Sector", 
        "West Sector", 
        "Industrial Zone"
    ]
    
    model_config = SettingsConfigDict(case_sensitive=True)

settings = Settings()
