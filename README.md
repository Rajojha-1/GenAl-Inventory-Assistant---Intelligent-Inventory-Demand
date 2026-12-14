# GenAI Inventory Assistant — Intelligent Inventory & Demand Planning

An end-to-end AI-powered inventory and demand planning platform built with **FastAPI**, **scikit-learn**, **Groq (`openai/gpt-oss-120b`)**, **Next.js 15**, and **Tailwind CSS** — localized in **Indian Rupees (`₹` / INR)** and **IST (UTC+05:30)**.

> **Team 14 · CA-2 Project:** Raj Ojha · Nishchay Agarwal · Pranjal Yagyasaini

---

## Project Links & Media

- **Demo Video:** [Watch Prototype Walkthrough (Google Drive)](https://drive.google.com/file/d/19pkx1emE1Dj47anCMg_vzldUWAAwABqv/view?usp=sharing)
- **Project Report (Google Doc):** [Read Full Report](https://docs.google.com/document/d/1wW1JV_xokdz5QtJAOF2a3VDsKPlHuakM5-hA9ixYyuA/edit?usp=sharing) · [Markdown Version (`PROJECT_REPORT.md`)](PROJECT_REPORT.md)
- **Backend API (Render):** [Health Check](https://genal-inventory-assistant-intelligent.onrender.com/api/health)

![GenAI Inventory Assistant Dashboard](docs/screenshots/01-home.png)

---

## Key Features

- **Time-Series Demand Forecasting:** Predicts 14-day and 30-day SKU demand using `HistGradientBoostingRegressor` (with optional `XGBRegressor` and a 14-day moving-average fallback for short histories), complete with 90% confidence bands and plain-English drivers.
- **Grounded GenAI Assistant (Groq Tool-Calling + TF-IDF RAG):** Queries live database and ML tools (`get_reorder_alerts`, `get_product_forecast`, `get_overstock_report`, `search_company_docs`, `draft_purchase_order`) so stock numbers and rupee costs are never hallucinated — with a deterministic `grounded_local` fallback if offline.
- **What-If Demand & Delay Simulator:** Interactive sliders (`-20%` to `+50%` demand uplift, `+0d` to `+14d` supplier delay) recalculate forecast curves, days of supply, and reorder quantities in real time.
- **Daily Planning Brief & CSV Export:** One-click executive summary via Groq and downloadable `reorder-plan-<horizon>d.csv`.
- **Purchase Orders & Supplier Email Drafts:** Draft POs from alerts or chat, approve/cancel as Admin, and auto-generate copyable supplier restock emails.
- **Defensive CSV Pipeline:** Cleans negative or missing `units_sold` to `0`, merges duplicate dates, skips unknown SKUs safely, and logs ingestion stats.
- **Multi-User Auth, RBAC & Audit Log:** Login and role selection (`Admin`, `Planner`, `Viewer`) on `/login` with PBKDF2-HMAC-SHA256 password hashing and an Admin-only Audit Log.
- **Interactive Architecture Screen (`/architecture`):** A `100vh` animated flow + staggered tech-stack slide built for live walkthroughs.

![Purchase Orders and Supplier Email Draft](docs/screenshots/04-results.png)

---

## System Architecture

```mermaid
flowchart LR
    UI["Next.js 15 + Tailwind UI"] --> API["FastAPI + RBAC Gate"]
    API --> DB["SQLAlchemy DB (SQLite / PostgreSQL)"]
    API --> ML["ML Forecaster (HistGradientBoosting)"]
    API --> RAG["TF-IDF Retriever"]
    API --> LLM["Groq API (openai/gpt-oss-120b)"]
    ML --> DB
    RAG --> DB
```

| Layer | Technology | Purpose |
| --- | --- | --- |
| **Frontend** | Next.js 15, Tailwind CSS, Recharts, `react-markdown` | Landing (`/`), Multi-user Login (`/login`), Console (`/dashboard`), Explainer (`/architecture`) |
| **Backend** | FastAPI, Uvicorn, Pydantic | REST API, RBAC enforcement, CSV ingestion, PO workflow |
| **ML & RAG** | `scikit-learn`, `pandas`, `numpy` | 11-feature recursive demand forecasting & TF-IDF policy retrieval |
| **GenAI** | Groq API (`openai/gpt-oss-120b`) | Multi-turn tool-calling, Daily Briefs, and Supplier Email drafts |
| **Database** | SQLAlchemy (SQLite / PostgreSQL) | `Supplier`, `Product`, `SalesHistory`, `PurchaseOrderDraft`, `AuditLog`, `User` |

---

## Demo Accounts (Login at `/login`)

| Role | Email | Password | Permissions |
| --- | --- | --- | --- |
| **Admin** | `admin@inventory.ai` | `admin123` | Full access, approve/cancel POs, view Audit Log |
| **Planner** | `planner@inventory.ai` | `planner123` | Forecasts, CSV upload, draft POs, AI Assistant |
| **Viewer** | `viewer@inventory.ai` | `viewer123` | Read-only forecasts, KPIs, and reports |

---

## Running Locally

### 1. Backend (FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
copy .env.example .env   # Add your GROQ_API_KEY (optional; local fallback works without a key)
.\.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`. Next.js automatically rewrites `/api/*` to `http://127.0.0.1:8000`.

### 3. Running Tests
```powershell
cd backend
.\.venv\Scripts\python -m pytest -v
```
All **9 unit & integration tests** pass covering overview KPIs, ML forecasting, RBAC, CSV cleaning, Groq chat tool-calling, Daily Brief, Supplier Email drafts, multi-user auth, overstock detection, and the lightweight direct-answer router.

---

## Use-Case Task

**Group No – 14 · Question 8: Lightweight Router for Direct Answers Without Tool Calls**

Implement a lightweight router in the existing FastAPI + Next.js codebase so simple queries (greetings, help, static inventory definitions) are answered directly without unnecessary tool calls, while preserving existing response fields/endpoints, defining clear handling for tool-requiring, ambiguous, invalid, and failure cases, and verifying everything with unit + integration tests (no live LLM calls).

---

## Implementation

- **Router & Direct Responses (`backend/app/assistant.py`):**
  - `classify_query_intent(message)` routes greetings (`direct_greeting`), capability/help prompts (`direct_help`), and static definitions (`direct_concept`) to `_build_direct_response(...)` (`route: "direct"`, `provider: "direct_router"`, `tool_trace: []`).
  - Queries referencing any SKU (`SKU-101`), live-data/action keyword (`forecast`, `alert`, `overstock`, `draft`, `summary`), or ambiguous inputs (`"status"`) route to `tool_required` (Groq tool loop or `grounded_local` fallback).
- **Input Validation (`backend/app/main.py`):**
  - `POST /api/chat` rejects empty/whitespace and `> 2000`-character payloads with `HTTP 400 Bad Request`.
- **UI States (`frontend/components/ChatPanel.jsx`):**
  - Renders `direct_router`, `groq (openai/gpt-oss-120b)`, or `grounded_local` badges, tool-trace chips when tools execute, one-click `Draft PO` actions, and inline error bubbles on `400`/network errors.
- **Trade-Off:** Rule-based classification runs in `<1ms` with zero extra LLM tokens; unusual phrasings safely fall through to `tool_required` rather than risking an inaccurate shortcut.
- **Verification (`backend/tests/test_api.py`):**
  - `test_lightweight_router_unit_and_api` verifies direct vs. tool-required routing, boundary/invalid inputs (`400`), and offline fallback (`llm_provider="local"`, zero live API calls) alongside all existing forecast, replenishment, approval, and chat tests (`9 passed`).

---

## Deploying to Render (Backend) & Vercel (Frontend)

### Backend on Render (`render.yaml` included)
- **Root Directory:** `backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health Check Path:** `/api/health`
- **Environment Variables:** `GROQ_API_KEY`, `GROQ_MODEL=openai/gpt-oss-120b`, `LLM_PROVIDER=auto`, `ALLOWED_ORIGINS=*`, `DATABASE_URL` (optional Render PostgreSQL URL; `postgres://` is auto-normalized to `postgresql://`).

### Frontend on Vercel
- **Root Directory:** `frontend`
- **Framework Preset:** Next.js
- **Environment Variable:** `NEXT_PUBLIC_API_URL=https://your-render-service.onrender.com` (no trailing slash)
