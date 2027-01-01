# Integrations
| Service | Purpose | Phase | Status |
|---|---|---|---|
| Email (SMTP) | Verification, reset | P1 | Provider to choose |
| File storage | Scorecards | P1 | Local in development, object storage in production |
| LLM API | Coaching text | P2 | Paid, needs approval |
| Analytics | Traffic | P2 | Needs consent notice |
| Ad network | Revenue | P2 | After real content and traffic |
| Payment gateway | Premium, fees | P3 | After legal review |
| Game data | Match import | P3 | Only if officially permitted |

## Rules
- One adapter per service in app/integrations/.
- Keys in environment variables.
- Set timeouts, retry safely, log failures without personal data.
- The site must keep working if an optional service is down.
- Do not scrape games or invent APIs.
