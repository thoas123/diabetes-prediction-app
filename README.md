# Diabetes Screening Education System

An educational screening project built around the Pima Indians Diabetes Database. It is **not a diagnostic system**. Predictions are benchmark model outputs and must not be used to make medical or treatment decisions.

## Current project state

- Reproducible ML workflow compares logistic regression, random forest, SVM, and gradient boosting with stratified five-fold CV and a separate stratified holdout.
- FastAPI prediction service loads the fitted Joblib pipeline. The API does not expose a probability because clinical probability calibration has not been validated.
- Registration, Argon2 password hashing, JWT authentication, protected profiles, user-owned prediction history, deletion, dashboard counts, and admin-only aggregate overview are implemented.
- SQLAlchemy supports MySQL 8 and a local SQLite development database. Alembic migration `0001_initial_schema` creates users, predictions, model versions, and audit logs.
- Automated backend tests exercise auth, prediction, and record ownership.

## Project structure

```text
backend/       FastAPI routes, SQLAlchemy models, persistence, API tests, fitted pipeline
data/          Dataset destination (retrieved by the ML downloader)
frontend/      Vite React app, API client, auth context, UI tests, host rewrites
ml/            Dataset fetcher, training/evaluation code, report, methodology notes
migrations/    Alembic environment and initial schema revision
```

## ML data and measured results

The model uses the 768-row Pima Indians Diabetes Database, an old cohort of women of Pima heritage near Phoenix. It is suitable as a documented teaching benchmark, not for general-population or clinical use. Five measurements use zero as an unavailable-value sentinel; those are imputed inside each CV and fitted pipeline. Dataset provenance and additional limitations are in [ml/README.md](ml/README.md).

Training selected logistic regression by mean training-fold ROC-AUC. The single 20% holdout produced:

| Metric | Value |
| --- | ---: |
| Accuracy | 0.734 |
| Precision | 0.603 |
| Sensitivity | 0.704 |
| Specificity | 0.750 |
| F1 | 0.650 |
| ROC-AUC | 0.813 |

Confusion matrix: TN 75, FP 25, FN 16, TP 38. These values describe this split only and do not establish clinical performance. Full CV and holdout values are in `ml/evaluation.json`.

## Windows setup (Command Prompt)

From this directory:

```cmd
py -3.14 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m ml.download_dataset
.venv\Scripts\python.exe -m ml.train
copy .env.example .env
```

For local use, the API defaults to SQLite at `backend/app.db`; run the migration and start the server:

```cmd
.venv\Scripts\python.exe -m alembic upgrade head
.venv\Scripts\python.exe -m uvicorn backend.app:app --reload --port 8001
```

API docs are at `http://127.0.0.1:8001/docs`. Endpoints currently include:

- `GET /api/health`, `GET /api/model`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
- `GET/PATCH /api/profile`
- `POST/GET /api/predictions`, `DELETE /api/predictions/{id}`
- `GET /api/dashboard`, `GET /api/admin/overview`

## React frontend

In another Command Prompt:

```cmd
cd frontend
copy .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. The frontend uses the API base URL from `frontend/.env` and includes the landing, registration/login, dashboard, screening, history with date filters and pagination, profile, model information, privacy, and admin overview views. Build with `npm run build`; run its Vitest suite with `npm test`.

Prediction endpoints require `Authorization: Bearer <access_token>`. Registration requires a password of at least 8 characters. Rate limits apply to registration, login, and prediction routes.

## MySQL 8

Create a database and least-privilege user, then set environment variables before running Alembic or Uvicorn:

```cmd
set DATABASE_URL=mysql+pymysql://diabetes_user:URL_ENCODED_PASSWORD@127.0.0.1:3306/diabetes_app
set JWT_SECRET=GENERATE_A_LONG_RANDOM_SECRET
set FRONTEND_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
.venv\Scripts\python.exe -m alembic upgrade head
.venv\Scripts\python.exe -m uvicorn backend.app:app --reload --port 8001
```

Use HTTPS in production. Set a unique high-entropy `JWT_SECRET`; do not commit `.env`. The current logout endpoint records an audit event and tells the client to discard its stateless access token; server-side revocation and refresh tokens are not implemented yet. Create/promote administrators through a controlled database operations procedure; public registration always creates the `user` role.

## Tests

```cmd
.venv\Scripts\python.exe -m pytest backend\test_app.py -q
```

## Privacy and intended use

Prediction measurements are stored to support the authenticated user’s own history. Avoid entering identifiable or real clinical information into this academic demo. This project has no clinical validation, privacy impact assessment, or production security review. Assess applicable Kenya Data Protection Act obligations before handling real personal health data.

## Remaining work

Production token revocation/refresh, admin provisioning automation, deployment secrets/database setup, and broader end-to-end coverage remain. Backend API descriptions are generated by FastAPI/OpenAPI.
