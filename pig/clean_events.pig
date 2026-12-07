-- Layer 3 - Pig: business cleaning of one Sqoop batch.
--
-- Parameters: IN (Sqoop output), OUT (clean events), LABELS (one row per
-- session), STATS (row counts per step), BOT_LIMIT (default 500).
--
-- Steps
--   1. drop invalid rows: no session, no user, price <= 0 or >= 10000
--   2. drop exact duplicates (same event recorded twice); keep the smallest id
--   3. drop bot sessions (more than BOT_LIMIT events in the session)
--   4. fill missing brand / category_code with 'unknown',
--      split category_code "electronics.audio.headphone" into
--      cat_main = electronics, cat_sub = audio
--   5. label each session: purchased = 1 if it contains a purchase
-- Sqoop wrote NULLs as empty fields, so "missing" means NULL or ''.

%default BOT_LIMIT 500

raw = LOAD '$IN' USING PigStorage('\t') AS (
        id:long, event_time:chararray, event_date:chararray, event_hour:int,
        event_type:chararray, product_id:long, category_code:chararray,
        brand:chararray, price:double, user_id:long, user_session:chararray);

-- 1. invalid rows
valid = FILTER raw BY user_session IS NOT NULL AND user_session != ''
                  AND user_id IS NOT NULL
                  AND price IS NOT NULL AND price > 0.0 AND price < 10000.0
                  AND (event_type == 'view' OR event_type == 'cart' OR event_type == 'purchase');

-- 2. duplicates: like DISTINCT on every column except id, but we keep MIN(id)
--    so each clean row can still be traced back to its MySQL row
g_dup = GROUP valid BY (event_time, event_date, event_hour, event_type, product_id,
                        category_code, brand, price, user_id, user_session);
dedup = FOREACH g_dup GENERATE MIN(valid.id) AS id, FLATTEN(group) AS (
          event_time, event_date, event_hour, event_type, product_id,
          category_code, brand, price, user_id, user_session);

-- 3. bots: count events per session, keep sessions with <= BOT_LIMIT events
g_sess = GROUP dedup BY user_session;
sess   = FOREACH g_sess GENERATE group AS user_session, COUNT_STAR(dedup) AS n, dedup;
humans = FILTER sess BY n <= $BOT_LIMIT;
bots   = FILTER sess BY n >  $BOT_LIMIT;
kept   = FOREACH humans GENERATE FLATTEN(dedup);

-- 4. fill missing values and split the category
clean = FOREACH kept GENERATE
          dedup::id AS id, dedup::event_time AS event_time, dedup::event_date AS event_date,
          dedup::event_hour AS event_hour, dedup::event_type AS event_type,
          dedup::product_id AS product_id,
          ((dedup::category_code IS NULL OR dedup::category_code == '') ? 'unknown' : dedup::category_code) AS category_code,
          ((dedup::brand IS NULL OR dedup::brand == '') ? 'unknown' : dedup::brand) AS brand,
          dedup::price AS price, dedup::user_id AS user_id, dedup::user_session AS user_session,
          ((dedup::category_code IS NULL OR dedup::category_code == '') ? 'unknown'
              : REGEX_EXTRACT(dedup::category_code, '^([^.]+)', 1)) AS cat_main,
          ((dedup::category_code IS NULL OR dedup::category_code == '') ? 'unknown'
              : (REGEX_EXTRACT(dedup::category_code, '^[^.]+\\.([^.]+)', 1) IS NULL ? 'unknown'
                 : REGEX_EXTRACT(dedup::category_code, '^[^.]+\\.([^.]+)', 1))) AS cat_sub,
          ((dedup::brand IS NULL OR dedup::brand == '') ? 1 : 0) AS filled_brand,
          ((dedup::category_code IS NULL OR dedup::category_code == '') ? 1 : 0) AS filled_cat;

clean_out = FOREACH clean GENERATE id, event_time, event_date, event_hour, event_type, product_id,
                                   category_code, brand, price, user_id, user_session, cat_main, cat_sub;

-- 5. session labels (used later as the target of the purchase-intent model)
g_lab  = GROUP clean BY user_session;
labels = FOREACH g_lab {
           buys = FILTER clean BY event_type == 'purchase';
           GENERATE group AS user_session, COUNT_STAR(clean) AS n_events,
                    (COUNT_STAR(buys) > 0 ? 1 : 0) AS purchased;
         };

-- row counts after every step (UNION works even when a relation is empty)
g_raw = GROUP raw ALL;     s_raw   = FOREACH g_raw   GENERATE 'raw'          AS k, COUNT_STAR(raw)   AS v;
g_val = GROUP valid ALL;   s_valid = FOREACH g_val   GENERATE 'after_filter' AS k, COUNT_STAR(valid) AS v;
g_ded = GROUP dedup ALL;   s_dedup = FOREACH g_ded   GENERATE 'after_dedup'  AS k, COUNT_STAR(dedup) AS v;
g_cln = GROUP clean ALL;   s_clean = FOREACH g_cln   GENERATE 'after_bots'   AS k, COUNT_STAR(clean) AS v;
g_bot = GROUP bots ALL;    s_bots  = FOREACH g_bot   GENERATE 'bot_sessions' AS k, COUNT_STAR(bots)  AS v;
                           s_botev = FOREACH g_bot   GENERATE 'bot_events'   AS k, SUM(bots.n)       AS v;
                           s_fillb = FOREACH g_cln   GENERATE 'filled_brand' AS k, SUM(clean.filled_brand) AS v;
                           s_fillc = FOREACH g_cln   GENERATE 'filled_category' AS k, SUM(clean.filled_cat) AS v;
g_lb  = GROUP labels ALL;  s_sess  = FOREACH g_lb    GENERATE 'sessions'     AS k, COUNT_STAR(labels) AS v;
stats = UNION s_raw, s_valid, s_dedup, s_clean, s_bots, s_botev, s_fillb, s_fillc, s_sess;

STORE clean_out INTO '$OUT'    USING PigStorage('\t');
STORE labels    INTO '$LABELS' USING PigStorage('\t');
STORE stats     INTO '$STATS'  USING PigStorage('\t');
