"""Check database connectivity without displaying connection credentials."""
import os
from pathlib import Path

from dotenv import dotenv_values
from sqlalchemy import text
from sqlalchemy.engine import make_url


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    source = "process environment"
    raw_url = os.getenv("DATABASE_URL")
    if not raw_url:
        for candidate in (root / ".env", root / "backend" / ".env"):
            value = dotenv_values(candidate).get("DATABASE_URL") if candidate.is_file() else None
            if value:
                raw_url = value
                source = candidate.relative_to(root).as_posix()
                break
    if not raw_url:
        print("Database URL is missing from the process environment and local .env files.")
        return 1
    try:
        parsed = make_url(raw_url)
    except Exception as error:
        print(f"Database URL in {source} is malformed ({type(error).__name__}); URL-encode reserved credential characters.")
        return 1
    print(f"Database URL parsed: driver={parsed.drivername}, host={parsed.host}, port={parsed.port} (source={source}).")
    try:
        from backend.database import engine

        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception as error:  # Keep the connection URL and credentials out of output.
        print(f"Database configuration/connection failed ({type(error).__name__}).")
        return 1
    print("Database connection succeeded.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
