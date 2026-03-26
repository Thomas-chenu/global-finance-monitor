"""
International stock data via yfinance.
Remplace les données mock pour les 11 pays non-US.
Exécuté quotidiennement via cron/GitHub Actions — données J-1.
"""

import json
import logging
import os
from datetime import datetime

import duckdb
import yfinance as yf
from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

DB_PATH = os.getenv("DUCKDB_PATH", "./data/finance.duckdb")

# Tickers par pays (format Yahoo Finance)
COUNTRY_STOCKS: dict[str, list[str]] = {
    "CN": ["600519.SS", "601318.SS", "600036.SS", "601398.SS", "0700.HK"],
    "JP": ["7203.T", "6758.T", "9984.T", "8306.T", "6861.T"],
    "DE": ["SAP.DE", "SIE.DE", "ALV.DE", "DTE.DE", "BAS.DE"],
    "GB": ["AZN.L", "SHEL.L", "HSBA.L", "ULVR.L", "BP.L"],
    "FR": ["MC.PA", "OR.PA", "TTE.PA", "SAN.PA", "AIR.PA"],
    "IN": ["RELIANCE.NS", "TCS.NS", "INFY.NS", "HDFCBANK.NS", "ICICIBANK.NS"],
    "BR": ["PETR4.SA", "VALE3.SA", "ITUB4.SA", "BBDC4.SA", "WEGE3.SA"],
    "CA": ["RY.TO", "SHOP.TO", "TD.TO", "ENB.TO", "CNR.TO"],
    "AU": ["BHP.AX", "CBA.AX", "CSL.AX", "NAB.AX", "WBC.AX"],
    "KR": ["005930.KS", "000660.KS", "035420.KS", "051910.KS", "006400.KS"],
    "CH": ["NESN.SW", "ROG.SW", "NOVN.SW", "UBSG.SW", "ZURN.SW"],
}


def fetch_stock(ticker: str) -> dict | None:
    """Récupère les données d'une action via yfinance."""
    try:
        stock = yf.Ticker(ticker)
        info = stock.info
        hist = stock.history(period="1y")

        if hist.empty or not info.get("currentPrice"):
            return None

        price = info.get("currentPrice", 0)
        prev_close = info.get("previousClose", price)
        year_start = hist["Close"].iloc[0] if not hist.empty else price
        ytd_change = ((price - year_start) / year_start * 100) if year_start > 0 else 0
        day_change_pct = ((price - prev_close) / prev_close * 100) if prev_close > 0 else 0

        return {
            "symbol": ticker,
            "name": info.get("shortName") or info.get("longName", ticker),
            "price": round(price, 2),
            "change": round(price - prev_close, 2),
            "change_percent": round(day_change_pct, 2),
            "ytd_change_percent": round(ytd_change, 2),
            "market_cap_bn": round(info.get("marketCap", 0) / 1e9, 1) if info.get("marketCap") else None,
            "pe_ratio": round(info.get("trailingPE", 0), 1) if info.get("trailingPE") else None,
            "revenue_bn": round(info.get("totalRevenue", 0) / 1e9, 1) if info.get("totalRevenue") else None,
            "net_income_bn": round(info.get("netIncomeToCommon", 0) / 1e9, 1) if info.get("netIncomeToCommon") else None,
            "gross_margin": round(info.get("grossMargins", 0) * 100, 1) if info.get("grossMargins") else None,
            "eps": round(info.get("trailingEps", 0), 2) if info.get("trailingEps") else None,
            "currency": info.get("currency", "USD"),
            "fetched_at": datetime.utcnow().isoformat(),
        }
    except Exception as e:
        logger.warning("Failed to fetch %s: %s", ticker, e)
        return None


def run() -> None:
    """Fetch all international stocks and save to DuckDB."""
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    con = duckdb.connect(DB_PATH)

    con.execute("""
        CREATE TABLE IF NOT EXISTS intl_stocks (
            country_code VARCHAR,
            symbol VARCHAR,
            name VARCHAR,
            price DOUBLE,
            change DOUBLE,
            change_percent DOUBLE,
            ytd_change_percent DOUBLE,
            market_cap_bn DOUBLE,
            pe_ratio DOUBLE,
            revenue_bn DOUBLE,
            net_income_bn DOUBLE,
            gross_margin DOUBLE,
            eps DOUBLE,
            currency VARCHAR,
            fetched_at VARCHAR,
            PRIMARY KEY (country_code, symbol)
        )
    """)

    total = 0
    for country_code, tickers in COUNTRY_STOCKS.items():
        logger.info("Fetching %s stocks: %s", country_code, tickers)
        for ticker in tickers:
            data = fetch_stock(ticker)
            if data:
                con.execute("""
                    INSERT OR REPLACE INTO intl_stocks VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """, [
                    country_code, data["symbol"], data["name"], data["price"],
                    data["change"], data["change_percent"], data["ytd_change_percent"],
                    data["market_cap_bn"], data["pe_ratio"], data["revenue_bn"],
                    data["net_income_bn"], data["gross_margin"], data["eps"],
                    data["currency"], data["fetched_at"],
                ])
                total += 1

    logger.info("Saved %d international stocks to DuckDB", total)
    con.close()


if __name__ == "__main__":
    run()
