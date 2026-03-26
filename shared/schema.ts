import { z } from "zod";

export const countryMacroSchema = z.object({
  countryCode: z.string(),
  countryName: z.string(),
  gdp: z.number().nullable(),
  gdpGrowth: z.number().nullable(),
  unemployment: z.number().nullable(),
  debtToGdp: z.number().nullable(),
  inflation: z.number().nullable(),
  lastUpdated: z.string(),
});
export type CountryMacro = z.infer<typeof countryMacroSchema>;

export const stockSchema = z.object({
  symbol: z.string(),
  name: z.string(),
  country: z.string(),
  price: z.number(),
  change: z.number(),
  changePercent: z.number(),
  marketCap: z.number().nullable(),
  volume: z.number().nullable(),
});
export type Stock = z.infer<typeof stockSchema>;

export const financialSummarySchema = z.object({
  symbol: z.string(),
  name: z.string(),
  revenue: z.number().nullable(),
  netIncome: z.number().nullable(),
  grossMargin: z.number().nullable(),
  peRatio: z.number().nullable(),
  eps: z.number().nullable(),
  debtToEquity: z.number().nullable(),
  lastReportDate: z.string().nullable(),
});
export type FinancialSummary = z.infer<typeof financialSummarySchema>;

export const newsArticleSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  source: z.string(),
  url: z.string(),
  publishedAt: z.string(),
  country: z.string(),
  sentiment: z.number(),
  sentimentLabel: z.enum(["positive", "negative", "neutral"]),
  category: z.enum(["earnings", "ipo", "merger", "crash", "contract", "general"]),
});
export type NewsArticle = z.infer<typeof newsArticleSchema>;

export const sentimentAggregateSchema = z.object({
  country: z.string(),
  date: z.string(),
  avgSentiment: z.number(),
  articleCount: z.number(),
  positiveCount: z.number(),
  negativeCount: z.number(),
  neutralCount: z.number(),
  topKeywords: z.array(z.string()),
});
export type SentimentAggregate = z.infer<typeof sentimentAggregateSchema>;

export interface CountryConfig {
  code: string;
  name: string;
  nameFr: string;
  region: string;
  flagEmoji: string;
  fredGdpSeries?: string;
  fredUnemplSeries?: string;
  stockExchange?: string;
  topStocks: string[];
}
