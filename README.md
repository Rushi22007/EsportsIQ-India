# EsportsIQ India

**Play Smarter. Rise Higher.**

EsportsIQ India is an AI-powered esports intelligence platform designed to help players, teams, coaches, scouts, and tournament organisers make better data-driven decisions. The first release focuses on **Battlegrounds Mobile India (BGMI)**, with support for additional esports titles planned for later phases.

> **Project status:** In development · **Initial game:** BGMI · **Architecture:** API-first modular monolith

---

## 1. Project Vision

Build a trusted esports analytics ecosystem for India that turns match data and player performance evidence into useful insights, training recommendations, and competitive intelligence.

## 2. Users and Dashboards

| User role | Main capabilities |
|---|---|
| Player | Profile, match history, performance analytics, AI Coach and training |
| Team Manager | Roster, invitations, team management and team analytics |
| Coach / Captain | Player reviews, team performance and practice planning |
| Tournament Organiser | Tournament creation, registrations, schedules and results |
| Scout | Discovery and comparison of consented public player profiles |
| Admin | User and role management, verification, moderation and audit logs |
| Community Member | Discussions, updates and community engagement |

## 3. Core Features

- **Player analytics** — match history, performance trends and improvement insights.
- **AI Coach** — evidence-based feedback and training recommendations.
- **Live Match Intelligence** — consent-based gameplay screen capture and analysis, subject to device and platform restrictions.
- **Post-Match Analysis** — match timeline, detected events, performance metrics and reports.
- **Team management** — roster management, player invitations and team analytics.
- **Tournament management** — registrations, schedules, match results and standings.
- **Scouting** — discovery and comparison of consented, publicly available player profiles.
- **Community** — esports discussions, updates and engagement.
- **Administration** — account management, verification, moderation and audit logs.

## 4. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Routing | React Router |
| API client | Axios |
| Icons and charts | Lucide React, Recharts |
| Backend | Python, FastAPI |
| ORM and validation | SQLAlchemy, Pydantic |
| Database migrations | Alembic |
| Database | PostgreSQL |
| Computer vision and processing | OpenCV, Python |
| Real-time updates | WebSockets |
| Backend testing | Pytest |
| Frontend testing | Vitest, React Testing Library |

Optional infrastructure such as Redis and object storage can be introduced when actual usage requires it. The initial development setup should remain lightweight.

## 5. High-Level System Architecture

```mermaid
flowchart TB
    U[Players / Teams / Coaches / Scouts / Organisers]
    FE[React + Vite Web Application]
    API[FastAPI Backend]
    AUTH[Authentication and Role Access]
    MOD[Modular Application Services]
    DB[(PostgreSQL)]
    CAP[Consent-based Capture Clients<br/>Android / PC]
    PROC[OCR and OpenCV Processing]
    ANA[Analytics and Prediction Engine]
    WS[WebSocket Updates]
    REP[Dashboards and Match Reports]

    U --> FE
    FE -->|HTTPS REST| API
    FE <-->|Live updates| WS
    API --> AUTH
    AUTH --> MOD
    MOD <--> DB
    CAP -->|Authenticated sampled frames| API
    API --> PROC
    PROC --> DB
    DB --> ANA
    ANA --> DB
    ANA --> WS
    DB --> REP
    WS --> FE
```

### Architecture principles

- API-first modular monolith for the first release.
- PostgreSQL is the source of truth for structured application data.
- REST APIs handle normal application operations.
- WebSockets deliver live session and metric updates.
- Capture clients send data only after explicit user consent and authentication.
- OCR/computer-vision outputs retain confidence and source provenance.
- Predictions are optional and are displayed only when data is sufficient.

## 6. Main Workflows

### 6.1 Account registration and BGMI profile linking

```mermaid
flowchart TD
    A[Open EsportsIQ India] --> B[Create EsportsIQ Account]
    B --> C[Enter Email and Password]
    C --> D[Verify Email OTP]
    D --> E{OTP valid?}
    E -- No --> F[Retry within security limits]
    F --> D
    E -- Yes --> G[Create Player Profile]
    G --> H[Enter BGMI Character ID, IGN and Region]
    H --> I[Separate Profile Ownership Verification]
    I --> J[Linked Profile / Verification Status]
    J --> K[Player Dashboard]
```

