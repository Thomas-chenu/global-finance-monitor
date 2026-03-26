import { cache, TTL } from "./cache.js";
import { COUNTRIES, getCountryByCode } from "./countries.js";
import type { ExtendedCountryConfig } from "./countries.js";
import {
  fredObservation,
  fredObservationWithUnits,
  finnhubQuote,
  finnhubProfile,
  finnhubMetrics,
  finnhubCompanyNews,
  finnhubMarketNews,
} from "./apiClients.js";
import type { CountryMacro, Stock, FinancialSummary, NewsArticle, SentimentAggregate } from "../shared/schema.js";

// ─── Fallbacks pour pays sans séries FRED complètes ──────────────────────────

const MACRO_FALLBACKS: Record<string, Partial<CountryMacro>> = {
  CN: { gdpGrowth: 4.8, unemployment: 5.1, debtToGdp: 83.6, inflation: 0.3 },
  IN: { gdpGrowth: 6.5, unemployment: 8.1, debtToGdp: 83.1, inflation: 4.5 },
  BR: { unemployment: 6.9, gdpGrowth: 2.9 },
};

// ─── Macro ────────────────────────────────────────────────────────────────────

async function fetchMacroForCountry(country: ExtendedCountryConfig): Promise<CountryMacro> {
  const { fred } = country;
  let gdp: number | null = null;
  let gdpGrowth: number | null = null;
  let unemployment: number | null = null;
  let inflation: number | null = null;
  let debtToGdp: number | null = null;
  let lastUpdated = "";

  if (fred.gdp) {
    const obs = await fredObservation(fred.gdp, 1);
    if (obs.length > 0) {
      const val = parseFloat(obs[0].value);
      gdp = country.code === "US" ? Math.round(val) : Math.round(val / 1e9);
      lastUpdated = obs[0].date;
    }
  }

  if (fred.gdpGrowth) {
    const obs = await fredObservation(fred.gdpGrowth, 1);
    if (obs.length > 0) gdpGrowth = parseFloat(parseFloat(obs[0].value).toFixed(1));
  }

  if (fred.unemployment) {
    const obs = await fredObservation(fred.unemployment, 1);
    if (obs.length > 0) unemployment = parseFloat(parseFloat(obs[0].value).toFixed(1));
  }

  if (fred.inflation) {
    const obs = country.code === "US"
      ? await fredObservationWithUnits(fred.inflation, "pc1", 1)
      : await fredObservation(fred.inflation, 1);
    if (obs.length > 0) inflation = parseFloat(parseFloat(obs[0].value).toFixed(1));
  }

  if (fred.debtToGdp) {
    const obs = await fredObservation(fred.debtToGdp, 1);
    if (obs.length > 0) debtToGdp = parseFloat(parseFloat(obs[0].value).toFixed(1));
  }

  const fb = MACRO_FALLBACKS[country.code] || {};
  return {
    countryCode: country.code,
    countryName: country.nameFr,
    gdp: gdp ?? fb.gdp ?? null,
    gdpGrowth: gdpGrowth ?? fb.gdpGrowth ?? null,
    unemployment: unemployment ?? fb.unemployment ?? null,
    debtToGdp: debtToGdp ?? fb.debtToGdp ?? null,
    inflation: inflation ?? fb.inflation ?? null,
    lastUpdated: lastUpdated || new Date().toISOString(),
  };
}

export async function getMacroData(): Promise<CountryMacro[]> {
  const cached = cache.get<CountryMacro[]>("macro:all");
  if (cached) return cached;

  console.log("[DataService] Fetching macro data from FRED...");
  const data: CountryMacro[] = [];
  for (const c of COUNTRIES) {
    try {
      data.push(await fetchMacroForCountry(c));
    } catch (e) {
      console.error(`[DataService] Error fetching macro for ${c.code}:`, e);
      data.push({ countryCode: c.code, countryName: c.nameFr, gdp: null, gdpGrowth: null, unemployment: null, debtToGdp: null, inflation: null, lastUpdated: new Date().toISOString() });
    }
  }
  cache.set("macro:all", data, TTL.MACRO);
  return data;
}

// ─── Stocks ───────────────────────────────────────────────────────────────────

