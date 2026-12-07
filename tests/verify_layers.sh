#!/bin/bash
# Runs on the Cloudera VM. Looks for the test session in every layer's output.
#   verify_layers.sh <test_session> <batch>
# Prints "CHECK <layer> <name> <value>" lines, read by tests/test_pipeline.ps1.
source "$HOME/project/pipeline/env.sh"
T=$1; B=$2; BOT="$T-bot"

# column 11 = user_session in both the Sqoop and the Pig output
count() { awk -F'\t' -v s="$1" -v cond="$2" '
  $11 == s && (cond == "" ||
               (cond == "utc" && $2 ~ /UTC/) ||
               (cond == "date" && $3 == "2019-11-30") ||
               (cond == "brand" && $8 == "unknown") ||
               (cond == "cat" && $7 == "unknown") ||
               (cond == "split" && $12 == "electronics" && $13 == "smartphone")) { n++ }
  END { print n + 0 }'; }

hdfs dfs -cat "$RAW_DIR/batch=$B/part-*" > /tmp/t_raw.tsv 2>/dev/null
hdfs dfs -cat "$CLEAN_DIR/batch=$B/part-*" > /tmp/t_clean.tsv 2>/dev/null

echo "CHECK sqoop human_rows $(count "$T" < /tmp/t_raw.tsv)"
echo "CHECK sqoop bot_rows $(count "$BOT" < /tmp/t_raw.tsv)"
echo "CHECK sqoop utc_left $(count "$T" utc < /tmp/t_raw.tsv)"
echo "CHECK sqoop event_date_added $(count "$T" date < /tmp/t_raw.tsv)"

echo "CHECK pig human_rows $(count "$T" < /tmp/t_clean.tsv)"
echo "CHECK pig bot_rows $(count "$BOT" < /tmp/t_clean.tsv)"
echo "CHECK pig brand_unknown $(count "$T" brand < /tmp/t_clean.tsv)"
echo "CHECK pig category_unknown $(count "$T" cat < /tmp/t_clean.tsv)"
echo "CHECK pig category_split $(count "$T" split < /tmp/t_clean.tsv)"
rm -f /tmp/t_raw.tsv /tmp/t_clean.tsv

hive -S --hiveconf hive.exec.mode.local.auto=true -e "
SELECT 'CHECK', 'hive', 'warehouse_rows', COUNT(*) FROM shop.events_clean WHERE user_session = '$T';
SELECT 'CHECK', 'hive', 'warehouse_bot_rows', COUNT(*) FROM shop.events_clean WHERE user_session = '$BOT';
SELECT 'CHECK', 'hive', 'partition', MAX(event_date) FROM shop.events_clean WHERE user_session = '$T';
SELECT 'CHECK', 'hive', 'feature_row', CONCAT_WS('/', CAST(n_events AS STRING), CAST(n_views AS STRING),
       CAST(n_carts AS STRING), CAST(purchased AS STRING))
FROM shop.session_features WHERE user_session = '$T';
" 2>/tmp/t_hive.log | tr '\t' ' '
[ "${PIPESTATUS[0]}" -ne 0 ] && { echo "CHECK hive error see_/tmp/t_hive.log"; tail -5 /tmp/t_hive.log; }
exit 0
