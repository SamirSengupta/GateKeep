"""
GateKeep - Cerebras AI Analysis Pipeline
Multi-pass agentic analysis of bank statement data using Cerebras API.
Uses direct HTTP requests to avoid SDK version conflicts.
"""

import json
import asyncio
import re
import requests
from typing import Dict, Any, Callable, Optional


# ── Cerebras API Config ────────────────────────────────────────────────────────
CEREBRAS_API_KEY = "YOUR API KEY HERE"
CEREBRAS_API_URL = "https://api.cerebras.ai/v1/chat/completions"

MODEL_FAST = "llama3.1-8b"
MODEL_DEEP = "qwen-3-235b-a22b-instruct-2507"


def call_cerebras(
    model: str,
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.3,
    max_tokens: int = 4096,
) -> str:
    """Make a chat completion call to Cerebras API with retry logic and fallback."""
    import time

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {CEREBRAS_API_KEY}",
    }

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": False,
    }

    models_to_try = [model]
    # If primary model fails, fall back to fast model
    if model == MODEL_DEEP:
        models_to_try.append(MODEL_FAST)

    last_error = None

    for current_model in models_to_try:
        payload["model"] = current_model

        for attempt in range(4):  # Up to 4 attempts per model
            try:
                wait_time = (2 ** attempt) * 2  # 2s, 4s, 8s, 16s
                if attempt > 0:
                    print(f"  [GateKeep] Retry {attempt} for {current_model}, waiting {wait_time}s...")
                    time.sleep(wait_time)

                response = requests.post(CEREBRAS_API_URL, headers=headers, json=payload, timeout=180)

                if response.status_code == 429:
                    # Rate limited - wait and retry
                    retry_after = int(response.headers.get("Retry-After", wait_time))
                    print(f"  [GateKeep] Rate limited on {current_model}. Waiting {retry_after}s...")
                    time.sleep(retry_after)
                    continue

                if response.status_code == 503:
                    # Service unavailable - wait and retry
                    print(f"  [GateKeep] Service unavailable for {current_model}. Waiting {wait_time}s...")
                    time.sleep(wait_time)
                    continue

                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                if current_model != model:
                    print(f"  [GateKeep] Succeeded with fallback model {current_model}")
                return content

            except requests.exceptions.RequestException as e:
                last_error = e
                print(f"  [GateKeep] Error on {current_model} attempt {attempt + 1}: {e}")
                continue

        print(f"  [GateKeep] All retries exhausted for {current_model}, trying next model...")

    raise Exception(f"All Cerebras API attempts failed. Last error: {last_error}")


def extract_json_from_response(text: str) -> Dict:
    """Extract JSON from a model response that may contain markdown code blocks."""
    # Try direct JSON parse first
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # Try to find JSON block in markdown
    json_match = re.search(r"```(?:json)?\s*\n?(.*?)\n?```", text, re.DOTALL)
    if json_match:
        try:
            return json.loads(json_match.group(1).strip())
        except json.JSONDecodeError:
            pass

    # Try to find any JSON-like structure
    brace_start = text.find("{")
    brace_end = text.rfind("}")
    if brace_start != -1 and brace_end != -1:
        try:
            return json.loads(text[brace_start:brace_end + 1])
        except json.JSONDecodeError:
            pass

    return {"error": "Could not parse JSON from response", "raw": text[:500]}


# ── Analysis Pass 1: Data Validation ──────────────────────────────────────────
def pass_validate_data(parsed_data: Dict[str, Any]) -> Dict[str, Any]:
    """Use fast model to validate and clean extracted transaction data."""

    tx_summary = []
    for tx in parsed_data["transactions"][:50]:
        tx_summary.append(f"{tx['date']} | {tx['description']} | ${tx['abs_amount']} | {tx['type']} | {tx['category']}")

    system_prompt = """You are a financial data validation agent. Your job is to review extracted bank statement transaction data and verify the categorization is correct.

Return a JSON object with:
{
    "validation_status": "passed" or "needs_review",
    "total_transactions_reviewed": number,
    "corrections": [{"index": n, "original_category": "...", "corrected_category": "...", "reason": "..."}],
    "data_quality_score": 0-100,
    "notes": "brief summary of data quality"
}

Only return valid JSON, no other text."""

    user_prompt = f"""Review these {len(tx_summary)} transactions extracted from a Bank of America statement:

Statement Period: {parsed_data.get('statement_period', 'Unknown')}
Total Credits: ${parsed_data['total_credits']}
Total Debits: ${parsed_data['total_debits']}

Transactions:
{chr(10).join(tx_summary)}

Validate the categorizations and identify any obvious mis-categorizations."""

    response = call_cerebras(MODEL_FAST, system_prompt, user_prompt)
    return extract_json_from_response(response)


