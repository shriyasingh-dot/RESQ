

# RESQ — Emergency Resource Allocation & Response Platform

> **When everything is chaotic, RESQ makes the next action obvious.**
>
> *Every Request. Every Resource. One Response.*

RESQ is a production-quality emergency operations and resource allocation platform engineered to coordinate citizens, emergency requests, field responders, relief shelters, medical supplies, fleet vehicles, and hospital networks during high-stress crises and mass-casualty disasters.

---

## Key Capabilities & Production Features

### 1. Multi-Role Operational Experience
- **Commander & Dispatcher Operations Center**: Live tactical operations map (Leaflet with custom dark CartoDB tiles), priority incident queue with multi-criteria scoring (`◆ P1 CRITICAL`, `● P2 HIGH`, `■ P3 MEDIUM`, `○ P4 LOW`), transparent resource recommendation modal, and municipal emergency broadcast composer.
- **Public Emergency Portal**: High-speed, 4-step emergency reporting wizard with accessibility checklist, instant request tracking timeline (`REQ-2026-0830-1842`), public shelter finder with accessibility/amenity filters, and live municipal alerts feed.
- **Responder Mobile Field Interface**: High-contrast, large touch-target field screen designed for one-handed operation under stress (`ACCEPT` -> `EN ROUTE` -> `I HAVE ARRIVED (ON SCENE)` -> `PATIENT ASSESSMENT` -> `RESOLVE`).
- **Resource & Shelter Manager**: Live shelter capacity monitoring and supply status tracking (Food, Water, Medical, Backup Power).

### 2. High-Trust Reliability & Offline-First Sync
- **Local Storage Action Queue**: Emergency reports and field status changes are never lost during network blackouts or GPS failures. Actions transition through `PENDING` -> `SYNCING` -> `SYNCED` with automatic exponential backoff retry.
- **Immutable Audit Trail**: Every dispatcher decision, status change, escalation, and alert broadcast is logged to an immutable audit record.

### 3. Inclusive Design & Accessibility (WCAG 2.1 AA)
- **Multi-Modal Status Identifiers**: Never relies on color alone (uses shape + icon + text + priority code).
- **Emergency Accessibility Mode**: 1-click toggle for pure black/yellow high-contrast layout, enlarged typography, and disabled animations.
- **Bilingual Support**: Built-in English and Hindi localization.

### 4. Mathematical Optimization & Free AI Copilot
- **Multi-Criteria Priority Scoring**: Evaluates severity, medical urgency, waiting time, victim count, deterioration risk, and sector scarcity.
- **Explainable Resource Allocation**: Transparently ranks units based on ETA, medical capability (ALS vs BLS), and sector coverage balance.
- **100% Free AI Triage Engine**: Out-of-the-box support for Local Offline NLP (0 API keys / 0 cost), Google Gemini 1.5 Flash Free Tier, Groq Llama 3.1 8B Instant Free Tier, and Ollama Local Open Weights.

---

## Focused Systems Architecture & API Stack

RESQ separates **core systems APIs under your direct control** from **isolated external adapters** (Maps, Weather, Geocoding, Notifications) that fail gracefully without interrupting mission-critical dispatch loops.

```text
                    ┌───────────────┐
                    │   RESQ APP    │
                    │ React + Vite  │
                    └───────┬───────┘
                            │
                     ┌──────▼──────┐
                     │  RESQ API   │
                     │   FastAPI   │
                     └──────┬──────┘
                            │
        ┌───────────────────┼──────────────────┐
        │                   │                  │
        ▼                   ▼                  ▼
   PostgreSQL /        Allocation         WebSocket
     SQLite              Engine             Server
        │             (Hungarian)              │
        │            ┌──────┴──────┐           │
        │            │             │           │
        ▼            ▼             ▼           ▼
   Incidents      Routing       Resource    Live Typed
   Responders     Distance      Ranking      Updates
   Shelters       ETA           Matching   (Pub / Sub)

External Service Adapters (With Graceful Fallbacks)
       │
 ┌─────┼─────┬─────────┐
 ▼     ▼     ▼         ▼
Maps  Weather Push   Storage
```

### RESQ API Stack Breakdown

