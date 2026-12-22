"""Fetch the commonly distributed Pima CSV and verify its SHA-256 digest."""
from __future__ import annotations

import hashlib
import urllib.request
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "data" / "pima.csv"
SOURCE = "https://raw.githubusercontent.com/jbrownlee/Datasets/master/pima-indians-diabetes.data.csv"
# Digest is intentionally populated from the downloaded source before use.
EXPECTED_SHA256 = "f1c6539d1e702d6a0985e76e17094d01b21af30b4bb8e5cd3676b1aa3f0e0c30"
HEADER = "pregnancies,glucose,blood_pressure,skin_thickness,insulin,bmi,diabetes_pedigree_function,age,outcome\n"


def download() -> str:
    request = urllib.request.Request(SOURCE, headers={"User-Agent": "diabetes-screening-education/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        raw = response.read()
    digest = hashlib.sha256(raw).hexdigest()
    if EXPECTED_SHA256 and digest != EXPECTED_SHA256:
        raise ValueError(f"Dataset checksum mismatch: {digest}")
    lines = raw.decode("utf-8").strip().splitlines()
    if len(lines) != 768 or any(len(line.split(",")) != 9 for line in lines):
        raise ValueError("Downloaded file did not match the expected 768 rows and 9 columns")
    DEST.parent.mkdir(parents=True, exist_ok=True)
    DEST.write_text(HEADER + "\n".join(lines) + "\n", encoding="utf-8")
    return digest


if __name__ == "__main__":
    print(f"Saved {DEST} (sha256={download()})")
