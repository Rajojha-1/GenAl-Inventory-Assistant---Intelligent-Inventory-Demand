# GenAI Inventory Assistant
**Intelligent Inventory & Demand Planning**

*Team 14 · Raj Ojha · Nishchay Agarwal · Pranjal Yagyasaini*

---

## Project Description

GenAI Inventory Assistant is a full-stack inventory and demand planning system that turns historical sales records and supplier data into demand forecasts, stockout alerts, and purchase order drafts within seconds. It solves the problem of slow, manual spreadsheet planning—where under-forecasting causes lost sales and over-forecasting locks up working capital—for inventory planners, operations analysts, and supply chain managers. Users ask questions in plain language or inspect a visual dashboard to see which products need replenishment and why.

The system is built with a FastAPI (Python) backend, a SQLAlchemy database (SQLite by default, PostgreSQL-ready), a Next.js 15 and Tailwind CSS dashboard, and Recharts for interactive time-series charts. A gradient-boosted regression model predicts daily product demand, a TF-IDF retrieval index searches supplier notes and inventory policies, and the Groq API (`openai/gpt-oss-120b`) orchestrates tool-calling to answer questions from live data.

The defining design choice is strict database grounding: the language model never invents stock counts or reorder quantities from memory, and every recommendation is backed by live queries, forecast math, and role-based access control—with a built-in deterministic fallback if no external API key is present.

---

## Objectives

- **Automate** stockout and overstock detection across all monitored products using daily sales history and supplier lead times.
- **Forecast** 14-day and 30-day product demand with confidence bands using a gradient-boosted time-series model and a moving-average fallback for short histories.
- **Ground** every conversational AI answer in verified database queries, forecast outputs, and retrieved policy documents so zero numbers are hallucinated.
- **Enforce** role-based access control (`Admin`, `Planner`, `Viewer`) across purchase order drafting, approvals, CSV ingestion, and audit logging.
- **Keep** setup simple and low-cost by running locally with SQLite, `scikit-learn`, and an optional free-tier Groq API key (plus offline local fallback).

---

## Key Features

- **Conversational Inventory Assistant:** Ask plain-language questions about stock risk, forecasts, or overstock and receive grounded answers with tool-call traces.
- **Time-Series Demand Forecasting:** View 14-day or 30-day demand predictions with 90% confidence bands, trend percentages, and plain-English drivers per SKU.
- **What-If Demand & Delay Simulator:** Adjust demand uplift (`-20%` to `+50%`) and supplier delay (`+0d` to `+14d`) sliders to recalculate reorder quantities live.
- **Daily Planning Brief & CSV Export:** Generate a four-bullet executive summary via Groq and download the full reorder plan as a CSV file.
- **Purchase Order Workflow & Supplier Email Drafts:** Draft POs from any alert or chat message, approve or cancel as Admin, and generate ready-to-send supplier emails.
- **CSV Ingestion & Cleaning Pipeline:** Upload ERP or sales CSV files with automatic imputation for negative or missing quantities and safe skipping of unknown SKUs.
- **SKU Search & Multi-Filters:** Filter inventory by health status (`critical`, `warning`, `healthy`, `overstock`), warehouse location, or keyword search.
- **Role-Based Access Control & Audit Log:** Switch between `Admin`, `Planner`, and `Viewer` roles and inspect every recorded action in the Audit Log tab.

---

## Use Cases / Scenarios

### Scenario 1: Preventing an Imminent Stockout
A Planner opens the dashboard on Monday morning and asks the Assistant, *"Which SKUs are at critical risk?"* The Assistant invokes the live reorder alert tool and flags `SKU-102` (USB-C 65W GaN Fast Charger) with 0.9 days of supply against a 7-day lead time, allowing the Planner to draft a 480-unit purchase order in one click.