| API / Service | What RESQ Uses It For | Priority | Implementation Status |
| :--- | :--- | :--- | :--- |
| **Core REST API** | Incidents, responders, fleet resources, shelters, audit | 🔴 **Essential** | ✅ Implemented (FastAPI + SQLAlchemy) |
| **WebSocket API** | Typed live event stream (`incident.created`, `responder.status.updated`, etc.) | 🔴 **Essential** | ✅ Implemented (`ws://localhost:8000/ws/simulation`) |
| **Maps API** | Tactical operations map with CartoDB dark tiles & custom markers | 🔴 **Essential** | ✅ Implemented (Leaflet direct canvas) |
| **Geocoding & Reverse** | Address ↔ Coordinates lookup & automatic sector resolution | 🔴 **Essential** | ✅ Implemented (`/api/geocoding/*`) |
| **Routing API** | Dijkstra / A* ambulance routes & traffic-adjusted ETAs | 🔴 **Essential** | ✅ Implemented (NetworkX router) |
| **Weather API** | Meteorological telemetry & flood/hazard pressure correlations | 🟠 **Important** | ✅ Implemented (`/api/weather/*`) |
| **Push / SMS Redundancy** | Emergency alerts with automatic SMS fallback | 🟠 **Important** | ✅ Implemented (`/api/notifications/*`) |
| **Authentication & RBAC** | JWT/session auth across 5 roles (Commander, Dispatcher, Responder, Mgr, Public) | 🔴 **Essential** | ✅ Implemented (`/api/auth/*`) |
| **Optimization & Free AI** | Multi-criteria scoring & zero-cost 911 transcript triage | 🟡 **Included** | ✅ Implemented (Offline NLP + Hungarian) |

---

## Directory Structure

```text
RESQ/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Header.tsx                          # Universal Header & Role Switcher
│   │   │   ├── PublicPortal/
│   │   │   │   ├── EmergencyReportWizard.tsx       # 4-Step Accessible Emergency Wizard
│   │   │   │   ├── RequestTracker.tsx              # Request Timeline & Status Machine
│   │   │   │   ├── PublicShelterFinder.tsx         # Relief Shelters & Amenity Filter
│   │   │   │   └── PublicAlertsFeed.tsx            # Live Municipal Alerts Feed
│   │   │   ├── CommandCenter/
│   │   │   │   ├── TacticalLeafletMap.tsx          # Multi-Layer Operations Map
│   │   │   │   └── AllocationRecommendationModal.tsx # Transparent Explainable Allocator
│   │   │   ├── ResponderApp/
│   │   │   │   └── ResponderMobileView.tsx         # Large Touch-Target Field Screen
│   │   │   ├── ShelterManager/
│   │   │   │   └── ShelterDashboard.tsx            # Shelter Capacity Operations
│   │   │   ├── AlertManager/
│   │   │   │   └── AlertBroadcastCenter.tsx        # Emergency Broadcast Composer
│   │   │   └── Audit/
│   │   │       └── AuditLogViewer.tsx              # Searchable Immutable Audit Log
│   │   ├── services/
│   │   │   └── offlineSync.ts                      # LocalStorage Queue & Auto-Retry
│   │   ├── i18n/
│   │   │   └── translations.ts                     # English & Hindi Dictionaries
│   │   ├── types/
│   │   │   └── index.ts                            # TypeScript Domain Interfaces
│   │   └── App.tsx
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── core/         - Database settings & configuration
│   │   ├── models/       - SQLAlchemy schemas (Incidents, Responders, Shelters, Alerts, Audit)
│   │   ├── schemas/      - Pydantic v2 validation models
│   │   ├── routing/      - NetworkX Dijkstra/A* routing engine
│   │   ├── optimization/ - Multi-criteria scoring & Hungarian solver
│   │   ├── ml/           - Scikit-learn models & Free AI Copilot
│   │   ├── simulation/   - Real-time simulation orchestrator & state loop
│   │   └── main.py       - FastAPI REST endpoints & WebSockets
│   ├── tests/            - Pytest test suite (15 passing tests)
│   └── requirements.txt
│
├── ARCHITECTURE.md       - System design & state machine documentation
├── ACCESSIBILITY.md      - WCAG 2.1 AA compliance & accessibility guidelines
├── RELIABILITY.md        - Offline sync & failure recovery specification
├── API.md                - REST and WebSocket endpoint documentation
├── SECURITY.md           - RBAC matrix & data protection standards
├── TESTING.md            - Test execution and validation matrix
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Quickstart & Local Development

### 1. Backend Setup (FastAPI)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```
Backend API and interactive documentation will be live at `http://127.0.0.1:8000/docs`.

### 2. Frontend Setup (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
Frontend Web Application will be live at `http://localhost:5173`.

### 3. Run Automated Tests
```powershell
$env:PYTHONPATH="backend"
pytest backend/tests -v
```

---

## License
Apache-2.0. Built for mission-critical public safety and disaster response.
