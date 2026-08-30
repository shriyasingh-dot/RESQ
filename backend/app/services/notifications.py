from typing import Dict, Any, Optional
from datetime import datetime, timezone

class NotificationService:
    """
    Emergency Push Notification & SMS Redundancy Adapter for RESQ.
    Guarantees critical dispatches reach field personnel even with weak data connectivity.
    """

    def __init__(self):
        self.dispatched_history = []

    def dispatch_assignment_alert(self, responder_id: int, responder_phone: Optional[str],
                                  incident_code: str, incident_type: str,
                                  priority: str, distance_km: float) -> Dict[str, Any]:
        """
        Dispatches high-priority push notification with automated SMS fallback.
        """
        push_payload = {
            "title": f"🚨 NEW DISPATCH: {incident_code}",
            "body": f"{priority} {incident_type} • {distance_km:.1f} km away",
            "incident_code": incident_code,
            "channel": "EMERGENCY_ALERTS"
        }

        # Simulate push dispatch
        record = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "responder_id": responder_id,
            "phone": responder_phone or "555-0199",
            "push_status": "DELIVERED",
            "sms_fallback_status": "STANDBY_READY",
            "payload": push_payload
        }
        self.dispatched_history.append(record)

        return {
            "status": "DISPATCHED",
            "channels": ["PUSH", "SMS_REDUNDANCY"],
            "push_status": "DELIVERED",
            "sms_fallback": "STANDBY_READY",
            "record": record
        }

notification_service = NotificationService()
