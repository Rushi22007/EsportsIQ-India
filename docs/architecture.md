# Architecture
Modular monolith, API first.

```mermaid
flowchart LR
  U[Browser: React] -->|HTTPS JSON| A[FastAPI]
  A --> S[Services]
  S --> R[Repositories]
  R --> D[(PostgreSQL)]
  S --> F[File storage]
  S -.later.-> L[LLM provider]
```

## Backend
```
backend/app/
  api/v1/endpoints/  core/  db/  models/  schemas/
  repositories/  services/  integrations/  workers/  main.py
backend/alembic/  backend/tests/
```
Endpoints validate and authorise, services hold rules, repositories run queries.

## Frontend
```
frontend/src/
  components/  features/  layouts/  pages/  routes/
  services/  hooks/  context/  utils/
```

## Result verification flow
```mermaid
sequenceDiagram
  Organiser->>API: Submit result and scorecard
  API->>DB: Save as Pending
  Admin->>API: Approve or reject
  API->>DB: Update status, write audit log
  API->>DB: Recalculate leaderboard from Approved
```

## Decisions
- One deployable backend: simpler for 2-3 developers.
- No queue or microservices until load requires them.
- Files stored outside the database; the database keeps the path.
- Errors return {"error": {"code", "message"}}.