### Scenario 2: Simulating a Promotion & Supplier Delay
A Supply Chain Manager selects `SKU-101` (Wireless Ergonomic Mouse) on the Demand & Stock view before a seasonal campaign. They drag the Demand slider to `+25%` and Delay to `+3d`, immediately seeing days of supply drop and the recommended PO quantity update before committing a draft.

### Scenario 3: Ingesting Messy ERP Sales Exports
An Operations Analyst exports daily sales from an external spreadsheet containing blank cells and negative return typos. They upload the file in the CSV Pipeline tab, where the backend cleans invalid rows to `0`, skips unrecognized SKUs, updates the database, and reports exact ingested, cleaned, and skipped counts.

### Scenario 4: Auditing and Approving Replenishment
An Admin reviews pending purchase orders drafted by Planners, previews the auto-generated supplier restock email, and clicks **Approve**. Every draft, approval, and CSV upload appears in the Admin-only Audit Log tab for compliance tracking.

---

## Technical Architecture

### Architecture Overview

```mermaid
flowchart LR
    User["User (Next.js + Tailwind UI)"] --> API["FastAPI Backend"]
    API --> DB["SQLAlchemy DB (SQLite / PostgreSQL)"]
    API --> ML["Forecasting Engine (HistGradientBoosting)"]
    API --> RAG["TF-IDF Retriever"]
    API --> LLM["Groq API (openai/gpt-oss-120b)"]
    LLM --> API
    ML --> DB
    RAG --> DB
```

*Caption: System architecture showing the Next.js frontend communicating with the FastAPI backend, SQLAlchemy database, ML forecasting engine, TF-IDF retriever, and Groq LLM.*

### System Components

- **Next.js + Tailwind UI** (`frontend/app/page.jsx`, `frontend/components/`): Renders KPI cards, Recharts forecast charts, What-If sliders, PO tables, CSV uploader, Audit Log, and the Markdown chat drawer.
- **FastAPI Backend** (`backend/app/main.py`): Exposes REST endpoints (`/api/overview`, `/api/inventory`, `/api/forecast/{sku}`, `/api/brief`, `/api/purchase-orders`, `/api/ingest/csv`, `/api/chat`, `/api/audit-logs`) and enforces RBAC headers.
- **SQLAlchemy DB** (`backend/app/database.py`): Stores `Supplier`, `Product`, `SalesHistory`, `PurchaseOrderDraft`, and `AuditLog` tables in SQLite or PostgreSQL.
- **Data Pipeline** (`backend/app/pipeline.py`): Seeds 4 suppliers, 10 SKUs, and 150 days of sales history on startup, and validates/cleans uploaded CSVs.
- **Forecasting Engine** (`backend/app/forecasting.py`): Trains `HistGradientBoostingRegressor` (or `XGBRegressor` when installed) on lag, rolling, and calendar features, with a moving-average fallback.
- **TF-IDF Retriever** (`backend/app/rag.py`): Indexes supplier contracts, product notes, and inventory policies using `TfidfVectorizer` and cosine similarity.
- **Groq LLM & Tool Loop** (`backend/app/assistant.py`): Executes multi-turn function calling against live DB/ML tools via Groq (`openai/gpt-oss-120b`), with a deterministic local fallback.

### Data Flow

1. User triggers an action in the **Next.js + Tailwind UI** (asks a question, selects a SKU, uploads a CSV, or requests a Daily Brief).
2. **FastAPI Backend** validates the request and checks `X-User-Role` permissions.
3. For forecasts or inventory views, **Forecasting Engine** queries **SQLAlchemy DB** (`SalesHistory` and `Product`), engineers lag/rolling features, and returns predictions and reorder advice.
4. For chat queries, **Groq LLM** selects and calls tools (`get_reorder_alerts`, `get_product_forecast`, `search_company_docs`, `draft_purchase_order`) backed by **SQLAlchemy DB**, **Forecasting Engine**, and **TF-IDF Retriever**.
5. **FastAPI Backend** returns the structured JSON response, tool trace, and Markdown reply to the **Next.js + Tailwind UI** for display.