EsportsIQ accounts are separate from BGMI accounts. Never request or store a user's BGMI password. A Character ID alone does not prove account ownership.

### 6.2 Match analysis workflow

```mermaid
flowchart TD
    A[Player starts a match analysis session] --> B[Review capture notice and consent]
    B --> C{Consent granted?}
    C -- No --> D[Do not capture]
    C -- Yes --> E[Start Android or PC capture client]
    E --> F[Send authenticated sampled frames]
    F --> G[Validate session and capture source]
    G --> H[OCR / OpenCV processing]
    H --> I[Store detected events and confidence]
    I --> J[Calculate supported metrics]
    J --> K[Update dashboard through WebSocket]
    K --> L[End session]
    L --> M[Generate post-match report]
    M --> N[Player reviews and corrects results]
```

### 6.3 Analytics data pipeline

```mermaid
flowchart LR
    A[Match submissions / Capture frames / Tournament results]
    --> B[Ingestion API]
    --> C[Validation and Normalisation]
    --> D[Event and Metric Processing]
    --> E[(PostgreSQL)]
    E --> F[Aggregation and Feature Engineering]
    F --> G[Analytics and Baseline Models]
    G --> H[API Response]
    H --> I[React Charts and Reports]
```

## 7. Analytics and Performance Metrics

EsportsIQ should provide understandable metrics rather than relying on one score. Metrics must be calculated from available, validated data and should show their sample size and time period.

### 7.1 Player-level metrics

| Metric | Meaning | Example calculation / note |
|---|---|---|
| Matches played | Number of recorded matches | Count of valid match records |
| Kills | Recorded eliminations | Sum of verified kill events |
| K/D ratio | Kills relative to deaths | Total kills ÷ total deaths; define handling of zero deaths |
| Average damage | Average damage per match | Total recorded damage ÷ matches with damage data |
| Win rate | Share of matches won | Wins ÷ completed matches × 100 |
| Top-N rate | Share of matches finishing in a selected placement range | Top-N finishes ÷ completed matches × 100 |
| Average placement | Average final placement | Mean placement across valid completed matches |
| Survival time | Time survived in a match | Use only when reliable timestamps are available |
| Consistency | Variation in performance across matches | Use a clearly documented measure, such as standard deviation |
| Trend | Change over time | Compare equivalent recent and previous match windows |

### 7.2 Team-level analytics

- Team win rate and placement distribution.
- Average team kills and damage, when supported by reliable data.
- Player contribution comparison.
- Match-to-match consistency.
- Practice attendance and review completion, if users record these.
- Tournament results and progression.

### 7.3 Live and post-match analytics

Potential visible signals include match phase/timer, kill count, selected HUD values, knock/finish notifications and team status. Availability depends on screen layout, capture quality and validation.

The platform must not claim hidden opponent information, exact movement paths, aim quality or communication quality unless a validated and permitted source supports those claims.

### 7.4 Prediction and confidence

Potential future estimates:

- Probability of reaching a selected placement band.
- Survival-to-next-phase estimate.
- Engagement-risk estimate based on observed, validated signals.
- Player performance trajectory.

Predictions must:
1. Be labelled as estimates, not guarantees.
2. Show confidence, sample size and model version where applicable.
3. Be evaluated against actual outcomes.
4. Return **“Insufficient data”** when evidence is inadequate.
5. Avoid presenting correlation as causation.

## 8. Dashboard Analytics Visuals

The React dashboard may use Recharts to display:

| Visual | What it communicates |
|---|---|
| KPI cards | Matches, wins, kills, average damage and win rate |
| Line chart | Performance trend across recent matches |
| Bar chart | Kills or damage by match |
| Area chart | Cumulative or rolling performance trend |
| Donut chart | Placement distribution |
| Radar chart | Selected comparable player metrics, with clear scale definitions |
| Table | Match history, results and data-quality status |
| Timeline | Detected match events with timestamps and confidence |

