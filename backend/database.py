"""Database configuration; SQLite is for local development, MySQL for deployment."""
import os
from collections.abc import Generator
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.exc import ArgumentError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

PROJECT_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(PROJECT_ROOT / ".env")
# Some local setups keep backend-only credentials beside the backend package.
# Use that file only when the root .env did not already provide a URL.
if not os.getenv("DATABASE_URL"):
    load_dotenv(PROJECT_ROOT / "backend" / ".env")
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./backend/app.db")
engine_options = {"pool_pre_ping": True}
if DATABASE_URL.startswith("sqlite"):
    engine_options["connect_args"] = {"check_same_thread": False}
else:
    # Recycle idle MySQL sockets before common server/network timeouts.
    engine_options.update(pool_size=5, max_overflow=10, pool_recycle=1800)
try:
    engine = create_engine(DATABASE_URL, **engine_options)
except (ArgumentError, ValueError):
    # SQLAlchemy's parser error can include malformed credential fragments.
    raise RuntimeError(
        "DATABASE_URL is invalid. URL-encode reserved characters in its credentials."
    ) from None
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
