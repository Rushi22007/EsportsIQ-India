# Live Match Testing and Debugging

## Capture clients
Test consent before capture, start/stop, OS permission revocation, screen rotation, backgrounding, network loss, reconnect and low bandwidth. Desktop tests must confirm only the selected window/region is captured.

## Ingestion
Test invalid/expired/revoked tokens, wrong owner, inactive sessions, oversized/malformed frames, unsupported formats, duplicate/out-of-order sequence numbers, rate limits and backpressure.

## OCR/CV
Create a labelled screenshot set. Measure precision, recall and exact-value accuracy per field. Test resolution, HUD settings, brightness and language variations. Track false detections and confidence calibration; uncertain values must not be treated as verified.

## Dashboard
Test WebSocket reconnect, stale-data warnings, ordering, deduplication, multiple tabs, permission changes and session ownership.

## Predictions
Split training/test data by player and time/tournament. Compare with simple baselines, evaluate calibration/Brier score, check performance across map/phase/sample size and return insufficient-data status when needed.

## Post-match
Test report reproducibility, user corrections, retention expiry, consent revocation and deletion.

## Debug fields
Log request ID, session ID, client version, frame sequence, server receive time, extraction duration, event confidence, WebSocket delivery time and model version. Never log tokens or private raw video in ordinary application logs.