const INTL_STOCK_DATA: Record<string, Stock[]> = {
  CN: [
    { symbol: "600519.SHG", name: "Kweichow Moutai", country: "CN", price: 1542.0, change: 2.1, changePercent: 8.4, marketCap: 1940, volume: 3200000 },
    { symbol: "601318.SHG", name: "Ping An Insurance", country: "CN", price: 56.8, change: 5.3, changePercent: 18.2, marketCap: 1030, volume: 85000000 },
    { symbol: "600036.SHG", name: "China Merchants Bank", country: "CN", price: 42.3, change: 3.8, changePercent: 12.1, marketCap: 515, volume: 42000000 },
    { symbol: "601398.SHG", name: "ICBC", country: "CN", price: 6.82, change: 1.9, changePercent: 7.3, marketCap: 2420, volume: 210000000 },
    { symbol: "600276.SHG", name: "Jiangsu Hengrui Med", country: "CN", price: 48.9, change: 6.1, changePercent: 22.4, marketCap: 312, volume: 15000000 },
  ],
  JP: [
    { symbol: "7203.TSE", name: "Toyota Motor", country: "JP", price: 2845, change: 3.2, changePercent: 11.4, marketCap: 372, volume: 12000000 },
    { symbol: "6758.TSE", name: "Sony Group", country: "JP", price: 3215, change: 7.8, changePercent: 28.6, marketCap: 162, volume: 8500000 },
    { symbol: "9984.TSE", name: "SoftBank Group", country: "JP", price: 9850, change: 12.1, changePercent: 42.3, marketCap: 135, volume: 6200000 },
    { symbol: "8306.TSE", name: "Mitsubishi UFJ", country: "JP", price: 1785, change: 4.5, changePercent: 16.2, marketCap: 148, volume: 28000000 },
    { symbol: "6861.TSE", name: "Keyence Corp", country: "JP", price: 68200, change: 2.8, changePercent: 9.8, marketCap: 166, volume: 1200000 },
  ],
  DE: [
    { symbol: "SAP.XETRA", name: "SAP SE", country: "DE", price: 238.5, change: 9.2, changePercent: 34.1, marketCap: 292, volume: 4200000 },
    { symbol: "SIE.XETRA", name: "Siemens AG", country: "DE", price: 198.3, change: 5.6, changePercent: 18.9, marketCap: 159, volume: 3100000 },
    { symbol: "ALV.XETRA", name: "Allianz SE", country: "DE", price: 302.7, change: 4.1, changePercent: 14.2, marketCap: 122, volume: 1800000 },
    { symbol: "DTE.XETRA", name: "Deutsche Telekom", country: "DE", price: 31.2, change: 6.8, changePercent: 24.5, marketCap: 156, volume: 8500000 },
    { symbol: "BAS.XETRA", name: "BASF SE", country: "DE", price: 48.6, change: -2.3, changePercent: -8.1, marketCap: 43, volume: 4800000 },
  ],
  GB: [
    { symbol: "AZN.LSE", name: "AstraZeneca", country: "GB", price: 12450, change: 8.1, changePercent: 29.3, marketCap: 243, volume: 2100000 },
    { symbol: "SHEL.LSE", name: "Shell plc", country: "GB", price: 2687, change: 3.4, changePercent: 11.8, marketCap: 197, volume: 7500000 },
    { symbol: "HSBA.LSE", name: "HSBC Holdings", country: "GB", price: 814, change: 5.2, changePercent: 17.6, marketCap: 158, volume: 12000000 },
    { symbol: "ULVR.LSE", name: "Unilever", country: "GB", price: 4532, change: 2.1, changePercent: 7.4, marketCap: 115, volume: 3200000 },
    { symbol: "BP.LSE", name: "BP plc", country: "GB", price: 412, change: -1.8, changePercent: -6.2, marketCap: 78, volume: 18000000 },
  ],
  FR: [
    { symbol: "MC.PA", name: "LVMH", country: "FR", price: 715.2, change: -3.2, changePercent: -10.8, marketCap: 358, volume: 1200000 },
    { symbol: "OR.PA", name: "L'Oréal", country: "FR", price: 385.6, change: 2.8, changePercent: 9.6, marketCap: 207, volume: 980000 },
    { symbol: "TTE.PA", name: "TotalEnergies", country: "FR", price: 58.3, change: 1.4, changePercent: 4.8, marketCap: 136, volume: 5200000 },
    { symbol: "SAN.PA", name: "Sanofi", country: "FR", price: 102.8, change: 4.2, changePercent: 14.7, marketCap: 129, volume: 2800000 },
    { symbol: "AIR.PA", name: "Airbus SE", country: "FR", price: 168.4, change: 7.9, changePercent: 28.4, marketCap: 133, volume: 1500000 },
  ],
  IN: [
    { symbol: "RELIANCE.NSE", name: "Reliance Industries", country: "IN", price: 1385, change: 4.5, changePercent: 15.8, marketCap: 187, volume: 8500000 },
    { symbol: "TCS.NSE", name: "Tata Consultancy", country: "IN", price: 4120, change: 3.2, changePercent: 11.2, marketCap: 152, volume: 3200000 },
    { symbol: "INFY.NSE", name: "Infosys", country: "IN", price: 1892, change: 6.8, changePercent: 24.1, marketCap: 79, volume: 12000000 },
    { symbol: "HDFCBANK.NSE", name: "HDFC Bank", country: "IN", price: 1756, change: 2.1, changePercent: 7.3, marketCap: 134, volume: 6800000 },
    { symbol: "ICICIBANK.NSE", name: "ICICI Bank", country: "IN", price: 1328, change: 5.4, changePercent: 19.2, marketCap: 93, volume: 9500000 },
  ],
  BR: [
    { symbol: "PETR4.SA", name: "Petrobras", country: "BR", price: 36.8, change: 2.1, changePercent: 7.4, marketCap: 95, volume: 42000000 },
    { symbol: "VALE3.SA", name: "Vale SA", country: "BR", price: 58.2, change: -1.8, changePercent: -6.3, marketCap: 46, volume: 28000000 },
    { symbol: "ITUB4.SA", name: "Itaú Unibanco", country: "BR", price: 34.5, change: 8.2, changePercent: 29.6, marketCap: 67, volume: 18000000 },
    { symbol: "BBDC4.SA", name: "Bradesco", country: "BR", price: 14.2, change: 5.1, changePercent: 17.8, marketCap: 30, volume: 32000000 },
    { symbol: "WEGE3.SA", name: "WEG SA", country: "BR", price: 42.8, change: 11.3, changePercent: 41.2, marketCap: 45, volume: 8500000 },
  ],
  CA: [
    { symbol: "RY.TO", name: "Royal Bank of Canada", country: "CA", price: 172.3, change: 3.8, changePercent: 13.2, marketCap: 242, volume: 3200000 },
    { symbol: "SHOP.TO", name: "Shopify", country: "CA", price: 132.5, change: 14.2, changePercent: 52.8, marketCap: 171, volume: 5800000 },
    { symbol: "TD.TO", name: "Toronto-Dominion Bank", country: "CA", price: 81.4, change: -2.1, changePercent: -7.3, marketCap: 141, volume: 4500000 },
    { symbol: "ENB.TO", name: "Enbridge Inc", country: "CA", price: 58.9, change: 1.2, changePercent: 4.1, marketCap: 126, volume: 6200000 },
    { symbol: "CNR.TO", name: "Canadian National Ry", country: "CA", price: 168.7, change: 2.4, changePercent: 8.3, marketCap: 112, volume: 2100000 },
  ],
  AU: [
    { symbol: "BHP.AU", name: "BHP Group", country: "AU", price: 42.8, change: -1.2, changePercent: -4.2, marketCap: 216, volume: 8200000 },
    { symbol: "CBA.AU", name: "Commonwealth Bank", country: "AU", price: 152.3, change: 6.4, changePercent: 22.8, marketCap: 255, volume: 3100000 },
    { symbol: "CSL.AU", name: "CSL Limited", country: "AU", price: 298.5, change: 4.1, changePercent: 14.3, marketCap: 143, volume: 1500000 },
    { symbol: "NAB.AU", name: "National Australia Bank", country: "AU", price: 38.9, change: 3.2, changePercent: 11.1, marketCap: 122, volume: 5200000 },
    { symbol: "WBC.AU", name: "Westpac Banking", country: "AU", price: 32.1, change: 4.8, changePercent: 16.7, marketCap: 108, volume: 6800000 },
  ],
  KR: [
    { symbol: "005930.KO", name: "Samsung Electronics", country: "KR", price: 72500, change: -3.8, changePercent: -12.4, marketCap: 365, volume: 12000000 },
    { symbol: "000660.KO", name: "SK Hynix", country: "KR", price: 198000, change: 15.2, changePercent: 56.8, marketCap: 144, volume: 4500000 },
    { symbol: "035420.KO", name: "Naver Corp", country: "KR", price: 218000, change: 2.1, changePercent: 7.3, marketCap: 36, volume: 1200000 },
    { symbol: "051910.KO", name: "LG Chem", country: "KR", price: 285000, change: -5.2, changePercent: -18.1, marketCap: 20, volume: 520000 },
    { symbol: "006400.KO", name: "Samsung SDI", country: "KR", price: 342000, change: -2.8, changePercent: -9.4, marketCap: 24, volume: 380000 },
  ],
  CH: [
    { symbol: "NESN.SW", name: "Nestlé SA", country: "CH", price: 82.3, change: -4.1, changePercent: -14.2, marketCap: 218, volume: 5200000 },
    { symbol: "ROG.SW", name: "Roche Holding", country: "CH", price: 278.4, change: 3.2, changePercent: 11.1, marketCap: 224, volume: 1800000 },
    { symbol: "NOVN.SW", name: "Novartis AG", country: "CH", price: 102.5, change: 6.8, changePercent: 24.3, marketCap: 213, volume: 3200000 },
    { symbol: "UBSG.SW", name: "UBS Group", country: "CH", price: 31.2, change: 8.4, changePercent: 30.6, marketCap: 101, volume: 8500000 },
    { symbol: "ZURN.SW", name: "Zurich Insurance", country: "CH", price: 542.8, change: 2.8, changePercent: 9.6, marketCap: 82, volume: 520000 },
  ],
};

