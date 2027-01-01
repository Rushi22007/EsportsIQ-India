# EsportsIQ India

**Play smarter. Rise higher.**

EsportsIQ India is a BGMI-focused esports intelligence MVP for player analytics, match insights, AI-assisted coaching, team and roster management, tournament tracking, scouting, and consent-based live sessions. The current app uses clearly illustrative demo data; it does not connect to official BGMI services or provide real AI/video analysis.

## Stack

- React, Vite, and Tailwind CSS
- Python and FastAPI
- PostgreSQL and WebSockets are planned for persistent/live analytics; this MVP serves sample data from the API and does not persist match records.

## Run locally

Requirements: Node.js 18+ and Python 3.10+.

```sh
npm install
npm run dev
```

In another terminal:

```sh
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
uvicorn app.main:app --app-dir backend --reload
```

Open the Vite URL shown in the terminal. The frontend proxies `/api` and `/ws` to the FastAPI service at `http://localhost:8000`. API documentation is available at `http://localhost:8000/docs`.

The live-session flow only starts after explicit consent and browser screen-share permission. In this demo, screen video stays local and is not recorded, uploaded, or analyzed.

## Checks

```sh
npm run build
PYTHONPATH=backend pytest backend/tests
```
