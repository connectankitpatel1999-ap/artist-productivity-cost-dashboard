"""
Generate the synthetic dataset behind the Artist Productivity & Cost Efficiency dashboard.

Synthetic Demo Data — recreated for portfolio demonstration.
Every artist, pod, project, model and dollar figure here is invented.

Usage:
    python scripts/generate_synthetic_data.py            # default seed 11
    python scripts/generate_synthetic_data.py --seed 3   # a different universe

Writes to ./data:
    artists.csv            one row per artist (pod, tenure band)
    projects.csv           one row per project (title, format)
    artist_project_month.csv   the fact table: output minutes, generations, refunds and
                               cost split by bucket for each artist x project x month
    runtime_sources.csv    tracker runtime vs final delivered runtime per project x month
    data.js                everything the dashboard needs, so index.html works offline
"""
import argparse
import csv
import json
import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data"

LABEL = "Synthetic Demo Data — recreated for portfolio demonstration."
TARGET_PER_MIN = 100.0                       # dummy $ per output minute target
MONTHS = ["2026-10", "2026-11", "2026-12"]
PODS = ["Pod Atlas", "Pod Borealis", "Pod Cinder", "Pod Delta"]
BUCKETS = ["Video", "LLM/Agent", "Image", "Audio", "Lip-sync", "Other"]
BUCKET_SHARE = [0.56, 0.11, 0.14, 0.06, 0.09, 0.04]
FORMATS = ["Micro-drama", "Trailer", "Recap", "Short film"]
WORDS_A = ["Silent", "Crimson", "Hidden", "Last", "Golden", "Broken", "Midnight", "Paper", "Velvet", "Hollow"]
WORDS_B = ["Harbor", "Promise", "Kingdom", "Letters", "Signal", "Garden", "Crown", "Tide", "Mirror", "Orchard"]
N_ARTISTS = 124
N_PROJECTS = 86


def lognorm(rnd, mu, sigma):
    return math.exp(rnd.gauss(mu, sigma))


