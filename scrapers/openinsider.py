"""
OpenInsider scraper — SEC Form 4 insider transactions.

Stratégie :
- Télécharge le CSV "latest buys" depuis OpenInsider (pas de clé API requise)
- Détecte les "cluster buys" : ≥3 insiders achetant le même ticker en ≤7 jours
- Stocke dans DuckDB pour consommation par l'API Express via /api/insider/*

Sources :
- https://openinsider.com/screener?s=&o=&pl=&ph=&ll=&lh=&fd=7&fdr=&td=0&tdr=&fdlyl=&fdlyh=&daysago=&xp=1&vl=&vh=&ocl=&och=&sic1=-1&sicl=100&sich=9999&iscob=1&isceo=1&ispres=1&iscoo=1&iscfo=1&isvp=1&ised=1&is10p=1&is10b=1&isc=1&isc12=1&disp=1&type=P-Purchase
"""

import csv
import io
import logging
import os
from datetime import datetime, timedelta
from typing import TypedDict

import duckdb
import requests
from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

DB_PATH = os.getenv("DUCKDB_PATH", "./data/finance.duckdb")
OPENINSIDER_CSV_URL = (
    "https://openinsider.com/screener?s=&o=&pl=&ph=&ll=&lh=&fd=30&fdr=&td=0"
    "&tdr=&fdlyl=&fdlyh=&daysago=&xp=1&vl=100&vh=&ocl=&och=&sic1=-1"
    "&sicl=100&sich=9999&iscob=1&isceo=1&ispres=1&iscoo=1&iscfo=1&isvp=1"
    "&ised=1&is10p=1&is10b=1&isc=1&isc12=1&disp=1&type=P-Purchase&action=1"
    "&filetype=csv"
)

CLUSTER_BUY_THRESHOLD = 3   # Nombre minimum d'insiders pour qualifier un cluster
CLUSTER_WINDOW_DAYS = 7     # Fenêtre temporelle pour détecter un cluster


class InsiderTransaction(TypedDict):
    filing_date: str
    trade_date: str
    ticker: str
    company_name: str
    insider_name: str
    insider_title: str
    transaction_type: str
    price: float
    quantity: int
    value: float
    shares_total: int


def fetch_csv() -> list[InsiderTransaction]:
    """Télécharge et parse le CSV OpenInsider des derniers achats."""
    logger.info("Fetching OpenInsider CSV...")
    headers = {
        "User-Agent": "Mozilla/5.0 (compatible; GlobalFinanceMonitor/1.0)",
        "Accept": "text/csv,text/html,*/*",
    }
    resp = requests.get(OPENINSIDER_CSV_URL, headers=headers, timeout=30)
    resp.raise_for_status()

    reader = csv.DictReader(io.StringIO(resp.text))
    transactions: list[InsiderTransaction] = []

    for row in reader:
        try:
            transactions.append({
                "filing_date": row.get("Filing Date", "").strip(),
                "trade_date": row.get("Trade Date", "").strip(),
                "ticker": row.get("Ticker", "").strip().upper(),
                "company_name": row.get("Company Name", "").strip(),
                "insider_name": row.get("Insider Name", "").strip(),
                "insider_title": row.get("Title", "").strip(),
                "transaction_type": row.get("Transaction Type", "").strip(),
                "price": float(row.get("Price", "0").replace("$", "").replace(",", "") or 0),
                "quantity": int(row.get("Qty", "0").replace(",", "") or 0),
                "value": float(row.get("Value", "0").replace("$", "").replace(",", "") or 0),
                "shares_total": int(row.get("Shares Total", "0").replace(",", "") or 0),
            })
        except (ValueError, KeyError) as e:
            logger.debug("Skipping row: %s", e)
            continue

    logger.info("Parsed %d insider transactions", len(transactions))
    return transactions


