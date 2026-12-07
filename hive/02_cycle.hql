-- Layer 4 - Hive: load one Pig batch into the warehouse and rebuild the analytics.
-- Variables: B (batch name), SESSIONS (quoted list of sample sessions for the tracker),
--            LOCAL (true for small batches, false for big ones)
--
--   hive -S --hivevar B=1000650 --hivevar SESSIONS="'abc','def'" --hivevar LOCAL=true -f 02_cycle.hql
--
-- Lines starting with a tag (TOTAL, FUNNEL, ...) are read by run_cycle.sh.
USE shop;

-- Small batch: let Hive run the MapReduce jobs inside its own JVM instead of
-- submitting them to YARN (saves ~20 s of start-up per job on this VM).
-- Big batch (initial load): YARN, whose containers have enough memory.
SET hive.exec.mode.local.auto=${hivevar:LOCAL};
SET hive.exec.mode.local.auto.inputbytes.max=1000000000;
SET hive.exec.mode.local.auto.input.files.max=1000;
SET hive.exec.dynamic.partition=true;
SET hive.exec.dynamic.partition.mode=nonstrict;
SET hive.mapred.mode=nonstrict;

-- 1. register Pig's output folders as new partitions of the staging tables
ALTER TABLE staging_events ADD IF NOT EXISTS PARTITION (batch='${hivevar:B}')
  LOCATION '/data/clean/events/batch=${hivevar:B}';
ALTER TABLE session_labels ADD IF NOT EXISTS PARTITION (batch='${hivevar:B}')
  LOCATION '/data/clean/session_labels/batch=${hivevar:B}';

-- 2. append the batch to the Parquet warehouse; event_date picks the partition
--    (dynamic partitioning). Only ids above the current maximum are inserted,
--    so re-running a batch after a failure never duplicates rows.
INSERT INTO TABLE events_clean PARTITION (event_date)
SELECT s.id, s.event_time, s.event_hour, s.event_type, s.product_id, s.category_code,
       s.brand, s.price, s.user_id, s.user_session, s.cat_main, s.cat_sub, s.event_date
FROM staging_events s
CROSS JOIN (SELECT COALESCE(MAX(id), 0) AS max_id FROM events_clean) m
WHERE s.batch = '${hivevar:B}' AND s.id > m.max_id;

-- 3. analytics over the whole warehouse
INSERT OVERWRITE TABLE funnel
SELECT event_type, COUNT(DISTINCT user_session), COUNT(*)
FROM events_clean GROUP BY event_type;

INSERT OVERWRITE TABLE top_brands
SELECT brand, COUNT(*) AS purchases, ROUND(SUM(price), 2) AS revenue
FROM events_clean
WHERE event_type = 'purchase' AND brand <> 'unknown'
GROUP BY brand ORDER BY revenue DESC LIMIT 10;

INSERT OVERWRITE TABLE peak_hours
SELECT event_hour, SUM(IF(event_type = 'view', 1, 0)), SUM(IF(event_type = 'purchase', 1, 0))
FROM events_clean GROUP BY event_hour;

INSERT OVERWRITE TABLE top_categories
SELECT cat_main,
       SUM(IF(event_type = 'view', 1, 0)), SUM(IF(event_type = 'cart', 1, 0)),
       SUM(IF(event_type = 'purchase', 1, 0)),
       ROUND(SUM(IF(event_type = 'purchase', price, 0)), 2)
FROM events_clean GROUP BY cat_main;

-- session_features, updated incrementally: only the sessions present in this
-- batch are recomputed (from all their events in the warehouse); the other rows
-- are copied unchanged. Recomputing all 237k sessions on every sync takes ~7 min
-- on this VM and does not fit in memory in local mode.
-- Features come from view/cart events only; the label comes from purchases.
DROP TABLE IF EXISTS batch_sessions;
CREATE TABLE batch_sessions AS
SELECT DISTINCT user_session FROM staging_events WHERE batch = '${hivevar:B}';

SET hive.map.aggr=false;
INSERT OVERWRITE TABLE session_features
SELECT * FROM (
  SELECT f.user_session, f.user_id, f.n_events, f.n_views, f.n_carts, f.n_products,
         f.n_categories, f.avg_price, f.max_price, f.duration_sec, f.purchased
  FROM session_features f
  LEFT OUTER JOIN batch_sessions b ON f.user_session = b.user_session
  WHERE b.user_session IS NULL
  UNION ALL
  SELECT e.user_session AS user_session, MAX(e.user_id) AS user_id,
         SUM(IF(e.event_type <> 'purchase', 1, 0))                           AS n_events,
         SUM(IF(e.event_type = 'view', 1, 0))                                AS n_views,
         SUM(IF(e.event_type = 'cart', 1, 0))                                AS n_carts,
         COUNT(DISTINCT IF(e.event_type <> 'purchase', e.product_id, NULL))  AS n_products,
         COUNT(DISTINCT IF(e.event_type <> 'purchase', e.cat_main, NULL))    AS n_categories,
         ROUND(AVG(IF(e.event_type <> 'purchase', e.price, NULL)), 2)        AS avg_price,
         MAX(IF(e.event_type <> 'purchase', e.price, NULL))                  AS max_price,
         COALESCE(UNIX_TIMESTAMP(MAX(IF(e.event_type <> 'purchase', e.event_time, NULL)))
                - UNIX_TIMESTAMP(MIN(IF(e.event_type <> 'purchase', e.event_time, NULL))), 0) AS duration_sec,
         MAX(IF(e.event_type = 'purchase', 1, 0))                            AS purchased
  FROM events_clean e
  LEFT SEMI JOIN batch_sessions b ON e.user_session = b.user_session
  GROUP BY e.user_session
  HAVING SUM(IF(e.event_type <> 'purchase', 1, 0)) > 0
) u;
SET hive.map.aggr=true;

-- RFM: recency relative to the last day in the data
INSERT OVERWRITE TABLE user_rfm
SELECT p.user_id, DATEDIFF(r.last_day, MAX(p.event_date)), COUNT(DISTINCT p.user_session), ROUND(SUM(p.price), 2)
FROM events_clean p
CROSS JOIN (SELECT MAX(event_date) AS last_day FROM events_clean) r
WHERE p.event_type = 'purchase'
GROUP BY p.user_id, r.last_day;

-- 4. results for the tracker and the dashboard (tagged lines)
SELECT 'TOTAL', COUNT(*), COUNT(DISTINCT event_date) FROM events_clean;
SELECT 'SESSIONS', COUNT(*), SUM(purchased) FROM session_features;
SELECT 'FUNNEL', event_type, sessions, events FROM funnel;
SELECT 'BRAND', brand, purchases, revenue FROM top_brands;
SELECT 'HOUR', hour, views, purchases FROM peak_hours;
SELECT 'CATEGORY', cat_main, views, carts, purchases, revenue FROM top_categories;
SELECT 'FEAT', user_session, n_events, n_views, n_carts, n_products, n_categories,
       avg_price, max_price, duration_sec, purchased
FROM session_features WHERE user_session IN (${hivevar:SESSIONS});
