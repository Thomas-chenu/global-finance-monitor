"""
Smart Money Tracker — SEC Form 4 + Schedule 13D/13G.

Objectif : détecter quand une entreprise influente prend une position
significative dans une autre société (signal d'investissement institutionnel).

Exemples de signaux recherchés :
- Palantir Technologies prend 10%+ dans SRFM (Surf Air Mobility)
- Berkshire Hathaway achète massivement dans une petite cap
- Elon Musk (Tesla / X Corp) entre au capital d'une startup

Sources :
- SEC EDGAR Form 4 : transactions d'insiders incluant les "10% owners"
  https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&type=4
- OpenInsider CSV screener (filtre is10p = 10% owner)
- SEC EDGAR Schedule 13D/13G : prises de participation 5%+
  https://efts.sec.gov/LATEST/search-index?q=%22palantir%22&dateRange=custom&startdt=2024-01-01&forms=SC+13D,SC+13G

Ce que ce scraper NE fait PAS :
- Il ne suit pas les dirigeants rachetant leurs propres actions (signal ambigu)
- Il ne suit pas les ventes (souvent liées à la diversification patrimoniale)
"""

import csv
import io
import json
import logging
import os
import re
from datetime import datetime, timedelta
from typing import TypedDict

import duckdb
import requests
from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

DB_PATH = os.getenv("DUCKDB_PATH", "./data/finance.duckdb")

# ─── Entreprises influentes à surveiller ─────────────────────────────────────
# Format : nom tel qu'il apparaît dans les filings SEC (partiel, case-insensitive)
SMART_MONEY_NAMES = [
    "palantir",
    "berkshire hathaway",
    "tesla",           # Tesla comme entreprise investissant dans d'autres
    "spacex",
    "softbank",
    "blackrock",
    "vanguard",
    "citadel",
    "ark invest",
    "cathie wood",
    "michael burry",
    "scion",           # Scion Asset Management (Michael Burry)
    "third point",     # Dan Loeb
    "pershing square", # Bill Ackman
    "appaloosa",       # David Tepper
    "baupost",         # Seth Klarman
    "coatue",
    "tiger global",
    "andreessen horowitz",
    "sequoia",
    "founders fund",
    "peter thiel",
    "elon musk",
]

# CIK SEC des entreprises principales (pour requêtes EDGAR directes)
EDGAR_CIKS = {
    "palantir": "0001321655",
    "berkshire_hathaway": "0001067983",
    "blackrock": "0001364742",
}

# ─── Types ────────────────────────────────────────────────────────────────────

class SmartMoneyInvestment(TypedDict):
    filing_date: str
    trade_date: str
    investor_name: str       # L'entreprise/personne qui investit
    investor_title: str      # "10%own", "Director", etc.
    target_ticker: str       # L'entreprise dans laquelle on investit
    target_company: str
    transaction_type: str    # "P - Purchase"
    price: float
    quantity: int
    value_usd: float
    ownership_change_pct: float  # ΔOwn %
    total_owned: int
    signal_strength: str     # "high", "medium", "low"
    source: str              # "form4" or "13d_13g"


class ScheduleFiling(TypedDict):
    filing_date: str
    investor_name: str
    target_ticker: str
    target_company: str
    ownership_pct: float
    filing_type: str         # "SC 13D" (activist) ou "SC 13G" (passif)
    cik: str
    accession_number: str
    source: str


# ─── OpenInsider : 10% owners uniquement ─────────────────────────────────────

OPENINSIDER_10PCT_URL = (
    "https://openinsider.com/screener?"
    "s=&o=&pl=&ph=&ll=&lh=&fd=90&fdr=&td=0&tdr=&fdlyl=&fdlyh=&daysago="
    "&xp=1&is10p=1"           # is10p = 10% owners only
    "&vl=50&vh="              # Minimum $50k de valeur
    "&ocl=5&och="             # Minimum +5% ownership change
    "&sic1=-1&sicl=100&sich=9999"
    "&type=P-Purchase"        # Achats seulement
    "&action=1&filetype=csv"
)


