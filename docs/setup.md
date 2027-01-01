# Local Setup (Windows PowerShell)
Install Git, Node.js LTS, Python 3.11 or newer, and PostgreSQL.

## Database
```powershell
psql -U postgres -c "CREATE DATABASE esportsiq;"
```
If psql is not found, add PostgreSQL's bin folder to PATH or use pgAdmin.

## Frontend
```powershell
cd C:\EsportsIQ-India\frontend
npm install
npm run dev
```
Open http://localhost:5173

## Backend (once backend/ exists)
```powershell
cd C:\EsportsIQ-India\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
```
API docs: http://localhost:8000/docs

## backend/.env
```
DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/esportsiq
JWT_SECRET=replace-with-long-random-value
CORS_ORIGINS=http://localhost:5173
```
## frontend/.env
```
VITE_API_URL=http://localhost:8000/api/v1
```
Add .env, .venv and node_modules to .gitignore.