**Illustrative dashboard layout (not real player data):**

```text
+-------------------------------------------------------------------+
| PLAYER OVERVIEW                                                   |
| Matches: --   Wins: --   Kills: --   Avg Damage: --   Win Rate: -- |
+-----------------------------------+-------------------------------+
| PERFORMANCE TREND                 | PLACEMENT DISTRIBUTION        |
|           line chart              |          donut chart          |
|                                   |                               |
+-----------------------------------+-------------------------------+
| MATCH-BY-MATCH PERFORMANCE        | RECENT MATCH HISTORY          |
|           bar chart               | Date | Placement | Status     |
|                                   | ...                           |
+-----------------------------------+-------------------------------+
```

No sample values are presented as actual results. Empty states should explain when data has not yet been connected or submitted.

## 9. Data Quality and Metric Governance

- Keep the source of each match record: user submission, organiser result, or consented capture.
- Distinguish verified, user-submitted, and automatically detected values.
- Store detection confidence and processing/model version.
- Do not silently overwrite conflicting match results; retain correction history.
- Exclude incomplete or invalid records from calculations where appropriate.
- Display the number of matches included in each metric.
- Document formulas, time windows and edge-case handling.
- Provide a way for users to flag incorrect match data.

## 10. Planned Repository Structure

```text
EsportsIQ-India/
├── frontend/
│   ├── public/
│   └── src/
│       ├── assets/
│       ├── components/
│       ├── pages/
│       ├── layouts/
│       ├── services/
│       ├── hooks/
│       └── routes/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   └── workers/
│   ├── tests/
│   └── requirements.txt
├── docs/
├── .gitignore
└── README.md
```

This is the planned structure; directories and modules will be added as implementation progresses.

## 11. Getting Started

### Prerequisites

- Git
- Node.js and npm
- Python 3.11 or a compatible supported version
- PostgreSQL (local installation or hosted database)

### Clone the repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd EsportsIQ-India
```

### Frontend setup

```bash
cd frontend
npm install
npm run dev
```

### Backend setup

Open a separate terminal:

```bash
cd backend
python -m venv .venv
```

Activate the environment on Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

Install dependencies after `requirements.txt` has been created:

```bash
pip install -r requirements.txt
```

Run the FastAPI development server once the application entry point is available:

```bash
uvicorn app.main:app --reload
```

Keep local environment variables in an untracked `.env` file. **Never commit passwords, API keys, database credentials, OTP secrets, or other private configuration.**

## 12. Privacy, Security, and Responsible Analysis

- EsportsIQ accounts are separate from BGMI accounts. Never ask for a BGMI account password.
- Linking a game profile requires appropriate public profile details and a separate ownership-verification process.
- Live capture must be explicitly started by the user, clearly visible and revocable.
- Capture and analysis must respect Android permissions, game/platform terms and applicable privacy requirements.
- Do not use game-memory reading, process injection, packet manipulation, automated gameplay, aim assistance or anti-cheat circumvention.
- Predictions are estimates, not guarantees. Show evidence, confidence and data limitations.

## 13. Development Roadmap

1. Repository setup and project foundation.
2. Authentication, user profiles and role-based access.
3. Player dashboard and match-history foundation.
4. Team and tournament management.
5. Match data processing and post-match analytics.
6. Live capture proof of concept with explicit user consent.
7. Analytics, coaching insights and carefully evaluated predictions.
8. Testing, security hardening and pilot release.

## 14. Testing Strategy

- **Backend:** Pytest for API, service, validation, permission and metric-calculation tests.
- **Frontend:** Vitest and React Testing Library for components and user flows.
- **Integration:** Test authentication, database operations, capture-session lifecycle and WebSocket updates.
- **Analytics:** Test formulas, missing values, zero-denominator cases, duplicate matches and invalid records.
- **Security:** Test role access, ownership checks, consent revocation, token expiry and rate limits.

## 15. Contributing

This repository is currently under active development by a small project team. Coordinate changes through branches and pull requests. Do not commit generated files, local databases, credentials or personal capture data.

---

**EsportsIQ India — Play Smarter. Rise Higher.**
