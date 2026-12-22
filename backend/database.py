
"""Database configuration for local MySQL and production TiDB."""

import os
from collections.abc import Generator
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.exc import ArgumentError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]

# Load the root environment file first.
load_dotenv(PROJECT_ROOT / ".env")

# Use backend/.env only when the root file has no DATABASE_URL.
if not os.getenv("DATABASE_URL"):
    load_dotenv(PROJECT_ROOT / "backend" / ".env")

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite:///./backend/app.db"
)

engine_options = {
    "pool_pre_ping": True
}

if DATABASE_URL.startswith("sqlite"):
    engine_options["connect_args"] = {
        "check_same_thread": False
    }
else:
    # Recycle idle MySQL connections before network timeouts.
    engine_options.update(
        pool_size=5,
        max_overflow=10,
        pool_recycle=1800
    )

    # Enable verified TLS when a CA certificate is configured.
    ssl_ca = os.getenv("DB_SSL_CA")

    if ssl_ca:
        ca_path = Path(ssl_ca).expanduser()

        if not ca_path.is_absolute():
            ca_path = PROJECT_ROOT / ca_path

        if not ca_path.is_file():
            raise RuntimeError(
                "The configured DB_SSL_CA certificate file does not exist."
            )

        if ca_path.stat().st_size == 0:
            raise RuntimeError(
                "The configured DB_SSL_CA certificate file is empty."
            )

        engine_options["connect_args"] = {
            "ssl_ca": str(ca_path),
            "ssl_verify_cert": True,
            "ssl_verify_identity": True
        }

try:
    engine = create_engine(
        DATABASE_URL,
        **engine_options
    )
except (ArgumentError, ValueError):
    raise RuntimeError(
        "DATABASE_URL is invalid. URL-encode reserved characters "
        "in its credentials."
    ) from None

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    expire_on_commit=False
)

class Base(DeclarativeBase):
    pass

def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()