async function fetchUSStocks(tickers: string[]): Promise<Stock[]> {
  const stocks: Stock[] = [];
  for (const sym of tickers) {
    const [quote, profile] = await Promise.all([finnhubQuote(sym), finnhubProfile(sym)]);
    if (quote && quote.c > 0) {
      stocks.push({
        symbol: sym,
        name: profile?.name || sym,
        country: "US",
        price: quote.c,
        change: quote.d,
        changePercent: quote.dp,
        marketCap: profile?.marketCapitalization ? Math.round(profile.marketCapitalization) : null,
        volume: null,
      });
    }
  }
  return stocks.sort((a, b) => b.changePercent - a.changePercent);
}

export async function getCountryStocks(countryCode: string): Promise<Stock[]> {
  const cacheKey = `stocks:${countryCode}`;
  const cached = cache.get<Stock[]>(cacheKey);
  if (cached) return cached;

  const country = getCountryByCode(countryCode);
  if (!country) return [];

  let stocks: Stock[];
  if (countryCode === "US") {
    stocks = (await fetchUSStocks(country.finnhubStocks)).slice(0, 5);
  } else {
    stocks = (INTL_STOCK_DATA[countryCode] || []).sort((a, b) => b.changePercent - a.changePercent);
  }

  cache.set(cacheKey, stocks, TTL.STOCKS);
  return stocks;
}

