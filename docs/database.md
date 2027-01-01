# Database (PostgreSQL)
Conventions: UUID primary keys, created_at and updated_at (timestamptz, UTC), foreign keys, Alembic migrations only.

## MVP tables
| Table | Main columns |
|---|---|
| users | email (unique), password_hash, is_active, date_of_birth |
| roles | name (unique) |
| user_roles | user_id, role_id (unique pair) |
| refresh_tokens | user_id, token_hash, expires_at, revoked_at |
| consent_records | user_id, type, version, granted_at, guardian_ref |
| players | user_id (unique), display_name, visibility |
| games | code (unique), name, active |
| player_game_profiles | player_id, game_id, game_uid, role (unique game_id+game_uid) |
| teams | name, game_id, owner_id |
| team_members | team_id, player_id, team_role, joined_at, left_at |
| team_invitations | team_id, player_id, status, expires_at |
| tournaments | organiser_id, game_id, name, format, status, starts_at, rules |
| tournament_registrations | tournament_id, team_id, status (unique pair) |
| matches | tournament_id, number, map, scheduled_at |
| match_submissions | match_id, submitted_by, source, raw (jsonb), file_path, status, reviewer_id, reviewed_at |
| player_match_stats | submission_id, player_id, eliminations, damage, assists, survival_seconds, placement |
| dispute_records | submission_id, raised_by, reason, status |
| audit_logs | actor_id, action, entity, entity_id, details (jsonb) |

## Relationships
```mermaid
erDiagram
  USERS ||--o| PLAYERS : has
  PLAYERS ||--o{ TEAM_MEMBERS : joins
  TEAMS ||--o{ TEAM_MEMBERS : includes
  TOURNAMENTS ||--o{ MATCHES : contains
  MATCHES ||--o{ MATCH_SUBMISSIONS : receives
  MATCH_SUBMISSIONS ||--o{ PLAYER_MATCH_STATS : holds
```

## Rules
- status: pending, approved, rejected, disputed.
- Only approved submissions feed rankings; one approved submission per match (partial unique index).
- Index: email, game_uid, match_id, player_id, status.

## Later tables
permissions, data_verifications, gameplay_videos, detected_events, skill_assessments, training_plans, training_activities, coach_conversations, coach_messages, team_practice_sessions, practice_attendance, advertisements, sponsorship_campaigns, ad_impressions, ad_clicks, notifications, data_submissions.

## Backups
Daily dump, keep 7 days, test a restore monthly.