def fetch_10pct_owner_buys() -> list[SmartMoneyInvestment]:
    """
    Récupère les achats de 10%+ owners depuis OpenInsider.
    Ce sont souvent des entreprises (pas des individus) prenant une participation.
    """
    logger.info("Fetching 10%% owner purchases from OpenInsider...")
    headers = {"User-Agent": "Mozilla/5.0 (compatible; GlobalFinanceMonitor/1.0)"}

    try:
        resp = requests.get(OPENINSIDER_10PCT_URL, headers=headers, timeout=30)
        resp.raise_for_status()
    except requests.RequestException as e:
        logger.error("OpenInsider request failed: %s", e)
        return []

    reader = csv.DictReader(io.StringIO(resp.text))
    investments: list[SmartMoneyInvestment] = []

    for row in reader:
        try:
            investor_name = row.get("Insider Name", "").strip()
            ticker = row.get("Ticker", "").strip().upper()

            if not ticker or ticker in ("N/A", "--"):
                continue

            # Calcule la force du signal
            value = float(row.get("Value", "0").replace("$", "").replace(",", "") or 0)
            own_change = float(row.get("ΔOwn", row.get("Own Chg %", "0")).replace("%", "").replace("+", "") or 0)
            signal_strength = _compute_signal_strength(value, own_change, investor_name)

            investments.append({
                "filing_date": row.get("Filing Date", "").strip(),
                "trade_date": row.get("Trade Date", "").strip(),
                "investor_name": investor_name,
                "investor_title": row.get("Title", "10%own").strip(),
                "target_ticker": ticker,
                "target_company": row.get("Company Name", "").strip(),
                "transaction_type": row.get("Trade Type", "P - Purchase").strip(),
                "price": float(row.get("Price", "0").replace("$", "").replace(",", "") or 0),
                "quantity": int(row.get("Qty", "0").replace(",", "") or 0),
                "value_usd": value,
                "ownership_change_pct": own_change,
                "total_owned": int(row.get("Owned", "0").replace(",", "") or 0),
                "signal_strength": signal_strength,
                "source": "form4_10pct",
            })
        except (ValueError, KeyError) as e:
            logger.debug("Skipping row: %s", e)
            continue

    logger.info("Found %d 10%% owner purchase transactions", len(investments))
    return investments


def _compute_signal_strength(value_usd: float, own_change_pct: float, investor_name: str) -> str:
    """
    Évalue la force du signal d'investissement.

    Critères :
    - HIGH : investisseur connu ET valeur > $1M ET variation ownership > 20%
    - MEDIUM : investisseur connu OU valeur > $500k ET variation > 10%
    - LOW : le reste

    Args:
        value_usd: Montant en dollars de la transaction.
        own_change_pct: Variation de la position en %.
        investor_name: Nom de l'investisseur.

    Returns:
        "high", "medium" ou "low"
    """
    name_lower = investor_name.lower()
    is_tracked = any(sm in name_lower for sm in SMART_MONEY_NAMES)

    if is_tracked and value_usd >= 1_000_000 and own_change_pct >= 20:
        return "high"
    if (is_tracked or value_usd >= 500_000) and own_change_pct >= 10:
        return "medium"
    return "low"


# ─── SEC EDGAR : Schedule 13D/13G (prises de participation 5%+) ───────────────

EDGAR_SEARCH_URL = "https://efts.sec.gov/LATEST/search-index"


