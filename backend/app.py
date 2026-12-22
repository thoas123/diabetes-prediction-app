"""FastAPI inference service for the educational diabetes screening model."""
from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated

import joblib
import pandas as pd
import jwt
from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from fastapi.middleware.cors import CORSMiddleware
from pwdlib import PasswordHash
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from backend.database import Base, engine, get_db
from backend.models import AuditLog, Prediction, User

ROOT = Path(__file__).resolve().parents[1]

MODEL_PATH = ROOT / "backend" / "model.joblib"
REPORT_PATH = ROOT / "ml" / "evaluation.json"
logger = logging.getLogger("diabetes_screening")
DISCLAIMER = (
    "Educational screening estimate only. This result is not a diagnosis, does not establish "
    "disease progression, and must not be used to make treatment decisions. Discuss health "
    "concerns with a qualified healthcare professional."
)
JWT_SECRET = os.getenv("JWT_SECRET", "local-development-secret-change-before-deploying")
if os.getenv("APP_ENV", "development").lower() == "production" and JWT_SECRET == "local-development-secret-change-before-deploying":
    raise RuntimeError("JWT_SECRET must be set to a unique secret in production")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "60"))
password_hash = PasswordHash.recommended()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    pregnancies: Annotated[int, Field(ge=0, le=30)]
    glucose: Annotated[float, Field(gt=0, le=500)]
    blood_pressure: Annotated[float, Field(gt=0, le=300)]
    skin_thickness: Annotated[float, Field(gt=0, le=150)]
    insulin: Annotated[float, Field(gt=0, le=3000)]
    bmi: Annotated[float, Field(gt=0, le=100)]
    diabetes_pedigree_function: Annotated[float, Field(gt=0, le=10)]
    age: Annotated[int, Field(ge=18, le=120)]


class PredictionResponse(BaseModel):
    id: int | None = None
    prediction: str
    screening_category: str
    model_name: str
    model_version: str
    created_at: datetime
    contributing_factors: list[dict[str, str | float]]
    factor_note: str
    disclaimer: str
    probability_note: str


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str = Field(min_length=2, max_length=120)


def create_access_token(user: User) -> str:
    expiry = datetime.now(timezone.utc).timestamp() + JWT_EXPIRE_MINUTES * 60
    return jwt.encode({"sub": str(user.id), "role": user.role, "exp": int(expiry)}, JWT_SECRET, algorithm=JWT_ALGORITHM)


def current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired access token", headers={"WWW-Authenticate": "Bearer"}) from exc
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="Account is unavailable")
    return user


