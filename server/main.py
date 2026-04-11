"""
GateKeep - FastAPI Backend
Agentic AI for Bank of America Statement Analysis
Supports multiple PDF uploads, SQLite persistence, and user profiles.
"""

import sys
import os
import uuid
import json
import asyncio
import sqlite3
from pathlib import Path
from datetime import datetime
from typing import Dict, Any, List, Optional

# Add server directory to path for imports
sys.path.insert(0, str(Path(__file__).parent))

from fastapi import FastAPI, UploadFile, File, HTTPException, Form
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from statement_parser import parse_bofa_statement, generate_demo_data
from analyzer import run_analysis_pipeline

# ── App Setup ─────────────────────────────────────────────────────────────────
app = FastAPI(title="GateKeep", description="Agentic AI for BofA Statement Analysis")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Storage for analysis sessions
UPLOAD_DIR = Path(__file__).parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

FRONTEND_DIR = Path(__file__).parent.parent / "frontend"
DB_PATH = Path(__file__).parent / "gatekeep.db"

sessions: Dict[str, Dict[str, Any]] = {}


# ── SQLite Database ───────────────────────────────────────────────────────────

def init_db():
    """Initialize SQLite database with users and analyses tables."""
    conn = sqlite3.connect(str(DB_PATH))
    c = conn.cursor()

    c.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            name TEXT,
            picture TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            last_login TEXT DEFAULT CURRENT_TIMESTAMP
        )
    """)

    c.execute("""
        CREATE TABLE IF NOT EXISTS analyses (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            title TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            parsed_data TEXT,
            analysis_results TEXT,
            file_infos TEXT,
            summary TEXT,
            FOREIGN KEY (user_email) REFERENCES users(email)
        )
    """)

    conn.commit()
    conn.close()


init_db()


def get_db():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


# ── Models ────────────────────────────────────────────────────────────────────

class GoogleAuthRequest(BaseModel):
    email: str
    name: str
    picture: Optional[str] = None


# ── Auth Endpoints ────────────────────────────────────────────────────────────

@app.post("/api/auth/google")
async def google_auth(req: GoogleAuthRequest):
    """Handle Google sign-in (mock or real). Creates/finds user in SQLite."""
    conn = get_db()
    c = conn.cursor()

    # Check if user exists
    c.execute("SELECT * FROM users WHERE email = ?", (req.email,))
    user = c.fetchone()

    if user:
        # Update last login
        c.execute("UPDATE users SET last_login = ?, name = ?, picture = ? WHERE email = ?",
                  (datetime.utcnow().isoformat(), req.name, req.picture, req.email))
        conn.commit()
    else:
        # Create new user
        user_id = str(uuid.uuid4())
        c.execute("INSERT INTO users (id, email, name, picture, created_at, last_login) VALUES (?, ?, ?, ?, ?, ?)",
                  (user_id, req.email, req.name, req.picture,
                   datetime.utcnow().isoformat(), datetime.utcnow().isoformat()))
        conn.commit()

    # Get analysis count
    c.execute("SELECT COUNT(*) FROM analyses WHERE user_email = ?", (req.email,))
    analysis_count = c.fetchone()[0]

    conn.close()

    return {
        "status": "ok",
        "email": req.email,
        "name": req.name,
        "picture": req.picture,
        "analysis_count": analysis_count,
    }


@app.post("/api/auth/logout")
async def logout():
    return {"status": "ok"}


# ── User Data Endpoints ──────────────────────────────────────────────────────

@app.get("/api/user/{email}/analyses")
async def get_user_analyses(email: str):
    """Get all past analyses for a user."""
    conn = get_db()
    c = conn.cursor()
    c.execute("""
        SELECT id, title, created_at, summary, file_infos
        FROM analyses WHERE user_email = ?
        ORDER BY created_at DESC
    """, (email,))
    rows = c.fetchall()
    conn.close()

    analyses = []
    for row in rows:
        analyses.append({
            "id": row["id"],
            "title": row["title"],
            "created_at": row["created_at"],
            "summary": row["summary"],
            "file_infos": json.loads(row["file_infos"]) if row["file_infos"] else [],
        })

    return {"analyses": analyses}


@app.get("/api/user/{email}/analysis/{analysis_id}")
async def get_user_analysis(email: str, analysis_id: str):
    """Get a specific past analysis for a user."""
    conn = get_db()
    c = conn.cursor()
    c.execute("""
        SELECT * FROM analyses WHERE id = ? AND user_email = ?
    """, (analysis_id, email))
    row = c.fetchone()
    conn.close()

    if not row:
        raise HTTPException(status_code=404, detail="Analysis not found")

    return {
        "id": row["id"],
        "title": row["title"],
        "created_at": row["created_at"],
        "parsed_data": json.loads(row["parsed_data"]) if row["parsed_data"] else {},
        "analysis_results": json.loads(row["analysis_results"]) if row["analysis_results"] else {},
        "file_infos": json.loads(row["file_infos"]) if row["file_infos"] else [],
        "summary": row["summary"],
    }


@app.post("/api/save-analysis")
async def save_analysis(
    session_id: str = Form(...),
    user_email: str = Form(...),
    title: str = Form(None),
):
    """Save an analysis to the database for a user."""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session = sessions[session_id]
    if not session.get("analysis"):
        raise HTTPException(status_code=400, detail="No analysis results to save")

    analysis_id = str(uuid.uuid4())
    parsed_json = json.dumps({
        k: v for k, v in session["parsed_data"].items() if k != "raw_text"
    })
    analysis_json = json.dumps(session["analysis"])
    file_infos_json = json.dumps(session.get("file_infos", []))

    # Generate auto-title if none provided
    if not title:
        period = session["parsed_data"].get("statement_period")
        if period:
            title = f"Statement Analysis — {period.get('start', '')} to {period.get('end', '')}"
        else:
            title = f"Analysis — {datetime.utcnow().strftime('%b %d, %Y')}"

    # Generate summary
    sp = session["analysis"].get("spending_patterns", {})
    summary = sp.get("summary", "Financial analysis completed.")

    conn = get_db()
    c = conn.cursor()
    c.execute("""
        INSERT INTO analyses (id, user_email, title, created_at, parsed_data, analysis_results, file_infos, summary)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (analysis_id, user_email, title, datetime.utcnow().isoformat(),
          parsed_json, analysis_json, file_infos_json, summary))
    conn.commit()
    conn.close()

    return {"status": "saved", "analysis_id": analysis_id, "title": title}