# ── Analysis Pass 2: Spending Patterns ────────────────────────────────────────
def pass_spending_patterns(parsed_data: Dict[str, Any]) -> Dict[str, Any]:
    """Deep analysis of spending patterns using the large model."""

    system_prompt = """You are GateKeep, an expert financial analyst AI. Analyze the user's bank statement data and provide a comprehensive spending pattern analysis.

Return a JSON object with this EXACT structure:
{
    "summary": "2-3 sentence executive summary of spending behavior",
    "total_income": number,
    "total_spending": number,
    "savings_rate": "percentage string",
    "top_categories": [
        {"name": "category", "amount": number, "percentage": "pct string", "trend": "description"}
    ],
    "daily_average_spend": number,
    "highest_spend_day": {"date": "...", "amount": number, "description": "what they spent on"},
    "spending_velocity": "description of how quickly money leaves the account",
    "anomalies": [
        {"description": "...", "amount": number, "severity": "low/medium/high"}
    ],
    "patterns": [
        {"pattern": "description of a detected pattern", "insight": "what this means financially"}
    ]
}

Be specific with numbers. Only return valid JSON."""

    tx_data = json.dumps(parsed_data["transactions"][:50], indent=2)
    category_data = json.dumps(parsed_data["category_totals"], indent=2)

    user_prompt = f"""Analyze this Bank of America statement data:

Statement Period: {parsed_data.get('statement_period', 'Unknown')}
Beginning Balance: ${parsed_data.get('beginning_balance', 'N/A')}
Ending Balance: ${parsed_data.get('ending_balance', 'N/A')}
Total Credits: ${parsed_data['total_credits']}
Total Debits: ${parsed_data['total_debits']}
Net Change: ${parsed_data['net_change']}
Transaction Count: {parsed_data['transaction_count']}

Category Breakdown:
{category_data}

All Transactions:
{tx_data}

Provide a deep spending pattern analysis."""

    response = call_cerebras(MODEL_DEEP, system_prompt, user_prompt, temperature=0.2)
    return extract_json_from_response(response)


# ── Analysis Pass 3: Subscription Detection ──────────────────────────────────
def pass_subscription_detection(parsed_data: Dict[str, Any]) -> Dict[str, Any]:
    """Detect recurring charges and subscriptions."""

    system_prompt = """You are GateKeep, a subscription and recurring charge detection specialist. Analyze transaction data to identify all subscriptions, memberships, and recurring charges.

Return a JSON object with this EXACT structure:
{
    "subscriptions": [
        {
            "name": "service name",
            "amount": monthly_amount,
            "annual_cost": annual_projection,
            "category": "entertainment/productivity/fitness/streaming/etc",
            "essential": true/false,
            "description": "what this service is"
        }
    ],
    "total_monthly_subscriptions": number,
    "total_annual_subscriptions": number,
    "subscription_percentage_of_income": "percentage string",
    "potential_duplicates": ["any overlapping services"],
    "subscription_creep_warning": "assessment of subscription accumulation"
}

Only return valid JSON."""

    tx_data = json.dumps(parsed_data["transactions"][:50], indent=2)

    user_prompt = f"""Scan these Bank of America transactions for all recurring charges, subscriptions, and memberships:

Total Monthly Income: ${parsed_data['total_credits']}

All Transactions:
{tx_data}

Identify every subscription and recurring charge. Project annual costs. Flag non-essential ones."""

    response = call_cerebras(MODEL_DEEP, system_prompt, user_prompt, temperature=0.1)
    return extract_json_from_response(response)


