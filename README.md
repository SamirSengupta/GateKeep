# GateKeep

GateKeep is a full-stack financial analysis app that parses Bank of America PDF statements and runs a multi-pass AI pipeline to produce:

- spending pattern analysis
- subscription detection
- savings recommendations
- financial health scoring

The project combines a FastAPI backend, a React + Vite frontend, and model inference via the Cerebras API.

## Table of Contents

1. Project Overview
2. Features
3. Architecture
4. Repository Structure
5. Prerequisites
6. Quick Start
7. Manual Development Setup
8. Configuration and Secrets
9. API Reference
10. Data Contracts
11. Frontend Flow
12. Troubleshooting
13. Security and Privacy Notes
14. Known Limitations
15. Recommended Next Improvements

## Project Overview

GateKeep is designed for rapid personal finance insight generation from statement PDFs.

High-level flow:

1. User uploads one or multiple statement PDFs.
2. Backend parses transactions and categorizes spending.
3. Parsed data is merged (if multiple statements).
4. A 5-pass AI analysis pipeline runs with progress streaming over SSE.
5. Frontend renders an interactive dashboard with charts, anomalies, and recommendations.

## Features

### Backend

- PDF parsing with `pdfplumber`
- BofA-specific transaction extraction and categorization
- Multi-file upload and aggregate merge
- Demo mode with synthetic dataset
- 5-stage AI analysis pipeline
- Server-Sent Events (SSE) progress streaming
- Cached per-session analysis retrieval

### Frontend

- Drag-and-drop multi-file upload
- Demo analysis trigger
- Real-time step progress UI for AI pipeline
- Dashboard with:
  - category donut and bar charts
  - cash-flow timeline
  - top merchants
  - day-of-week spending visualization
  - anomaly detection panel
  - transaction ledger
  - subscriptions section
  - savings recommendations
  - financial health score ring and dimensions

## Architecture

### Tech Stack

- Backend: FastAPI, Uvicorn, pdfplumber, requests
- Frontend: React 19, Vite 8, Chart.js, react-chartjs-2, lucide-react
- AI calls: direct HTTP requests to Cerebras Chat Completions API

### Analysis Pipeline (5 Passes)

Implemented in `server/analyzer.py`:

1. Data Validation
   - validates/corrects transaction categorization
   - model: `llama3.1-8b` (fast model)
2. Spending Patterns
   - deep spend behavior analysis
   - model: `qwen-3-235b-a22b-instruct-2507`
3. Subscription Detection
   - recurring charge extraction and annualized cost projection
   - model: `qwen-3-235b-a22b-instruct-2507`
4. Savings Recommendations
   - prioritized recommendations with estimated savings
   - model: `qwen-3-235b-a22b-instruct-2507`
5. Financial Health Score
   - multi-dimension scoring and action plan
   - model: `qwen-3-235b-a22b-instruct-2507`

The backend includes retry/backoff and model fallback behavior for resilience.

## Repository Structure

```text
KRONOS/
  run.bat
  README.md
  frontend/
    package.json
    vite.config.js
    src/
      App.jsx
      index.css
      main.jsx
      components/
        UploadView.jsx
        ProgressView.jsx
        DashboardView.jsx
        InsightsPanel.jsx
        Sidebar.jsx
        Topbar.jsx
        LoginModal.jsx
        ProfileModal.jsx
  server/
    main.py
    analyzer.py
    statement_parser.py
    requirements.txt
    test_client.py
    test_output.txt
    uploads/
```

## Prerequisites

Install these before running:

- Python 3.10+
- Node.js 18+ and npm
- Windows PowerShell or Command Prompt (for `run.bat` quick start)
- Internet access for model API calls

## Quick Start

### Windows one-command startup

From repo root:

```bat
run.bat
```

What this script does:

- installs Python dependencies (quiet mode)
- installs frontend npm dependencies
- starts backend at `http://localhost:8000`
- starts frontend at `http://localhost:5173`
- opens browser to frontend

## Manual Development Setup

If you want explicit control over each process:

### 1) Backend

```powershell
cd server
pip install -r requirements.txt
python main.py
```

Backend runs on `http://localhost:8000`.

