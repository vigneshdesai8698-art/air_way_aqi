"""Security helpers: password hashing, JWT tokens, rate limiting, upload validation, and location privacy."""

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
import time
from typing import Dict, Optional, Tuple
import uuid

import bcrypt
from fastapi import HTTPException, Request, UploadFile, status
from jose import JWTError, jwt

from app.core.config import get_settings


ALLOWED_IMAGE_SIGNATURES: Dict[bytes, str] = {
    b"\x89PNG\r\n\x1a\n": ".png",
    b"\xff\xd8\xff": ".jpg",
    b"RIFF": ".webp",  # verified with WEBP header below
}


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(subject: str, extra: Optional[Dict[str, str]] = None) -> str:
    """Issue a signed JWT access token."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {"sub": subject, "iat": int(now.timestamp()), "exp": int(expire.timestamp())}
    if extra:
        payload.update(extra)
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> Optional[Dict]:
    """Decode and validate a JWT access token; returns None if invalid or expired."""
    settings = get_settings()
    try:
        return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except JWTError:
        return None


def round_coordinates_for_privacy(latitude: float, longitude: float, precision: int = 2) -> Tuple[float, float]:
    """Coarsen exact coordinates (~1.1 km at precision=2) before persisting citizen reports."""
    return round(float(latitude), precision), round(float(longitude), precision)


def _detect_image_extension(header: bytes) -> Optional[str]:
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if header.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if header.startswith(b"RIFF") and len(header) >= 12 and header[8:12] == b"WEBP":
        return ".webp"
    return None


async def validate_and_save_upload(upload: UploadFile) -> str:
    """Validate image magic bytes and size limit, then persist with an unguessable filename."""
    settings = get_settings()
    content = await upload.read(settings.max_upload_bytes + 1)
    if len(content) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Image exceeds maximum allowed size of {settings.max_upload_bytes // (1024 * 1024)} MB.",
        )

    ext = _detect_image_extension(content[:16])
    if ext is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Only PNG, JPEG, and WEBP images are accepted.",
        )

    upload_root = Path(settings.upload_dir)
    upload_root.mkdir(parents=True, exist_ok=True)
    safe_name = f"{uuid.uuid4().hex}{ext}"
    dest = upload_root / safe_name
    dest.write_bytes(content)
    return f"/uploads/{safe_name}"


class SlidingWindowRateLimiter:
    """Simple per-client sliding-window rate limiter for API protection."""

    def __init__(self, max_requests: int = 120, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, list] = defaultdict(list)

    def check(self, request: Request) -> None:
        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        cutoff = now - self.window_seconds
        recent = [ts for ts in self._hits[client_ip] if ts > cutoff]
        if len(recent) >= self.max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please retry in a few seconds.",
            )
        recent.append(now)
        self._hits[client_ip] = recent
