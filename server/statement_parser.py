"""
GateKeep - BofA Statement Parser
Extracts and categorizes transactions from Bank of America PDF statements.
"""

import re
import pdfplumber
from datetime import datetime
from typing import List, Dict, Any, Optional


# ── Category Keywords ──────────────────────────────────────────────────────────
CATEGORY_RULES: Dict[str, List[str]] = {
    "Groceries": [
        "walmart", "target", "costco", "kroger", "safeway", "whole foods",
        "trader joe", "aldi", "publix", "heb", "food lion", "wegmans",
        "grocery", "market", "supermarket", "fresh", "sprouts", "piggly"
    ],
    "Dining & Restaurants": [
        "mcdonald", "starbucks", "chipotle", "chick-fil-a", "subway",
        "domino", "pizza", "burger", "taco bell", "wendy", "dunkin",
        "doordash", "grubhub", "uber eats", "postmates", "restaurant",
        "cafe", "diner", "grill", "kitchen", "sushi", "panda express",
        "popeyes", "panera", "chilis", "applebee", "ihop", "waffle"
    ],
    "Subscriptions & Memberships": [
        "netflix", "spotify", "hulu", "disney+", "disney plus", "hbo",
        "apple.com/bill", "amazon prime", "youtube premium", "audible",
        "adobe", "microsoft 365", "google storage", "icloud", "dropbox",
        "gym", "planet fitness", "la fitness", "crunch", "peloton",
        "membership", "subscription", "recurring", "monthly"
    ],
    "Utilities & Bills": [
        "electric", "water", "gas bill", "internet", "comcast", "att",
        "verizon", "t-mobile", "sprint", "spectrum", "cox", "utility",
        "power", "energy", "sewage", "trash", "waste management",
        "xfinity", "frontier", "centurylink"
    ],
    "Transportation": [
        "shell", "chevron", "exxon", "bp ", "gas station", "fuel",
        "uber", "lyft", "taxi", "parking", "toll", "transit", "metro",
        "bus", "train", "amtrak", "airline", "flight", "delta",
        "united", "southwest", "american air", "jetblue", "spirit",
        "gasoline", "sunoco", "wawa gas", "speedway", "7-eleven fuel"
    ],
    "Shopping": [
        "amazon", "ebay", "etsy", "best buy", "apple store", "nike",
        "adidas", "zara", "h&m", "nordstrom", "macy", "tjx", "tj maxx",
        "marshalls", "ross", "old navy", "gap", "kohls", "sephora",
        "ulta", "bath & body", "home depot", "lowes", "ikea", "wayfair",
        "wish.com", "shein", "temu"
    ],
    "Entertainment": [
        "movie", "cinema", "amc", "regal", "ticket", "concert", "event",
        "live nation", "ticketmaster", "steam", "playstation", "xbox",
        "nintendo", "game", "bowling", "arcade", "museum", "zoo", "park"
    ],
    "Healthcare": [
        "pharmacy", "cvs", "walgreens", "rite aid", "doctor", "hospital",
        "medical", "dental", "vision", "health", "clinic", "urgent care",
        "labcorp", "quest diagnostic", "insurance premium"
    ],
    "Insurance": [
        "geico", "state farm", "allstate", "progressive", "usaa",
        "liberty mutual", "insurance", "premium"
    ],
    "Transfers & Payments": [
        "zelle", "venmo", "paypal", "cash app", "transfer", "wire",
        "ach", "payment", "autopay", "bill pay"
    ],
    "ATM & Cash": [
        "atm", "cash withdrawal", "withdraw"
    ],
    "Income": [
        "direct dep", "payroll", "salary", "deposit", "interest paid",
        "refund", "reimbursement", "cashback reward"
    ],
    "Fees & Charges": [
        "overdraft", "maintenance fee", "service charge", "atm fee",
        "foreign transaction", "late fee", "interest charged"
    ],
}


def categorize_transaction(description: str) -> str:
    """Categorize a transaction based on its description."""
    desc_lower = description.lower()
    for category, keywords in CATEGORY_RULES.items():
        for keyword in keywords:
            if keyword in desc_lower:
                return category
    return "Other"


def parse_amount(amount_str: str) -> Optional[float]:
    """Parse a dollar amount string into a float."""
    if not amount_str:
        return None
    cleaned = amount_str.replace(",", "").replace("$", "").strip()
    # Handle negative amounts (debits)
    negative = False
    if cleaned.startswith("-") or cleaned.startswith("("):
        negative = True
        cleaned = cleaned.strip("-()").strip()
    try:
        value = float(cleaned)
        return -value if negative else value
    except ValueError:
        return None


