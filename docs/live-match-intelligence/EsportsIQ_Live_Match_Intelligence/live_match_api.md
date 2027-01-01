# Live Match API

Base path: `/api/v1`. Require authentication and session ownership checks.

## Session lifecycle
- `POST /live-sessions` create session and select game/source.
- `GET /live-sessions/{id}` get status.
- `POST /live-sessions/{id}/consent` record informed consent.
- `POST /live-sessions/{id}/start` start after consent.
- `POST /live-sessions/{id}/stop` stop and revoke capture credentials.
- `POST /live-sessions/{id}/cancel` cancel pending session.
- `GET /live-sessions/{id}/health` connection health.

## Capture client
- `POST /capture-clients/register`
- `POST /capture-clients/{id}/token` issue short-lived scoped token.
- `POST /capture-clients/{id}/revoke`

## Ingestion
Prototype: `POST /live-sessions/{id}/frames` using multipart/binary frames with sequence number, timestamp and capture metadata. Enforce file size, image format, session state and rate limits.

Later WebRTC signalling:
- `POST /live-sessions/{id}/webrtc/offer`
- ICE exchange endpoint as required by selected gateway.

## Live results
- `GET /live-sessions/{id}/events`
- `GET /live-sessions/{id}/metrics`
- `GET /live-sessions/{id}/predictions`
- `WS /ws/live-sessions/{id}`

WebSocket event types: `session.status`, `stream.health`, `match.event.detected`, `metric.updated`, `prediction.updated`, `processing.warning`, `session.completed`.

Example:
```json
{
  "type": "metric.updated",
  "session_id": "uuid",
  "sequence": 184,
  "occurred_at": "2027-01-01T08:30:00Z",
  "data": {
    "metric": "visible_kills",
    "value": 3,
    "confidence": 0.94,
    "source": "ocr_hud",
    "verification_status": "detected"
  }
}
```

## Post-match
- `POST /live-sessions/{id}/finalise`
- `POST /live-sessions/{id}/replay-assets`
- `GET /live-sessions/{id}/report`
- `POST /live-sessions/{id}/feedback`
- `DELETE /live-sessions/{id}/assets/{asset_id}`

## Errors
401 unauthenticated; 403 ownership/consent failure; 404 unknown session; 409 invalid state; 413 oversized frame; 415 unsupported media; 422 invalid metadata; 429 rate limit.

WebSocket connections must re-check session access. Never expose another player's private stream or raw frames.
