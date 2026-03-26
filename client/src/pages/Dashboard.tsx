import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TrendingUp, TrendingDown, Minus, Globe, BarChart3, Newspaper,
  Download, ArrowUpRight, ArrowDownRight, DollarSign, Users, Landmark, Activity,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import type { CountryMacro, Stock, NewsArticle, FinancialSummary, SentimentAggregate } from "@shared/schema";

interface SmartMoneySignal {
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

function formatNumber(n: number | null, suffix = ""): string {
  if (n === null || n === undefined) return "—";
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1)}T${suffix}`;
  return `${n.toLocaleString("fr-FR")}${suffix}`;
}

function formatMarketCap(n: number | null): string {
  if (n === null) return "—";
  return `${n.toLocaleString("fr-FR")} Md$`;
}

function SentimentBadge({ sentiment, label }: { sentiment: number; label: string }) {
  const color =
    label === "positive" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
    : label === "negative" ? "bg-red-500/15 text-red-700 dark:text-red-400"
    : "bg-zinc-500/15 text-zinc-600 dark:text-zinc-400";
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${color}`}>
      {label === "positive" ? <TrendingUp className="w-3 h-3" />
        : label === "negative" ? <TrendingDown className="w-3 h-3" />
        : <Minus className="w-3 h-3" />}
      {(sentiment * 100).toFixed(0)}%
    </span>
  );
}