# ── Analysis Pass 4: Savings Recommendations ────────────────────────────────
def pass_savings_recommendations(
    parsed_data: Dict[str, Any],
    spending_analysis: Dict[str, Any],
    subscription_analysis: Dict[str, Any]
) -> Dict[str, Any]:
    """Generate personalized savings recommendations."""

    system_prompt = """You are GateKeep, a personal finance advisor AI. Based on the user's spending data, patterns, and subscriptions, generate actionable savings recommendations.

Return a JSON object with this EXACT structure:
{
    "recommendations": [
        {
            "title": "short recommendation title",
            "description": "detailed explanation",
            "potential_monthly_savings": number,
            "potential_annual_savings": number,
            "difficulty": "easy/medium/hard",
            "priority": "high/medium/low",
            "category": "which spending category this targets"
        }
    ],
    "total_potential_monthly_savings": number,
    "total_potential_annual_savings": number,
    "quick_wins": ["list of immediate actions that can save money today"],
    "long_term_strategies": ["list of habits to build over time"],
    "budget_suggestion": {
        "needs_percentage": number,
        "wants_percentage": number,
        "savings_percentage": number,
        "suggested_allocations": {"category": amount}
    }
}

Be realistic and specific with savings amounts. Only return valid JSON."""

    user_prompt = f"""Based on this financial analysis, provide personalized savings recommendations:

SPENDING DATA:
- Total Income: ${parsed_data['total_credits']}
- Total Spending: ${parsed_data['total_debits']}
- Net Change: ${parsed_data['net_change']}
- Category Breakdown: {json.dumps(parsed_data['category_totals'])}

SPENDING ANALYSIS:
{json.dumps(spending_analysis, indent=2)[:2000]}

SUBSCRIPTION ANALYSIS:
{json.dumps(subscription_analysis, indent=2)[:2000]}

Generate specific, actionable savings recommendations ranked by potential impact."""

    response = call_cerebras(MODEL_DEEP, system_prompt, user_prompt, temperature=0.3)
    return extract_json_from_response(response)


# ── Analysis Pass 5: Financial Health Score ──────────────────────────────────
def pass_financial_health(
    parsed_data: Dict[str, Any],
    spending_analysis: Dict[str, Any],
    subscription_analysis: Dict[str, Any],
    savings_recommendations: Dict[str, Any]
) -> Dict[str, Any]:
    """Calculate comprehensive financial health score."""

    system_prompt = """You are GateKeep, a financial health assessment AI. Based on all the analysis data, compute a comprehensive financial health score.

Return a JSON object with this EXACT structure:
{
    "overall_score": number_0_to_100,
    "grade": "A+/A/B+/B/C+/C/D/F",
    "summary": "2-3 sentence overall assessment",
    "dimensions": [
        {
            "name": "dimension name",
            "score": number_0_to_100,
            "weight": "percentage of overall score",
            "assessment": "brief assessment",
            "icon": "emoji representing this dimension"
        }
    ],
    "strengths": ["list of financial strengths"],
    "areas_for_improvement": ["list of areas to improve"],
    "risk_factors": ["any financial risk factors detected"],
    "month_over_month_outlook": "prediction for next month based on patterns",
    "action_plan": [
        {"timeframe": "this week/this month/next 3 months", "action": "specific action to take"}
    ]
}

The dimensions should include: Savings Rate, Spending Control, Subscription Management, Emergency Fund Readiness, Income Utilization, and Debt Risk.
Only return valid JSON."""

    user_prompt = f"""Compute a comprehensive financial health score based on all analysis:

ACCOUNT SUMMARY:
- Beginning Balance: ${parsed_data.get('beginning_balance', 'N/A')}
- Ending Balance: ${parsed_data.get('ending_balance', 'N/A')}
- Total Income: ${parsed_data['total_credits']}
- Total Spending: ${parsed_data['total_debits']}
- Net Change: ${parsed_data['net_change']}
- Transaction Count: {parsed_data['transaction_count']}

SPENDING PATTERNS:
{json.dumps(spending_analysis, indent=2)[:1500]}

SUBSCRIPTIONS:
{json.dumps(subscription_analysis, indent=2)[:1000]}

SAVINGS POTENTIAL:
{json.dumps(savings_recommendations, indent=2)[:1500]}

Provide the full financial health assessment with scoring across all dimensions."""

    response = call_cerebras(MODEL_DEEP, system_prompt, user_prompt, temperature=0.2)
    return extract_json_from_response(response)


