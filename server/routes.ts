import type { Express } from "express";
import type { Server } from "http";
import {
  getMacroData,
  getCountryStocks,
  getCompanyFinancials,
  getCountryNews,
  getSentimentAggregate,
  getAllStocksRanked,
  getMLExportData,
} from "./dataService.js";
import { getSmartMoneySignals } from "./insiderService.js";
import { COUNTRIES } from "./countries.js";

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  app.get("/api/countries", (_req, res) => {
    res.json(COUNTRIES.map(c => ({
      code: c.code,
      name: c.name,
      nameFr: c.nameFr,
      region: c.region,
      flagEmoji: c.flagEmoji,
    })));
  });

  app.get("/api/macro", async (_req, res) => {
    try {
      res.json(await getMacroData());
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  app.get("/api/stocks/:countryCode", async (req, res) => {
    try {
      res.json(await getCountryStocks(req.params.countryCode.toUpperCase()));
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  app.get("/api/stocks", async (_req, res) => {
    try {
      res.json(await getAllStocksRanked());
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  app.get("/api/financials/:symbol", async (req, res) => {
    try {
      const data = await getCompanyFinancials(decodeURIComponent(req.params.symbol));
      if (!data) return res.status(404).json({ error: "Company not found" });
      res.json(data);
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  app.get("/api/news/:countryCode", async (req, res) => {
    try {
      res.json(await getCountryNews(req.params.countryCode.toUpperCase()));
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  app.get("/api/sentiment/:countryCode", async (req, res) => {
    try {
      res.json(await getSentimentAggregate(req.params.countryCode.toUpperCase()));
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  app.get("/api/insider/smart-money", async (_req, res) => {
    try {
      res.json(await getSmartMoneySignals());
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  app.get("/api/ml-export", async (_req, res) => {
    try {
      res.json(await getMLExportData());
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  app.get("/api/ml-export/csv", async (_req, res) => {
    try {
      const data = await getMLExportData();
      const lines = ["country,gdp,gdp_growth,unemployment,debt_to_gdp,inflation,avg_sentiment,article_count,positive_count,negative_count"];
      for (const macro of data.macro) {
        const sent = data.sentiments.find(s => s.country === macro.countryCode);
        lines.push([
          macro.countryCode, macro.gdp ?? "", macro.gdpGrowth ?? "",
          macro.unemployment ?? "", macro.debtToGdp ?? "", macro.inflation ?? "",
          sent?.avgSentiment ?? "", sent?.articleCount ?? "",
          sent?.positiveCount ?? "", sent?.negativeCount ?? "",
        ].join(","));
      }
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", "attachment; filename=ml_features.csv");
      res.send(lines.join("\n"));
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  return httpServer;
}