def detect_cluster_buys(transactions: list[InsiderTransaction]) -> list[dict]:
    """
    Détecte les cluster buys : même ticker acheté par ≥3 insiders en ≤7 jours.

    Args:
        transactions: Liste des transactions insider récentes.

    Returns:
        Liste des signaux de cluster buy avec métadonnées.
    """
    from collections import defaultdict

    ticker_buys: dict[str, list[InsiderTransaction]] = defaultdict(list)
    for t in transactions:
        if t["transaction_type"] in ("P - Purchase", "Purchase"):
            ticker_buys[t["ticker"]].append(t)

    clusters = []
    for ticker, buys in ticker_buys.items():
        if len(buys) < CLUSTER_BUY_THRESHOLD:
            continue

        # Trie par date de transaction
        sorted_buys = sorted(buys, key=lambda x: x["trade_date"])
        for i in range(len(sorted_buys) - CLUSTER_BUY_THRESHOLD + 1):
            window = sorted_buys[i:i + CLUSTER_BUY_THRESHOLD]
            try:
                first_date = datetime.strptime(window[0]["trade_date"][:10], "%Y-%m-%d")
                last_date = datetime.strptime(window[-1]["trade_date"][:10], "%Y-%m-%d")
            except ValueError:
                continue

            if (last_date - first_date).days <= CLUSTER_WINDOW_DAYS:
                total_value = sum(b["value"] for b in window)
                insiders = [b["insider_name"] for b in window]
                titles = [b["insider_title"] for b in window]
                clusters.append({
                    "ticker": ticker,
                    "company_name": window[0]["company_name"],
                    "cluster_start": window[0]["trade_date"],
                    "cluster_end": window[-1]["trade_date"],
                    "insider_count": len(window),
                    "total_value_usd": total_value,
                    "avg_price": sum(b["price"] for b in window) / len(window),
                    "insiders": insiders,
                    "titles": titles,
                    "is_c_suite": any(
                        any(t in title.upper() for t in ["CEO", "CFO", "COO", "PRESIDENT", "DIRECTOR"])
                        for title in titles
                    ),
                    "detected_at": datetime.utcnow().isoformat(),
                })

    clusters.sort(key=lambda x: x["total_value_usd"], reverse=True)
    logger.info("Detected %d cluster buy signals", len(clusters))
    return clusters


def save_to_duckdb(transactions: list[InsiderTransaction], clusters: list[dict]) -> None:
    """Persiste les transactions et signaux cluster dans DuckDB."""
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    con = duckdb.connect(DB_PATH)

    con.execute("""
        CREATE TABLE IF NOT EXISTS insider_transactions (
            filing_date VARCHAR,
            trade_date VARCHAR,
            ticker VARCHAR,
            company_name VARCHAR,
            insider_name VARCHAR,
            insider_title VARCHAR,
            transaction_type VARCHAR,
            price DOUBLE,
            quantity INTEGER,
            value DOUBLE,
            shares_total INTEGER,
            created_at TIMESTAMP DEFAULT NOW()
        )
    """)

    con.execute("""
        CREATE TABLE IF NOT EXISTS cluster_buys (
            ticker VARCHAR,
            company_name VARCHAR,
            cluster_start VARCHAR,
            cluster_end VARCHAR,
            insider_count INTEGER,
            total_value_usd DOUBLE,
            avg_price DOUBLE,
            insiders VARCHAR,
            titles VARCHAR,
            is_c_suite BOOLEAN,
            detected_at VARCHAR
        )
    """)

    # Supprime les données du jour avant de réinsérer
    today = datetime.utcnow().strftime("%Y-%m-%d")
    con.execute(f"DELETE FROM insider_transactions WHERE filing_date >= '{today}'")
    con.execute(f"DELETE FROM cluster_buys WHERE detected_at >= '{today}'")

    if transactions:
        con.executemany(
            "INSERT INTO insider_transactions VALUES (?,?,?,?,?,?,?,?,?,?,?,NOW())",
            [list(t.values()) for t in transactions],
        )

    if clusters:
        con.executemany(
            "INSERT INTO cluster_buys VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            [
                [
                    c["ticker"], c["company_name"], c["cluster_start"], c["cluster_end"],
                    c["insider_count"], c["total_value_usd"], c["avg_price"],
                    "|".join(c["insiders"]), "|".join(c["titles"]),
                    c["is_c_suite"], c["detected_at"],
                ]
                for c in clusters
            ],
        )

    logger.info("Saved %d transactions and %d clusters to DuckDB", len(transactions), len(clusters))
    con.close()


def run() -> None:
    """Point d'entrée principal du scraper."""
    transactions = fetch_csv()
    clusters = detect_cluster_buys(transactions)
    save_to_duckdb(transactions, clusters)
    logger.info("OpenInsider scraper completed successfully")


if __name__ == "__main__":
    run()
