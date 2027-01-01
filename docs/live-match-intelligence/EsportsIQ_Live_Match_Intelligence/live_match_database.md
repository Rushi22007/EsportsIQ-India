# Live Match Database Additions

Extends the core EsportsIQ `database.md`.

## Tables

### match_analysis_sessions
`id UUID PK`, `player_id FK`, `game_id FK`, optional `match_id FK`, `capture_source` (`android`, `screen_mirror`, `replay_upload`), `status` (`created`, `consent_pending`, `connecting`, `live`, `processing`, `completed`, `failed`, `cancelled`), `started_at`, `ended_at`, `client_version`, minimal `device_metadata JSONB`, timestamps.

### capture_consents
`id`, `session_id FK`, `user_id FK`, `purpose`, `consent_text_version`, `granted_at`, `revoked_at`, `capture_audio` default false, `retention_policy_code`, `consent_source`.

### capture_streams
`id`, `session_id FK`, `source_type`, `connection_status`, `started_at`, `ended_at`, `last_frame_at`, `frames_received`, `frames_dropped`, `avg_ingest_latency_ms`, `error_code`.

### captured_assets
`id`, `session_id FK`, `storage_key`, `asset_type` (`frame`, `clip`, `replay`), `mime_type`, `size_bytes`, `captured_at`, `retention_expires_at`, `access_status`.

### detected_match_events
`id`, `session_id FK`, optional `match_id FK`, `event_type`, `event_time_ms`, optional `source_frame_id FK`, `raw_detection JSONB`, `normalised_value JSONB`, `confidence NUMERIC(5,4)`, `extractor_version`, `verification_status` (`detected`, `user_confirmed`, `organiser_verified`, `rejected`), `created_at`.

### match_metric_snapshots
`id`, `session_id FK`, `captured_at`, `metric_key`, `metric_value JSONB`, `source_quality`, `sample_count`, `calculation_version`.

### match_predictions
`id`, `session_id FK`, `prediction_type`, `predicted_value JSONB`, nullable `confidence`, `model_version`, `feature_window_start`, `feature_window_end`, `data_sufficiency`, `generated_at`, nullable `actual_outcome JSONB`.

### match_analysis_reports
`id`, `session_id FK`, `report_version`, `summary JSONB`, `coverage_summary JSONB`, `generated_at`, `visibility`, `status`.

Optional `capture_client_devices` can manage trusted clients using token hashes and revocation timestamps; avoid persistent hardware identifiers.

## Constraints and indexes
- Index sessions by `(player_id, started_at DESC)`.
- Index events by `(session_id, event_time_ms)`.
- Index predictions and snapshots by session and time.
- Unique `(session_id, report_version)`.
- Confidence must be between 0 and 1.
- Enforce session state transitions in services.
- Add retention-expiry indexes.
- Preserve raw detection payloads and provenance; corrections should create new verification records rather than silently overwriting data.

## Privacy
Raw frames should have short default retention. Derived metrics may be retained longer only with a documented purpose and consent. Support consent revocation, deletion requests and backup expiry.