### 2) Frontend

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173`.

Vite dev server proxies `/api/*` to backend (`vite.config.js`).

## Configuration and Secrets

### Current implementation detail

The API key is currently set directly in `server/analyzer.py` as `CEREBRAS_API_KEY`.

### Recommended approach

Move secrets to environment variables and keep them out of source control.

Example (recommended target):

```env
# server/.env (do not commit)
CEREBRAS_API_KEY=your_real_key_here
```

Then load it in backend code using `os.getenv`.

### Important security note

If a real API key has ever been committed or shared, rotate/revoke it immediately in your provider dashboard.

## API Reference

Base URL (local): `http://localhost:8000`

### POST `/api/upload`

Upload one or more PDF statements.

Request:

- Content-Type: `multipart/form-data`
- Field: `files` (repeat for multiple files)

Response (example):

```json
{
  "session_id": "uuid",
  "files": [
    {
      "filename": "march.pdf",
      "transactions": 42,
      "credits": 4200.00,
      "debits": 3100.00,
      "period": { "start": "March 1, 2026", "end": "March 31, 2026" }
    }
  ],
  "transaction_count": 42,
  "statement_period": { "start": "March 1, 2026", "end": "March 31, 2026" },
  "total_credits": 4200.00,
  "total_debits": 3100.00,
  "statements_count": 1
}
```

### POST `/api/demo`

Creates a synthetic demo session and returns upload-like metadata.

### GET `/api/analyze/{session_id}`

Starts analysis and streams progress using Server-Sent Events.

SSE event examples:

```json
{"step":1,"name":"Data Validation","status":"running"}
```

```json
{"step":1,"name":"Data Validation","status":"complete"}
```

```json
{"step":6,"name":"Analysis Complete","status":"done","results":{}}
```

### GET `/api/results/{session_id}`

Returns current status, parsed data summary, file metadata, and analysis results (if complete).

### GET `/`

Serves `frontend/index.html` from backend.

## Data Contracts

### Parsed data shape

The parser returns a structure like:

```json
{
  "statement_period": { "start": "...", "end": "..." },
  "account_last4": "7842",
  "beginning_balance": 5420.33,
  "ending_balance": 6010.11,
  "total_credits": 7700.42,
  "total_debits": 7110.64,
  "net_change": 589.78,
  "transaction_count": 35,
  "transactions": [
    {
      "date": "03/01/26",
      "description": "...",
      "amount": -48.72,
      "abs_amount": 48.72,
      "type": "debit",
      "category": "Transportation"
    }
  ],
  "category_totals": {
    "Groceries": 584.44,
    "Subscriptions & Memberships": 134.45
  }
}
```

### Analysis result keys

`analysis` returned by backend typically includes:

- `validation`
- `spending_patterns`
- `subscriptions`
- `savings`
- `health_score`

Each pass can return either structured JSON or an error object if that pass fails.

## Frontend Flow

Main flow in `frontend/src/App.jsx`:

1. `upload` view: user uploads PDF(s) or starts demo
2. `progress` view: subscribes to SSE events and updates step cards
3. `dashboard` view: renders charts, insights, and recommendations

The dashboard uses parsed data + analysis to render both deterministic and AI-derived insights.

## Troubleshooting

### 1) Upload succeeds but analysis fails

Check backend terminal logs for:

- API auth errors (401/403)
- rate limiting (429)
- provider availability (503)

The backend has retry logic, but invalid credentials still fail.

### 2) Frontend cannot call backend API

- ensure backend is running on port 8000
- ensure frontend is running on port 5173
- verify `frontend/vite.config.js` proxy settings

### 3) PDFs parse with zero transactions

Possible causes:

- statement format differs from expected BofA layout
- OCR/scan quality too low
- unsupported table/text arrangement

Try with clearer native digital statements first.

### 4) SSE progress appears stuck

- inspect browser devtools network for `/api/analyze/{session_id}`
- inspect backend logs for model request retries/timeouts

### 5) Port already in use

- free ports 8000/5173, or run services on alternate ports

## Security and Privacy Notes

- Statement PDFs may include sensitive financial data.
- Uploaded files are written to `server/uploads/`.
- Sessions are stored in memory and are not encrypted at rest by default.
- CORS is currently open (`allow_origins=["*"]`) for development convenience.

For production hardening:

- use environment variables or a secret manager for API keys
- add authentication and authorization
- restrict CORS origins
- add retention and deletion policies for uploaded files
- add structured logging with PII redaction

## Known Limitations

- Frontend includes calls to user/auth save-analysis endpoints that are not currently implemented in `server/main.py`:
  - `POST /api/auth/google`
  - `POST /api/save-analysis`
  - `GET /api/user/{email}/analyses`
  - `GET /api/user/{email}/analysis/{id}`
- Session state is in-memory only (lost on restart)
- Parser logic is tuned primarily for BofA statement formats
- No automated test suite is integrated into CI

## Recommended Next Improvements

1. Move all secrets to env vars and remove hardcoded keys.
2. Implement persistence for users and saved analyses (PostgreSQL/SQLite).
3. Add auth endpoints used by the frontend.
4. Add backend unit/integration tests for parser and API routes.
5. Add frontend tests for Upload, Progress, and Dashboard flows.
6. Add containerized deployment (Docker + compose).
7. Add production configuration profiles and stricter CORS/security headers.

---

If you want, I can also generate:

- a `.env.example` for backend/frontend
- a production-ready deployment section (Docker + Nginx + systemd)
- a concise contributor guide (`CONTRIBUTING.md`)

Project write-up: https://www.samcodeman.com/work/gatekeep
