# Vending Intelligence System

**Open the working app:** https://korex10.github.io/vending-intelligence/

An operations app I built for the owner of a 9-machine vending business. The live version pulls sales, stock and restock records from two vending platforms every 5 minutes and turns them into a ranked list of what to do next: what to restock, when to go, what to buy and where, and which prices to change.

This repo runs the app's screens and calculations on a **made-up business** (9 machines, 48 products, 13 months of sales). No client data is included, and the code that signs in to and syncs from the platforms is private.

Built by Akorede Iheanacho, assisted with AI.

## What's here

| Path | What it is |
|---|---|
| `docs/app/index.html` | The app: Today, Optimize, Restock, Sales, Products, Tech and Money pages |
| `engine/engine.js` | Core calculations: product profit, restock plan, packing lists, price tests, alerts |
| `engine/feeds.js` | Restock rhythm, missing-stock check, aisle layout, restock calendar |
| `engine/catalog.js` | The invented products, prices and store offers |
| `engine/build_demo.js` | Generates the invented sales and runs them through the engine |
| `docs/index.html` | The case-study page |

## Run it

Needs Node 18 or later. No packages to install.

```bash
node engine/build_demo.js        # writes docs/app/data.json (same result every time)
npx http-server docs             # then open the address it prints
```

## How the live version works

1. Google Apps Script calls both platforms' APIs every 5 minutes.
2. Google Sheets holds the clean tables, with the full sales history in Drive.
3. The engine rebuilds every table and recommendation every 10 minutes.
4. The owner uses a phone-friendly web app and gets a 7 AM summary email.

Contact: korex1010@gmail.com