def fetch_schedule_13_filings(days_back: int = 30) -> list[ScheduleFiling]:
    """
    Récupère les Schedule 13D (activist) et 13G (passif) récents via EDGAR full-text search.
    Ces filings déclenchent quand une entité dépasse 5% du capital d'une société.

    Args:
        days_back: Nombre de jours en arrière à analyser.

    Returns:
        Liste des filings trouvés pour les investisseurs suivis.
    """
    filings: list[ScheduleFiling] = []
    start_date = (datetime.utcnow() - timedelta(days=days_back)).strftime("%Y-%m-%d")

    # Cherche chaque nom d'investisseur dans les filings 13D/13G récents
    for investor_name in ["palantir", "berkshire", "softbank", "blackrock", "citadel"]:
        url = (
            f"https://efts.sec.gov/LATEST/search-index?q=%22{investor_name}%22"
            f"&dateRange=custom&startdt={start_date}"
            f"&forms=SC+13D,SC+13G"
        )
        headers = {
            "User-Agent": "GlobalFinanceMonitor contact@example.com",
            "Accept": "application/json",
        }

        try:
            resp = requests.get(url, headers=headers, timeout=15)
            resp.raise_for_status()
            data = resp.json()
        except Exception as e:
            logger.warning("EDGAR search failed for %s: %s", investor_name, e)
            continue

        for hit in data.get("hits", {}).get("hits", []):
            src = hit.get("_source", {})
            filing_type = src.get("form_type", "")
            if filing_type not in ("SC 13D", "SC 13G", "SC 13D/A", "SC 13G/A"):
                continue

            # Extrait le ticker si disponible
            entities = src.get("entity_name", "")
            ticker = src.get("file_num", "").replace("005-", "")  # approximation

            filings.append({
                "filing_date": src.get("period_of_report", src.get("file_date", "")),
                "investor_name": investor_name.title(),
                "target_ticker": ticker,
                "target_company": entities,
                "ownership_pct": 0.0,  # Nécessite parsing du document complet
                "filing_type": filing_type,
                "cik": src.get("entity_id", ""),
                "accession_number": src.get("accession_no", ""),
                "source": "edgar_13d_13g",
            })

    logger.info("Found %d Schedule 13D/13G filings", len(filings))
    return filings


# ─── Palantir spécifique : investissements dans des partenaires ────────────────

def fetch_palantir_investments() -> list[SmartMoneyInvestment]:
    """
    Palantir a un programme SPAC/investissement actif dans ses clients.
    Cette fonction cible spécifiquement les filings de Palantir comme 10%+ owner.

    Utilise directement le CIK de Palantir sur EDGAR pour plus de fiabilité.
    """
    cik = EDGAR_CIKS["palantir"]
    url = f"https://data.sec.gov/submissions/CIK{cik}.json"
    headers = {"User-Agent": "GlobalFinanceMonitor contact@example.com"}

    try:
        resp = requests.get(url, headers=headers, timeout=15)
        resp.raise_for_status()
        data = resp.json()
    except Exception as e:
        logger.warning("EDGAR Palantir fetch failed: %s", e)
        return []

    # Filtre les Form 4 récents déposés PAR Palantir (comme investisseur)
    filings = data.get("filings", {}).get("recent", {})
    forms = filings.get("form", [])
    dates = filings.get("filingDate", [])
    accessions = filings.get("accessionNumber", [])

    investments: list[SmartMoneyInvestment] = []
    cutoff = (datetime.utcnow() - timedelta(days=365)).strftime("%Y-%m-%d")

    for form, date, accession in zip(forms, dates, accessions):
        if form != "4" or date < cutoff:
            continue
        # Form 4 déposé par Palantir = Palantir déclare une position dans une autre société
        investments.append({
            "filing_date": date,
            "trade_date": date,
            "investor_name": "Palantir Technologies",
            "investor_title": "10%own",
            "target_ticker": "",          # Nécessite parsing du document XML
            "target_company": "Unknown",  # Idem
            "transaction_type": "P - Purchase",
            "price": 0.0,
            "quantity": 0,
            "value_usd": 0.0,
            "ownership_change_pct": 0.0,
            "total_owned": 0,
            "signal_strength": "high",    # Palantir = toujours high priority
            "source": "edgar_form4_palantir",
        })

    logger.info("Found %d Palantir Form 4 filings (last 12m)", len(investments))
    return investments


