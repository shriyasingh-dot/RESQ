# RESQ Security & Role-Based Access Controls

RESQ protects sensitive operational dispatch data, responder locations, and public caller privacy.

---

## 1. Role-Based Access Control (RBAC) Matrix

| Feature / Action | Commander | Dispatcher | Responder | Resource Mgr | Public Citizen |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Report Emergency** | ✓ | ✓ | ✓ | ✓ | ✓ |
| **Track Request Status** | ✓ | ✓ | ✓ | ✓ | ✓ |
| **Find Relieve Shelters** | ✓ | ✓ | ✓ | ✓ | ✓ |
| **View Live Public Alerts** | ✓ | ✓ | ✓ | ✓ | ✓ |
| **Command Operations Center** | ✓ | ✓ | - | - | - |
| **Assign / Override Resources**| ✓ | ✓ | - | - | - |
| **Broadcast Emergency Alerts** | ✓ | ✓ | - | - | - |
| **Update Field Status (Mobile)**| ✓ | ✓ | ✓ | - | - |
| **Adjust Shelter Capacity** | ✓ | - | - | ✓ | - |
| **View Immutable Audit Logs** | ✓ | ✓ | - | - | - |

---

## 2. Privacy & Public Data Protection

- Public users tracking an emergency request can only view the response timeline and assigned unit identifier (e.g. `Unit M-12`). Responder personal phone numbers and internal coordinates are never exposed to public views.
- Public incident submissions sanitize all free-text fields against XSS and injection.

---

## 3. Cryptographic Audit Integrity

Every state mutation, resource allocation, escalation, and alert broadcast is recorded to an append-only `AuditLog` table with timestamp, actor name, actor role, IP address, and transition details.
