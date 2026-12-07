#!/bin/bash
# Layer 2 - Sqoop: copy one batch of rows from MySQL to HDFS.
#
#   import_batch.sh <batch> <low_id> <high_id> [mappers] [local|yarn]
#
# Imports the MySQL rows with low_id < id <= high_id into
# /data/raw/events/batch=<batch> as tab-separated text.
#
# What Sqoop changes (extraction-level only):
#   - event_time: "2019-11-01 00:00:02 UTC" -> "2019-11-01 00:00:02"
#   - adds event_date and event_hour (derived from event_time)
#   - drops rows with price <= 0, an unknown event type or an unparsable time
#   - drops the category_id column (not used downstream)
#   - NULL becomes an empty field (--null-string '')
#
# mappers: number of parallel map tasks (the query is split on id ranges).
# local  : runs the map tasks inside this JVM (fast for small demo batches)
# yarn   : runs them on the cluster (used for the big initial import / benchmark)
source "$(dirname "$0")/../pipeline/env.sh"

B=$1; LOW=$2; HIGH=$3; MAPPERS=${4:-1}; FW=${5:-local}
TARGET="$RAW_DIR/batch=$B"

hdfs dfs -rm -r -f -skipTrash "$TARGET" >/dev/null 2>&1

# YARN tasks run on other JVMs and need the driver shipped to them (-libjars).
# In local mode the task runs in this JVM, which already has it (HADOOP_CLASSPATH);
# -libjars there triggers the local distributed cache, which fails on this VM
# (NoSuchMethodError FileUtils.isSymlink, old commons-io on Sqoop's classpath).
LIBJARS=()
[ "$FW" = "yarn" ] && LIBJARS=(-libjars "$MYSQL_JAR")
mkdir -p /tmp/sqoop-codegen && cd /tmp/sqoop-codegen

# --query must contain $CONDITIONS: Sqoop replaces it with each mapper's id range.
sqoop import \
  -D mapreduce.framework.name="$FW" \
  -D mapreduce.job.user.classpath.first=true \
  -D mapreduce.job.name="sqoop_import_batch_$B" \
  "${LIBJARS[@]}" \
  --connect "$JDBC_URL" --username "$DB_USER" --password "$DB_PASS" \
  --query "SELECT id,
             DATE_FORMAT(STR_TO_DATE(LEFT(event_time,19), '%Y-%m-%d %H:%i:%s'), '%Y-%m-%d %H:%i:%s') AS event_time,
             DATE_FORMAT(STR_TO_DATE(LEFT(event_time,19), '%Y-%m-%d %H:%i:%s'), '%Y-%m-%d')          AS event_date,
             HOUR(STR_TO_DATE(LEFT(event_time,19), '%Y-%m-%d %H:%i:%s'))                              AS event_hour,
             event_type, product_id, category_code, brand, price, user_id, user_session
           FROM events
           WHERE id > $LOW AND id <= $HIGH
             AND price > 0
             AND event_type IN ('view','cart','purchase')
             AND STR_TO_DATE(LEFT(event_time,19), '%Y-%m-%d %H:%i:%s') IS NOT NULL
             AND \$CONDITIONS" \
  --split-by id \
  --boundary-query "SELECT $LOW + 1, $HIGH" \
  --num-mappers "$MAPPERS" \
  --null-string '' --null-non-string '' \
  --fields-terminated-by '\t' --lines-terminated-by '\n' \
  --as-textfile \
  --target-dir "$TARGET" \
  --outdir /tmp/sqoop-codegen --bindir /tmp/sqoop-codegen
