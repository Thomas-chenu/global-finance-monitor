"""
Congressional trading tracker — STOCK Act disclosures.

Sources :
- HouseStockWatcher API (gratuit) : https://housestockwatcher.com/api
- SenateSockWatcher API (gratuit) : https://senatestockwatcher.com/api

Suivi des figures clés : Nancy Pelosi, membres du Sénat US (Finance committee, etc.)
"""

import logging
import os
from datetime import datetime
from typing import TypedDict

import duckdb
import requests
from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

DB_PATH = os.getenv("DUCKDB_PATH", "./data/finance.duckdb")

HOUSE_API = "https://house-stock-watcher-data.s3-us-west-2.amazonaws.com/data/all_transactions.json"
SENATE_API = "https://senate-stock-watcher-data.s3-us-west-2.amazonaws.com/aggregate/all_transactions.json"

# Figures à suivre en priorité (nom tel qu'il apparaît dans les données)
TRACKED_MEMBERS = {
    "Nancy Pelosi",
    "Paul Pelosi",  # Transactions sous son nom via son mari
    "Dan Crenshaw",
    "Michael McCaul",
    "Tommy Tuberville",
    "Mark Warner",
    "Richard Burr",
}


class CongressTrade(TypedDict):
    disclosure_date: str
    transaction_date: str
    member_name: str
    chamber: str  # "house" or "senate"
    ticker: str
    asset_description: str
    transaction_type: str
    amount_range: str
    amount_min: int
    amount_max: int
    is_tracked: bool


def fetch_house_trades() -> list[CongressTrade]:
    """Récupère les transactions de la Chambre des Représentants."""
    logger.info("Fetching House trades from StockWatcher...")
    resp = requests.get(HOUSE_API, timeout=60)
    resp.raise_for_status()
    data = resp.json()

    trades: list[CongressTrade] = []
    for item in data:
        ticker = item.get("ticker", "").strip().upper()
        if not ticker or ticker in ("N/A", "--", ""):
            continue

        member = item.get("representative", "").strip()
        amount_str = item.get("amount", "$1,001 - $15,000")
        amount_min, amount_max = _parse_amount_range(amount_str)

        trades.append({
            "disclosure_date": item.get("disclosure_date", ""),
            "transaction_date": item.get("transaction_date", ""),
            "member_name": member,
            "chamber": "house",
            "ticker": ticker,
            "asset_description": item.get("asset_description", ""),
            "transaction_type": item.get("type", ""),
            "amount_range": amount_str,
            "amount_min": amount_min,
            "amount_max": amount_max,
            "is_tracked": member in TRACKED_MEMBERS,
        })

    logger.info("Fetched %d House trades", len(trades))
    return trades


def fetch_senate_trades() -> list[CongressTrade]:
    """Récupère les transactions du Sénat."""
    logger.info("Fetching Senate trades from StockWatcher...")
    try:
        resp = requests.get(SENATE_API, timeout=60)
        resp.raise_for_status()
        data = resp.json()
    except Exception as e:
        logger.warning("Senate API failed: %s", e)
        return []

    trades: list[CongressTrade] = []
    for item in data:
        ticker = item.get("ticker", "").strip().upper()
        if not ticker or ticker in ("N/A", "--", ""):
            continue

        member = item.get("first_name", "") + " " + item.get("last_name", "")
        member = member.strip()
        amount_str = item.get("amount", "$1,001 - $15,000")
        amount_min, amount_max = _parse_amount_range(amount_str)

        trades.append({
            "disclosure_date": item.get("disclosure_date", ""),
            "transaction_date": item.get("transaction_date", ""),
            "member_name": member,
            "chamber": "senate",
            "ticker": ticker,
            "asset_description": item.get("asset_description", ""),
            "transaction_type": item.get("type", ""),
            "amount_range": amount_str,
            "amount_min": amount_min,
            "amount_max": amount_max,
            "is_tracked": member in TRACKED_MEMBERS,
        })

    logger.info("Fetched %d Senate trades", len(trades))
    return trades


def _parse_amount_range(amount_str: str) -> tuple[int, int]:
    """Parse '$1,001 - $15,000' → (1001, 15000)."""
    import re
    numbers = re.findall(r"[\d,]+", amount_str.replace("$", ""))
    nums = [int(n.replace(",", "")) for n in numbers if n]
    if len(nums) >= 2:
        return nums[0], nums[1]
    if len(nums) == 1:
        return nums[0], nums[0]
    return 0, 0


def save_to_duckdb(trades: list[CongressTrade]) -> None:
    """Persiste les transactions dans DuckDB."""
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    con = duckdb.connect(DB_PATH)

    con.execute("""
        CREATE TABLE IF NOT EXISTS congress_trades (
            disclosure_date VARCHAR,
            transaction_date VARCHAR,
            member_name VARCHAR,
            chamber VARCHAR,
            ticker VARCHAR,
            asset_description VARCHAR,
            transaction_type VARCHAR,
            amount_range VARCHAR,
            amount_min INTEGER,
            amount_max INTEGER,
            is_tracked BOOLEAN,
            created_at TIMESTAMP DEFAULT NOW()
        )
    """)

    # Upsert simple : supprime et réinsère tout
    con.execute("DELETE FROM congress_trades")
    if trades:
        con.executemany(
            "INSERT INTO congress_trades VALUES (?,?,?,?,?,?,?,?,?,?,?,NOW())",
            [list(t.values()) for t in trades],
        )

    total_tracked = sum(1 for t in trades if t["is_tracked"])
    logger.info("Saved %d congress trades (%d tracked) to DuckDB", len(trades), total_tracked)
    con.close()


def run() -> None:
    """Point d'entrée principal."""
    house = fetch_house_trades()
    senate = fetch_senate_trades()
    all_trades = house + senate
    save_to_duckdb(all_trades)
    logger.info("Congress trades scraper completed — %d total trades", len(all_trades))


if __name__ == "__main__":
    run()
