# Live Match Intelligence Architecture

## Scope
EsportsIQ supports both Android companion capture and PC screen-mirroring capture, plus live and post-match analysis. BGMI is the first supported game.

## Architecture
```text
Android MediaProjection app ----                                 +--> Authenticated capture client
PC mirror capture agent --------/             |
                                      FastAPI session API
                                               |
                               Sampled-frame HTTPS ingestion
                               (WebRTC gateway in later phase)
                                               |
                                     OCR / OpenCV workers
                                               |
                                   Normalised event pipeline
                                      /               \
                              PostgreSQL          Object storage
                           events/metrics          frames/clips
                                      \               /
                                      Analytics + prediction
                                               |
                                      WebSocket gateway
                                               |
                                      React live dashboard
                                               |
                                      Post-match report
```

## MVP design
Start with a modular monolith: React/Vite, FastAPI, PostgreSQL, sampled-frame ingestion and WebSocket updates. Avoid deploying a complex SFU, Redis or GPU workers until measurements justify them. Use low-rate, low-resolution frames for the first prototype.

## Capture methods
**Android:** Kotlin app using Android MediaProjection, explicit OS consent, foreground-service notification, visible start/stop controls, no audio by default, and respect for secure-window restrictions.

**Screen mirroring:** User mirrors the phone to Windows PC, selects the mirrored window/region in a desktop capture agent, then starts/stops capture. Do not capture unrelated windows or notifications.

The browser website cannot directly read another mobile app's screen. A companion app or desktop capture agent is required.

## Processing flow
1. Player creates a session and grants informed consent.
2. Capture client receives a short-lived, session-scoped credential.
3. Client sends timestamped frames and sequence numbers.
4. Backend validates ownership, session state, format, size and rate.
5. OCR/CV extracts visible HUD values and event candidates.
6. Normalised events store source frame, confidence and extractor version.
7. Metrics and predictions update when evidence is sufficient.
8. WebSocket sends compact updates to the authorised dashboard.
9. Persisted events power the post-match report.

## Extractable signals
Potentially visible signals include match timer/phase, kill count, selected HUD values, visible knock/finish notifications, team status and final summary. Exact movement paths, aim quality, communication quality and hidden opponent state must not be claimed without a validated source.

## Predictions
Start with rules and statistical baselines. Later train calibrated models on completed, verified matches. Candidate outputs: survival-to-next-phase estimate, top-N placement probability, engagement-risk category and performance trajectory. Show uncertainty, data sufficiency, last update and model version. Return “insufficient data” when appropriate.

## Dashboard
Show session status, capture source, current observed metrics, event timeline, trends, prediction cards, confidence, data coverage, last frame time and stop control. Visually distinguish observed, inferred and verified data.

## Fair-play boundary
No game-memory reading, process injection, packet manipulation, automated gameplay, aim assistance, anti-cheat circumvention or in-game tactical overlays. Keep analysis in a separate companion/web interface and follow game/platform terms.