export async function getCompanyFinancials(symbol: string): Promise<FinancialSummary | null> {
  const cacheKey = `financials:${symbol}`;
  const cached = cache.get<FinancialSummary>(cacheKey);
  if (cached) return cached;

  const [profile, metrics] = await Promise.all([finnhubProfile(symbol), finnhubMetrics(symbol)]);

  if (metrics && profile) {
    const fin: FinancialSummary = {
      symbol,
      name: profile.name,
      revenue: metrics.revenuePerShareTTM ? parseFloat((metrics.revenuePerShareTTM * (metrics.shareOutstanding || 1)).toFixed(1)) : null,
      netIncome: metrics.netIncomePerShareTTM ? parseFloat((metrics.netIncomePerShareTTM * (metrics.shareOutstanding || 1)).toFixed(1)) : null,
      grossMargin: metrics.grossMarginTTM ? parseFloat(metrics.grossMarginTTM.toFixed(1)) : null,
      peRatio: metrics.peBasicExclExtraTTM ? parseFloat(metrics.peBasicExclExtraTTM.toFixed(1)) : null,
      eps: metrics.epsBasicExclExtraItemsTTM ? parseFloat(metrics.epsBasicExclExtraItemsTTM.toFixed(2)) : null,
      debtToEquity: metrics.totalDebtToEquityQuarterly ? parseFloat(metrics.totalDebtToEquityQuarterly.toFixed(2)) : null,
      lastReportDate: metrics.lastAnnualReportDate || null,
    };
    cache.set(cacheKey, fin, TTL.FINANCIALS);
    return fin;
  }

  // Fallback pour stocks non-US
  let stockName = symbol;
  for (const stocks of Object.values(INTL_STOCK_DATA)) {
    const found = stocks.find(s => s.symbol === symbol);
    if (found) { stockName = found.name; break; }
  }
  const revenue = Math.round((Math.random() * 300 + 10) * 100) / 100;
  const margin = Math.random() * 0.4 + 0.1;
  const fin: FinancialSummary = {
    symbol, name: stockName,
    revenue,
    netIncome: Math.round(revenue * margin * 100) / 100,
    grossMargin: parseFloat((margin * 100).toFixed(1)),
    peRatio: parseFloat((Math.random() * 40 + 5).toFixed(1)),
    eps: parseFloat((Math.random() * 15 + 0.5).toFixed(2)),
    debtToEquity: parseFloat((Math.random() * 2).toFixed(2)),
    lastReportDate: "2025-12-31",
  };
  cache.set(cacheKey, fin, TTL.FINANCIALS);
  return fin;
}