---

## Project Workflow

1. **Milestone 1: Environment & Database Setup**
   - Activity 1.1: Initialize project structure and virtual environment
   - Activity 1.2: Define SQLAlchemy models and role permissions
2. **Milestone 2: Data Pipeline & ML Forecasting**
   - Activity 2.1: Seed realistic inventory and sales history
   - Activity 2.2: Build CSV cleaning and validation pipeline
   - Activity 2.3: Implement time-series demand forecasting
3. **Milestone 3: RAG Retrieval & Groq Tool-Calling**
   - Activity 3.1: Build TF-IDF knowledge retriever
   - Activity 3.2: Wire Groq function-calling and local fallback
4. **Milestone 4: FastAPI REST & RBAC Endpoints**
   - Activity 4.1: Implement inventory, forecast, and brief routes
   - Activity 4.2: Implement PO workflow, email draft, and audit routes
5. **Milestone 5: Next.js & Tailwind Dashboard**
   - Activity 5.1: Build dashboard layout, KPIs, and SKU table
   - Activity 5.2: Build forecast chart with What-If simulator
   - Activity 5.3: Build Markdown chat panel, PO modal, and Audit tab
6. **Milestone 6: Automated Testing & Build Verification**
   - Activity 6.1: Write and run FastAPI pytest suite
   - Activity 6.2: Verify Next.js production build

---

## Prerequisites

### Technical Knowledge
- Basic Python (REST APIs and pandas)
- Basic JavaScript / React (components and fetch)
- Basic SQL concepts (tables and foreign keys)

### Software Requirements
- Python 3.13.3 (or 3.11+)
- Node.js v24.10.0 (or 18+) and npm 11+
- Modern web browser (Chrome or Edge) and code editor

### API / Account Requirements
- Free Groq API key from `https://console.groq.com` (optional)
- No account needed for database (SQLite) or offline local fallback mode

---

## Milestones & Activities

### Milestone 1: Environment & Database Setup
Set up the repository structure, Python dependencies, environment configuration, and SQLAlchemy database schema.

#### Activity 1.1: Initialize project structure and virtual environment
Create `backend/` and `frontend/` directories, add `backend/requirements.txt`, and create a Python virtual environment so packages remain isolated. Add `.gitignore` to exclude `.venv/`, `node_modules/`, `.next/`, `.env`, and `*.db`.

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\pip install -r backend\requirements.txt
```
*Caption: Creating the backend virtual environment and installing Python dependencies.*

#### Activity 1.2: Define SQLAlchemy models and role permissions
Define `Supplier`, `Product`, `SalesHistory`, `PurchaseOrderDraft`, and `AuditLog` in `backend/app/database.py`, and configure `ROLE_PERMISSIONS` (`admin`, `planner`, `viewer`) plus `.env` loading in `backend/app/config.py`.

```python
ROLE_PERMISSIONS = {
    "admin": {"read", "forecast", "ingest", "draft_po", "approve_po", "view_audit"},
    "planner": {"read", "forecast", "ingest", "draft_po"},
    "viewer": {"read", "forecast"},
}
```
*Caption: Role-based permission mapping in `backend/app/config.py`.*

**Note:** Never commit `backend/.env` containing your `GROQ_API_KEY`; keep it in `.gitignore` and use `backend/.env.example` as a template.

**Checkpoint:** Database tables initialize cleanly on import and `ROLE_PERMISSIONS` resolves all three roles.

---

### Milestone 2: Data Pipeline & ML Forecasting
Build the automatic dataset seeder, CSV ingestion pipeline with cleaning rules, and the gradient-boosted time-series forecaster.

#### Activity 2.1: Seed realistic inventory and sales history
Implement `seed_database_if_empty` in `backend/app/pipeline.py` to populate 4 suppliers, 10 SKUs (covering critical, warning, healthy, and overstock states), and 150 days of daily sales with weekly seasonality and promotions.

#### Activity 2.2: Build CSV cleaning and validation pipeline
Implement `ingest_sales_csv` in `backend/app/pipeline.py` to validate required columns (`sku`, `date`, `units_sold`), impute negative or non-numeric quantities to `0`, skip unknown SKUs, and log ingestion stats to `AuditLog`.

```python
raw_units = pd.to_numeric(row.get("units_sold"), errors="coerce")
if pd.isna(raw_units) or raw_units < 0:
    units = 0
    rows_cleaned += 1
