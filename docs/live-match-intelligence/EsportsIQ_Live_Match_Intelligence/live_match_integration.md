# Live Match Integrations

## Shared capture contract
Both clients send: `session_id`, short-lived credential, sequence number, UTC capture timestamp, capture source, dimensions, format, payload/stream reference and client version. Server also records receive time.

## Android
Use Kotlin and Android MediaProjection. Require the OS consent prompt, a foreground notification, clear start/stop controls and no audio capture by default. Handle rotation, backgrounding, network changes and OS revocation. Respect secure-window restrictions; never bypass privacy indicators.

## Screen mirroring
A Windows capture agent lets the user select the mirrored window or region. It captures only that target, provides visible status and stop controls, and sends sampled frames to the same API. Do not record the full desktop by default.

## Streaming and reliability
Start with HTTPS sampled-frame uploads and WebSocket results. Add WebRTC through a proven library/gateway only when low-latency continuous media is required. Use bounded queues, idempotent sequence numbers, retry with backoff, stale-frame dropping and monitoring for dropped frames and processing delay.

## Processing
Validate payload; sample frames; run OCR/CV; deduplicate repeated detections; persist raw detection and normalised event separately; route uncertain detections for user confirmation.

## Web dashboard
Create session, select source, pair capture client, display connection/last-frame status, subscribe to authorised WebSocket updates, reconnect with bounded backoff, warn on stale data and revoke credentials on stop.

## MCP
MCP is not part of the capture path. Add a later read-only MCP server with permission-aware tools such as `get_player_match_report`, `get_player_performance_trends` and `get_public_tournament_info`. Reuse the REST service permission layer. Do not expose raw live frames or private streams by default; avoid live tactical advice that could provide unfair in-game advantage.

## Provider selection
Object storage, email, monitoring and hosted inference are optional. Check current pricing, data location, retention and terms before choosing providers. Keep adapters replaceable.
