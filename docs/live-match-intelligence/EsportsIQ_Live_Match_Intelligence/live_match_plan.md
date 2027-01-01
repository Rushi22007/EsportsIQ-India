# Live Match Development Plan

## Phase 0 — feasibility and UX (1 week)
Validate visible BGMI HUD fields, Android capture constraints, consent/retention, and desktop mirrored-window capture. Record which signals are actually extractable.

## Phase 1 — replay-first extraction (1–2 weeks)
Upload replay/video or screenshots; build frame sampling, OCR, CV, manual correction and a post-match report. Measure extraction accuracy on labelled examples.

## Phase 2 — live session foundation (1–2 weeks)
Implement sessions, consent, source selection, scoped capture tokens, sampled-frame ingestion, WebSocket updates, health and reconnect.

## Phase 3 — metrics/dashboard (1–2 weeks)
Build event timeline, metric snapshots, trends, source/confidence labels and reports from persisted events.

## Phase 4 — baseline predictions (1–2 weeks)
Create rule-based estimates and data sufficiency checks. Train ML only after labelled completed matches exist. Evaluate calibration and compare predictions with actual outcomes.

## Phase 5 — Android app (2–3 weeks)
Kotlin + MediaProjection, OS consent, foreground notification, start/stop, low-rate frame sampling, retry/backoff and battery/thermal tests.

## Phase 6 — desktop capture agent (1–2 weeks)
User-selected mirrored window/region, visible capture status, start/stop, shared ingestion protocol and reconnect handling.

## Phase 7 — pilot hardening (1–2 weeks)
Permission, privacy, latency, network loss, retention, deletion, model calibration and opt-in pilot tests.

## Team split
- Developer A: FastAPI, database, WebSocket and security.
- Developer B: React dashboard, charts and reports.
- Developer C/shared: Android/desktop capture and OCR/CV.

## Budget
With the ₹25,000 project ceiling, develop locally first. Begin with replay analysis and low-rate snapshots. Avoid paid GPU/media infrastructure or LLM usage until benchmarks prove a need. A 12–16 week part-time schedule may be more realistic if Android and computer vision are new to the team.

## Acceptance criteria
Both capture modes can start/stop with consent; data is private; frames/events are timestamped; dashboard shows source/confidence; predictions show uncertainty or insufficient-data status; reports reproduce stored events; deletion works; no gameplay automation or game-memory access.
