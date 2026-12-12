# Vending Intelligence System

**Live demo:** https://korex10.github.io/vending-intelligence/

A portfolio version of a business intelligence system I built for a 9-machine vending operator. The real system pulls sales, stock and restock data from two vending platforms into the cloud every 5 minutes and turns it into decisions: what to restock, when to visit each machine, what to buy, and which products earn the most.

The client's data is private, so this repo runs on a **sample dataset with the same structure** (9 machines on 2 platforms, 20 products, 40,404 sales from Dec 2025 to Nov 2026).

Built by Akorede Iheanacho, assisted with AI.

## What the real system does

| Part | What it does | Built with |
|---|---|---|
| Cloud sync | Pulls sales, stock and restock records from both platforms every 5 minutes, with no computer left running. Replaced manual exports and a paid reporting tool. | Google Apps Script, platform APIs |
| Data model | Clean tables for sales, stock, restocks, products and machines | Google Sheets |
| Owner dashboard | Key numbers, alerts, a restocks view and daily sales by machine | Web app, Power BI |
| Missing-stock check | Compares units loaded, sold and removed per aisle against physical counts and flags shortfalls | Python, Apps Script |
| Buy lists | Order quantities from recent sales, with extra cover for items that ran out | Python |

## What's in this repo

```
data/        sample CSVs (star schema: sales and restocks as facts; machines, products, platforms as dimensions)
analysis/    build_metrics.py - computes every number on the demo page with pandas
docs/        index.html - the interactive demo (GitHub Pages)
```

## The demo page

- KPIs: revenue, gross profit, margin, items sold, average sale, profit per machine
- Monthly profit by machine, showing each site's best and worst month (for example, the college machine drops about two-thirds while classes are out)
- Profit by machine with a 90-day trend, profit by category and product, and a day-by-hour sales heatmap
- **Restock planning:** each machine's visit frequency comes from how fast its fastest slot empties over the last 28 days, plus slots that empty within a week and slow movers to swap out
- A plain "what to do" note under every chart

## Run it

```bash
pip install pandas
python analysis/build_metrics.py
```

## Skills

Data modeling (star schema) · Power BI & DAX · SQL · Python (pandas) · REST API integration · Google Apps Script automation · KPI design · inventory and restock analytics · AI-assisted development, with every result reviewed and tested

Contact: korex1010@gmail.com