def require_admin(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required")
    return user


app = FastAPI(
    title="Diabetes Screening Education API",
    version="0.1.0",
    description="Educational, non-diagnostic screening estimates from a documented benchmark dataset.",
)
origins = [origin.strip() for origin in os.getenv(
    "FRONTEND_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
).split(",") if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True,
                   allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
                   allow_headers=["Authorization", "Content-Type"])
app.state.limiter = Limiter(key_func=get_remote_address, default_limits=[])
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


def load_model() -> dict:
    if not MODEL_PATH.is_file():
        raise RuntimeError(f"Trained model not found at {MODEL_PATH}; run python -m ml.train")
    artifact = joblib.load(MODEL_PATH)
    required = {"pipeline", "features", "model_version", "model_name"}
    if not isinstance(artifact, dict) or not required.issubset(artifact):
        raise RuntimeError("Model artifact has an unexpected structure")
    return artifact


try:
    MODEL = load_model()
except Exception as exc:
    MODEL = None
    logger.error("Model could not be loaded: %s", type(exc).__name__)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok" if MODEL else "degraded", "model_loaded": MODEL is not None}


@app.get("/api/health/database")
def database_health(db: Session = Depends(get_db)) -> dict:
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception as exc:
        logger.warning("Database health check failed (%s)", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Database connection unavailable") from None


@app.get("/api/model")
def model_information() -> dict:
    if MODEL is None:
        raise HTTPException(status_code=503, detail="Trained model is unavailable")
    evaluation = json.loads(REPORT_PATH.read_text(encoding="utf-8")) if REPORT_PATH.exists() else None
    return {
        "model_name": MODEL["model_name"],
        "model_version": MODEL["model_version"],
        "features": MODEL["features"],
        "evaluation": evaluation,
        "probability_calibrated": False,
        "disclaimer": DISCLAIMER,
    }


def run_prediction(request: PredictionRequest) -> tuple[str, datetime, list[dict[str, str | float]]]:
    if MODEL is None:
        raise HTTPException(status_code=503, detail="Trained model is unavailable")
    # Only supplied measurements are used. Missing fields are validation errors, never zero-filled.
    values = request.model_dump()
    row = pd.DataFrame([{name: values[name] for name in MODEL["features"]}], columns=MODEL["features"])
    try:
        label = int(MODEL["pipeline"].predict(row)[0])
    except Exception as exc:
        logger.exception("Inference failed")
        raise HTTPException(status_code=500, detail="Prediction could not be calculated") from exc
    contributions: list[dict[str, str | float]] = []
    steps = MODEL["pipeline"].named_steps
    classifier = steps.get("classifier")
    if classifier is not None and hasattr(classifier, "coef_"):
        transformed = steps["imputer"].transform(row)
        if "scaler" in steps:
            transformed = steps["scaler"].transform(transformed)
        raw_contributions = transformed[0] * classifier.coef_[0]
        order = sorted(range(len(raw_contributions)), key=lambda i: abs(raw_contributions[i]), reverse=True)[:3]
        contributions = [{"feature": MODEL["features"][i],
                          "direction": "toward positive model output" if raw_contributions[i] >= 0 else "toward negative model output",
                          "log_odds_contribution": round(float(raw_contributions[i]), 4)} for i in order]
    return ("positive" if label == 1 else "negative", datetime.now(timezone.utc), contributions)


@app.post("/api/auth/register", status_code=201)
@app.state.limiter.limit("5/minute")
def register(request: Request, payload: RegisterRequest, db: Session = Depends(get_db)) -> dict:
    email = payload.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(email=email, full_name=payload.full_name.strip(), password_hash=password_hash.hash(payload.password))
    db.add(user)
    db.flush()
    db.add(AuditLog(user_id=user.id, action="register"))
    db.commit()
    return {"access_token": create_access_token(user), "token_type": "bearer", "user": {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role}}


@app.post("/api/auth/login")
@app.state.limiter.limit("10/minute")
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)) -> dict:
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if user is None or not user.is_active or not password_hash.verify(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is incorrect")
    db.add(AuditLog(user_id=user.id, action="login"))
    db.commit()
    return {"access_token": create_access_token(user), "token_type": "bearer", "user": {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role}}


@app.post("/api/auth/logout")
def logout(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    # JWT access tokens are stateless; clients must discard the token on logout.
    db.add(AuditLog(user_id=user.id, action="logout"))
    db.commit()
    return {"message": "Logged out. Discard the access token on this device."}


@app.get("/api/profile")
def get_profile(user: User = Depends(current_user)) -> dict:
    return {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role, "created_at": user.created_at}


@app.patch("/api/profile")
def update_profile(request: ProfileUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    user.full_name = request.full_name.strip()
    db.add(AuditLog(user_id=user.id, action="profile_update"))
    db.commit()
    return {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role}


@app.post("/api/predictions", response_model=PredictionResponse)
@app.state.limiter.limit("30/minute")
def predict(request: Request, payload: PredictionRequest, user: User = Depends(current_user), db: Session = Depends(get_db)) -> PredictionResponse:
    label, created_at, contributions = run_prediction(payload)
    record = Prediction(user_id=user.id, measurements=payload.model_dump(), result=label,
                        model_name=MODEL["model_name"], model_version=MODEL["model_version"], created_at=created_at)
    db.add(record)
    db.add(AuditLog(user_id=user.id, action="prediction_created"))
    db.commit()
    db.refresh(record)
    return PredictionResponse(
        id=record.id,
        prediction=label,
        screening_category="elevated screening signal" if label == "positive" else "lower screening signal",
        model_name=MODEL["model_name"],
        model_version=MODEL["model_version"],
        created_at=created_at,
        contributing_factors=contributions,
        factor_note="Model-specific associations in this fitted classifier, not causal explanations or medical findings.",
        disclaimer=DISCLAIMER,
        probability_note="No probability is shown because calibration for clinical risk has not been validated.",
    )


@app.get("/api/predictions")
def prediction_history(user: User = Depends(current_user), db: Session = Depends(get_db), limit: int = 50, offset: int = 0,
                       start: datetime | None = None, end: datetime | None = None) -> dict:
    limit = min(max(limit, 1), 100)
    query = select(Prediction).where(Prediction.user_id == user.id)
    count_query = select(func.count(Prediction.id)).where(Prediction.user_id == user.id)
    if start:
        query = query.where(Prediction.created_at >= start)
        count_query = count_query.where(Prediction.created_at >= start)
    if end:
        query = query.where(Prediction.created_at <= end)
        count_query = count_query.where(Prediction.created_at <= end)
    items = db.scalars(query.order_by(Prediction.created_at.desc()).offset(offset).limit(limit)).all()
    total = db.scalar(count_query) or 0
    return {"total": total, "items": [{"id": p.id, "result": p.result, "measurements": p.measurements,
            "model_name": p.model_name, "model_version": p.model_version, "created_at": p.created_at} for p in items]}


@app.delete("/api/predictions/{prediction_id}", status_code=204)
def delete_prediction(prediction_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    record = db.scalar(select(Prediction).where(Prediction.id == prediction_id, Prediction.user_id == user.id))
    if record is None:
        raise HTTPException(status_code=404, detail="Prediction not found")
    db.add(AuditLog(user_id=user.id, action="prediction_deleted"))
    db.delete(record)
    db.commit()


@app.get("/api/dashboard")
def dashboard(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    records = db.scalars(select(Prediction).where(Prediction.user_id == user.id).order_by(Prediction.created_at.desc())).all()
    positive = sum(item.result == "positive" for item in records)
    return {"total_predictions": len(records), "positive_screening_signals": positive,
            "lower_screening_signals": len(records) - positive,
            "latest_prediction": ({"id": records[0].id, "result": records[0].result, "created_at": records[0].created_at} if records else None)}


@app.get("/api/admin/overview")
def admin_overview(_: User = Depends(require_admin), db: Session = Depends(get_db)) -> dict:
    evaluation = json.loads(REPORT_PATH.read_text(encoding="utf-8")) if REPORT_PATH.exists() else None
    return {"user_count": db.scalar(select(func.count(User.id))) or 0,
            "prediction_count": db.scalar(select(func.count(Prediction.id))) or 0,
            "model_name": MODEL["model_name"] if MODEL else None,
            "model_version": MODEL["model_version"] if MODEL else None,
            "evaluation": evaluation, "database_status": "connected"}