def main(seed: int) -> None:
    rnd = random.Random(seed)
    OUT.mkdir(exist_ok=True)

    artists = []
    for i in range(N_ARTISTS):
        artists.append({
            "artist_id": f"ART-{i + 1:03d}",
            "artist_name": f"Artist {i + 1:03d}",
            "pod": rnd.choice(PODS),
            "tenure_band": rnd.choices(["0-3 mo", "3-12 mo", "12+ mo"], [0.3, 0.45, 0.25])[0],
        })
    # each artist gets a stable efficiency factor (lower = cheaper per minute)
    skill = {a["artist_id"]: lognorm(rnd, 0, 0.22) * {"0-3 mo": 1.15, "3-12 mo": 1.0, "12+ mo": 0.9}[a["tenure_band"]]
             for a in artists}

    projects = []
    used = set()
    for i in range(N_PROJECTS):
        while True:
            title = f"{rnd.choice(WORDS_A)} {rnd.choice(WORDS_B)}"
            if title not in used:
                used.add(title)
                break
        projects.append({"project_id": f"PRJ-{2001 + i}", "project_title": title,
                         "format": rnd.choices(FORMATS, [0.6, 0.15, 0.15, 0.1])[0]})
    complexity = {p["project_id"]: lognorm(rnd, 0, 0.15) * (1.2 if p["format"] == "Short film" else 1.0) for p in projects}
    # projects are live in one to three of the months
    live = {p["project_id"]: sorted(rnd.sample(MONTHS, rnd.choice([1, 2, 2, 3]))) for p in projects}

    facts = []
    for m in MONTHS:
        active_projects = [p["project_id"] for p in projects if m in live[p["project_id"]]]
        for a in artists:
            if rnd.random() < 0.08:          # on leave / not producing this month
                continue
            k = rnd.choice([1, 1, 2, 2, 3])
            for pid in rnd.sample(active_projects, min(k, len(active_projects))):
                minutes = round(max(0.5, rnd.gammavariate(2.2, 6.5) / k), 2)
                cpm = TARGET_PER_MIN * 0.93 * skill[a["artist_id"]] * complexity[pid] * rnd.uniform(0.9, 1.1)
                spend = minutes * cpm
                video_gens = int(minutes * rnd.uniform(28, 46) * skill[a["artist_id"]])
                refund_pct = min(0.2, max(0.0, rnd.gauss(0.045, 0.02) * skill[a["artist_id"]]))
                noise = [w * rnd.uniform(0.8, 1.25) for w in BUCKET_SHARE]
                tot = sum(noise)
                row = {"month": m, "artist_id": a["artist_id"], "project_id": pid,
                       "output_min": minutes, "video_generations": video_gens,
                       "gross_cost_usd": round(spend, 2),
                       "refund_usd": round(spend * refund_pct, 2)}
                for b, w in zip(BUCKETS, noise):
                    row["cost_" + b.lower().replace("/", "_").replace("-", "_")] = round(spend * w / tot, 2)
                # keep the bucket columns summing exactly to gross cost
                bucket_cols = [c for c in row if c.startswith("cost_")]
                drift = round(row["gross_cost_usd"] - sum(row[c] for c in bucket_cols), 2)
                row["cost_video"] = round(row["cost_video"] + drift, 2)
                facts.append(row)

    # runtime reconciliation: tracker (sum of artist output) vs final delivered runtime
    runtime = []
    tracker = {}
    for f in facts:
        key = (f["month"], f["project_id"])
        tracker[key] = tracker.get(key, 0) + f["output_min"]
    for (m, pid), t in sorted(tracker.items()):
        r = rnd.random()
        if r < 0.05:
            final = None                                   # not yet in the delivery log
        elif r < 0.14:
            final = round(t * rnd.choice([rnd.uniform(0.78, 0.93), rnd.uniform(1.07, 1.2)]), 2)  # real mismatch
        else:
            final = round(t * rnd.uniform(0.985, 1.015), 2)   # rounding-level difference
        runtime.append({"month": m, "project_id": pid, "tracker_runtime_min": round(t, 2), "final_runtime_min": final})

    def write_csv(name, rows):
        with open(OUT / name, "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)

    write_csv("artists.csv", artists)
    write_csv("projects.csv", projects)
    write_csv("artist_project_month.csv", facts)
    write_csv("runtime_sources.csv", runtime)

    # compact bundle for the browser: facts as arrays to keep data.js small
    cols = list(facts[0].keys())
    bundle = {
        "meta": {"label": LABEL, "target_per_min": TARGET_PER_MIN, "months": MONTHS, "pods": PODS,
                 "buckets": BUCKETS, "seed": seed},
        "artists": [[a["artist_id"], a["artist_name"], a["pod"], a["tenure_band"]] for a in artists],
        "projects": [[p["project_id"], p["project_title"], p["format"]] for p in projects],
        "fact_cols": cols,
        "facts": [[f[c] for c in cols] for f in facts],
        "runtime": [[r["month"], r["project_id"], r["tracker_runtime_min"], r["final_runtime_min"]] for r in runtime],
    }
    (OUT / "data.js").write_text(
        f"// {LABEL}\n// Generated by scripts/generate_synthetic_data.py (seed {seed}). Do not edit by hand.\n"
        f"window.DEMO_DATA = {json.dumps(bundle, separators=(',', ':'))};\n",
        encoding="utf-8",
    )

    mins = sum(f["output_min"] for f in facts if f["month"] == MONTHS[-1])
    net = sum(f["gross_cost_usd"] - f["refund_usd"] for f in facts if f["month"] == MONTHS[-1])
    print(f"{len(artists)} artists, {len(projects)} projects, {len(facts)} fact rows; "
          f"{MONTHS[-1]}: {mins:,.0f} output min at ${net / mins:,.2f}/min")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=11)
    main(ap.parse_args().seed)
