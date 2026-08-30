# RESQ: AI Emergency Resource Allocation & Response Intelligence Platform

RESQ is an intelligent emergency-response simulation, forecasting, and decision-support platform designed to help operations control centers prioritize incidents, allocate ambulances, select optimal destination hospitals, and dynamically position fleet assets under real-time constraints.

---

## System Architecture

```text
                    RESQ PLATFORM
                         │
        ┌────────────────┼─────────────────┐
        ↓                ↓                 ↓
   Incident Engine   Fleet Engine    Hospital Engine
        │                │                 │
        └────────────────┼─────────────────┘
                         ↓
                Decision Engine
                         │
       ┌─────────────────┼──────────────────┐
       ↓                 ↓                  ↓
   ML Models        Optimization        Routing Engine
       │                 │                  │
       └─────────────────┼──────────────────┘
                         ↓
                  Simulation Engine
                         │
                         ↓
                  Real-Time Engine
                         │
                         ↓
                     Frontend
```

---

## Core Engines & Mathematical Rules

### 1. Incident Prioritization Engine
Each incident is assigned a Priority Score from `0` to `100` dynamically during updates:
```text
Priority Score = 
  0.30 * Severity
  + 0.20 * Medical Urgency
  + 0.15 * Waiting Time
  + 0.15 * Affected Population
  + 0.10 * Predicted Deterioration
  + 0.10 * Resource Scarcity
```
- **Severity**: Critical (100), High (75), Moderate (50), Low (25).
- **Urgency**: Scaled medical urgency score (1-10) multiplied by 10.
- **Waiting Time**: Logarithmic growth to reward long-waiting incidents to prevent starvation.
- **Scarcity**: Dynamically calculated based on the count of idle available ambulances in the incident's sector.

### 2. Ambulance Assignment Engine (Multi-Objective Optimization)
Matches available fleet to pending incidents using bipartite matching (via SciPy's `linear_sum_assignment` Hungarian solver).
The objective function minimizes:
```text
Min: 0.50 * TravelETA + 0.20 * CapabilityMismatch + 0.30 * DistrictCoverageRisk
```
- **TravelETA**: Path travel time calculated dynamically.
- **Capability Mismatch**: Large penalty for sending BLS to critical cases, moderate penalty for wasting ALS on minor cases.
- **District Coverage Risk**: High penalty if assigning the ambulance leaves its home sector with zero standby vehicles.

### 3. Hospital Selection Engine
Ranks candidate hospitals for transport:
```text
Score = 0.40 * ETA + 0.25 * EDLoad + 0.15 * ICUBeds + 0.20 * TraumaMatch
```
- Ensures critical trauma cases are steered towards High Trauma centers, while redirecting minor incidents to community clinics to avoid ER congestion.

### 4. Graph Routing Engine
Constructs a grid-like coordinate network using `networkx`. Implements Dijkstra/A* pathing, evaluating edge weights dynamically based on:
- Distance (Haversine formula).
- Speed limits (50 km/h for Avenues, 30 km/h for Streets).
- Dynamic traffic level multiplier (Normal: 1x, Heavy: 2.5x, Congested: 4.0x).
- Weather delay factors (Sunny: 1x, Rainy: 1.2x, Snowy: 1.6x).

### 5. Machine Learning Models (100% Free & Open Source)
- **Demand Forecaster**: Random Forest Regressor predicting cases/district in 30, 60, and 120-minute windows.
- **ETA Translator**: Linear Regression adjusting geographical paths with weather and traffic delays.
- **Hospital Load Forecast**: Ridge Regression forecasting ED load changes over a 90-minute timeline.
- **Severity Classifier**: Random Forest Classifier evaluating dispatch urgency signals.

### 6. Free AI Emergency Copilot & Triage Suite
RESQ comes with a zero-cost AI triage and dispatch explainability suite that supports **100% free AI models** out of the box:
| AI Model / Engine | Type | Cost | Keys Required? | Capability |
| :--- | :--- | :--- | :--- | :--- |
| **Local Offline NLP** | Local Open Source | **Free ($0.00)** | **None** | Instant zero-latency triage, urgency extraction & scene hazard classification. |
| **Google Gemini 1.5 Flash** | Cloud Free Tier | **Free ($0.00 / 15 RPM)** | Optional free key | Deep multimodal clinical comprehension of 911 audio/text streams. |
| **Groq Llama 3.1 8B Instant** | Cloud Free Tier | **Free ($0.00 / 30 RPM)** | Optional free key | Ultra-low latency (<300ms) open-weights LLM inference. |
| **Ollama Local (Llama 3 / Mistral)** | Local Open Source | **Free ($0.00)** | **None** | Fully private, offline open weights running on local CPU/GPU. |

- **Emergency 911 Call Audio/Text Comprehension**: Parses unstructured caller descriptions into structured urgency, victim count, suggested EMS unit (ALS vs BLS), scene hazards, and dispatcher first-aid checklists.
- **Explainable Dispatch & Clinical SBAR Handoff**: Auto-generates Situation-Background-Assessment-Recommendation transfer summaries for receiving hospital emergency departments.
- **One-Click Live Deployment**: Feeds directly into the Hungarian multi-objective optimization engine for instant ambulance dispatch on the command center map.

---

## Directory Structure

```text
resq/
│
├── frontend/
│   ├── src/
│   │   ├── components/  - shared layout elements
│   │   ├── index.css    - custom dark-theme canvas maps and filters
│   │   ├── App.tsx      - command center, ML labs, benchmarking tabs
│   │   └── main.tsx
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── core/         - database and project settings
│   │   ├── models/       - SQLAlchemy SQLite tables
│   │   ├── schemas/      - Pydantic validation models
│   │   ├── routing/      - NetworkX routing and path calculations
│   │   ├── optimization/ - prioritizing and assignment matchers
│   │   ├── ml/           - scikit-learn training and prediction labs
│   │   ├── simulation/   - tick lifecycle state loops
│   │   └── main.py       - FastAPI routers and websocket endpoints
│   ├── tests/            - Pytest suite
│   └── requirements.txt
│
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Local Development Setup

### Backend (Python 3.13 / 3.14)
1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create a virtual environment and activate it:
   ```bash
   python -m venv .venv
   # On Windows:
   .venv\Scripts\activate
   # On macOS/Linux:
   source .venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Run tests:
   ```bash
   python -m pytest tests/
   ```
5. Start the FastAPI server:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```

### Frontend (Node.js)
1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite React development server:
   ```bash
   npm run dev
   ```
4. Open your browser and navigate to `http://localhost:5173`.

---

## Running with Docker Compose
You can launch both services together with one command:
```bash
docker-compose up --build
```
- Frontend will be accessible at `http://localhost:3000`
- Backend API docs will be at `http://localhost:8000/docs`