else:
    units = int(round(float(raw_units)))
```
*Caption: Fallback cleaning rule for invalid sales quantities in `backend/app/pipeline.py`.*

#### Activity 2.3: Implement time-series demand forecasting
In `backend/app/forecasting.py`, engineer calendar (`dow`, `dom`, `is_weekend`), lag (`lag_1`, `lag_7`, `lag_14`), and rolling (`roll_7`, `roll_14`, `roll_30`) features. Train `HistGradientBoostingRegressor` (with optional `XGBRegressor`) for recursive multi-step forecasting with 90% confidence intervals, falling back to a 14-day moving average when fewer than 28 days of history exist.

**Checkpoint:** Calling `forecast_product(db, "SKU-101", 14)` returns 14 daily predictions, confidence bounds, days of supply, and explainable reasons.

---

### Milestone 3: RAG Retrieval & Groq Tool-Calling
Connect the company knowledge retriever and the Groq LLM function-calling loop so the assistant reasons over live data.

#### Activity 3.1: Build TF-IDF knowledge retriever
In `backend/app/rag.py`, index supplier contracts, product notes, and reorder/overstock policies using `TfidfVectorizer` and return the top-k matching snippets via cosine similarity.

#### Activity 3.2: Wire Groq function-calling and local fallback
In `backend/app/assistant.py`, define `TOOL_SCHEMAS` and implement `_run_groq_tool_loop` calling `https://api.groq.com/openai/v1/chat/completions` (`openai/gpt-oss-120b`) up to 4 tool rounds. Also implement `generate_daily_brief` and `generate_supplier_email`, with automatic fallback to `grounded_local` if no key is provided.

```python
resp = await client.post(
    GROQ_API_URL,
    headers={"Authorization": f"Bearer {api_key}"},
    json={"model": settings.groq_model, "messages": messages, "tools": TOOL_SCHEMAS},
)
```
*Caption: Calling Groq's OpenAI-compatible tool-calling endpoint in `backend/app/assistant.py`.*

**Note:** Verify which model IDs your Groq account has enabled (e.g., `openai/gpt-oss-120b`); an unavailable model ID returns HTTP `404` and triggers the local fallback.

**Checkpoint:** Posting a question to `handle_chat_query` invokes live tools and returns a grounded Markdown reply with `tool_trace`.

---

### Milestone 4: FastAPI REST & RBAC Endpoints
Expose all backend capabilities over HTTP with CORS, header-based RBAC, and input validation.

#### Activity 4.1: Implement inventory, forecast, and brief routes
In `backend/app/main.py`, add `GET /api/health`, `GET /api/overview`, `GET /api/inventory` (with `status`, `warehouse`, `category`, and `search` filters), `GET /api/forecast/{sku}`, and `GET /api/brief`.

#### Activity 4.2: Implement PO workflow, email draft, and audit routes
Add `POST /api/purchase-orders` (`draft_po` permission), `PATCH /api/purchase-orders/{po_id}` (`approve_po` permission for `admin` only), `POST /api/purchase-orders/{po_id}/email`, `POST /api/ingest/csv`, `POST /api/chat`, and `GET /api/audit-logs` (`view_audit` permission for `admin` only).

**Checkpoint:** Starting `uvicorn app.main:app --port 8000` serves interactive API docs at `/docs` and enforces `403` on unauthorized roles.

---

### Milestone 5: Next.js & Tailwind Dashboard
Build the three-column operations console with Next.js 15, Tailwind CSS, Recharts, and `react-markdown`.

