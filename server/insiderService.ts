/**
 * Smart Money Tracker — lecture directe OpenInsider + SEC EDGAR (Node.js).
 * Pas de dépendance Python ni DuckDB côté serveur pour le MVP.
 * Les données sont cachées en mémoire (TTL 1h).
 */

import { cache, TTL } from "./cache.js";

export interface SmartMoneySignal {
  filingDate: string;
  tradeDate: string;
  investorName: string;
  investorTitle: string;
  targetTicker: string;
  targetCompany: string;
  transactionType: string;
  price: number;
  quantity: number;
  valueUsd: number;
  ownershipChangePct: number;
  totalOwned: number;
  signalStrength: "high" | "medium" | "low";
  source: string;
}

// Investisseurs influents à marquer "high priority"
const SMART_MONEY = [
  "palantir", "berkshire", "softbank", "blackrock", "citadel",
  "ark invest", "cathie wood", "scion", "michael burry",
  "third point", "pershing square", "appaloosa", "coatue",
  "tiger global", "peter thiel", "elon musk",
];

function signalStrength(valueUsd: number, ownChangePct: number, investorName: string): "high" | "medium" | "low" {
  const isKnown = SMART_MONEY.some(sm => investorName.toLowerCase().includes(sm));
  if (isKnown && valueUsd >= 1_000_000 && ownChangePct >= 20) return "high";
  if ((isKnown || valueUsd >= 500_000) && ownChangePct >= 10) return "medium";
  return "low";
}

// ─── OpenInsider CSV — 10% owners uniquement ──────────────────────────────────

const OI_URL =
  "https://openinsider.com/screener?" +
  "s=&o=&pl=&ph=&ll=&lh=&fd=90&fdr=&td=0&tdr=&fdlyl=&fdlyh=&daysago=" +
  "&xp=1&is10p=1" +    // 10% owners seulement
  "&vl=50&vh=" +        // Minimum $50k
  "&ocl=5&och=" +       // Minimum +5% ΔOwnership
  "&sic1=-1&sicl=100&sich=9999" +
  "&type=P-Purchase" +
  "&action=1&filetype=csv";

async function fetchOpenInsider(): Promise<SmartMoneySignal[]> {
  const resp = await fetch(OI_URL, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; GlobalFinanceMonitor/1.0)" },
  });
  if (!resp.ok) throw new Error(`OpenInsider HTTP ${resp.status}`);
  const text = await resp.text();

  const lines = text.trim().split("\n");
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map(h => h.replace(/"/g, "").trim());

  const signals: SmartMoneySignal[] = [];
  for (const line of lines.slice(1)) {
    const cols = line.split(",").map(c => c.replace(/"/g, "").trim());
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = cols[i] || ""; });

    const ticker = (row["Ticker"] || "").toUpperCase();
    if (!ticker || ticker === "N/A" || ticker === "--") continue;

    const valueStr = (row["Value"] || "0").replace(/[$,]/g, "");
    const ownStr = (row["\u0394Own"] || row["Own Chg %"] || "0").replace(/[%+]/g, "");
    const priceStr = (row["Price"] || "0").replace(/[$,]/g, "");
    const qtyStr = (row["Qty"] || "0").replace(/,/g, "");
    const ownedStr = (row["Owned"] || "0").replace(/,/g, "");

    const valueUsd = parseFloat(valueStr) || 0;
    const ownChange = parseFloat(ownStr) || 0;
    const investorName = row["Insider Name"] || "";

    signals.push({
      filingDate: row["Filing Date"] || "",
      tradeDate: row["Trade Date"] || "",
      investorName,
      investorTitle: row["Title"] || "10%own",
      targetTicker: ticker,
      targetCompany: row["Company Name"] || "",
      transactionType: row["Trade Type"] || "P - Purchase",
      price: parseFloat(priceStr) || 0,
      quantity: parseInt(qtyStr) || 0,
      valueUsd,
      ownershipChangePct: ownChange,
      totalOwned: parseInt(ownedStr) || 0,
      signalStrength: signalStrength(valueUsd, ownChange, investorName),
      source: "openinsider_10pct",
    });
  }

  return signals.sort((a, b) => b.valueUsd - a.valueUsd);
}

// ─── SEC EDGAR — Palantir Form 4 directs ──────────────────────────────────────

async function fetchPalantirEdgar(): Promise<SmartMoneySignal[]> {
  const url = "https://data.sec.gov/submissions/CIK0001321655.json";
  const resp = await fetch(url, {
    headers: { "User-Agent": "GlobalFinanceMonitor contact@globalfinancemonitor.com" },
  });
  if (!resp.ok) return [];

  const data = await resp.json() as {
    filings: { recent: { form: string[]; filingDate: string[]; primaryDocument: string[] } };
  };
  const { form, filingDate } = data.filings.recent;
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 1);

  const signals: SmartMoneySignal[] = [];
  for (let i = 0; i < form.length; i++) {
    if (form[i] !== "4") continue;
    if (new Date(filingDate[i]) < cutoff) continue;
    signals.push({
      filingDate: filingDate[i],
      tradeDate: filingDate[i],
      investorName: "Palantir Technologies",
      investorTitle: "10%own",
      targetTicker: "—",
      targetCompany: "See SEC EDGAR filing",
      transactionType: "P - Purchase",
      price: 0,
      quantity: 0,
      valueUsd: 0,
      ownershipChangePct: 0,
      totalOwned: 0,
      signalStrength: "high",
      source: "edgar_palantir",
    });
  }
  return signals.slice(0, 10);
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function getSmartMoneySignals(): Promise<SmartMoneySignal[]> {
  const cached = cache.get<SmartMoneySignal[]>("insider:smart_money");
  if (cached) return cached;

  const results: SmartMoneySignal[] = [];

  try {
    const oi = await fetchOpenInsider();
    results.push(...oi);
  } catch (e) {
    console.error("[InsiderService] OpenInsider failed:", e);
  }

  try {
    const pltr = await fetchPalantirEdgar();
    results.push(...pltr);
  } catch (e) {
    console.error("[InsiderService] Palantir EDGAR failed:", e);
  }

  const sorted = results.sort((a, b) => {
    const order = { high: 0, medium: 1, low: 2 };
    return order[a.signalStrength] - order[b.signalStrength] || b.valueUsd - a.valueUsd;
  });

  cache.set("insider:smart_money", sorted, TTL.NEWS); // cache 1h
  return sorted;
}