# ── Main Analysis Pipeline ───────────────────────────────────────────────────
async def run_analysis_pipeline(
    parsed_data: Dict[str, Any],
    progress_callback: Optional[Callable] = None
) -> Dict[str, Any]:
    """
    Run the full 5-pass analysis pipeline.
    progress_callback receives (step_number, step_name, status) updates.
    """

    results = {}

    async def report_progress(step: int, name: str, status: str):
        if progress_callback:
            await progress_callback(step, name, status)

    # Pass 1: Validate Data
    print("\n  [GateKeep] Pass 1/5: Data Validation...")
    await report_progress(1, "Data Validation", "running")
    try:
        results["validation"] = await asyncio.to_thread(pass_validate_data, parsed_data)
        await report_progress(1, "Data Validation", "complete")
        print("  [GateKeep] Pass 1/5: Done ✓")
    except Exception as e:
        print(f"  [GateKeep] Pass 1/5: Error - {e}")
        results["validation"] = {"error": str(e), "validation_status": "skipped"}
        await report_progress(1, "Data Validation", "error")

    await asyncio.sleep(3)  # Rate limit buffer

    # Pass 2: Spending Patterns
    print("  [GateKeep] Pass 2/5: Spending Pattern Analysis...")
    await report_progress(2, "Spending Pattern Analysis", "running")
    try:
        results["spending_patterns"] = await asyncio.to_thread(pass_spending_patterns, parsed_data)
        await report_progress(2, "Spending Pattern Analysis", "complete")
        print("  [GateKeep] Pass 2/5: Done ✓")
    except Exception as e:
        print(f"  [GateKeep] Pass 2/5: Error - {e}")
        results["spending_patterns"] = {"error": str(e)}
        await report_progress(2, "Spending Pattern Analysis", "error")

    await asyncio.sleep(3)  # Rate limit buffer

    # Pass 3: Subscription Detection
    print("  [GateKeep] Pass 3/5: Subscription Detection...")
    await report_progress(3, "Subscription Detection", "running")
    try:
        results["subscriptions"] = await asyncio.to_thread(pass_subscription_detection, parsed_data)
        await report_progress(3, "Subscription Detection", "complete")
        print("  [GateKeep] Pass 3/5: Done ✓")
    except Exception as e:
        print(f"  [GateKeep] Pass 3/5: Error - {e}")
        results["subscriptions"] = {"error": str(e)}
        await report_progress(3, "Subscription Detection", "error")

    await asyncio.sleep(3)  # Rate limit buffer

    # Pass 4: Savings Recommendations
    print("  [GateKeep] Pass 4/5: Savings Recommendations...")
    await report_progress(4, "Savings Recommendations", "running")
    try:
        results["savings"] = await asyncio.to_thread(
            pass_savings_recommendations,
            parsed_data,
            results.get("spending_patterns", {}),
            results.get("subscriptions", {})
        )
        await report_progress(4, "Savings Recommendations", "complete")
        print("  [GateKeep] Pass 4/5: Done ✓")
    except Exception as e:
        print(f"  [GateKeep] Pass 4/5: Error - {e}")
        results["savings"] = {"error": str(e)}
        await report_progress(4, "Savings Recommendations", "error")

    await asyncio.sleep(3)  # Rate limit buffer

    # Pass 5: Financial Health Score
    print("  [GateKeep] Pass 5/5: Financial Health Scoring...")
    await report_progress(5, "Financial Health Scoring", "running")
    try:
        results["health_score"] = await asyncio.to_thread(
            pass_financial_health,
            parsed_data,
            results.get("spending_patterns", {}),
            results.get("subscriptions", {}),
            results.get("savings", {})
        )
        await report_progress(5, "Financial Health Scoring", "complete")
        print("  [GateKeep] Pass 5/5: Done ✓")
    except Exception as e:
        print(f"  [GateKeep] Pass 5/5: Error - {e}")
        results["health_score"] = {"error": str(e)}
        await report_progress(5, "Financial Health Scoring", "error")

    print("  [GateKeep] Analysis pipeline complete!\n")
    return results