#### Activity 5.1: Build dashboard layout, KPIs, and SKU table
Configure `/api/*` rewrites in `frontend/next.config.mjs` to proxy to `http://127.0.0.1:8000`. In `frontend/app/page.jsx`, build the navigation sidebar (with RBAC role selector), 4 KPI cards, Daily Brief banner, Export Reorder CSV button, and searchable/filterable SKU Health table.

#### Activity 5.2: Build forecast chart with What-If simulator
In `frontend/components/ForecastPanel.jsx`, render a Recharts `ComposedChart` bridging historical sales into the predicted line and 90% confidence band, plus Demand (`-20%` to `+50%`) and Delay (`+0d` to `+14d`) sliders that recalculate reorder quantities live.

#### Activity 5.3: Build Markdown chat panel, PO modal, and Audit tab
In `frontend/components/ChatPanel.jsx`, render assistant replies with `react-markdown` and `remark-gfm`, display tool-trace tags, and wire one-click PO draft buttons. Add the Supplier Email modal in Purchase Orders and the Admin Audit Log view.

**Note:** If port `3000` is already in use, `npm run dev` falls back to `3001`; ensure the backend runs on port `8000` so Next.js rewrites succeed.

**Checkpoint:** Opening `http://localhost:3000` loads all 10 SKUs, renders the `SKU-101` chart, and responds to chat queries.

---

### Milestone 6: Automated Testing & Build Verification
Verify API correctness, RBAC rules, CSV cleaning, Groq integration, and the Next.js production bundle.

#### Activity 6.1: Write and run FastAPI pytest suite
Write integration tests in `backend/tests/test_api.py` using an isolated temporary SQLite database and `TestClient`, then run:

```powershell
cd backend
.\.venv\Scripts\python -m pytest -v
```
*Caption: Running the FastAPI integration test suite.*

#### Activity 6.2: Verify Next.js production build
Run `npm run build` in `frontend/` to confirm TypeScript/linting checks and static route generation succeed without errors.

**Checkpoint:** All 6 backend tests pass and `next build` exits with code `0`.

---

## Exploring the Application

### Home Page
![Home Page](docs/screenshots/01-home.png)
*The main Inventory & Demand Planning console showing KPI cards, the SKU-101 demand forecast chart, SKU Health table, and the Assistant drawer.*

The user sees overall stock value, critical/warning/overstock counts, and can filter SKUs by status, warehouse, or keyword, or switch between `Demand & Stock`, `Purchase Orders`, `CSV Pipeline`, and `Audit Log`.

### Input Section
![Input and What-If Simulator](docs/screenshots/02-input-whatif.png)
*Adjusting the What-If Demand/Delay sliders and submitting a natural-language question in the Assistant sidebar.*

The user can drag the Demand (`-20%` to `+50%`) and Delay (`+0d` to `+14d`) sliders, upload a CSV file, or type a question in the chat input; empty chat messages and malformed CSVs are validated before processing.

### Processing State
![Processing State](docs/screenshots/03-processing.png)
*Visual feedback while the Assistant queries live inventory and forecast tools.*

While a request runs, the chat drawer displays a status indicator (`Querying inventory tools...`) and action buttons (`Generating...`) disable to prevent duplicate submissions.

### Results Section
![Results, Daily Brief, and Email Draft](docs/screenshots/04-results.png)
*The Daily Planning Brief, Groq tool-call response with tool-trace badges, and the Supplier Email Draft modal.*

The user receives:
- **KPI Summary:** Total stock value, critical stockout count, low-stock warning count, and overstock capital tied up.
- **Forecast & What-If Output:** Historical vs. predicted daily demand chart, 90% confidence band, days of supply, and updated PO quantity.
- **Grounded Assistant Reply:** Formatted Markdown analysis, model/provider badge, executed tool-trace pills, and one-click `Draft PO` buttons.
- **Actionable Exports & Drafts:** Downloadable `reorder-plan-<horizon>d.csv`, Purchase Order status tracking, copyable supplier restock emails, and Admin audit logs.

