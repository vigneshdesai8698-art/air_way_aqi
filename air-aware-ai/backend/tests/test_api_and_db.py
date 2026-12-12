"""Integration & DB tests for FastAPI endpoints, external API failures, auth, reports, and alerts."""

from pathlib import Path
from unittest.mock import AsyncMock, patch
import httpx
import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.cache import global_cache
from app.db.session import Base, get_db
from app.main import create_app


@pytest_asyncio.fixture()
async def test_client(tmp_path: Path):
    db_file = tmp_path / "test_airaware.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_file.as_posix()}", future=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    app = create_app()

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    global_cache.clear()

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client

    await engine.dispose()


@pytest.mark.asyncio
async def test_health_and_methodology(test_client: httpx.AsyncClient):
    r1 = await test_client.get("/api/health")
    assert r1.status_code == 200
    assert r1.json()["status"] == "ok"

    r2 = await test_client.get("/api/methodology")
    assert r2.status_code == 200
    providers = r2.json()["providers"]
    assert any(p["name"].startswith("OpenAQ") and p["status"] == "awaiting_api_key" for p in providers)


@pytest.mark.asyncio
async def test_external_api_failure_never_fabricates(test_client: httpx.AsyncClient):
    class FailingClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, *args, **kwargs):
            raise httpx.ConnectTimeout("timeout")

    with patch("app.services.providers.httpx.AsyncClient", new=FailingClient):
        resp = await test_client.get("/api/air-quality/live?lat=10.0&lon=20.0&name=OfflineZone")
        assert resp.status_code == 200
        body = resp.json()
        assert body["data_mode"] == "unavailable"
        assert body["aqi"] is None


@pytest.mark.asyncio
async def test_auth_register_login_and_profile(test_client: httpx.AsyncClient):
    reg = await test_client.post(
        "/api/auth/register",
        json={
            "email": "tester@airaware.ai",
            "full_name": "Hackathon Tester",
            "password": "StrongPassword123",
            "aqi_standard": "india_cpcb",
            "sensitivity_group": "asthma",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    assert reg.json()["user"]["aqi_standard"] == "india_cpcb"

    me = await test_client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "tester@airaware.ai"

    login = await test_client.post(
        "/api/auth/login",
        json={"email": "tester@airaware.ai", "password": "StrongPassword123"},
    )
    assert login.status_code == 200


@pytest.mark.asyncio
async def test_citizen_report_privacy_and_upload_validation(test_client: httpx.AsyncClient):
    # Reject invalid fake image
    bad = await test_client.post(
        "/api/reports",
        data={
            "category": "smoke",
            "description": "Thick smoke near highway junction",
            "latitude": "28.613945",
            "longitude": "77.209012",
            "location_label": "Ring Road",
        },
        files={"image": ("evil.png", b"NOT_A_REAL_PNG_CONTENT", "image/png")},
    )
    assert bad.status_code == 400

    # Valid minimal PNG header
    valid_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    ok = await test_client.post(
        "/api/reports",
        data={
            "category": "waste_burning",
            "description": "Open waste burning observed behind industrial block",
            "latitude": "28.613945",
            "longitude": "77.209012",
            "location_label": "Industrial Area",
        },
        files={"image": ("smoke.png", valid_png, "image/png")},
    )
    assert ok.status_code == 201
    body = ok.json()
    assert body["status"] == "unverified"
    # Privacy check: coarsened to 2 decimals
    assert body["approx_latitude"] == 28.61
    assert body["approx_longitude"] == 77.21
    assert body["image_url"].startswith("/uploads/")


@pytest.mark.asyncio
async def test_alert_rule_and_evaluation(test_client: httpx.AsyncClient):
    rule = await test_client.post(
        "/api/alerts/rules",
        json={
            "location_name": "Delhi Test",
            "latitude": 28.61,
            "longitude": 77.21,
            "aqi_threshold": 50,
            "pollutant_trigger": "aqi",
            "notify_spike": True,
            "notify_forecast": True,
            "channel_email": False,
            "channel_in_app": True,
        },
    )
    assert rule.status_code == 201

    mocked_reading = {
        "aqi": 140,
        "hourly_history": [{"pm25": 30.0}, {"pm25": 35.0}, {"pm25": 45.0}, {"pm25": 60.0}],
    }
    with patch("app.services.alerts.fetch_air_and_weather", new=AsyncMock(return_value=mocked_reading)):
        ev = await test_client.post("/api/alerts/evaluate?forecast_peak_aqi=165")
        assert ev.status_code == 200
        assert ev.json()["triggered_count"] >= 2

    events = await test_client.get("/api/alerts/events")
    assert events.status_code == 200
    assert len(events.json()["events"]) >= 2
    first_id = events.json()["events"][0]["id"]

    ack = await test_client.patch(f"/api/alerts/events/{first_id}/acknowledge")
    assert ack.status_code == 200
    assert ack.json()["acknowledged"] is True
