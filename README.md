# Global Finance Monitor

> Dashboard macroéconomique mondial combinant données macro, marchés financiers, insider trading et analyse ML.

![Dashboard Preview](https://img.shields.io/badge/status-building-orange)
![License](https://img.shields.io/badge/license-MIT-blue)
![Node](https://img.shields.io/badge/node-22+-green)
![Python](https://img.shields.io/badge/python-3.11+-green)

## Fonctionnalités

### MVP (v1)
- **12 pays** : G7 + Chine, Inde, Brésil, Corée du Sud, Suisse
- **Indicateurs macro** : PIB, croissance, chômage, dette/PIB, inflation (FRED API)
- **Marchés** : Top 5 actions par performance, états financiers au clic
- **Actualités** : Feed filtrable par catégorie avec analyse de sentiment
- **Export ML** : Données structurées JSON/CSV pour feature engineering

### En cours (v2)
- **Insider Tracker** : Transactions SEC Form 4 via OpenInsider + détection cluster buys
- **Congressional Trades** : Suivi Pelosi, Sénat US (HouseStockWatcher + SenateStockWatcher)
- **Stocks internationaux réels** : yfinance pour les 11 pays non-US
- **ML Scoring** : Score de santé économique par pays + signaux pré-récession (scikit-learn + SHAP)

### Roadmap (v3)
- Agent IA conversationnel (Claude) pour explorer les données
- Simulation de sentiment de marché (MiroFish-inspired)
- Alertes automatiques sur seuils

## Architecture

```
global-finance-monitor/
├── client/          # React + Tailwind + shadcn/ui
├── server/          # Express API + cache mémoire
│   ├── apiClients.ts    # FRED + Finnhub
│   ├── dataService.ts   # Logique métier + fallbacks
│   └── routes.ts        # Endpoints REST
├── shared/          # Types Zod partagés
└── scrapers/        # Python : OpenInsider, Congress, yfinance
```

**Sources de données :**
| Source | Données | Fréquence |
|--------|---------|-----------|
| [FRED API](https://fred.stlouisfed.org) | Macro 12 pays | Officielle dès publication |
| [Finnhub](https://finnhub.io) | US stocks + news temps réel | 15 min / 1h |
| [yfinance](https://github.com/ranaroussi/yfinance) | Actions intl (J-1) | Quotidien |
| [OpenInsider](https://openinsider.com) | SEC Form 4 insider buys | Quotidien |
| [HouseStockWatcher](https://housestockwatcher.com) | Transactions Congrès | Quotidien |

## Setup local

### Prérequis
- Node.js 22+
- Python 3.11+

### Installation

```bash
# Clone
git clone https://github.com/Thomas-chenu/global-finance-monitor.git
cd global-finance-monitor

# Variables d'environnement
cp .env.example .env
# → Remplir FRED_API_KEY et FINNHUB_API_KEY dans .env

# Backend + Frontend
npm install
npm run dev
# Frontend sur http://localhost:3000
# API sur http://localhost:3001

# Python scrapers (optionnel pour le MVP)
cd scrapers
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python openinsider.py      # Transactions insider
python congress_trades.py  # Trades Congrès
python intl_stocks.py      # Stocks internationaux
```

## Déploiement

- **Frontend** → [Vercel](https://vercel.com) (auto-deploy sur push `main`)
- **API** → [Railway](https://railway.app) (env vars dans le dashboard)
- **Scrapers** → GitHub Actions (cron schedule)

## Données et confidentialité

Toutes les sources utilisées sont **publiques et gratuites**. Aucune donnée personnelle n'est collectée.
Les clés API ne sont jamais committées (voir `.gitignore`).

---

*Built by [Thomas Chenu](https://github.com/Thomas-chenu) · Data/IA Engineer*