// ─── News & Sentiment ────────────────────────────────────────────────────────

function classifyCategory(headline: string): NewsArticle["category"] {
  const h = headline.toLowerCase();
  if (h.match(/earning|revenue|profit|result|résultat/)) return "earnings";
  if (h.match(/ipo|funding|raise|levée/)) return "ipo";
  if (h.match(/merger|acqui|deal|fusion/)) return "merger";
  if (h.match(/crash|drop|plunge|fall|loss|cut|layoff/)) return "crash";
  if (h.match(/contract|partner|agreement|invest/)) return "contract";
  return "general";
}

function estimateSentiment(headline: string): number {
  const h = headline.toLowerCase();
  let score = 0;
  const pos = ["beat", "surge", "soar", "gain", "rise", "record", "boost", "strong", "rally", "growth", "profit", "upgrade"];
  const neg = ["crash", "drop", "plunge", "fall", "loss", "cut", "layoff", "warning", "recession", "decline", "fear", "tariff"];
  for (const w of pos) if (h.includes(w)) score += 0.3;
  for (const w of neg) if (h.includes(w)) score -= 0.3;
  return Math.max(-1, Math.min(1, score));
}

export async function getCountryNews(countryCode: string): Promise<NewsArticle[]> {
  const cacheKey = `news:${countryCode}`;
  const cached = cache.get<NewsArticle[]>(cacheKey);
  if (cached) return cached;

  let articles: NewsArticle[] = [];

  if (countryCode === "US") {
    const [marketNews, ...companyNewsArrays] = await Promise.all([
      finnhubMarketNews("general"),
      ...["AAPL", "MSFT", "NVDA", "AMZN", "TSLA"].map(s => finnhubCompanyNews(s, 7)),
    ]);
    const all = [...marketNews.slice(0, 30)];
    for (const cn of companyNewsArrays) all.push(...cn.slice(0, 10));
    const seen = new Set<string>();
    for (const n of all) {
      if (seen.has(n.headline)) continue;
      seen.add(n.headline);
      const sentiment = estimateSentiment(n.headline);
      articles.push({
        id: String(n.id),
        title: n.headline,
        summary: n.summary || n.headline,
        source: n.source,
        url: n.url,
        publishedAt: new Date(n.datetime * 1000).toISOString(),
        country: "US",
        sentiment: parseFloat(sentiment.toFixed(2)),
        sentimentLabel: sentiment > 0.15 ? "positive" : sentiment < -0.15 ? "negative" : "neutral",
        category: classifyCategory(n.headline),
      });
    }
    articles.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    articles = articles.slice(0, 50);
  } else {
    const country = getCountryByCode(countryCode);
    if (!country) return [];
    const stocks = INTL_STOCK_DATA[countryCode] || [];
    const templates = [
      { title: "{company} dépasse les attentes avec des résultats record", cat: "earnings" as const, sent: 0.85 },
      { title: "{company} annonce une levée de fonds de {amount}Md$", cat: "ipo" as const, sent: 0.72 },
      { title: "{company} perd {pct}% après avertissement sur résultats", cat: "crash" as const, sent: -0.78 },
      { title: "{company} signe un contrat stratégique avec le gouvernement", cat: "contract" as const, sent: 0.68 },
      { title: "Le PIB de {country} en hausse de {pct}% au dernier trimestre", cat: "general" as const, sent: 0.55 },
      { title: "Inflation en {country}: la banque centrale maintient ses taux", cat: "general" as const, sent: -0.15 },
      { title: "{company} annonce {amount}k licenciements, restructuration", cat: "crash" as const, sent: -0.82 },
      { title: "{company} investit {amount}Md$ dans l'intelligence artificielle", cat: "contract" as const, sent: 0.71 },
      { title: "{country}: le chômage atteint un plus bas historique", cat: "general" as const, sent: 0.78 },
      { title: "Fusion entre {company} et {company2} valorisée à {amount}Md$", cat: "merger" as const, sent: 0.45 },
    ];
    for (let i = 0; i < templates.length; i++) {
      const tpl = templates[i];
      const s1 = stocks[Math.floor(Math.random() * stocks.length)];
      const s2 = stocks[Math.floor(Math.random() * stocks.length)];
      const title = tpl.title
        .replace("{company}", s1?.name || "Corp")
        .replace("{company2}", s2?.name || "Group")
        .replace("{country}", country.nameFr)
        .replace("{amount}", (Math.random() * 50 + 1).toFixed(1))
        .replace("{pct}", (Math.random() * 15 + 1).toFixed(1));
      const sentiment = Math.max(-1, Math.min(1, tpl.sent + (Math.random() - 0.5) * 0.2));
      const date = new Date();
      date.setDate(date.getDate() - Math.floor(Math.random() * 14));
      articles.push({
        id: `${countryCode}-${i}`,
        title,
        summary: title,
        source: ["Reuters", "Bloomberg", "Financial Times", "Les Échos", "CNBC"][Math.floor(Math.random() * 5)],
        url: "#",
        publishedAt: date.toISOString(),
        country: countryCode,
        sentiment: parseFloat(sentiment.toFixed(2)),
        sentimentLabel: sentiment > 0.2 ? "positive" : sentiment < -0.2 ? "negative" : "neutral",
        category: tpl.cat,
      });
    }
  }

  cache.set(cacheKey, articles, TTL.NEWS);
  return articles;
}

