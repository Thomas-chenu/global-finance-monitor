import type { CountryConfig } from "../shared/schema.js";

export interface FredSeries {
  gdp?: string;
  gdpGrowth?: string;
  unemployment?: string;
  inflation?: string;
  debtToGdp?: string;
}

export interface ExtendedCountryConfig extends CountryConfig {
  fred: FredSeries;
  finnhubStocks: string[];
}

export const COUNTRIES: ExtendedCountryConfig[] = [
  {
    code: "US", name: "United States", nameFr: "États-Unis", region: "North America", flagEmoji: "🇺🇸",
    fred: { gdp: "GDP", gdpGrowth: "A191RL1A225NBEA", unemployment: "UNRATE", inflation: "CPIAUCSL", debtToGdp: "GFDEGDQ188S" },
    finnhubStocks: ["NVDA", "AAPL", "MSFT", "AMZN", "META", "GOOGL", "TSLA", "BRK.B", "JPM", "V"],
    topStocks: ["NVDA", "AAPL", "MSFT", "AMZN", "META"],
  },
  {
    code: "CN", name: "China", nameFr: "Chine", region: "Asia", flagEmoji: "🇨🇳",
    fred: { gdp: "MKTGDPCNA646NWDB", inflation: "CPALTT01CNQ659N" },
    finnhubStocks: [],
    topStocks: ["600519.SHG", "601318.SHG", "600036.SHG", "601398.SHG", "600276.SHG"],
  },
  {
    code: "JP", name: "Japan", nameFr: "Japon", region: "Asia", flagEmoji: "🇯🇵",
    fred: { gdp: "MKTGDPJPA646NWDB", gdpGrowth: "NAEXKP02JPQ659S", unemployment: "LRUN64TTJPQ156S", debtToGdp: "DEBTTLJPA188A" },
    finnhubStocks: [],
    topStocks: ["7203.TSE", "6758.TSE", "9984.TSE", "8306.TSE", "6861.TSE"],
  },
  {
    code: "DE", name: "Germany", nameFr: "Allemagne", region: "Europe", flagEmoji: "🇩🇪",
    fred: { gdp: "MKTGDPDEA646NWDB", gdpGrowth: "NAEXKP02DEQ659S", unemployment: "LRUN64TTDEQ156S", inflation: "CPALTT01DEQ659N" },
    finnhubStocks: [],
    topStocks: ["SAP.XETRA", "SIE.XETRA", "ALV.XETRA", "DTE.XETRA", "BAS.XETRA"],
  },
  {
    code: "GB", name: "United Kingdom", nameFr: "Royaume-Uni", region: "Europe", flagEmoji: "🇬🇧",
    fred: { gdp: "MKTGDPGBA646NWDB", gdpGrowth: "NAEXKP02GBQ659S", unemployment: "LRUN64TTGBQ156S", inflation: "CPALTT01GBQ659N", debtToGdp: "DEBTTLGBA188A" },
    finnhubStocks: [],
    topStocks: ["AZN.LSE", "SHEL.LSE", "HSBA.LSE", "ULVR.LSE", "BP.LSE"],
  },
  {
    code: "FR", name: "France", nameFr: "France", region: "Europe", flagEmoji: "🇫🇷",
    fred: { gdp: "MKTGDPFRA646NWDB", gdpGrowth: "NAEXKP02FRQ659S", unemployment: "LRUN64TTFRQ156S", inflation: "CPALTT01FRQ659N", debtToGdp: "DEBTTLFRA188A" },
    finnhubStocks: [],
    topStocks: ["MC.PA", "OR.PA", "TTE.PA", "SAN.PA", "AIR.PA"],
  },
  {
    code: "IN", name: "India", nameFr: "Inde", region: "Asia", flagEmoji: "🇮🇳",
    fred: { gdp: "MKTGDPINA646NWDB" },
    finnhubStocks: [],
    topStocks: ["RELIANCE.NSE", "TCS.NSE", "INFY.NSE", "HDFCBANK.NSE", "ICICIBANK.NSE"],
  },
  {
    code: "BR", name: "Brazil", nameFr: "Brésil", region: "South America", flagEmoji: "🇧🇷",
    fred: { gdp: "MKTGDPBRA646NWDB", inflation: "CPALTT01BRQ659N", debtToGdp: "DEBTTLBRA188A" },
    finnhubStocks: [],
    topStocks: ["PETR4.SA", "VALE3.SA", "ITUB4.SA", "BBDC4.SA", "WEGE3.SA"],
  },
  {
    code: "CA", name: "Canada", nameFr: "Canada", region: "North America", flagEmoji: "🇨🇦",
    fred: { gdp: "MKTGDPCAA646NWDB", gdpGrowth: "NAEXKP02CAQ659S", unemployment: "LRUN64TTCAQ156S", inflation: "CPALTT01CAQ659N", debtToGdp: "DEBTTLCAA188A" },
    finnhubStocks: [],
    topStocks: ["RY.TO", "SHOP.TO", "TD.TO", "ENB.TO", "CNR.TO"],
  },
  {
    code: "AU", name: "Australia", nameFr: "Australie", region: "Oceania", flagEmoji: "🇦🇺",
    fred: { gdp: "MKTGDPAUA646NWDB", gdpGrowth: "NAEXKP02AUQ659S", unemployment: "LRUN64TTAUQ156S", inflation: "CPALTT01AUQ659N" },
    finnhubStocks: [],
    topStocks: ["BHP.AU", "CBA.AU", "CSL.AU", "NAB.AU", "WBC.AU"],
  },
  {
    code: "KR", name: "South Korea", nameFr: "Corée du Sud", region: "Asia", flagEmoji: "🇰🇷",
    fred: { gdp: "MKTGDPKRA646NWDB", gdpGrowth: "NAEXKP02KRQ659S", unemployment: "LRUN64TTKRQ156S", debtToGdp: "DEBTTLKRA188A" },
    finnhubStocks: [],
    topStocks: ["005930.KO", "000660.KO", "035420.KO", "051910.KO", "006400.KO"],
  },
  {
    code: "CH", name: "Switzerland", nameFr: "Suisse", region: "Europe", flagEmoji: "🇨🇭",
    fred: { gdp: "MKTGDPCHA646NWDB", gdpGrowth: "NAEXKP02CHQ659S", unemployment: "LRUN64TTCHQ156S", inflation: "CPALTT01CHQ659N", debtToGdp: "DEBTTLCHA188A" },
    finnhubStocks: [],
    topStocks: ["NESN.SW", "ROG.SW", "NOVN.SW", "UBSG.SW", "ZURN.SW"],
  },
];

export function getCountryByCode(code: string): ExtendedCountryConfig | undefined {
  return COUNTRIES.find(c => c.code === code);
}
