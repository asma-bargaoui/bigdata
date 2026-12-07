-- Layer 4 - Hive: warehouse schema (run once).
CREATE DATABASE IF NOT EXISTS shop;
USE shop;

-- Staging: external tables directly over Pig's text output, one partition per batch.
-- "External" = Hive only reads the files; dropping the table leaves them in HDFS.
CREATE EXTERNAL TABLE IF NOT EXISTS staging_events (
  id BIGINT, event_time STRING, event_date STRING, event_hour INT, event_type STRING,
  product_id BIGINT, category_code STRING, brand STRING, price DOUBLE,
  user_id BIGINT, user_session STRING, cat_main STRING, cat_sub STRING)
PARTITIONED BY (batch STRING)
ROW FORMAT DELIMITED FIELDS TERMINATED BY '\t'
STORED AS TEXTFILE
LOCATION '/data/clean/events';

CREATE EXTERNAL TABLE IF NOT EXISTS session_labels (
  user_session STRING, n_events BIGINT, purchased INT)
PARTITIONED BY (batch STRING)
ROW FORMAT DELIMITED FIELDS TERMINATED BY '\t'
STORED AS TEXTFILE
LOCATION '/data/clean/session_labels';

-- Warehouse: columnar Parquet, partitioned by day, so a query on one day
-- only reads that day's folder (partition pruning).
CREATE TABLE IF NOT EXISTS events_clean (
  id BIGINT, event_time STRING, event_hour INT, event_type STRING,
  product_id BIGINT, category_code STRING, brand STRING, price DOUBLE,
  user_id BIGINT, user_session STRING, cat_main STRING, cat_sub STRING)
PARTITIONED BY (event_date STRING)
STORED AS PARQUET;

-- Analytics tables, rebuilt after every batch (03_analytics.hql).
CREATE TABLE IF NOT EXISTS funnel         (event_type STRING, sessions BIGINT, events BIGINT);
CREATE TABLE IF NOT EXISTS top_brands     (brand STRING, purchases BIGINT, revenue DOUBLE);
CREATE TABLE IF NOT EXISTS peak_hours     (hour INT, views BIGINT, purchases BIGINT);
CREATE TABLE IF NOT EXISTS top_categories (cat_main STRING, views BIGINT, carts BIGINT, purchases BIGINT, revenue DOUBLE);

-- ML input: one row per session, built from view and cart events only
-- (using purchase events as features would leak the answer into the input).
CREATE TABLE IF NOT EXISTS session_features (
  user_session STRING, user_id BIGINT, n_events BIGINT, n_views BIGINT, n_carts BIGINT,
  n_products BIGINT, n_categories BIGINT, avg_price DOUBLE, max_price DOUBLE,
  duration_sec BIGINT, purchased INT)
STORED AS PARQUET;

-- Customer segmentation input: Recency, Frequency, Monetary per buyer.
CREATE TABLE IF NOT EXISTS user_rfm (
  user_id BIGINT, recency_days INT, frequency BIGINT, monetary DOUBLE)
STORED AS PARQUET;
