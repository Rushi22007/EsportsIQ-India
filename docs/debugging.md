# Debugging
## Method
Reproduce, read the first error, check the browser Console and Network tabs and the server log, change one thing, add a test.

| Problem | Likely cause and fix |
|---|---|
| "does not provide an export named Instagram" | Newer lucide-react has no brand icons; remove them and use other icons or your own SVGs |
| Blank page | Check Console; JSX syntax or import error |
| Styles missing | Confirm App.css is imported |
| Changes not showing | Restart npm run dev |
| CORS error | Add the frontend origin to CORS_ORIGINS; a server crash can also look like this |
| 401 | Token missing or expired |
| 403 | Role or ownership check failed |
| 422 | Read the response body for the invalid field |
| Database connection refused | PostgreSQL service stopped or wrong port |
| "relation does not exist" | Run alembic upgrade head |
| Script activation blocked | Set-ExecutionPolicy -Scope CurrentUser RemoteSigned |
| Port in use | netstat -ano \| findstr :8000 |

## Logging
Log time, request ID, route and status. Never log passwords or tokens.