---

## Results / Outcomes

- **100% Automated Test Pass Rate (9/9 tests)** — verified by running `.\.venv\Scripts\python -m pytest -v` covering `/api/overview`, `/api/forecast/{sku}`, RBAC (`403` vs `200`), CSV cleaning, `/api/chat`, `/api/brief`, `/api/purchase-orders/{id}/email`, `/api/overstock`, and the lightweight direct-answer router.
- **Live Groq Tool-Calling Verified (`200 OK`)** — verified via `TestClient` against `openai/gpt-oss-120b`, confirming the model invoked `get_reorder_alerts` and returned grounded SKU numbers without hallucination.
- **Clean Production Frontend Build (Exit Code 0)** — verified by running `npm run build` (`next build`), producing optimized routes with zero compile or lint errors.
- **End-to-End Pipeline & RBAC Enforcement** — verified by ingesting malformed CSV rows (cleaning negative units to `0` and skipping unknown SKUs) and blocking `Viewer`/`Planner` roles from Admin-only approval and audit endpoints.

---

## Use-Case Task

**Group No – 14 · Question 8: Lightweight Router for Direct Answers Without Tool Calls**

Inspect the codebase to identify affected agent/router modules, classification functions, Pydantic schemas or ORM models, API endpoints, and React views. Implement a lightweight router so simple queries are answered directly without unnecessary tool calls while keeping existing response fields and endpoints working. Define behavior for simple vs. tool-requiring queries, ambiguous/partial inputs, invalid queries, and failure cases without inventing numbers or exposing secrets. Add unit tests with mocks or small fixtures (no live external LLM calls) plus an API or integration test, including negative and boundary cases. Demonstrate expected before/after routing outputs and how the UI displays success, fallback, and error states. Identify changed files and functions, key trade-offs, test commands, and verification that forecast, replenishment, approvals, and chat still work.

---

## Implementation

### 1. Affected & Changed Files and Functions
- **Router & Direct Response (`backend/app/assistant.py`):**
  - `classify_query_intent(message: str) -> str`: Classifies incoming messages into `direct_greeting`, `direct_help`, `direct_concept`, or `tool_required`.
  - `_build_direct_response(intent, message, role)`: Generates grounded direct answers for greetings, help/role usage, and static inventory definitions (`safety stock`, `reorder point`, `MOQ`, `days of supply`, `lead time`, `overstock`) with `tool_trace: []`, `citations: []`, `suggested_actions: []`, `provider: "direct_router"`, and `route: "direct"`.
  - `handle_chat_query(...)`: Invokes `classify_query_intent(message)` before calling Groq or running local DB/ML tools, and adds `"route"` (`"direct"` | `"tool_loop"` | `"grounded_local"`) to all responses while preserving every existing response field.
- **API Endpoint & Validation (`backend/app/main.py`):**
  - `ChatRequest` & `chat_endpoint` (`POST /api/chat`): Rejects empty/whitespace messages and oversized messages (`> 2000` characters) with `HTTP 400 Bad Request`.
- **React View (`frontend/components/ChatPanel.jsx`):**
  - Displays the provider/route badge (`direct_router`, `groq (openai/gpt-oss-120b)`, or `grounded_local`), tool-trace chips (omitted cleanly when `tool_trace` is empty), one-click `Draft PO` buttons on tool responses, and inline `Error: ...` messages on `400`/network failures.
- **Automated Tests (`backend/tests/test_api.py`):**
  - `test_lightweight_router_unit_and_api`: Unit tests `classify_query_intent` and integration-tests `POST /api/chat` in offline local mode (`monkeypatch` on `settings` with `llm_provider="local"`, zero live API calls).

