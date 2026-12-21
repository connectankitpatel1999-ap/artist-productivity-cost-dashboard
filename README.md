# Artist Productivity & Cost Efficiency Dashboard

> **Synthetic Demo Data — recreated for portfolio demonstration.**
> All artists, pods, projects, models and dollar figures are invented. No employer code, data or names are used.

**Live demo:** https://connectankitpatel1999-ap.github.io/artist-productivity-cost-dashboard/

A monthly scorecard for an AI video production team: how many output minutes each artist and project delivered, what each minute cost against a target, where the spread between artists is, and whether the runtime numbers behind it reconcile.

---

## Problem

An AI production team of about 120 artists works across about 85 projects. Leadership watches one number, **net cost per output minute** against a target (a dummy **$100/min** here). That single average hides three things:

- **The spread between artists.** Two artists on the same kind of project can differ by 2× per minute.
- **Where the cost comes from.** Video generation, LLM/agent calls, image, audio, lip-sync and other tools each bill differently.
- **Whether "output minutes" are even right.** The production tracker and the final delivery log record runtime separately, and they drift.

## What the dashboard shows

| Panel | Question it answers |
|---|---|
| KPI row | Output minutes, net $/min vs target, artist spread (P10–P90), video generations per minute, refund rate |
| Cost split | Which buckets the money goes to |
| Cost-vs-output scatter | Which artists sit above the target line, and whether they are high-volume or low-volume |
| Artist leaderboard | Sortable, searchable, paginated; most expensive per minute first |
| Project cost view | Spend, $/min and video share per project |
| Final-runtime reconciliation | Projects where tracker and final runtime disagree by more than 5%, or the final runtime is missing |

Filters: **month** and **pod**. KPI cards sit on one row, and every table is separate, paginated and sortable.

## Key insights (synthetic data, seed 11)

- **December averages $96.89 per output minute, 3% under target, but 54 of 110 artists are above it.** The team average looks healthy because a few high-volume artists pull it down.
- **Artist spread is about 2.2×**: P10 is $61/min and P90 is $136/min. That gap is the biggest cost lever, bigger than any single model choice.
- **Tenure explains much of the spread.** Artists in their first 3 months average about $113/min, against about $77/min for those with 12+ months. Onboarding and pairing are a cost lever.
- **Short films cost about $122/min**, against about $91/min for micro-dramas, so format mix moves the monthly average on its own.
- **Runtime reconciliation:** in December, 6 projects differ by more than 5% between tracker and final runtime, and 5 have no final runtime yet. Their $/min shouldn't be trusted until they are resolved.

## Architecture

```
artists.csv ─┐
projects.csv ┼─► artist_project_month.csv (fact: artist × project × month) ─► sql/cost_efficiency_rollup.sql
             │                                                              ─► data/data.js ─► index.html
runtime_sources.csv ──────────────────────────────────────────────────────► sql/runtime_reconciliation.sql
```

| File | Purpose |
|---|---|
| `scripts/generate_synthetic_data.py` | Builds the dataset with standard Python only. Artist skill, tenure and project format drive cost per minute, so the patterns above emerge instead of being hard-coded |
| `sql/cost_efficiency_rollup.sql` | **Databricks SQL** template: a temp view of artist-month KPIs, then a month × pod `ROLLUP` with `percentile_approx` spread and an artist leaderboard. Uses `try_divide` so empty months never divide by zero |
| `sql/runtime_reconciliation.sql` | Rebuilds tracker minutes from the fact table and classifies each project: matched, mismatch, or missing |
| `index.html` · `app.js` · `styles.css` | Static dashboard: plain JS, no framework, no backend |

**Metric definitions**
- *Net cost* = gross generation cost − refunded credits.
- *Cost per output minute* = Σ net cost ÷ Σ output minutes, weighted by minutes. It is never an average of per-artist ratios.
- *Artist spread* = the 10th to 90th percentile of artist-level $/min.
- *Matched runtime* = final runtime within ±5% of tracker runtime.

## How to run locally

```bash
git clone https://github.com/connectankitpatel1999-ap/artist-productivity-cost-dashboard.git
cd artist-productivity-cost-dashboard

# open the dashboard: double-click index.html, or
python -m http.server 8000           # then visit http://localhost:8000

# make a fresh synthetic dataset (standard library only)
python scripts/generate_synthetic_data.py --seed 3
```

To try the SQL, load the CSVs in `data/` as tables in a `demo` schema, in Databricks or any Spark SQL engine, and run the files in `sql/`. The query logic was checked against the bundled data, and its results match the dashboard.

## Repo layout

```
├── index.html  styles.css  app.js
├── data/       artists.csv  projects.csv  artist_project_month.csv  runtime_sources.csv  data.js
├── scripts/    generate_synthetic_data.py
├── sql/        cost_efficiency_rollup.sql  runtime_reconciliation.sql
└── README.md   LICENSE
```

---

Built by **Ankit Patel**, Data Analyst / Analytics Engineer · [Portfolio](https://connectankitpatel1999-ap.github.io) · [LinkedIn](https://linkedin.com/in/ankit-patel-ap99)
