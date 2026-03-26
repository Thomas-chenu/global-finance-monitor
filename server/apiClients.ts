/**
 * API clients for FRED (macro data) and Finnhub (US stocks + news).
 * All keys are loaded from environment variables — never hardcoded.
 */

const FRED_BASE = "https://api.stlouisfed.org/fred";
const FINNHUB_BASE = "https://finnhub.io/api/v1";

function fredKey(): string {
  const key = process.env.FRED_API_KEY;
  if (!key) throw new Error("Missing FRED_API_KEY in environment");
  return key;
}

function finnhubKey(): string {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) throw new Error("Missing FINNHUB_API_KEY in environment");
  return key;
}

// ─── FRED ───────────────────────────────────────────────────────────────────

export interface FredObservation {
  date: string;
  value: string;
}

async function fredFetch(seriesId: string, params: Record<string, string>): Promise<FredObservation[]> {
  const url = new URL(`${FRED_BASE}/series/observations`);
  url.searchParams.set("series_id", seriesId);
  url.searchParams.set("api_key", fredKey());
  url.searchParams.set("file_type", "json");
  url.searchParams.set("sort_order", "desc");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`FRED ${seriesId}: HTTP ${res.status}`);
  const data = await res.json() as { observations: FredObservation[] };
  return data.observations.filter(o => o.value !== ".");
}

export async function fredObservation(seriesId: string, limit = 1): Promise<FredObservation[]> {
  return fredFetch(seriesId, { limit: String(limit) });
}

export async function fredObservationWithUnits(
  seriesId: string,
  units: string,
  limit = 1
): Promise<FredObservation[]> {
  return fredFetch(seriesId, { units, limit: String(limit) });
}

// ─── Finnhub ────────────────────────────────────────────────────────────────

async function finnhubFetch<T>(endpoint: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${FINNHUB_BASE}${endpoint}`);
  url.searchParams.set("token", finnhubKey());
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Finnhub ${endpoint}: HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export interface FinnhubQuote {
  c: number;   // current price
  d: number;   // change
  dp: number;  // change percent
  h: number;   // high
  l: number;   // low
  o: number;   // open
  pc: number;  // previous close
}

export async function finnhubQuote(symbol: string): Promise<FinnhubQuote | null> {
  try {
    return await finnhubFetch<FinnhubQuote>("/quote", { symbol });
  } catch {
    return null;
  }
}

export interface FinnhubProfile {
  name: string;
  ticker: string;
  exchange: string;
  ipo: string;
  marketCapitalization: number;
  shareOutstanding: number;
  logo: string;
  weburl: string;
  finnhubIndustry: string;
}

export async function finnhubProfile(symbol: string): Promise<FinnhubProfile | null> {
  try {
    const data = await finnhubFetch<FinnhubProfile>("/stock/profile2", { symbol });
    return data.name ? data : null;
  } catch {
    return null;
  }
}

export interface FinnhubMetrics {
  peBasicExclExtraTTM?: number;
  epsBasicExclExtraItemsTTM?: number;
  revenuePerShareTTM?: number;
  netIncomePerShareTTM?: number;
  grossMarginTTM?: number;
  totalDebtToEquityQuarterly?: number;
  shareOutstanding?: number;
  marketCapitalization?: number;
  "52WeekHigh"?: number;
  "52WeekLow"?: number;
  yearToDatePriceReturnDaily?: number;
  lastAnnualReportDate?: string;
}

export async function finnhubMetrics(symbol: string): Promise<FinnhubMetrics | null> {
  try {
    const data = await finnhubFetch<{ metric: FinnhubMetrics }>("/stock/metric", { symbol, metric: "all" });
    return data.metric || null;
  } catch {
    return null;
  }
}

export interface FinnhubNewsItem {
  id: number;
  headline: string;
  summary: string;
  source: string;
  url: string;
  datetime: number;
  category: string;
  image: string;
}

export async function finnhubMarketNews(category: string): Promise<FinnhubNewsItem[]> {
  try {
    return await finnhubFetch<FinnhubNewsItem[]>("/news", { category });
  } catch {
    return [];
  }
}

export async function finnhubCompanyNews(symbol: string, daysBack = 7): Promise<FinnhubNewsItem[]> {
  try {
    const to = new Date();
    const from = new Date();
    from.setDate(from.getDate() - daysBack);
    const fmt = (d: Date) => d.toISOString().split("T")[0];
    return await finnhubFetch<FinnhubNewsItem[]>("/company-news", {
      symbol,
      from: fmt(from),
      to: fmt(to),
    });
  } catch {
    return [];
  }
}
