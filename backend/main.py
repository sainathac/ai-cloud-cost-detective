import os
import secrets
import time
from contextlib import asynccontextmanager

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import (
    Depends,
    FastAPI,
    HTTPException,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from ai_analyzer import AnalyzerConfigError, analyze_costs
from azure_scanner import (
    AzureAuthError,
    AzureCliNotFoundError,
    ResourceGroupNotFoundError,
    list_resource_groups,
    list_resources,
)
from db import (
    DatabaseNotConfiguredError,
    EmailAlreadyExistsError,
    close_db,
    create_otp,
    create_user,
    delete_user,
    get_history,
    get_user_by_email,
    hash_otp,
    init_db,
    insert_analysis,
    otp_recent_request_age,
    update_user_password,
    verify_otp,
)
from emailer import EmailNotConfiguredError, send_code

load_dotenv()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()  # no-op when DATABASE_URL is unset
    yield
    await close_db()


app = FastAPI(title="AI Cloud Cost Detective", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# analysis_id -> connected WebSocket clients
progress_clients: dict[str, set[WebSocket]] = {}

security = HTTPBearer(auto_error=False)


async def send_progress(analysis_id: str | None, message: str) -> None:
    if not analysis_id:
        return
    for ws in list(progress_clients.get(analysis_id, set())):
        try:
            await ws.send_json({"message": message})
        except Exception:
            progress_clients[analysis_id].discard(ws)


class SignupRequest(BaseModel):
    email: str = Field(min_length=3)
    password: str = Field(min_length=8)


class LoginRequest(BaseModel):
    email: str
    password: str


class OtpRequest(BaseModel):
    email: str
    purpose: str = Field(pattern="^(signin|verify_email|reset)$")


class OtpVerifyRequest(BaseModel):
    email: str
    code: str = Field(pattern="^[0-9]{6}$")
    purpose: str = Field(pattern="^(signin|verify_email)$")


class PasswordResetRequest(BaseModel):
    email: str
    code: str = Field(pattern="^[0-9]{6}$")
    new_password: str = Field(min_length=8)


class AnalyzeRequest(BaseModel):
    resource_group: str
    analysis_id: str | None = None


def _jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET")
    if not secret:
        raise HTTPException(
            status_code=503,
            detail="JWT_SECRET is not set. Copy .env.example to .env and add a secret.",
        )
    return secret


def create_token(user_id: int, email: str) -> str:
    return jwt.encode(
        {"sub": str(user_id), "email": email, "exp": int(time.time()) + 86400},
        _jwt_secret(),
        algorithm="HS256",
    )


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> dict:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(
            credentials.credentials, _jwt_secret(), algorithms=["HS256"]
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    return {"id": int(payload["sub"]), "email": payload.get("email", "")}


def _cli_http_error(exc: Exception) -> HTTPException:
    if isinstance(exc, AzureCliNotFoundError):
        return HTTPException(status_code=503, detail=str(exc))
    if isinstance(exc, AzureAuthError):
        return HTTPException(status_code=401, detail=str(exc))
    if isinstance(exc, ResourceGroupNotFoundError):
        return HTTPException(status_code=404, detail=str(exc))
    return HTTPException(status_code=500, detail=str(exc))


async def _issue_otp(email: str, purpose: str) -> None:
    """Rate-limit, generate, store and send a 6-digit code. Raises HTTPException."""
    age = await otp_recent_request_age(email, purpose)
    if age is not None and age < 60:
        raise HTTPException(
            status_code=429,
            detail="Wait a minute before requesting another code.",
        )
    code = f"{secrets.randbelow(1_000_000):06d}"
    await create_otp(email, hash_otp(email, code), purpose)
    try:
        await run_in_threadpool(send_code, email, code, purpose)
    except EmailNotConfiguredError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception:
        raise HTTPException(
            status_code=502,
            detail="Could not send the code. Try again in a minute.",
        )


@app.post("/api/auth/signup")
async def signup(body: SignupRequest):
    _jwt_secret()  # fail fast before creating the user
    password_hash = bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode()
    try:
        await create_user(body.email, password_hash)
    except EmailAlreadyExistsError:
        raise HTTPException(status_code=409, detail="Email already registered")
    except DatabaseNotConfiguredError as e:
        raise HTTPException(status_code=503, detail=str(e))
    try:
        await _issue_otp(body.email, "verify_email")
    except HTTPException:
        await delete_user(body.email)  # don't leave an unverified orphan behind
        raise
    return {"require_verification": True, "email": body.email}


@app.post("/api/auth/otp/request")
async def otp_request(body: OtpRequest):
    user = await get_user_by_email(body.email)
    if user is None:
        raise HTTPException(status_code=404, detail="No account with this email.")
    await _issue_otp(body.email, body.purpose)
    return {"message": "Code sent — check your email."}


@app.post("/api/auth/otp/verify")
async def otp_verify(body: OtpVerifyRequest):
    if not await verify_otp(body.email, hash_otp(body.email, body.code), body.purpose):
        raise HTTPException(status_code=401, detail="Invalid or expired code.")
    user = await get_user_by_email(body.email)
    if user is None:
        raise HTTPException(status_code=404, detail="No account with this email.")
    return {"access_token": create_token(user["id"], user["email"]), "token_type": "bearer"}


@app.post("/api/auth/password/reset")
async def password_reset(body: PasswordResetRequest):
    if not await verify_otp(body.email, hash_otp(body.email, body.code), "reset"):
        raise HTTPException(status_code=401, detail="Invalid or expired code.")
    new_hash = bcrypt.hashpw(body.new_password.encode(), bcrypt.gensalt()).decode()
    if not await update_user_password(body.email, new_hash):
        raise HTTPException(status_code=404, detail="No account with this email.")
    user = await get_user_by_email(body.email)
    return {"access_token": create_token(user["id"], user["email"]), "token_type": "bearer"}


@app.post("/api/auth/login")
async def login(body: LoginRequest):
    try:
        user = await get_user_by_email(body.email)
    except DatabaseNotConfiguredError as e:
        raise HTTPException(status_code=503, detail=str(e))
    if user is None or not bcrypt.checkpw(
        body.password.encode(), user["password_hash"].encode()
    ):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return {
        "access_token": create_token(user["id"], user["email"]),
        "token_type": "bearer",
    }


@app.websocket("/ws/progress/{analysis_id}")
async def ws_progress(websocket: WebSocket, analysis_id: str):
    await websocket.accept()
    clients = progress_clients.setdefault(analysis_id, set())
    clients.add(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        progress_clients.get(analysis_id, set()).discard(websocket)


@app.get("/api/resource-groups")
def get_resource_groups(user: dict = Depends(current_user)):
    try:
        return {"resource_groups": list_resource_groups()}
    except (AzureCliNotFoundError, AzureAuthError, RuntimeError) as e:
        raise _cli_http_error(e)


@app.get("/api/history")
async def history(user: dict = Depends(current_user)):
    try:
        return {"analyses": await get_history(user["id"])}
    except DatabaseNotConfiguredError as e:
        raise HTTPException(status_code=503, detail=str(e))


@app.post("/api/analyze")
async def analyze(req: AnalyzeRequest, user: dict = Depends(current_user)):
    analysis_id = req.analysis_id
    rg = req.resource_group

    await send_progress(analysis_id, "Fetching resource groups...")
    await send_progress(analysis_id, f"Scanning resources in {rg}...")

    try:
        resources = await run_in_threadpool(list_resources, rg)
    except (
        AzureCliNotFoundError,
        AzureAuthError,
        ResourceGroupNotFoundError,
        RuntimeError,
    ) as e:
        raise _cli_http_error(e)

    if not resources:
        await send_progress(analysis_id, "Analysis complete")
        return {
            "analysis_id": analysis_id,
            "resource_group": rg,
            "count": 0,
            "analysis": {
                "summary": "No resources found in this resource group — nothing to analyze.",
                "issues": [],
                "estimated_savings": "$0",
            },
        }

    await send_progress(analysis_id, "Analyzing costs with AI...")
    try:
        analysis = await run_in_threadpool(analyze_costs, resources, rg)
    except AnalyzerConfigError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI analysis failed: {e}")

    await send_progress(analysis_id, "Storing results...")
    try:
        await insert_analysis(
            user_id=user["id"],
            resource_group=rg,
            resources_scanned=len(resources),
            issues_found=len(analysis["issues"]),
            estimated_savings=analysis.get("estimated_savings"),
            analysis_result=analysis,
            status="completed",
        )
    except DatabaseNotConfiguredError as e:
        raise HTTPException(status_code=503, detail=str(e))

    await send_progress(analysis_id, "Analysis complete")
    return {
        "analysis_id": analysis_id,
        "resource_group": rg,
        "count": len(resources),
        "analysis": analysis,
    }
