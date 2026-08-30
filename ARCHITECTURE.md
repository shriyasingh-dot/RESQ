# RESQ Architecture & System Design

RESQ is an emergency operations and resource allocation platform built for high-trust municipal, NGO, hospital network, and disaster-response coordination.

---

## 1. High-Level Architecture Overview

```
                                +-------------------------------+
                                |         PUBLIC USERS          |
                                | (4-Step Report / Tracker /    |
                                |  Shelter Finder / Alerts)     |
                                +---------------+---------------+
                                                |
                                                v
+-------------------------------+   HTTPS / WebSockets   +-------------------------------+
|     COMMAND & DISPATCH OPS    | <====================> |       RESPONDER MOBILE        |
| (Priority Queue / Map /       |                        | (1-Tap Status / Navigation /  |
|  Explainable Allocator)       |                        |  Field Sitrep / Offline Sync) |
+---------------+---------------+                        +---------------+---------------+
                |                                                        |
                +-----------------------+  +-----------------------------+
                                        |  |
                                        v  v
                    +---------------------------------------+
                    |          FASTAPI BACKEND CORE         |
                    |  - Incident State Machine Orchestrator|
                    |  - Multi-Criteria Priority Scorer     |
                    |  - Explainable Resource Allocator     |
                    |  - Free AI Medical Triage Copilot     |
                    |  - Offline Sync Batch Engine          |
                    |  - Real-Time WebSocket Broadcaster    |
                    +-------------------+-------------------+
                                        |
                 +----------------------+----------------------+
                 |                                             |
                 v                                             v
+---------------------------------+           +---------------------------------+
|        RELATIONAL STORAGE       |           |      ROUTING & ML ENGINES       |
| SQLite / PostgreSQL Database    |           | - NetworkX Dijkstra/A* Pathing  |
| - Incidents & Status History    |           | - Hungarian Bipartite Solver    |
| - Responders, Fleet & Hospitals |           | - Scikit-Learn Demand & ED Load |
| - Shelters & Alerts Roster      |           | - Offline Open-Source NLP Engine|
| - Immutable Audit Logs          |           +---------------------------------+
+---------------------------------+
```

---

## 2. Strict Incident State Machine

Every emergency incident in RESQ strictly transitions across validated operational states:

```
[ NEW ]
   │
   ▼
[ ACKNOWLEDGED ]
   │
   ▼
[ TRIAGED ] ──(Calculates P1-P4 Multi-Criteria Score)
   │
   ▼
[ ASSIGNED ] ──(Ranks Resources & Hospital Recommendations)
   │
   ▼
[ EN_ROUTE ] ──(Live Coordinates Trajectory Tracking)
   │
   ▼
[ ARRIVED ]  ──(Responder On Scene Verification)
   │
   ▼
[ IN_PROGRESS ] (Clinical Assessment & Field Care)
   │
   ▼
[ RESOLVED ]  ──(Releases Unit back to Available Pool)
```

- **Special States**:
  - `ESCALATED`: Promoted to Command attention with priority score boost.
  - `CANCELLED`: Caller false alarm or duplicate entry cancellation.
- **Audit Enforcement**: Every status change is automatically written to `incident_status_history` and `audit_logs`.

---

## 3. Mathematical Optimization & Explainability

### Multi-Criteria Incident Priority Scoring
$$\text{Priority Score} = 0.30 S + 0.20 U + 0.15 \log(W + 1) + 0.15 P + 0.10 D + 0.10 C$$
- $S$: Severity Index (Critical: 100, High: 75, Moderate: 50, Low: 25).
- $U$: Medical Urgency rating (1.0 to 10.0 scaled to 0-100).
- $W$: Elapsed waiting time to prevent starvation.
- $P$: Number of affected persons on scene.
- $D$: Clinical deterioration probability factor.
- $C$: Sector resource scarcity factor.

### Transparent Resource Recommendation
Candidate units are evaluated and justified across:
1. **Travel Distance & ETA**: Real-time A* pathing with dynamic traffic multipliers.
2. **Capability Compatibility**: Matching Advanced Life Support (ALS), Basic Life Support (BLS), Trauma, or Heavy Extraction.
3. **Sector Coverage Balance**: Penalizing depletion of last available standby units in a district.
4. **Human Decision Override**: Dispatchers maintain full authority to confirm or override system recommendations.
