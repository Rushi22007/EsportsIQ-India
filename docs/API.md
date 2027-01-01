# API Contract
Base: /api/v1. JSON. Auth: `Authorization: Bearer <access token>`.
Lists accept ?page=1&page_size=20 (max 100).

| Method and path | Access |
|---|---|
| POST /auth/register, /auth/login | Public |
| POST /auth/refresh, /auth/logout | Refresh cookie |
| POST /auth/forgot-password, /auth/reset-password | Public |
| GET /auth/me | Signed in |
| GET, PUT /players/me | Player |
| GET /players/{id}, /players/{id}/matches | Public if profile is public |
| GET /players/{id}/analytics | Owner, their coach, admin |
| GET /teams, /teams/{id} | Public |
| POST /teams | Player, manager |
| POST /teams/{id}/invitations | Team manager |
| POST /invitations/{id}/accept | Invited player |
| DELETE /teams/{id}/members/{player_id} | Manager, or self |
| GET /teams/{id}/analytics | Team staff |
| GET /tournaments, /tournaments/{id}, /tournaments/{id}/matches | Public |
| POST /tournaments | Organiser |
| POST /tournaments/{id}/register | Team manager |
| POST /tournaments/{id}/matches | Owning organiser |
| POST /matches/{id}/result | Owning organiser |
| POST /matches/{id}/verify | Admin |
| GET /leaderboards/{game} | Public |
| GET /coach/insights/{player_id} | Owner, their coach |
| POST /coach/training-plan | Player |
| POST /partnership-enquiries | Public, rate limited |

## Example
POST /auth/register
```json
{"email":"player@example.com","password":"a-long-passphrase","display_name":"Nova","date_of_birth":"2005-04-12"}
```
201 returns {"id","email","roles":["player"]}. Any role field sent by the client is rejected.

## Status codes
200, 201, 204, 400, 401 (not signed in), 403 (not allowed), 404, 409 (duplicate), 422 (invalid), 429 (too many requests).

## Phase 2
Coach chat, match analysis, training progress, advertisement and campaign endpoints.