function MacroKPICard({ icon: Icon, label, value, delta, unit }: {
  icon: React.ElementType; label: string; value: string; delta?: number | null; unit?: string;
}) {
  return (
    <Card className="border-border/50">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</span>
          <Icon className="w-4 h-4 text-muted-foreground" />
        </div>
        <div className="text-xl font-bold tabular-nums">
          {value}
          {unit && <span className="text-sm font-normal text-muted-foreground ml-1">{unit}</span>}
        </div>
        {delta !== undefined && delta !== null && (
          <div className={`flex items-center gap-1 text-xs mt-1 ${delta >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
            {delta >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
            {delta >= 0 ? "+" : ""}{delta.toFixed(1)}%
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function StockRow({ stock, onSelect }: { stock: Stock; onSelect: (s: Stock) => void }) {
  const isPositive = stock.changePercent >= 0;
  return (
    <tr
      className="border-b border-border/30 hover:bg-muted/50 cursor-pointer transition-colors"
      onClick={() => onSelect(stock)}
    >
      <td className="py-2.5 px-3">
        <div className="font-medium text-sm">{stock.symbol.split(".")[0]}</div>
        <div className="text-xs text-muted-foreground truncate max-w-[140px]">{stock.name}</div>
      </td>
      <td className="py-2.5 px-3 text-right tabular-nums text-sm">{stock.price.toLocaleString("fr-FR")}</td>
      <td className={`py-2.5 px-3 text-right tabular-nums text-sm font-medium ${isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
        {isPositive ? "+" : ""}{stock.changePercent.toFixed(1)}%
      </td>
      <td className="py-2.5 px-3 text-right tabular-nums text-sm text-muted-foreground">{formatMarketCap(stock.marketCap)}</td>
    </tr>
  );
}

function FinancialDrillDown({ symbol, onClose }: { symbol: string; onClose: () => void }) {
  const { data, isLoading } = useQuery<FinancialSummary>({
    queryKey: ["/api/financials", symbol],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/financials/${encodeURIComponent(symbol)}`);
      return res.json();
    },
  });

  if (isLoading) return (
    <Card className="border-primary/30 bg-primary/5">
      <CardContent className="p-6">
        <Skeleton className="h-4 w-48 mb-4" />
        <div className="grid grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} className="h-16" />)}
        </div>
      </CardContent>
    </Card>
  );
  if (!data) return null;

  return (
    <Card className="border-primary/30 bg-card">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">{data.name} — États financiers</CardTitle>
          <Button variant="ghost" size="sm" onClick={onClose}>✕</Button>
        </div>
        <p className="text-xs text-muted-foreground">Dernier rapport: {data.lastReportDate || "N/A"}</p>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[
            { label: "Revenus", value: `${data.revenue?.toFixed(1)} Md$` },
            { label: "Bénéfice net", value: `${data.netIncome?.toFixed(1)} Md$`, colored: true, positive: (data.netIncome ?? 0) >= 0 },
            { label: "Marge brute", value: `${data.grossMargin?.toFixed(1)}%` },
            { label: "P/E Ratio", value: `${data.peRatio?.toFixed(1)}` },
            { label: "BPA (EPS)", value: `${data.eps?.toFixed(2)}$` },
            { label: "Dette/Fonds propres", value: `${data.debtToEquity?.toFixed(2)}` },
          ].map(({ label, value, colored, positive }) => (
            <div key={label} className="p-3 rounded-lg bg-muted/50">
              <div className="text-xs text-muted-foreground mb-1">{label}</div>
              <div className={`text-lg font-bold tabular-nums ${colored ? (positive ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400") : ""}`}>
                {value}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const CAT_COLORS: Record<string, string> = {
  earnings: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  ipo: "bg-purple-500/15 text-purple-700 dark:text-purple-400",
  merger: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  crash: "bg-red-500/15 text-red-700 dark:text-red-400",
  contract: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  general: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-400",
};
const CAT_LABELS: Record<string, string> = {
  earnings: "Résultats", ipo: "IPO/Levée", merger: "M&A",
  crash: "Baisse", contract: "Contrat", general: "Macro",
};

function NewsCard({ article }: { article: NewsArticle }) {
  const timeAgo = (date: string) => {
    const hours = Math.floor((Date.now() - new Date(date).getTime()) / 3600000);
    if (hours < 1) return "< 1h";
    if (hours < 24) return `${hours}h`;
    return `${Math.floor(hours / 24)}j`;
  };
  return (
    <div className="p-3 rounded-lg border border-border/40 hover:border-border transition-colors">
      <div className="flex items-start justify-between gap-2 mb-2">
        <h4 className="text-sm font-medium leading-snug line-clamp-2">{article.title}</h4>
        <SentimentBadge sentiment={article.sentiment} label={article.sentimentLabel} />
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${CAT_COLORS[article.category]}`}>
          {CAT_LABELS[article.category]}
        </span>
        <span>{article.source}</span>
        <span>·</span>
        <span>{timeAgo(article.publishedAt)}</span>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [selectedCountry, setSelectedCountry] = useState<string>("US");
  const [selectedStock, setSelectedStock] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [newsFilter, setNewsFilter] = useState<string>("all");

  const { data: countries } = useQuery<Array<{ code: string; name: string; nameFr: string; region: string; flagEmoji: string }>>({
    queryKey: ["/api/countries"],
    queryFn: async () => (await apiRequest("GET", "/api/countries")).json(),
  });

  const { data: macroData, isLoading: macroLoading } = useQuery<CountryMacro[]>({
    queryKey: ["/api/macro"],
    queryFn: async () => (await apiRequest("GET", "/api/macro")).json(),
  });

  const { data: stocks, isLoading: stocksLoading } = useQuery<Stock[]>({
    queryKey: ["/api/stocks", selectedCountry],
    queryFn: async () => (await apiRequest("GET", `/api/stocks/${selectedCountry}`)).json(),
  });

  const { data: news, isLoading: newsLoading } = useQuery<NewsArticle[]>({
    queryKey: ["/api/news", selectedCountry],
    queryFn: async () => (await apiRequest("GET", `/api/news/${selectedCountry}`)).json(),
  });

  const { data: sentiment } = useQuery<SentimentAggregate>({
    queryKey: ["/api/sentiment", selectedCountry],
    queryFn: async () => (await apiRequest("GET", `/api/sentiment/${selectedCountry}`)).json(),
  });

  const { data: allStocks } = useQuery<Stock[]>({
    queryKey: ["/api/stocks/all"],
    queryFn: async () => (await apiRequest("GET", "/api/stocks")).json(),
  });

  const { data: insiderSignals, isLoading: insiderLoading } = useQuery<SmartMoneySignal[]>({
    queryKey: ["/api/insider/smart-money"],
    queryFn: async () => (await apiRequest("GET", "/api/insider/smart-money")).json(),
    staleTime: 60 * 60 * 1000, // 1h
  });

  const currentMacro = macroData?.find(m => m.countryCode === selectedCountry);
  const currentCountry = countries?.find(c => c.code === selectedCountry);
  const filteredNews = (news || []).filter(a => newsFilter === "all" || a.category === newsFilter);
  const isLiveData = selectedCountry === "US";

  const handleCountrySelect = (code: string) => {
    setSelectedCountry(code);
    setSelectedStock(null);
    setNewsFilter("all");
  };

  return (
    <div className="h-screen flex flex-col bg-background text-foreground overflow-hidden">
      <header className="shrink-0 border-b border-border px-4 py-3 flex items-center justify-between bg-card">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Globe className="w-4 h-4 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight">Global Finance Monitor</h1>
            <p className="text-[11px] text-muted-foreground">Macro · Bourse · Insider Trading · ML</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => window.open("/api/ml-export/csv", "_blank")} className="text-xs gap-1.5">
          <Download className="w-3.5 h-3.5" />Export ML
        </Button>
      </header>

      <div className="flex-1 flex overflow-hidden">
        <nav className="w-52 shrink-0 border-r border-border overflow-y-auto overscroll-contain bg-card/50">
          <div className="p-3">
            <h2 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Pays</h2>
            <div className="space-y-0.5">
              {(countries || []).map(c => (
                <button
                  key={c.code}
                  onClick={() => handleCountrySelect(c.code)}
                  className={`w-full text-left px-2.5 py-2 rounded-md text-sm transition-colors flex items-center gap-2 ${
                    selectedCountry === c.code ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted/50 text-foreground"
                  }`}
                >
                  <span className="text-base">{c.flagEmoji}</span>
                  <span className="truncate">{c.nameFr}</span>
                </button>
              ))}
            </div>
          </div>
        </nav>

        <main className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-3xl">{currentCountry?.flagEmoji}</span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold">{currentCountry?.nameFr || selectedCountry}</h2>
                  {isLiveData && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />LIVE
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {isLiveData ? "Données temps réel — FRED + Finnhub" : `Mise à jour: ${new Date().toLocaleDateString("fr-FR")}`}
                </p>
              </div>
            </div>
            {sentiment && (
              <div className="text-right">
                <div className="text-xs text-muted-foreground mb-1">Sentiment moyen</div>
                <SentimentBadge
                  sentiment={sentiment.avgSentiment}
                  label={sentiment.avgSentiment > 0.2 ? "positive" : sentiment.avgSentiment < -0.2 ? "negative" : "neutral"}
                />
              </div>
            )}
          </div>

          {macroLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
            </div>
          ) : currentMacro ? (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <MacroKPICard icon={DollarSign} label="PIB" value={formatNumber(currentMacro.gdp)} unit="Md$" />
              <MacroKPICard icon={Activity} label="Croissance PIB" value={`${currentMacro.gdpGrowth?.toFixed(1) ?? "—"}%`} delta={currentMacro.gdpGrowth} />
              <MacroKPICard icon={Users} label="Chômage" value={`${currentMacro.unemployment?.toFixed(1) ?? "—"}%`} />
              <MacroKPICard icon={Landmark} label="Dette/PIB" value={`${currentMacro.debtToGdp?.toFixed(1) ?? "—"}%`} />
              <MacroKPICard icon={TrendingUp} label="Inflation" value={`${currentMacro.inflation?.toFixed(1) ?? "—"}%`} />
            </div>
          ) : null}

          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="mb-3">
              <TabsTrigger value="overview" className="text-xs gap-1.5"><BarChart3 className="w-3.5 h-3.5" />Bourse</TabsTrigger>
              <TabsTrigger value="news" className="text-xs gap-1.5"><Newspaper className="w-3.5 h-3.5" />Actualités</TabsTrigger>
              <TabsTrigger value="global" className="text-xs gap-1.5"><Globe className="w-3.5 h-3.5" />Classement mondial</TabsTrigger>
              <TabsTrigger value="insiders" className="text-xs gap-1.5"><Eye className="w-3.5 h-3.5" />Smart Money</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-sm">Top 5 actions — {isLiveData ? "perf. jour" : "perf. YTD"}</CardTitle>
                      {isLiveData && <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400 font-medium">Finnhub Live</span>}
                    </div>
                    <p className="text-xs text-muted-foreground">Cliquez sur une action pour les états financiers</p>
                  </CardHeader>
                  <CardContent className="p-0">
                    {stocksLoading ? (
                      <div className="p-4 space-y-3">{[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-10" />)}</div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
                              <th className="text-left py-2 px-3 font-medium">Action</th>
                              <th className="text-right py-2 px-3 font-medium">Prix</th>
                              <th className="text-right py-2 px-3 font-medium">{isLiveData ? "Perf. Jour" : "Perf. YTD"}</th>
                              <th className="text-right py-2 px-3 font-medium">Cap.</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(stocks || []).map(s => (
                              <StockRow key={s.symbol} stock={s} onSelect={s => setSelectedStock(selectedStock === s.symbol ? null : s.symbol)} />
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {selectedStock ? (
                  <FinancialDrillDown symbol={selectedStock} onClose={() => setSelectedStock(null)} />
                ) : (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">Sentiment — {currentCountry?.nameFr}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {sentiment ? (
                        <div className="space-y-4">
                          <div className="flex items-center gap-6">
                            <div className="text-center">
                              <div className={`text-3xl font-bold tabular-nums ${sentiment.avgSentiment > 0 ? "text-emerald-600 dark:text-emerald-400" : sentiment.avgSentiment < 0 ? "text-red-600 dark:text-red-400" : "text-zinc-500"}`}>
                                {sentiment.avgSentiment > 0 ? "+" : ""}{(sentiment.avgSentiment * 100).toFixed(0)}
                              </div>
                              <div className="text-xs text-muted-foreground">Score moyen</div>
                            </div>
                            <div className="flex-1 space-y-2">
                              {[
                                { label: "Positif", count: sentiment.positiveCount, color: "bg-emerald-500" },
                                { label: "Neutre", count: sentiment.neutralCount, color: "bg-zinc-400" },
                                { label: "Négatif", count: sentiment.negativeCount, color: "bg-red-500" },
                              ].map(({ label, count, color }) => (
                                <div key={label} className="flex items-center gap-2">
                                  <div className={`w-3 h-3 rounded-full ${color}`} />
                                  <span className="text-xs flex-1">{label}</span>
                                  <span className="text-xs font-medium tabular-nums">{count}</span>
                                  <div className="w-20 h-1.5 rounded-full bg-muted overflow-hidden">
                                    <div className={`h-full ${color} rounded-full`} style={{ width: `${(count / sentiment.articleCount) * 100}%` }} />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-muted-foreground mb-2">Mots-clés dominants</div>
                            <div className="flex flex-wrap gap-1.5">
                              {sentiment.topKeywords.map(kw => (
                                <span key={kw} className="px-2 py-0.5 bg-muted rounded-full text-xs">{kw}</span>
                              ))}
                            </div>
                          </div>
                          <div className="pt-2 border-t border-border/50 text-xs text-muted-foreground">
                            Basé sur {sentiment.articleCount} articles · Export via /api/ml-export
                          </div>
                        </div>
                      ) : <Skeleton className="h-32" />}
                    </CardContent>
                  </Card>
                )}
              </div>
            </TabsContent>

            <TabsContent value="news" className="space-y-3">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium">Actualités — {currentCountry?.nameFr}</h3>
                <div className="flex gap-1.5 flex-wrap">
                  {(["all", "earnings", "merger", "crash", "contract", "ipo", "general"] as const).map(cat => {
                    const labels: Record<string, string> = {
                      all: "Tout", earnings: "Résultats", merger: "M&A",
                      crash: "Baisse", contract: "Contrat", ipo: "IPO", general: "Macro",
                    };
                    return (
                      <button
                        key={cat}
                        onClick={() => setNewsFilter(cat)}
                        className={`px-2 py-1 rounded-md text-[10px] font-medium border transition-colors ${
                          newsFilter === cat
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-transparent text-muted-foreground border-border hover:bg-muted/50 hover:text-foreground"
                        }`}
                      >
                        {labels[cat]}
                      </button>
                    );
                  })}
                </div>
              </div>
              {newsLoading ? (
                <div className="space-y-3">{[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-20" />)}</div>
              ) : (
                <>
                  <div className="text-xs text-muted-foreground mb-2">
                    {filteredNews.length} article{filteredNews.length !== 1 ? "s" : ""}
                    {newsFilter !== "all" && ` · Filtre: ${newsFilter}`}
                    {isLiveData && " · Live Finnhub"}
                  </div>
                  <div className="space-y-2">
                    {filteredNews.map(article => <NewsCard key={article.id} article={article} />)}
                    {filteredNews.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground text-sm">Aucun article pour ce filtre.</div>
                    )}
                  </div>
                </>
              )}
            </TabsContent>

            <TabsContent value="global" className="space-y-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Top 20 actions mondiales par performance YTD</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
                          <th className="text-left py-2 px-3 font-medium">#</th>
                          <th className="text-left py-2 px-3 font-medium">Action</th>
                          <th className="text-left py-2 px-3 font-medium">Pays</th>
                          <th className="text-right py-2 px-3 font-medium">Prix</th>
                          <th className="text-right py-2 px-3 font-medium">Perf. YTD</th>
                          <th className="text-right py-2 px-3 font-medium">Cap.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(allStocks || []).slice(0, 20).map((s, i) => {
                          const isPositive = s.changePercent >= 0;
                          const flag = countries?.find(c => c.code === s.country)?.flagEmoji || "";
                          return (
                            <tr
                              key={s.symbol}
                              className="border-b border-border/30 hover:bg-muted/50 cursor-pointer transition-colors"
                              onClick={() => { setSelectedCountry(s.country); setSelectedStock(s.symbol); setActiveTab("overview"); }}
                            >
                              <td className="py-2 px-3 text-xs text-muted-foreground tabular-nums">{i + 1}</td>
                              <td className="py-2 px-3">
                                <div className="font-medium text-sm">{s.symbol.split(".")[0]}</div>
                                <div className="text-xs text-muted-foreground truncate max-w-[160px]">{s.name}</div>
                              </td>
                              <td className="py-2 px-3 text-sm">{flag}</td>
                              <td className="py-2 px-3 text-right tabular-nums text-sm">{s.price.toLocaleString("fr-FR")}</td>
                              <td className={`py-2 px-3 text-right tabular-nums text-sm font-medium ${isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                                {isPositive ? "+" : ""}{s.changePercent.toFixed(1)}%
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums text-sm text-muted-foreground">{formatMarketCap(s.marketCap)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Comparaison macroéconomique</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
                          <th className="text-left py-2 px-3 font-medium">Pays</th>
                          <th className="text-right py-2 px-3 font-medium">PIB (Md$)</th>
                          <th className="text-right py-2 px-3 font-medium">Croiss.</th>
                          <th className="text-right py-2 px-3 font-medium">Chômage</th>
                          <th className="text-right py-2 px-3 font-medium">Dette/PIB</th>
                          <th className="text-right py-2 px-3 font-medium">Inflation</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(macroData || []).map(m => {
                          const flag = countries?.find(c => c.code === m.countryCode)?.flagEmoji || "";
                          return (
                            <tr
                              key={m.countryCode}
                              className="border-b border-border/30 hover:bg-muted/50 cursor-pointer transition-colors"
                              onClick={() => { setSelectedCountry(m.countryCode); setActiveTab("overview"); }}
                            >
                              <td className="py-2 px-3 text-sm"><span className="mr-2">{flag}</span>{m.countryName}</td>
                              <td className="py-2 px-3 text-right tabular-nums text-sm">{formatNumber(m.gdp)}</td>
                              <td className={`py-2 px-3 text-right tabular-nums text-sm font-medium ${(m.gdpGrowth ?? 0) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                                {m.gdpGrowth !== null ? `${m.gdpGrowth >= 0 ? "+" : ""}${m.gdpGrowth.toFixed(1)}%` : "—"}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums text-sm">{m.unemployment?.toFixed(1) ?? "—"}%</td>
                              <td className={`py-2 px-3 text-right tabular-nums text-sm ${(m.debtToGdp ?? 0) > 100 ? "text-amber-600 dark:text-amber-400" : ""}`}>
                                {m.debtToGdp?.toFixed(1) ?? "—"}%
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums text-sm">{m.inflation?.toFixed(1) ?? "—"}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </main>
      </div>

            {/* Tab: Smart Money Insiders */}
            <TabsContent value="insiders" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">Smart Money — Investissements institutionnels</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    10%+ owners (SEC Form 4) · Signaux haute conviction uniquement · Source: OpenInsider + SEC EDGAR
                  </p>
                </div>
                <div className="flex gap-2 text-xs">
                  {["high", "medium", "low"].map(s => (
                    <span key={s} className={`px-2 py-0.5 rounded-full font-medium ${
                      s === "high" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : s === "medium" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                      : "bg-zinc-500/15 text-zinc-500"
                    }`}>{s}</span>
                  ))}
                </div>
              </div>

              {insiderLoading ? (
                <div className="space-y-3">{[1,2,3,4,5].map(i => <Skeleton key={i} className="h-16" />)}</div>
              ) : !insiderSignals?.length ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Eye className="w-8 h-8 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Aucun signal détecté pour le moment.</p>
                  <p className="text-xs mt-1">Les données sont rafraîchies toutes les heures.</p>
                </div>
              ) : (
                <Card>
                  <CardContent className="p-0">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
                            <th className="text-left py-2 px-3 font-medium">Signal</th>
                            <th className="text-left py-2 px-3 font-medium">Investisseur</th>
                            <th className="text-left py-2 px-3 font-medium">Cible</th>
                            <th className="text-right py-2 px-3 font-medium">Valeur</th>
                            <th className="text-right py-2 px-3 font-medium">ΔOwn%</th>
                            <th className="text-right py-2 px-3 font-medium">Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(insiderSignals || []).slice(0, 50).map((s, i) => (
                            <tr key={i} className="border-b border-border/30 hover:bg-muted/50 transition-colors">
                              <td className="py-2.5 px-3">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  s.signalStrength === "high" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                  : s.signalStrength === "medium" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                  : "bg-zinc-500/15 text-zinc-500"
                                }`}>
                                  {s.signalStrength.toUpperCase()}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-medium text-sm truncate max-w-[180px]">{s.investorName}</div>
                                <div className="text-xs text-muted-foreground">{s.investorTitle}</div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-medium text-sm text-primary">{s.targetTicker}</div>
                                <div className="text-xs text-muted-foreground truncate max-w-[160px]">{s.targetCompany}</div>
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-sm">
                                {s.valueUsd > 0 ? `$${(s.valueUsd / 1_000_000).toFixed(1)}M` : "—"}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-sm font-medium text-emerald-600 dark:text-emerald-400">
                                {s.ownershipChangePct > 0 ? `+${s.ownershipChangePct.toFixed(0)}%` : "—"}
                              </td>
                              <td className="py-2.5 px-3 text-right text-xs text-muted-foreground">
                                {s.tradeDate ? s.tradeDate.slice(0, 10) : s.filingDate.slice(0, 10)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

      <footer className="shrink-0 border-t border-border px-4 py-2">
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span>Sources: FRED API · Finnhub · OpenInsider · Cache: Macro 24h, Bourse 15min, News 1h</span>
          <a href="https://github.com/Thomas-chenu/global-finance-monitor" target="_blank" rel="noopener noreferrer" className="hover:underline">
            github.com/Thomas-chenu/global-finance-monitor
          </a>
        </div>
      </footer>
    </div>
  );
}
