# RESQ Reliability & Offline-First Synchronization

Emergency operations frequently experience infrastructure breakdowns, network congestion, GPS blackouts, or server connectivity interruptions. RESQ guarantees that **no emergency request or field status update is ever lost**.

---

## 1. Offline Action Queue Architecture

```
[ User Action / Status Update ]
               │
               ▼
   [ Network Available? ]
        ├── YES ──► POST /api/incidents or /api/responders
        │
        └── NO  ──► Enqueue into LocalStorage Action Queue
                         │
                         ▼
             [ Action State: PENDING ]
                         │
                         ▼
             [ Online Event Detected ]
                         │
                         ▼
             [ Batch Sync: POST /api/sync/batch ]
                         │
                         ├── Success: Remove from Queue (SYNCED)
                         └── Failure: Exponential Backoff Retry (FAILED)
```

---

## 2. Idempotency & Conflict Handling

1. **Client ID Tracking**: Every offline action generates a unique `client_id` (e.g. `offline-17250000-xyz`).
2. **Server De-duplication**: The batch sync processor (`/api/sync/batch`) processes actions within database transactions.
3. **Optimistic UI Updates**: The responder or reporting user receives immediate local UI confirmation while offline.
4. **Transparent Status**: The universal header immediately displays:
   `OFFLINE (X queued actions)` with a manual `Sync Now` button when connectivity returns.

---

## 3. Graceful Failure Modes

- **Database Offline**: Local SQLite fallback.
- **External Map Tiles Offline**: Fallback coordinate canvas grid with local cached sector maps.
- **GPS Unavailable**: Manual coordinate input and landmark street search.
- **AI Service Offline**: Automatic instant fallback to Local Heuristic NLP Engine ($0.00 cost, zero network dependencies).
