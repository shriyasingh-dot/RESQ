# RESQ Testing & Validation Matrix

Comprehensive test verification across backend REST APIs, incident state machines, mathematical optimizers, offline sync queues, and frontend accessibility.

---

## 1. Automated Test Suite

Run the full backend test suite:
```powershell
$env:PYTHONPATH="backend"
pytest backend/tests -v
```

### Test Coverage Breakdown:
1. `test_simulation_state`: Validates all KPI telemetry, incident queues, fleet resources, hospital loads, and shelter rosters.
2. `test_incident_lifecycle_and_state_machine`: Verifies full sequence:
   `NEW` -> `ACKNOWLEDGED` -> `TRIAGED` -> `ASSIGNED` -> `EN_ROUTE` -> `ARRIVED` -> `IN_PROGRESS` -> `RESOLVED`.
3. `test_shelters_and_occupancy`: Tests accessible shelter filtering and capacity adjustment.
4. `test_emergency_alerts`: Tests broadcast composer and alert deactivation.
5. `test_audit_logs`: Verifies immutable audit records on state changes.
6. `test_offline_sync_batch`: Tests batch processing of offline queued actions with transaction safety.
7. `test_free_ai_copilot_endpoints`: Tests zero-cost medical NLP extraction.
8. `test_routing_pathfinding`: Tests Dijkstra / A* route evaluation under dynamic traffic conditions.
9. `test_priority_scoring`: Tests multi-criteria prioritization mathematical weights.
10. `test_dispatch_optimization`: Tests Hungarian bipartite allocation optimizer.

---

## 2. Frontend Production Verification

Run the TypeScript typecheck and Vite production build:
```powershell
cd frontend
npm run build
```

---

## 3. Reliability & Accessibility Test Checklist

- [x] **Offline Resilience**: Disconnecting network during emergency report automatically places request into `PENDING` offline queue; reconnecting triggers automatic background batch sync (`SYNCED`).
- [x] **WCAG 2.1 AA Verification**: Shape-based indicators (`◆ P1`, `● P2`, `■ P3`, `○ P4`), pure high-contrast mode, minimum 48px touch targets, and full keyboard navigation.
