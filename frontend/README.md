# React frontend

This Vite application uses the FastAPI backend and real account data. It includes public landing/model/privacy pages and authenticated registration, login, dashboard, screening, history, profile, and admin views.

## Local start

```cmd
copy .env.example .env
npm install
npm run dev
```

Set `VITE_API_URL` to the backend API base, including `/api`. The local example is `http://127.0.0.1:8001/api`.

## Verify

```cmd
npm run build
npm test
```

Netlify and Vercel SPA rewrites are included so React Router routes resolve when loaded directly. Configure the production API URL as the `VITE_API_URL` build environment variable and add the frontend origin to the backend `FRONTEND_ORIGINS` setting.