# ─── DuckDB ───────────────────────────────────────────────────────────────────

def save_to_duckdb(
    investments: list[SmartMoneyInvestment],
    schedule_filings: list[ScheduleFiling],
) -> None:
    """Persiste les signaux d'investissement dans DuckDB."""
    os.makedirs(os.path.dirname(DB_PATH) if os.path.dirname(DB_PATH) else ".", exist_ok=True)
    con = duckdb.connect(DB_PATH)

    con.execute("""
        CREATE TABLE IF NOT EXISTS smart_money_investments (
            filing_date VARCHAR,
            trade_date VARCHAR,
            investor_name VARCHAR,
            investor_title VARCHAR,
            target_ticker VARCHAR,
            target_company VARCHAR,
            transaction_type VARCHAR,
            price DOUBLE,
            quantity INTEGER,
            value_usd DOUBLE,
            ownership_change_pct DOUBLE,
            total_owned INTEGER,
            signal_strength VARCHAR,
            source VARCHAR,
            created_at TIMESTAMP DEFAULT NOW()
        )
    """)

    con.execute("""
        CREATE TABLE IF NOT EXISTS schedule_13_filings (
            filing_date VARCHAR,
            investor_name VARCHAR,
            target_ticker VARCHAR,
            target_company VARCHAR,
            ownership_pct DOUBLE,
            filing_type VARCHAR,
            cik VARCHAR,
            accession_number VARCHAR,
            source VARCHAR,
            created_at TIMESTAMP DEFAULT NOW()
        )
    """)

    # Purge + réinsère pour les 90 derniers jours
    cutoff = (datetime.utcnow() - timedelta(days=90)).strftime("%Y-%m-%d")
    con.execute(f"DELETE FROM smart_money_investments WHERE filing_date >= '{cutoff}'")
    con.execute(f"DELETE FROM schedule_13_filings WHERE filing_date >= '{cutoff}'")

    if investments:
        con.executemany(
            "INSERT INTO smart_money_investments VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,NOW())",
            [[
                inv["filing_date"], inv["trade_date"], inv["investor_name"],
                inv["investor_title"], inv["target_ticker"], inv["target_company"],
                inv["transaction_type"], inv["price"], inv["quantity"],
                inv["value_usd"], inv["ownership_change_pct"], inv["total_owned"],
                inv["signal_strength"], inv["source"],
            ] for inv in investments],
        )

    if schedule_filings:
        con.executemany(
            "INSERT INTO schedule_13_filings VALUES (?,?,?,?,?,?,?,?,?,NOW())",
            [[
                f["filing_date"], f["investor_name"], f["target_ticker"],
                f["target_company"], f["ownership_pct"], f["filing_type"],
                f["cik"], f["accession_number"], f["source"],
            ] for f in schedule_filings],
        )

    high_signals = sum(1 for inv in investments if inv["signal_strength"] == "high")
    logger.info(
        "Saved %d investments (%d HIGH signals) + %d schedule filings",
        len(investments), high_signals, len(schedule_filings),
    )
    con.close()


# ─── Entry point ──────────────────────────────────────────────────────────────

def run() -> None:
    """Point d'entrée principal."""
    # 1. Form 4 des 10% owners (OpenInsider)
    investments = fetch_10pct_owner_buys()

    # 2. Investissements Palantir spécifiques (EDGAR direct)
    palantir_investments = fetch_palantir_investments()
    investments.extend(palantir_investments)

    # 3. Schedule 13D/13G (prises de participation 5%+ — EDGAR full-text)
    schedule_filings = fetch_schedule_13_filings(days_back=30)

    save_to_duckdb(investments, schedule_filings)

    high_count = sum(1 for inv in investments if inv["signal_strength"] == "high")
    logger.info(
        "Smart Money Tracker completed — %d investments (%d high), %d schedule filings",
        len(investments), high_count, len(schedule_filings),
    )


if __name__ == "__main__":
    run()