# ── Upload / Analysis Endpoints ──────────────────────────────────────────────

def merge_parsed_data(all_parsed: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Merge multiple parsed statement datasets into one aggregated dataset."""
    if len(all_parsed) == 1:
        return all_parsed[0]

    merged_transactions = []
    all_periods = []
    total_credits = 0
    total_debits = 0
    category_totals: Dict[str, float] = {}

    for pd in all_parsed:
        merged_transactions.extend(pd.get("transactions", []))
        if pd.get("statement_period"):
            all_periods.append(pd["statement_period"])
        total_credits += pd.get("total_credits", 0)
        total_debits += pd.get("total_debits", 0)
        for cat, amt in pd.get("category_totals", {}).items():
            category_totals[cat] = category_totals.get(cat, 0) + amt

    merged_transactions.sort(key=lambda x: x.get("date", ""))

    period = None
    if all_periods:
        starts = [p.get("start", "") for p in all_periods if p.get("start")]
        ends = [p.get("end", "") for p in all_periods if p.get("end")]
        if starts and ends:
            period = {"start": min(starts), "end": max(ends)}

    beginning_balance = all_parsed[0].get("beginning_balance")
    ending_balance = all_parsed[-1].get("ending_balance")

    raw_texts = "\n---\n".join([pd.get("raw_text", "")[:2000] for pd in all_parsed])

    return {
        "statement_period": period,
        "account_last4": all_parsed[0].get("account_last4"),
        "beginning_balance": beginning_balance,
        "ending_balance": ending_balance,
        "total_credits": round(total_credits, 2),
        "total_debits": round(total_debits, 2),
        "net_change": round(total_credits - total_debits, 2),
        "transaction_count": len(merged_transactions),
        "transactions": merged_transactions,
        "category_totals": {k: round(v, 2) for k, v in sorted(category_totals.items(), key=lambda x: -x[1])},
        "raw_text": raw_texts[:5000],
        "statements_count": len(all_parsed),
    }


@app.post("/api/upload")
async def upload_statements(files: List[UploadFile] = File(...)):
    """Upload one or more BofA statement PDFs for analysis."""
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")

    session_id = str(uuid.uuid4())
    all_parsed = []
    file_infos = []

    for f in files:
        if not f.filename.lower().endswith(".pdf"):
            continue

        file_path = UPLOAD_DIR / f"{session_id}_{f.filename}"
        content = await f.read()
        with open(file_path, "wb") as fh:
            fh.write(content)

        try:
            parsed = parse_bofa_statement(str(file_path))
            all_parsed.append(parsed)
            file_infos.append({
                "filename": f.filename,
                "transactions": parsed["transaction_count"],
                "credits": parsed["total_credits"],
                "debits": parsed["total_debits"],
                "period": parsed.get("statement_period"),
            })
        except Exception as e:
            file_infos.append({
                "filename": f.filename,
                "error": str(e),
            })

    if not all_parsed:
        raise HTTPException(status_code=422, detail="No valid PDF statements could be parsed")

    merged = merge_parsed_data(all_parsed)

    sessions[session_id] = {
        "status": "parsed",
        "parsed_data": merged,
        "file_infos": file_infos,
        "analysis": None,
        "progress": [],
    }

    return {
        "session_id": session_id,
        "files": file_infos,
        "transaction_count": merged["transaction_count"],
        "statement_period": merged.get("statement_period"),
        "total_credits": merged["total_credits"],
        "total_debits": merged["total_debits"],
        "statements_count": len(all_parsed),
    }


@app.post("/api/demo")
async def start_demo():
    """Start a demo analysis with synthetic data."""
    session_id = str(uuid.uuid4())
    parsed_data = generate_demo_data()

    sessions[session_id] = {
        "status": "parsed",
        "parsed_data": parsed_data,
        "file_infos": [{"filename": "demo_march_2026.pdf", "transactions": parsed_data["transaction_count"],
                        "credits": parsed_data["total_credits"], "debits": parsed_data["total_debits"],
                        "period": parsed_data.get("statement_period")}],
        "analysis": None,
        "progress": [],
    }

    return {
        "session_id": session_id,
        "files": sessions[session_id]["file_infos"],
        "transaction_count": parsed_data["transaction_count"],
        "statement_period": parsed_data.get("statement_period"),
        "total_credits": parsed_data["total_credits"],
        "total_debits": parsed_data["total_debits"],
        "statements_count": 1,
    }


@app.get("/api/analyze/{session_id}")
async def analyze_statement(session_id: str):
    """Run the AI analysis pipeline with SSE progress updates."""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session = sessions[session_id]
    if session["status"] == "analyzing":
        raise HTTPException(status_code=409, detail="Analysis already in progress")

    session["status"] = "analyzing"
    parsed_data = session["parsed_data"]

    async def event_stream():
        progress_queue = asyncio.Queue()

        async def progress_callback(step: int, name: str, status: str):
            event = {"step": step, "name": name, "status": status}
            session["progress"].append(event)
            await progress_queue.put(event)

        analysis_task = asyncio.create_task(
            run_analysis_pipeline(parsed_data, progress_callback)
        )

        total_steps = 5
        completed = 0

        while completed < total_steps:
            try:
                event = await asyncio.wait_for(progress_queue.get(), timeout=120)
                yield f"data: {json.dumps(event)}\n\n"
                if event["status"] in ("complete", "error"):
                    completed += 1
            except asyncio.TimeoutError:
                yield f"data: {json.dumps({'step': 0, 'name': 'timeout', 'status': 'error'})}\n\n"
                break

        results = await analysis_task
        session["analysis"] = results
        session["status"] = "complete"

        yield f"data: {json.dumps({'step': 6, 'name': 'Analysis Complete', 'status': 'done', 'results': results})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )


@app.get("/api/results/{session_id}")
async def get_results(session_id: str):
    """Get cached analysis results."""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session = sessions[session_id]
    return {
        "status": session["status"],
        "parsed_data": {
            k: v for k, v in session["parsed_data"].items()
            if k != "raw_text"
        },
        "file_infos": session.get("file_infos", []),
        "analysis": session.get("analysis"),
    }


# ── Serve Frontend ────────────────────────────────────────────────────────────

@app.get("/")
async def serve_index():
    return FileResponse(FRONTEND_DIR / "index.html")

@app.get("/style.css")
async def serve_css():
    return FileResponse(FRONTEND_DIR / "style.css", media_type="text/css")

@app.get("/app.js")
async def serve_js():
    return FileResponse(FRONTEND_DIR / "app.js", media_type="application/javascript")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