def extract_text_from_pdf(pdf_path: str) -> str:
    """Extract all text from a PDF file."""
    full_text = ""
    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            text = page.extract_text()
            if text:
                full_text += text + "\n"
    return full_text


def extract_tables_from_pdf(pdf_path: str) -> List[List[str]]:
    """Extract tabular data from a PDF file."""
    all_rows = []
    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            tables = page.extract_tables()
            if tables:
                for table in tables:
                    for row in table:
                        if row and any(cell for cell in row if cell):
                            all_rows.append([str(cell).strip() if cell else "" for cell in row])
    return all_rows


def parse_bofa_statement(pdf_path: str) -> Dict[str, Any]:
    """
    Parse a Bank of America statement PDF and extract structured data.
    Returns a dict with statement metadata and list of transactions.
    """
    raw_text = extract_text_from_pdf(pdf_path)
    table_data = extract_tables_from_pdf(pdf_path)

    # Extract statement period
    period_match = re.search(
        r"(?:Statement [Pp]eriod|For the period)\s*[:\-]?\s*"
        r"(\w+ \d{1,2},?\s*\d{4})\s*(?:to|through|-)\s*(\w+ \d{1,2},?\s*\d{4})",
        raw_text
    )
    statement_period = None
    if period_match:
        statement_period = {
            "start": period_match.group(1).strip(),
            "end": period_match.group(2).strip()
        }

    # Extract account number (masked)
    acct_match = re.search(r"[Aa]ccount\s*#?\s*[:\-]?\s*[\*xX]+\s*(\d{4})", raw_text)
    account_last4 = acct_match.group(1) if acct_match else None

    # Extract beginning and ending balance
    begin_bal_match = re.search(r"[Bb]eginning [Bb]alance\s*\$?([\d,]+\.?\d*)", raw_text)
    end_bal_match = re.search(r"[Ee]nding [Bb]alance\s*\$?([\d,]+\.?\d*)", raw_text)
    beginning_balance = parse_amount(begin_bal_match.group(1)) if begin_bal_match else None
    ending_balance = parse_amount(end_bal_match.group(1)) if end_bal_match else None

    # Parse transactions from text lines
    transactions = []
    # BofA format: MM/DD/YY or MM/DD/YYYY  Description  Amount
    tx_pattern = re.compile(
        r"(\d{1,2}/\d{1,2}(?:/\d{2,4})?)\s+"  # Date
        r"(.+?)\s+"                              # Description
        r"(-?\$?[\d,]+\.\d{2})\s*$"             # Amount
    )

    # Also handle format with two amounts (amount + running balance)
    tx_pattern_with_balance = re.compile(
        r"(\d{1,2}/\d{1,2}(?:/\d{2,4})?)\s+"    # Date
        r"(.+?)\s+"                                # Description
        r"(-?\$?[\d,]+\.\d{2})\s+"                # Amount
        r"(-?\$?[\d,]+\.\d{2})\s*$"              # Running balance
    )

    lines = raw_text.split("\n")
    current_year = datetime.now().year

    for line in lines:
        line = line.strip()
        if not line:
            continue

        match = tx_pattern_with_balance.match(line)
        if not match:
            match = tx_pattern.match(line)

        if match:
            groups = match.groups()
            date_str = groups[0]
            description = groups[1].strip()
            amount_str = groups[2]
            running_balance_str = groups[3] if len(groups) > 3 else None

            amount = parse_amount(amount_str)
            if amount is None:
                continue

            # Normalize date
            if len(date_str.split("/")[-1]) == 2:
                date_str += f"/{current_year}" if "/" not in date_str[5:] else ""

            category = categorize_transaction(description)
            tx_type = "credit" if amount > 0 else "debit"

            transaction = {
                "date": date_str,
                "description": description,
                "amount": round(amount, 2),
                "abs_amount": round(abs(amount), 2),
                "type": tx_type,
                "category": category,
            }
            if running_balance_str:
                transaction["running_balance"] = parse_amount(running_balance_str)

            transactions.append(transaction)

    # If we couldn't parse line-by-line, try from table data
    if not transactions and table_data:
        for row in table_data:
            # Try to find date-like cell in first position
            if not row or not row[0]:
                continue
            date_match = re.match(r"\d{1,2}/\d{1,2}(?:/\d{2,4})?", row[0])
            if date_match:
                date_str = row[0].strip()
                description = row[1].strip() if len(row) > 1 else ""
                amount_str = row[2].strip() if len(row) > 2 else (row[-1].strip() if row else "")
                amount = parse_amount(amount_str)
                if amount is not None:
                    category = categorize_transaction(description)
                    tx_type = "credit" if amount > 0 else "debit"
                    transactions.append({
                        "date": date_str,
                        "description": description,
                        "amount": round(amount, 2),
                        "abs_amount": round(abs(amount), 2),
                        "type": tx_type,
                        "category": category,
                    })

    # Build category summary
    category_totals: Dict[str, float] = {}
    for tx in transactions:
        cat = tx["category"]
        if tx["type"] == "debit":
            category_totals[cat] = category_totals.get(cat, 0) + tx["abs_amount"]

    total_credits = sum(tx["abs_amount"] for tx in transactions if tx["type"] == "credit")
    total_debits = sum(tx["abs_amount"] for tx in transactions if tx["type"] == "debit")

    return {
        "statement_period": statement_period,
        "account_last4": account_last4,
        "beginning_balance": beginning_balance,
        "ending_balance": ending_balance,
        "total_credits": round(total_credits, 2),
        "total_debits": round(total_debits, 2),
        "net_change": round(total_credits - total_debits, 2),
        "transaction_count": len(transactions),
        "transactions": transactions,
        "category_totals": {k: round(v, 2) for k, v in sorted(category_totals.items(), key=lambda x: -x[1])},
        "raw_text": raw_text[:5000],  # First 5000 chars for AI context
    }


