# AI Cloud Cost Detective

> Scan an Azure resource group, get an AI-powered cost report — click **Run Analysis**, receive severity-ranked issues with copy-pasteable `az` fixes.

[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Azure](https://img.shields.io/badge/Azure-CLI-0078D4?logo=microsoftazure&logoColor=white)](https://learn.microsoft.com/cli/azure/)

An AI-powered Azure cost-optimization tool: the FastAPI backend inventories a resource group via the **Azure CLI**, one budgeted **LLM call** reasons over the inventory like a cloud economist, and you receive a structured report — summary, issues ranked by severity, estimated savings, and runnable `az` fix commands — with **live WebSocket progress**, **JWT auth** (password, email-code, OTP verification, password reset), and **analysis history** stored in PostgreSQL.

![Dashboard with resource-group selection and recent analyses](docs/assets/dashboard.png)

## Features

- **Resource discovery** — `az group list` / `az resource list` via subprocess (no Azure SDK)
- **AI cost analysis** — summary, issues with severity (high/medium/low), issue type (over-provisioned, unused, misconfigured, wrong pricing tier), estimated savings, and per-issue fix commands
- **Live progress** — scan stages streamed over WebSocket while the analysis runs
- **Analysis history** — every run persisted; click any past analysis to reopen its full report
- **Auth** — email/password, email-code sign-in (passwordless), signup OTP verification, password reset
- **Fix commands** — every issue ships with a runnable `az` CLI command, one click to copy

![Analysis report with severity-ranked issues and copyable fix commands](docs/assets/report.png)

## Architecture

```text
React (Vite) ──JWT──► FastAPI (:8000)
     ▲                    │
     └──WebSocket─────────┤
                          ├── Azure CLI (az resource list)  → inventory
                          ├── LLM (OpenAI-compatible API)   → cost analysis
                          └── PostgreSQL                    → users · analyses · OTPs
```

See [Architecture.MD](Architecture.MD) and [RequestFlow.MD](RequestFlow.MD) for the full diagrams.

## Quickstart

```bash
git clone https://github.com/sainathac/ai-cloud-cost-detective.git
cd ai-cloud-cost-detective

# Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env    # fill in LLM key, DATABASE_URL, JWT_SECRET
uvicorn main:app --port 8000

# Database (separate terminal, local Docker)
docker run -d --name costdetective-pg \
  -e POSTGRES_PASSWORD=yourpassword -e POSTGRES_DB=costdetective \
  -p 5432:5432 postgres:16-alpine

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**, create an account, and run an analysis against one of your resource groups. Tables (`users`, `analyses`, `otps`) are created automatically on first startup. Requires `az login` beforehand.

### Example response

```json
{
  "resource_group": "rg-prod-web",
  "count": 9,
  "analysis": {
    "summary": "Two clearly orphaned resources are actively incurring charges while unused; two storage accounts lack lifecycle policies.",
    "issues": [
      {
        "severity": "high",
        "issue_type": "unused",
        "resource_name": "pip-orphaned-web-01",
        "title": "Orphaned public IP address",
        "description": "Standard public IPs incur a fixed hourly charge (~$3.65/month) even when idle.",
        "fix_command": "az network public-ip delete --name pip-orphaned-web-01 --resource-group rg-prod-web"
      }
    ],
    "estimated_savings": "~$15–40/month"
  }
}
```

## Tech stack

| Layer    | Choice                                     |
| -------- | ------------------------------------------ |
| Backend  | FastAPI · Python 3.11+ · asyncpg · PyJWT · bcrypt |
| Frontend | Vite · React 19 · TypeScript · Tailwind CSS |
| Azure    | Azure CLI (`az`) via subprocess            |
| AI       | Any OpenAI-compatible chat-completions API |
| Database | PostgreSQL (local Docker or Azure Managed PG) |

## Project structure

```text
backend/
  main.py            FastAPI app · auth · endpoints · WebSocket
  azure_scanner.py   Azure CLI wrappers + error mapping
  ai_analyzer.py     LLM prompt, response validation (Pydantic)
  db.py              Pool, schema, queries
  emailer.py         OTP delivery (console / SMTP)
frontend/src/
  pages/             AuthPage · Dashboard · Report · History
  components/        Navbar · ProgressTracker · AuthLayout
  api.ts             Fetch wrapper with JWT handling
Architecture.MD      System diagram
RequestFlow.MD       Numbered request flow (steps ①–⑦)
```

## Configuration

All secrets are environment-only — see [backend/.env.example](backend/.env.example) for the structure. Never commit `.env` files.

| Variable                | Purpose                                                         |
| ----------------------- | --------------------------------------------------------------- |
| `OPENROUTER_API_KEY`    | API key for your LLM provider                                   |
| `OPENROUTER_BASE_URL`   | Provider's OpenAI-compatible endpoint (empty = default OpenAI)  |
| `OPENROUTER_MODEL`      | Model name (default `gpt-4o`)                                   |
| `DATABASE_URL`          | PostgreSQL connection string                                     |
| `JWT_SECRET`            | Secret used to sign auth tokens                                  |
| `EMAIL_MODE`            | `console` (OTP codes printed to backend terminal) or `smtp`     |
| `SMTP_HOST/PORT/USER/PASSWORD/FROM` | SMTP settings, required when `EMAIL_MODE=smtp`      |

## API surface

| Method | Path                        | Auth | Description                                |
| ------ | --------------------------- | ---- | ------------------------------------------ |
| `POST` | `/api/auth/signup`          | —    | Create account, sends verification OTP     |
| `POST` | `/api/auth/login`           | —    | Password sign-in → JWT                     |
| `POST` | `/api/auth/otp/request`     | —    | Request code (`signin` / `reset` purpose)  |
| `POST` | `/api/auth/otp/verify`      | —    | Verify code → JWT                          |
| `POST` | `/api/auth/password/reset`  | —    | Reset password with code → JWT             |
| `GET`  | `/api/resource-groups`      | ✓    | List subscription resource groups          |
| `POST` | `/api/analyze`              | ✓    | Scan a group and run the AI analysis       |
| `GET`  | `/api/history`              | ✓    | Current user's past analyses               |
| `WS`   | `/ws/progress/{analysis_id}`| —    | Live progress messages                     |

## Security notes

- Secrets are read from `.env` only; `.env` is git-ignored and only placeholders ship in `.env.example`
- Passwords are bcrypt-hashed; OTP codes are stored as SHA-256 hashes with a 10-minute expiry and attempt limit
- JWTs expire after 24 hours

## Contributing

Contributions welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## Maintainers

[@sainathac](https://github.com/sainathac)
