-- Monthly artist cost-efficiency roll-up.
-- Dialect: Databricks SQL (Spark). Tables mirror data/*.csv in schema `demo`.
-- Synthetic Demo Data — recreated for portfolio demonstration.
--
-- Net cost = gross cost - refunds. Cost per output minute is weighted by minutes
-- (sum of cost / sum of minutes), never an average of per-row ratios.

-- 0) One row per artist per month, kept as a temp view so both queries below can use it
CREATE OR REPLACE TEMP VIEW artist_kpis AS
WITH params AS (
  SELECT 100.0 AS target_per_min                       -- dummy $/min target
),

artist_month AS (
  SELECT f.month,
         a.pod,
         f.artist_id,
         COUNT(DISTINCT f.project_id)                        AS projects,
         SUM(f.output_min)                                   AS output_min,
         SUM(f.gross_cost_usd)                               AS gross_cost_usd,
         SUM(f.refund_usd)                                   AS refund_usd,
         SUM(f.gross_cost_usd - f.refund_usd)                AS net_cost_usd,
         SUM(f.video_generations)                            AS video_generations,
         SUM(f.cost_video)                                   AS cost_video,
         SUM(f.cost_llm_agent)                               AS cost_llm_agent,
         SUM(f.cost_image)                                   AS cost_image,
         SUM(f.cost_audio)                                   AS cost_audio,
         SUM(f.cost_lip_sync)                                AS cost_lip_sync,
         SUM(f.cost_other)                                   AS cost_other
  FROM demo.artist_project_month f
  JOIN demo.artists a ON a.artist_id = f.artist_id
  GROUP BY f.month, a.pod, f.artist_id
)
SELECT am.*,
       try_divide(net_cost_usd, output_min)                AS cost_per_min,
       try_divide(video_generations, output_min)           AS video_gens_per_min,
       100 * try_divide(refund_usd, gross_cost_usd)        AS refund_pct,
       try_divide(net_cost_usd, output_min) > p.target_per_min AS over_target
FROM artist_month am
CROSS JOIN params p;

-- 1) Month x pod roll-up with the artist spread (P10 / P50 / P90 of $/min)
SELECT k.month,
       k.pod,
       COUNT(*)                                                         AS artists,
       ROUND(SUM(k.output_min), 1)                                      AS output_min,
       ROUND(SUM(k.net_cost_usd), 2)                                    AS net_cost_usd,
       ROUND(try_divide(SUM(k.net_cost_usd), SUM(k.output_min)), 2)     AS cost_per_min,
       ROUND(percentile_approx(k.cost_per_min, 0.10), 2)                AS p10_cost_per_min,
       ROUND(percentile_approx(k.cost_per_min, 0.50), 2)                AS p50_cost_per_min,
       ROUND(percentile_approx(k.cost_per_min, 0.90), 2)                AS p90_cost_per_min,
       SUM(CASE WHEN k.over_target THEN 1 ELSE 0 END)                   AS artists_over_target,
       ROUND(try_divide(SUM(k.video_generations), SUM(k.output_min)), 1) AS video_gens_per_min,
       ROUND(100 * try_divide(SUM(k.refund_usd), SUM(k.gross_cost_usd)), 1) AS refund_pct,
       ROUND(100 * try_divide(SUM(k.cost_video), SUM(k.gross_cost_usd)), 1) AS video_share_pct
FROM artist_kpis k
GROUP BY ROLLUP (k.month, k.pod)
ORDER BY k.month NULLS LAST, k.pod NULLS FIRST;

-- 2) Artist leaderboard for one month: most expensive per minute first
SELECT k.month, k.pod, k.artist_id, k.projects,
       ROUND(k.output_min, 1)          AS output_min,
       ROUND(k.net_cost_usd, 2)        AS net_cost_usd,
       ROUND(k.cost_per_min, 2)        AS cost_per_min,
       ROUND(k.video_gens_per_min, 1)  AS video_gens_per_min,
       ROUND(k.refund_pct, 1)          AS refund_pct,
       k.over_target
FROM artist_kpis k
WHERE k.month = '2026-12'
ORDER BY k.cost_per_min DESC;
