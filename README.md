# AI Cloud Cost Detective

Scan an Azure resource group, let AI find what is costing you money, and get copy-pasteable `az` CLI fixes — with live progress, JWT auth, and analysis history.

## Overview

AI Cloud Cost Detective connects to your Azure subscription through the Azure CLI, inventories every resource in a selected resource group, and sends that inventory to an LLM for cost analysis. Results are ranked by severity, tagged with issue type (over-provisioned, unused, misconfigured, wrong pricing tier), and stored so you can revisit past reports.

- **Live progress** — WebSocket-streamed scan stages while the analysis runs
- **Actionable output** — every issue ships with a runnable Azure CLI fix command
- **Full auth** — email/password, email-code sign-in, signup verification, and password reset (6-digit OTP codes)
- **History** — every analysis persisted to PostgreSQL, reopenable from the dashboard or history page

## Architecture

```
React (Vite + TS + Tailwind)
   │  JWT Bearer            WebSocket /ws/progress/{id}
   ▼                                ▲
FastAPI backend ────────────────────┘
   │
   ├── Azure CLI (az group list / az resource list)   → inventory
   ├── LLM chat-completions API (OpenAI-compatible)  → cost analysis
   └── PostgreSQL                                    → users, analyses, OTPs
```

See [Architecture.MD](Architecture.MD) and [RequestFlow.MD](RequestFlow.MD) for the full diagrams.

## Tech stack

| Layer    | Choice                                        |
| -------- | --------------------------------------------- |
| Frontend | Vite, React 19, TypeScript, Tailwind CSS      |
| Backend  | FastAPI, asyncpg, PyJWT, bcrypt               |
| Azure    | Azure CLI (`az`) via subprocess               |
| AI       | Any OpenAI-compatible chat-completions API    |
| Database | PostgreSQL (local Docker or Azure Managed PG) |

## Prerequisites

- **Azure CLI** — installed and logged in (`az login`)
- **Docker** — for the local PostgreSQL container (or point `DATABASE_URL` at an Azure Managed PostgreSQL instance)
- **Node.js 18+** and **npm**
- **Python 3.11+** (with [uv](https://docs.astral.sh/uv/) recommended) or plain pip
- An **LLM API key** for an OpenAI-compatible endpoint

## Quick start

### 1. Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # or: uv venv && uv pip install -r requirements.txt
pip install -r requirements.txt
cp .env.example .env    # then fill in your values
uvicorn main:app --port 8000
```

### 2. Database (local, via Docker)

```bash
docker run -d --name costdetective-pg \
  -e POSTGRES_PASSWORD=yourpassword -e POSTGRES_DB=costdetective \
  -p 5432:5432 postgres:16-alpine
```

Tables (`users`, `analyses`, `otps`) are created automatically on first startup.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**, create an account, and run an analysis against one of your resource groups.

## Environment variables

All configuration lives in `backend/.env` (copy from `backend/.env.example`). **Never commit `.env`.**

| Variable                | Purpose                                                        |
| ----------------------- | -------------------------------------------------------------- |
| `OPENROUTER_API_KEY`    | API key for your LLM provider                                  |
| `OPENROUTER_BASE_URL`   | Provider's OpenAI-compatible endpoint base URL (empty = OpenAI) |
| `OPENROUTER_MODEL`      | Model name (default `gpt-4o`)                                  |
| `DATABASE_URL`          | PostgreSQL connection string                                    |
| `JWT_SECRET`            | Secret used to sign auth tokens                                 |
| `EMAIL_MODE`            | `console` (OTP codes printed to backend terminal) or `smtp`    |
| `SMTP_HOST/PORT/USER/PASSWORD/FROM` | SMTP settings, required when `EMAIL_MODE=smtp`     |

## API surface

| Method   | Path                          | Auth | Description                              |
| -------- | ----------------------------- | ---- | ---------------------------------------- |
| `POST`   | `/api/auth/signup`            | —    | Create account, sends verification OTP   |
| `POST`   | `/api/auth/login`             | —    | Password sign-in → JWT                   |
| `POST`   | `/api/auth/otp/request`       | —    | Request code (`signin` / `reset` purpose) |
| `POST`   | `/api/auth/otp/verify`        | —    | Verify code → JWT                        |
| `POST`   | `/api/auth/password/reset`    | —    | Reset password with code → JWT           |
| `GET`    | `/api/resource-groups`        | ✓    | List subscription resource groups        |
| `POST`   | `/api/analyze`                | ✓    | Scan a group and run the AI analysis     |
| `GET`    | `/api/history`                | ✓    | Current user's past analyses             |
| `WS`     | `/ws/progress/{analysis_id}`  | —    | Live progress messages                   |

## Project structure

```
ai-cloud-cost-detective/
├── backend/
│   ├── main.py            # FastAPI app, auth, endpoints, WebSocket
│   ├── azure_scanner.py   # Azure CLI wrappers
│   ├── ai_analyzer.py     # LLM prompt + response validation
│   ├── db.py              # Pool, schema, queries
│   ├── emailer.py         # OTP delivery (console / SMTP)
│   └── .env.example
├── frontend/
│   └── src/
│       ├── pages/         # Auth, Dashboard, Report, History
│       ├── components/    # Navbar, ProgressTracker, AuthLayout
│       └── api.ts         # Fetch wrapper with JWT handling
├── Architecture.MD
└── RequestFlow.MD
```

## Security notes

- Secrets are read from `.env` only; `.env` is git-ignored and only placeholders ship in `.env.example`
- Passwords are bcrypt-hashed; OTP codes are stored as SHA-256 hashes with a10-minute expiry and attempt limit
- JWTs expire after 24 hours