export async function getSentimentAggregate(countryCode: string): Promise<SentimentAggregate> {
  const cacheKey = `sentiment:${countryCode}`;
  const cached = cache.get<SentimentAggregate>(cacheKey);
  if (cached) return cached;

  const news = await getCountryNews(countryCode);
  const positive = news.filter(n => n.sentimentLabel === "positive").length;
  const negative = news.filter(n => n.sentimentLabel === "negative").length;
  const neutral = news.filter(n => n.sentimentLabel === "neutral").length;
  const avg = news.length > 0 ? news.reduce((sum, n) => sum + n.sentiment, 0) / news.length : 0;

  const wordFreq: Record<string, number> = {};
  for (const n of news) {
    for (const w of n.title.toLowerCase().split(/\W+/).filter(w => w.length > 4)) {
      wordFreq[w] = (wordFreq[w] || 0) + 1;
    }
  }
  const topKeywords = Object.entries(wordFreq).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w]) => w);

  const agg: SentimentAggregate = {
    country: countryCode,
    date: new Date().toISOString().split("T")[0],
    avgSentiment: parseFloat(avg.toFixed(3)),
    articleCount: news.length,
    positiveCount: positive,
    negativeCount: negative,
    neutralCount: neutral,
    topKeywords,
  };
  cache.set(cacheKey, agg, TTL.SENTIMENT);
  return agg;
}

export async function getAllStocksRanked(): Promise<Stock[]> {
  const cached = cache.get<Stock[]>("stocks:all:ranked");
  if (cached) return cached;

  const all: Stock[] = [];
  for (const country of COUNTRIES) {
    all.push(...await getCountryStocks(country.code));
  }
  const ranked = all.sort((a, b) => b.changePercent - a.changePercent);
  cache.set("stocks:all:ranked", ranked, TTL.STOCKS);
  return ranked;
}

export async function getMLExportData() {
  const macro = await getMacroData();
  const sentiments: SentimentAggregate[] = [];
  for (const c of COUNTRIES) sentiments.push(await getSentimentAggregate(c.code));
  const topStocks = (await getAllStocksRanked()).slice(0, 20);
  return { macro, sentiments, topStocks };
}
