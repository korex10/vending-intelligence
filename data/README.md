# Vending Machine Sales - Dummy Dataset

All data in this folder is fictional and generated for a portfolio project. No real business, location or sales figures are included.

Period: Dec 1, 2025 - Nov 30, 2026

| File | What it holds |
|---|---|
| platforms.csv | The two vending management platforms the machines report to |
| machines.csv | 9 machines with location, location type, platform and install date |
| products.csv | 20 products with category, unit cost and retail price |
| machine_products.csv | Which products each machine stocks, with slot capacity |
| sales.csv | One row per item sold: date/time, machine, product, price, payment method |
| restocks.csv | One row per product restocked: date, machine, quantity and cost |

Suggested model: star schema with sales and restocks as fact tables; machines, products, platforms and a date table as dimensions.
