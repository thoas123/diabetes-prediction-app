import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker

from backend.app import app
from backend.database import Base, get_db
from backend import models  # noqa: F401

TEST_ENGINE = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestingSession = sessionmaker(bind=TEST_ENGINE, autoflush=False, expire_on_commit=False)


@pytest.fixture()
def client():
    Base.metadata.create_all(TEST_ENGINE)

    def override_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(TEST_ENGINE)


def register(client: TestClient, email: str = "one@example.org") -> dict:
    response = client.post("/api/auth/register", json={
        "full_name": "Example Person", "email": email, "password": "correct horse battery staple"
    })
    assert response.status_code == 201
    return response.json()


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_health_model_and_auth_required(client):
    assert client.get("/api/health").json()["model_loaded"] is True
    assert client.get("/api/model").status_code == 200
    assert client.post("/api/predictions", json={}).status_code == 401


def test_registration_requires_eight_password_characters(client):
    minimum = client.post("/api/auth/register", json={
        "full_name": "Eight Character", "email": "eight@example.org", "password": "pass1234"
    })
    too_short = client.post("/api/auth/register", json={
        "full_name": "Seven Character", "email": "seven@example.org", "password": "pass123"
    })
    assert minimum.status_code == 201
    assert too_short.status_code == 422


def test_registration_login_profile_and_prediction(client):
    result = register(client)
    headers = auth_headers(result["access_token"])
    assert client.get("/api/profile", headers=headers).json()["full_name"] == "Example Person"
    assert client.patch("/api/profile", headers=headers, json={"full_name": "Updated Person"}).status_code == 200
    login = client.post("/api/auth/login", json={"email": "one@example.org", "password": "correct horse battery staple"})
    assert login.status_code == 200
    assert client.post("/api/auth/login", json={"email": "one@example.org", "password": "incorrect"}).status_code == 401
    measurements = {"pregnancies": 2, "glucose": 120, "blood_pressure": 70, "skin_thickness": 25,
                    "insulin": 80, "bmi": 28.5, "diabetes_pedigree_function": 0.4, "age": 35}
    prediction = client.post("/api/predictions", headers=headers, json=measurements)
    assert prediction.status_code == 200
    assert "not a diagnosis" in prediction.json()["disclaimer"].lower()
    assert prediction.json()["contributing_factors"]
    assert "not causal" in prediction.json()["factor_note"].lower()
    history = client.get("/api/predictions", headers=headers).json()
    assert history["total"] == 1 and history["items"][0]["measurements"] == measurements
    created_at = history["items"][0]["created_at"]
    filtered = client.get("/api/predictions", headers=headers, params={"start": created_at}).json()
    assert len(filtered["items"]) == 1
    assert client.get("/api/dashboard", headers=headers).json()["total_predictions"] == 1


def test_users_cannot_read_or_delete_another_users_record(client):
    first = register(client, "one@example.org")
    second = register(client, "two@example.org")
    data = {"pregnancies": 2, "glucose": 120, "blood_pressure": 70, "skin_thickness": 25,
            "insulin": 80, "bmi": 28.5, "diabetes_pedigree_function": 0.4, "age": 35}
    created = client.post("/api/predictions", headers=auth_headers(first["access_token"]), json=data).json()
    assert client.delete(f"/api/predictions/{created['id']}", headers=auth_headers(second["access_token"])).status_code == 404
    assert client.get("/api/predictions", headers=auth_headers(second["access_token"])).json()["total"] == 0
    assert client.delete(f"/api/predictions/{created['id']}", headers=auth_headers(first["access_token"])).status_code == 204
