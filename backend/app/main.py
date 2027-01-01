from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="EsportsIQ India API",
    description="BGMI-focused esports performance and team intelligence API.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)

DASHBOARD = {
    "player": {
        "name": "Aarav Sharma",
        "handle": "NEXUS",
        "rank": "Conqueror",
        "level": 68,
        "region": "India · Asia",
    },
    "metrics": [
        {"label": "Matches played", "value": "248", "change": "+12 this week", "icon": "▦"},
        {"label": "Win rate", "value": "18.6%", "change": "+2.4% vs last month", "icon": "◉"},
        {"label": "Avg. K/D ratio", "value": "4.82", "change": "+0.36 this month", "icon": "⌁"},
        {"label": "Avg. damage", "value": "1,246", "change": "+8.2% vs last month", "icon": "↗"},
    ],
    "performance": [45, 58, 52, 72, 64, 82, 68, 92, 77, 88, 73, 100],
    "matches": [
        {"map": "Erangel", "result": "Winner Winner", "place": "#1", "kills": 12, "damage": "2,418", "time": "Today, 10:42 AM"},
        {"map": "Miramar", "result": "Top 10 finish", "place": "#6", "kills": 7, "damage": "1,642", "time": "Yesterday, 8:16 PM"},
        {"map": "Sanhok", "result": "Top 10 finish", "place": "#3", "kills": 9, "damage": "1,884", "time": "Yesterday, 6:38 PM"},
    ],
    "roster": [
        {"name": "Aarav Sharma", "tag": "NEXUS", "role": "IGL · Assaulter", "score": 94, "color": "green"},
        {"name": "Rohan Mehta", "tag": "VEX", "role": "Entry fragger", "score": 88, "color": "blue"},
        {"name": "Ishaan Kapoor", "tag": "WRAITH", "role": "Support · Scout", "score": 82, "color": "purple"},
        {"name": "Kabir Rao", "tag": "K4BIR", "role": "Sniper", "score": 79, "color": "orange"},
    ],
    "tournaments": [
        {"name": "India Championship Series", "type": "Qualifier · Group B", "date": "18 JUN", "status": "Registered"},
        {"name": "BGMI Pro Scrims", "type": "Weekly · Week 24", "date": "21 JUN", "status": "Upcoming"},
    ],
    "leaderboard": [
        {"rank": "01", "name": "Aarav Sharma", "tag": "NEXUS", "score": "2,840", "change": "↑ 3"},
        {"rank": "02", "name": "Rohan Mehta", "tag": "VEX", "score": "2,716", "change": "↑ 1"},
        {"rank": "03", "name": "Dev Patel", "tag": "DEVO", "score": "2,654", "change": "↓ 1"},
        {"rank": "04", "name": "Ishaan Kapoor", "tag": "WRAITH", "score": "2,598", "change": "↑ 5"},
    ],
    "coaching": {
        "title": "Own the early game",
        "text": "Your Erangel win rate is 24% higher when you land in the Pochinki–Rozhok corridor. Keep prioritising early rotations and avoid late drops into the south zone.",
        "tag": "ROTATION PATTERN",
    },
}


@app.get("/api/health")
async def health():
    return {"status": "ok", "game": "BGMI"}


@app.get("/api/dashboard")
async def dashboard():
    return DASHBOARD


@app.get("/api/players")
async def players():
    return DASHBOARD["roster"]


@app.get("/api/matches")
async def matches():
    return DASHBOARD["matches"]


@app.get("/api/teams")
async def teams():
    return [{"name": "Team Inferno", "roster": DASHBOARD["roster"]}]


@app.get("/api/tournaments")
async def tournaments():
    return DASHBOARD["tournaments"]


@app.get("/api/leaderboard")
async def leaderboard():
    return DASHBOARD["leaderboard"]


@app.websocket("/ws/live")
async def live_session(websocket: WebSocket):
    if websocket.query_params.get("consent") != "true":
        await websocket.close(code=1008, reason="Explicit consent is required.")
        return

    await websocket.accept()
    await websocket.send_json({"type": "session_ready", "game": "BGMI"})
    try:
        while True:
            message = await websocket.receive_json()
            if message.get("type") == "ping":
                await websocket.send_json({"type": "session_active"})
            else:
                await websocket.send_json({"type": "unsupported", "detail": "This demo does not transmit or process video."})
    except WebSocketDisconnect:
        return
