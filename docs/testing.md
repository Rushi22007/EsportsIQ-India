# Testing
| Level | Tool | Covers |
|---|---|---|
| Unit | Pytest, Vitest | Statistics, points, validation |
| API | Pytest with a separate test database | Endpoints, permissions |
| Component | React Testing Library | Forms, states |
| Manual | Phone and desktop browsers | Layout, full journeys |

## Must-pass cases
- Duplicate email rejected
- Client cannot set its own role
- User cannot edit another team or profile
- Pending and rejected results never affect the leaderboard
- Expired and reused refresh tokens rejected
- Oversized or wrong-type upload rejected
- Average with zero matches does not crash

## Commands
```powershell
cd backend; pytest
cd ..\frontend; npm run build
```
Frontend tests need Vitest installed and a "test" script, then `npm test`.

## Release gate
All tests pass, build succeeds, no secrets in Git, backup restore tested.
