import base64
import json
import time
from typing import Dict, Any, Optional

class AuthService:
    """
    Role-Based Access Control (RBAC) & Authentication Service for RESQ.
    Supports: ADMIN, COMMANDER, DISPATCHER, RESPONDER, RESOURCE_MGR, PUBLIC.
    """

    def __init__(self):
        self.demo_users = {
            "commander@resq.gov": {"name": "Commander Vance", "role": "COMMANDER", "unit": "Central Command"},
            "dispatcher@resq.gov": {"name": "Dispatcher Ross", "role": "DISPATCHER", "unit": "Metro 911 Hub"},
            "medic@resq.gov": {"name": "Dr. Sarah Jenkins", "role": "RESPONDER", "unit": "Unit M-12"},
            "resources@resq.gov": {"name": "Logistics Lead Alvarez", "role": "RESOURCE_MGR", "unit": "Fleet & Shelters"},
            "citizen@resq.org": {"name": "Public Citizen", "role": "PUBLIC", "unit": "General"}
        }

    def authenticate_user(self, email: str, password: Optional[str] = None) -> Optional[Dict[str, Any]]:
        email_clean = email.strip().lower()
        user = self.demo_users.get(email_clean)
        if not user:
            # Create transient public user session
            user = {
                "name": email.split("@")[0].capitalize(),
                "role": "PUBLIC",
                "unit": "Public Portal"
            }

        # Issue token payload
        token_payload = {
            "email": email_clean,
            "name": user["name"],
            "role": user["role"],
            "unit": user["unit"],
            "exp": int(time.time()) + 86400 # 24 hrs
        }
        token_str = base64.b64encode(json.dumps(token_payload).encode()).decode()

        return {
            "access_token": token_str,
            "token_type": "Bearer",
            "user": user
        }

    def verify_token(self, token_str: str) -> Optional[Dict[str, Any]]:
        try:
            data = json.loads(base64.b64decode(token_str.encode()).decode())
            if data.get("exp", 0) > time.time():
                return data
            return None
        except Exception:
            return None

auth_service = AuthService()
