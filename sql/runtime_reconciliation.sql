-- Final-runtime reconciliation: tracker runtime (sum of artist output) vs final delivered runtime.
-- Dialect: Databricks SQL (Spark). Synthetic Demo Data — recreated for portfolio demonstration.

WITH tracker AS (                                   -- rebuild tracker minutes from the fact table
  SELECT month, project_id, SUM(output_min) AS tracker_min
  FROM demo.artist_project_month
  GROUP BY month, project_id
),
joined AS (
  SELECT t.month,
         t.project_id,
         t.tracker_min,
         r.tracker_runtime_min,
         r.final_runtime_min,
         100 * try_divide(r.final_runtime_min - t.tracker_min, t.tracker_min) AS diff_pct
  FROM tracker t
  LEFT JOIN demo.runtime_sources r
         ON r.month = t.month AND r.project_id = t.project_id
)
SELECT month,
       project_id,
       ROUND(tracker_min, 2)       AS tracker_min,
       final_runtime_min,
       ROUND(diff_pct, 1)          AS diff_pct,
       CASE
         WHEN tracker_runtime_min IS NULL           THEN 'missing in runtime log'
         WHEN final_runtime_min IS NULL             THEN 'missing final runtime'
         WHEN ABS(diff_pct) <= 5                    THEN 'matched'
         ELSE 'mismatch'
       END                         AS status
FROM joined
ORDER BY CASE WHEN final_runtime_min IS NULL THEN 0 ELSE 1 END, ABS(diff_pct) DESC;