def generate_demo_data() -> Dict[str, Any]:
    """Generate synthetic BofA statement data for demo purposes."""
    transactions = [
        {"date": "03/01/26", "description": "DIRECT DEP ACME CORP PAYROLL", "amount": 3850.00, "abs_amount": 3850.00, "type": "credit", "category": "Income"},
        {"date": "03/02/26", "description": "SHELL OIL 57442 HOUSTON TX", "amount": -48.72, "abs_amount": 48.72, "type": "debit", "category": "Transportation"},
        {"date": "03/03/26", "description": "NETFLIX.COM 866-579-7172 CA", "amount": -15.49, "abs_amount": 15.49, "type": "debit", "category": "Subscriptions & Memberships"},
        {"date": "03/03/26", "description": "SPOTIFY USA 877-778-8672", "amount": -10.99, "abs_amount": 10.99, "type": "debit", "category": "Subscriptions & Memberships"},
        {"date": "03/04/26", "description": "WHOLE FOODS MKT #10234 AUSTIN TX", "amount": -127.43, "abs_amount": 127.43, "type": "debit", "category": "Groceries"},
        {"date": "03/04/26", "description": "STARBUCKS STORE 67832", "amount": -6.45, "abs_amount": 6.45, "type": "debit", "category": "Dining & Restaurants"},
        {"date": "03/05/26", "description": "AMAZON.COM AMZN.COM/BILL WA", "amount": -89.99, "abs_amount": 89.99, "type": "debit", "category": "Shopping"},
        {"date": "03/06/26", "description": "UBER TRIP 3F8K2 HELP.UBER.COM", "amount": -23.47, "abs_amount": 23.47, "type": "debit", "category": "Transportation"},
        {"date": "03/06/26", "description": "CHIPOTLE 2341 ONLINE", "amount": -14.25, "abs_amount": 14.25, "type": "debit", "category": "Dining & Restaurants"},
        {"date": "03/07/26", "description": "AT&T BILL PAYMENT 800-288-2020", "amount": -85.00, "abs_amount": 85.00, "type": "debit", "category": "Utilities & Bills"},
        {"date": "03/08/26", "description": "PLANET FITNESS MONTHLY", "amount": -24.99, "abs_amount": 24.99, "type": "debit", "category": "Subscriptions & Memberships"},
        {"date": "03/09/26", "description": "TARGET #1823 HOUSTON TX", "amount": -67.32, "abs_amount": 67.32, "type": "debit", "category": "Groceries"},
        {"date": "03/10/26", "description": "DOORDASH DASHER DIRECT", "amount": -31.87, "abs_amount": 31.87, "type": "debit", "category": "Dining & Restaurants"},
        {"date": "03/11/26", "description": "ADOBE CREATIVE CLD 408-536-6000", "amount": -54.99, "abs_amount": 54.99, "type": "debit", "category": "Subscriptions & Memberships"},
        {"date": "03/12/26", "description": "COSTCO WHSE #0841 HOUSTON TX", "amount": -215.68, "abs_amount": 215.68, "type": "debit", "category": "Groceries"},
        {"date": "03/13/26", "description": "ZELLE PAYMENT TO JOHN D", "amount": -200.00, "abs_amount": 200.00, "type": "debit", "category": "Transfers & Payments"},
        {"date": "03/14/26", "description": "GEICO AUTO INSURANCE", "amount": -142.00, "abs_amount": 142.00, "type": "debit", "category": "Insurance"},
        {"date": "03/15/26", "description": "DIRECT DEP ACME CORP PAYROLL", "amount": 3850.00, "abs_amount": 3850.00, "type": "credit", "category": "Income"},
        {"date": "03/15/26", "description": "CHEVRON 93274 HOUSTON TX", "amount": -52.18, "abs_amount": 52.18, "type": "debit", "category": "Transportation"},
        {"date": "03/16/26", "description": "AMC THEATRES 24 TICKET", "amount": -28.00, "abs_amount": 28.00, "type": "debit", "category": "Entertainment"},
        {"date": "03/17/26", "description": "MCDONALDS F25873 HOUSTON TX", "amount": -9.47, "abs_amount": 9.47, "type": "debit", "category": "Dining & Restaurants"},
        {"date": "03/18/26", "description": "AMAZON PRIME MEMBERSHIP", "amount": -14.99, "abs_amount": 14.99, "type": "debit", "category": "Subscriptions & Memberships"},
        {"date": "03/19/26", "description": "CVS PHARMACY #7423", "amount": -34.56, "abs_amount": 34.56, "type": "debit", "category": "Healthcare"},
        {"date": "03/20/26", "description": "COMCAST CABLE COMM 800-934-6489", "amount": -79.99, "abs_amount": 79.99, "type": "debit", "category": "Utilities & Bills"},
        {"date": "03/21/26", "description": "KROGER #532 FUEL CENTER", "amount": -44.30, "abs_amount": 44.30, "type": "debit", "category": "Transportation"},
        {"date": "03/22/26", "description": "BEST BUY #0624 HOUSTON TX", "amount": -249.99, "abs_amount": 249.99, "type": "debit", "category": "Shopping"},
        {"date": "03/23/26", "description": "H-E-B #341 HOUSTON TX", "amount": -98.23, "abs_amount": 98.23, "type": "debit", "category": "Groceries"},
        {"date": "03/24/26", "description": "UBER EATS PENDING HELP.UBER.COM", "amount": -27.63, "abs_amount": 27.63, "type": "debit", "category": "Dining & Restaurants"},
        {"date": "03/25/26", "description": "MAINTENANCE FEE", "amount": -12.00, "abs_amount": 12.00, "type": "debit", "category": "Fees & Charges"},
        {"date": "03/26/26", "description": "INTEREST PAID THIS PERIOD", "amount": 0.42, "abs_amount": 0.42, "type": "credit", "category": "Income"},
        {"date": "03/27/26", "description": "VENMO PAYMENT 839274", "amount": -75.00, "abs_amount": 75.00, "type": "debit", "category": "Transfers & Payments"},
        {"date": "03/28/26", "description": "HOME DEPOT #4521 HOUSTON TX", "amount": -63.41, "abs_amount": 63.41, "type": "debit", "category": "Shopping"},
        {"date": "03/29/26", "description": "STARBUCKS STORE 67832", "amount": -5.95, "abs_amount": 5.95, "type": "debit", "category": "Dining & Restaurants"},
        {"date": "03/30/26", "description": "DISNEY PLUS 888-905-7888", "amount": -13.99, "abs_amount": 13.99, "type": "debit", "category": "Subscriptions & Memberships"},
        {"date": "03/31/26", "description": "WALMART SUPERCENTER #3847", "amount": -156.78, "abs_amount": 156.78, "type": "debit", "category": "Groceries"},
    ]

    category_totals = {}
    for tx in transactions:
        if tx["type"] == "debit":
            cat = tx["category"]
            category_totals[cat] = category_totals.get(cat, 0) + tx["abs_amount"]

    total_credits = sum(tx["abs_amount"] for tx in transactions if tx["type"] == "credit")
    total_debits = sum(tx["abs_amount"] for tx in transactions if tx["type"] == "debit")

    return {
        "statement_period": {"start": "March 1, 2026", "end": "March 31, 2026"},
        "account_last4": "7842",
        "beginning_balance": 5420.33,
        "ending_balance": round(5420.33 + total_credits - total_debits, 2),
        "total_credits": round(total_credits, 2),
        "total_debits": round(total_debits, 2),
        "net_change": round(total_credits - total_debits, 2),
        "transaction_count": len(transactions),
        "transactions": transactions,
        "category_totals": {k: round(v, 2) for k, v in sorted(category_totals.items(), key=lambda x: -x[1])},
        "raw_text": "DEMO MODE - Synthetic BofA Statement Data",
    }