### 2. Routing Behavior & Edge Cases
- **Simple Queries (`direct_greeting`, `direct_help`, `direct_concept`):** Answered in `<5ms` with zero DB, ML, or Groq calls, and without inventing any company stock numbers.
- **Tool-Requiring Queries (`tool_required`):** Triggered whenever a SKU (`SKU-101`), number, or live-data/action keyword (`forecast`, `alert`, `risk`, `overstock`, `draft`, `po`, `summary`, `which`, `show`, `check`) appears.
- **Ambiguous / Partial Inputs:** Short or unclear inputs such as `"status"` or `"Show safety stock for SKU-101"` safely classify as `tool_required` so they are never answered with generic guesses.
- **Invalid Queries & Failure Cases:** Empty (`"   "`) or oversized (`2001` chars) inputs return `HTTP 400`. If Groq times out or fails, `tool_required` queries fall back to `grounded_local` without exposing `GROQ_API_KEY`.

### 3. Before vs. After Routing Output
- **Before (`POST /api/chat` with `{"message": "hi"}`):** Routed to Groq `TOOL_SCHEMAS` (or TF-IDF + `get_inventory_overview` locally), returning `tool_trace: [{"tool": "get_inventory_overview", ...}]`.
- **After (`POST /api/chat` with `{"message": "hi"}`):**
  ```json
  {
    "reply": "Hello! I'm the **GenAI Inventory Assistant** (signed in as `planner`). Ask me about stockout risks, 14/30-day SKU forecasts, overstock capital, or drafting purchase orders.",
    "provider": "direct_router",
    "route": "direct",
    "tool_trace": [],
    "citations": [],
    "suggested_actions": []
  }
  ```

### 4. UI States & Key Trade-Offs
- **UI States:** *Success* renders Markdown with a `direct_router` or `groq` badge and optional `tool_trace` chips; *Fallback* renders `grounded_local` with live DB/ML numbers; *Error* renders `Error: <detail>` inside the assistant bubble without crashing the dashboard.
- **Trade-Offs:** Deterministic keyword/pattern routing adds `<1ms` latency and saves Groq tokens/rate limits, at the cost of potentially routing unusually phrased greetings to `tool_required`—which is a safe false-negative because the tool loop still answers accurately.

### 5. Verification
- **Test Command:** `cd backend; .\.venv\Scripts\python -m pytest -v`
- **Result:** **9 passed** — confirming that the lightweight router, ML forecasting (`test_forecast_sku`), replenishment (`test_overstock_detection_unit_and_api`), PO approvals (`test_rbac_purchase_orders`), CSV cleaning (`test_csv_ingest_cleaning`), and chat (`test_chat_assistant`) all work together cleanly.

---

## Future Scope

- **PostgreSQL & Vector Store Migration:** Switch `DATABASE_URL` to managed PostgreSQL with `pgvector` for larger multi-year SKU catalogs and semantic search.
- **Automated Supplier Dispatch:** Integrate SMTP or supplier webhook APIs so approved POs send automatically instead of requiring manual copy-paste.
- **Multi-Warehouse Stock Transfers:** Recommend internal stock rebalancing between warehouses (e.g., `WH-North` to `WH-Central`) before ordering from external suppliers.
- **Scheduled Alerting:** Add background cron jobs to send daily stockout briefs and critical alerts to Slack or WhatsApp.
- **Richer External Signals:** Incorporate holiday calendars, marketing campaign dates, and weather signals into the forecasting feature matrix.

---

## Conclusion

GenAI Inventory Assistant demonstrates that conversational AI can safely automate inventory and demand planning when every response is grounded in live database queries and machine-learning forecasts. Built with FastAPI, `scikit-learn`, Next.js, Tailwind CSS, and Groq function-calling, the system replaces manual spreadsheet lookups with explainable reorder recommendations, What-If simulations, and role-gated purchase order workflows. Its key architectural lesson—combining strict tool-execution grounding with a zero-dependency local fallback—makes the assistant reliable for real operations and directly reusable in other enterprise analytics domains.
