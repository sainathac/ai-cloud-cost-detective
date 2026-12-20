import hashlib
import json
import os

import asyncpg


class DatabaseNotConfiguredError(Exception):
    """DATABASE_URL missing or DB not initialized."""


class EmailAlreadyExistsError(Exception):
    """A user with this email already exists."""


pool: asyncpg.Pool | None = None

_USERS_TABLE = """
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)
"""

_ANALYSES_TABLE = """
CREATE TABLE IF NOT EXISTS analyses (
    id SERIAL PRIMARY KEY,
    user_id INTEGER,
    resource_group TEXT NOT NULL,
    resources_scanned INTEGER NOT NULL,
    issues_found INTEGER NOT NULL,
    estimated_savings TEXT,
    analysis_result JSONB,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)
"""

_OTPS_TABLE = """
CREATE TABLE IF NOT EXISTS otps (
    id SERIAL PRIMARY KEY,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    purpose TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)
"""


def _dsn() -> str | None:
    url = os.getenv("DATABASE_URL")
    if not url:
        return None
    # Azure portal hands out postgres://; asyncpg wants postgresql://
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    return url


async def init_db() -> bool:
    """Create the pool and tables. Returns False if DATABASE_URL is unset."""
    global pool
    dsn = _dsn()
    if not dsn:
        return False
    pool = await asyncpg.create_pool(dsn, min_size=1, max_size=5)
    async with pool.acquire() as conn:
        await conn.execute(_USERS_TABLE)
        await conn.execute(_ANALYSES_TABLE)
        await conn.execute(_OTPS_TABLE)
    return True


async def close_db() -> None:
    global pool
    if pool is not None:
        await pool.close()
        pool = None


def _require_pool() -> asyncpg.Pool:
    if pool is None:
        raise DatabaseNotConfiguredError(
            "DATABASE_URL is not set. Copy .env.example to .env and add your database URL."
        )
    return pool


async def create_user(email: str, password_hash: str) -> int:
    p = _require_pool()
    async with p.acquire() as conn:
        try:
            return await conn.fetchval(
                "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id",
                email,
                password_hash,
            )
        except asyncpg.UniqueViolationError:
            raise EmailAlreadyExistsError(email)


async def get_user_by_email(email: str) -> dict | None:
    p = _require_pool()
    async with p.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, email, password_hash FROM users WHERE email = $1", email
        )
    return dict(row) if row else None


async def delete_user(email: str) -> None:
    p = _require_pool()
    async with p.acquire() as conn:
        await conn.execute("DELETE FROM users WHERE email = $1", email)


def hash_otp(email: str, code: str) -> str:
    secret = os.getenv("JWT_SECRET") or ""
    return hashlib.sha256(f"{code}:{email}:{secret}".encode()).hexdigest()


async def create_otp(email: str, code_hash: str, purpose: str, ttl_seconds: int = 600) -> None:
    p = _require_pool()
    async with p.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO otps (email, code_hash, purpose, expires_at)
            VALUES ($1, $2, $3, now() + make_interval(secs => $4))
            """,
            email,
            code_hash,
            purpose,
            ttl_seconds,
        )


async def otp_recent_request_age(email: str, purpose: str) -> float | None:
    """Seconds since the most recent OTP for this email+purpose, or None."""
    p = _require_pool()
    async with p.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT EXTRACT(EPOCH FROM (now() - created_at)) AS age
            FROM otps WHERE email = $1 AND purpose = $2
            ORDER BY id DESC LIMIT 1
            """,
            email,
            purpose,
        )
    return float(row["age"]) if row else None


async def verify_otp(email: str, code_hash: str, purpose: str) -> bool:
    """Check the newest unused, unexpired OTP; wrong codes burn an attempt (5 max)."""
    p = _require_pool()
    async with p.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT id, code_hash, attempts FROM otps
            WHERE email = $1 AND purpose = $2 AND NOT used AND expires_at > now()
            ORDER BY id DESC LIMIT 1
            """,
            email,
            purpose,
        )
        if row is None:
            return False
        if row["code_hash"] != code_hash:
            attempts = row["attempts"] + 1
            if attempts >= 5:
                await conn.execute("UPDATE otps SET attempts = $1, used = TRUE WHERE id = $2", attempts, row["id"])
            else:
                await conn.execute("UPDATE otps SET attempts = $1 WHERE id = $2", attempts, row["id"])
            return False
        await conn.execute("UPDATE otps SET used = TRUE WHERE id = $1", row["id"])
        return True


async def update_user_password(email: str, password_hash: str) -> bool:
    p = _require_pool()
    async with p.acquire() as conn:
        result = await conn.execute(
            "UPDATE users SET password_hash = $1 WHERE email = $2",
            password_hash,
            email,
        )
    return result.endswith("1")


async def insert_analysis(
    *,
    user_id: int | None,
    resource_group: str,
    resources_scanned: int,
    issues_found: int,
    estimated_savings: str | None,
    analysis_result: dict,
    status: str,
) -> int:
    p = _require_pool()
    async with p.acquire() as conn:
        return await conn.fetchval(
            """
            INSERT INTO analyses
                (user_id, resource_group, resources_scanned, issues_found,
                 estimated_savings, analysis_result, status)
            VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
            RETURNING id
            """,
            user_id,
            resource_group,
            resources_scanned,
            issues_found,
            estimated_savings,
            json.dumps(analysis_result),
            status,
        )


async def get_history(user_id: int | None = None) -> list[dict]:
    p = _require_pool()
    async with p.acquire() as conn:
        if user_id is None:
            rows = await conn.fetch(
                "SELECT * FROM analyses ORDER BY created_at DESC LIMIT 50"
            )
        else:
            rows = await conn.fetch(
                "SELECT * FROM analyses WHERE user_id = $1 "
                "ORDER BY created_at DESC LIMIT 50",
                user_id,
            )
    out = []
    for r in rows:
        d = dict(r)
        if isinstance(d.get("analysis_result"), str):
            d["analysis_result"] = json.loads(d["analysis_result"])
        out.append(d)
    return out
