# RESQ REST & WebSocket API Specification

FastAPI backend endpoints powering the RESQ Emergency Resource Allocation & Response Platform.

---

## 1. Incidents & Emergency Reporting

### `POST /api/incidents`
Create a new emergency incident report.
- **Request Body**:
  ```json
  {
    "incident_type": "Road Accident",
    "severity": "CRITICAL",
    "urgency": 9.5,
    "patient_count": 3,
    "address": "Intersection 5th Ave & 23rd St",
    "latitude": 40.7410,
    "longitude": -73.9890,
    "accessibility_needs": "1 passenger trapped with suspected spinal trauma",
    "description": "Two vehicle collision with severe entrapment",
    "contact_phone": "555-0199"
  }
  ```
- **Response**: `200 OK` returns `IncidentResponse` with auto-generated tracking code (e.g. `REQ-2026-0830-1842`) and initial priority score.

### `GET /api/incidents`
List emergency incidents.
- **Query Parameters**: `status`, `priority`, `sector`.

### `GET /api/incidents/{id_or_code}`
Retrieve single incident by database ID or public tracking code (`REQ-XXXX-XXXX-XXXX`).

### `PATCH /api/incidents/{id}/status`
Transition incident state with strict validation:
`NEW` -> `ACKNOWLEDGED` -> `TRIAGED` -> `ASSIGNED` -> `EN_ROUTE` -> `ARRIVED` -> `IN_PROGRESS` -> `RESOLVED`.

### `POST /api/incidents/{id}/assign`
Assign field responder, fleet resource, and receiving hospital.

### `POST /api/incidents/{id}/escalate`
Promote incident to command-level priority.

### `GET /api/incidents/{id}/recommendations`
Return explainable, ranked candidate resources and receiving hospitals.

---

## 2. Responders & Fleet Operations

- `GET /api/responders`: List field personnel with battery, connectivity, and status.
- `PATCH /api/responders/{id}/status`: Update responder field status and GPS coordinates.
- `GET /api/resources`: List fleet assets (Ambulances ALS/BLS, Fire Engines, Heavy Rescue).

---

## 3. Shelters & Emergency Alerts

- `GET /api/shelters`: List municipal relief centers with amenity checklist (`accessible_only=true`).
- `PATCH /api/shelters/{id}/occupancy`: Adjust live shelter occupancy.
- `GET /api/alerts`: List active municipal broadcast warnings.
- `POST /api/alerts`: Compose and broadcast new emergency warning.
- `DELETE /api/alerts/{id}`: Deactivate emergency alert.

---

## 4. Audit Trail & Offline Sync

- `GET /api/audit`: Query immutable audit logs with role and action filters.
- `POST /api/sync/batch`: Process batched offline actions queued by mobile clients.

---

## 5. WebSockets Real-Time Stream

### `ws://localhost:8000/ws/simulation`
Broadcasts real-time operational state to connected clients.
- **Incoming Messages**:
  - `{"action": "START"}` / `{"action": "STOP"}`
  - `{"action": "SET_SETTINGS", "speed": 2.0, "scenario": "NORMAL", "strategy": "RESQ_OPTIMIZATION"}`
