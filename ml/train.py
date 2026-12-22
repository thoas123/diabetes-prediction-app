"""Train and compare reproducible screening models on the Pima dataset.

Run from the repository root with: python -m ml.train
The source CSV is intentionally acquired separately so its provenance is explicit.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score,
                             precision_score, recall_score, roc_auc_score)
from sklearn.model_selection import StratifiedKFold, cross_validate, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "pima.csv"
ARTIFACT = ROOT / "backend" / "model.joblib"
REPORT = ROOT / "ml" / "evaluation.json"
FEATURES = ["pregnancies", "glucose", "blood_pressure", "skin_thickness",
            "insulin", "bmi", "diabetes_pedigree_function", "age"]
TARGET = "outcome"
ZERO_IS_MISSING = ["glucose", "blood_pressure", "skin_thickness", "insulin", "bmi"]


def load_dataset(path: Path = DATA) -> tuple[pd.DataFrame, pd.Series]:
    """Load the documented 768-row CSV and convert physiologically impossible zeroes to NA."""
    frame = pd.read_csv(path)
    expected = FEATURES + [TARGET]
    if list(frame.columns) != expected:
        raise ValueError(f"Expected columns {expected}; received {list(frame.columns)}")
    if len(frame) != 768:
        raise ValueError(f"Expected 768 dataset rows; got {len(frame)}")
    frame = frame.replace([np.inf, -np.inf], np.nan)
    frame[ZERO_IS_MISSING] = frame[ZERO_IS_MISSING].mask(frame[ZERO_IS_MISSING].eq(0))
    if frame[TARGET].isna().any() or not set(frame[TARGET].unique()).issubset({0, 1}):
        raise ValueError("Outcome must contain only 0/1 values with no missing rows")
    return frame[FEATURES], frame[TARGET].astype(int)


def make_models() -> dict[str, Pipeline]:
    """Imputation and scaling live inside each pipeline to prevent fold leakage."""
    def pipeline(estimator: object, scale: bool = False) -> Pipeline:
        steps: list[tuple[str, object]] = [("imputer", SimpleImputer(strategy="median"))]
        if scale:
            steps.append(("scaler", StandardScaler()))
        steps.append(("classifier", estimator))
        return Pipeline(steps)

    return {
        "logistic_regression": pipeline(LogisticRegression(max_iter=2000, class_weight="balanced", random_state=42), True),
        "random_forest": pipeline(RandomForestClassifier(n_estimators=400, min_samples_leaf=3, class_weight="balanced", random_state=42, n_jobs=-1)),
        "svm": pipeline(SVC(C=1.0, kernel="rbf", probability=True, class_weight="balanced", random_state=42), True),
        "gradient_boosting": pipeline(GradientBoostingClassifier(random_state=42)),
    }


def evaluate(y_true: pd.Series, y_pred: np.ndarray, probabilities: np.ndarray) -> dict:
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    return {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision": float(precision_score(y_true, y_pred, zero_division=0)),
        "recall_sensitivity": float(recall_score(y_true, y_pred, zero_division=0)),
        "specificity": float(tn / (tn + fp)) if (tn + fp) else 0.0,
        "f1": float(f1_score(y_true, y_pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_true, probabilities)),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }


def train() -> dict:
    X, y = load_dataset()
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    scoring = {"roc_auc": "roc_auc", "f1": "f1", "recall": "recall", "accuracy": "accuracy"}
    candidates = {}
    for name, model in make_models().items():
        scores = cross_validate(model, X_train, y_train, cv=cv, scoring=scoring, n_jobs=-1)
        candidates[name] = {
            metric: {"mean": float(np.mean(scores[f"test_{metric}"])), "std": float(np.std(scores[f"test_{metric}"], ddof=1))}
            for metric in scoring
        }
    # ROC-AUC is the declared model-selection criterion, computed only on training folds.
    winner = max(candidates, key=lambda name: candidates[name]["roc_auc"]["mean"])
    fitted = clone(make_models()[winner]).fit(X_train, y_train)
    y_pred = fitted.predict(X_test)
    y_prob = fitted.predict_proba(X_test)[:, 1]
    result = {
        "model_name": winner,
        "model_version": datetime.now(timezone.utc).strftime("pima-%Y%m%dT%H%M%SZ"),
        "dataset": {"name": "Pima Indians Diabetes Database", "rows": int(len(X)), "features": FEATURES,
                    "train_rows": int(len(X_train)), "test_rows": int(len(X_test)),
                    "zero_sentinel_fields": ZERO_IS_MISSING},
        "selection": "Highest mean 5-fold training ROC-AUC; no test-set tuning",
        "cross_validation": candidates,
        "holdout": evaluate(y_test, y_pred, y_prob),
        "probability_calibration": "Not validated; probability must not be presented as calibrated clinical risk.",
        "limitations": ["Small historical cohort restricted to Pima women near Phoenix, Arizona.",
                        "Not representative of other populations or current clinical practice.",
                        "Binary outcome and input measurements do not establish diagnosis.",
                        "Zero sentinels are treated as missing for five measured fields and imputed within folds."],
    }
    ARTIFACT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"pipeline": fitted, "features": FEATURES, "model_version": result["model_version"],
                 "model_name": winner}, ARTIFACT)
    REPORT.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    return result


if __name__ == "__main__":
    print(json.dumps(train(), indent=2))
