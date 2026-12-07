#!/bin/bash
# One pipeline cycle: MySQL -> Sqoop -> HDFS -> Pig -> Hive (-> Spark).
# Started by the backend over SSH ("Run sync" button) or by hand:
#
#   bash ~/project/pipeline/run_cycle.sh
#
# Only the MySQL rows added since the last successful cycle are processed
# (incremental import on the auto-increment id, kept in ~/project/state/last_id).
#
# Output protocol, read by the backend (other lines are ignored):
#   @@BEGIN <stage>        a stage starts
#   @@STAGE <json>         a stage finished: counts, notes, before/after samples
#   @@ANALYTICS <json>     Hive results for the dashboard
#   @@ERROR <stage> <msg>  the cycle stopped; followed by @@LOG lines
#   @@DONE                 the cycle finished
source "$(dirname "$0")/env.sh"
cd "$PROJECT" || exit 1

W=$(mktemp -d /tmp/cycle.XXXXXX)
exec 9>"$STATE/lock"
flock -n 9 || { echo "@@ERROR pipeline Another pipeline run is already in progress."; exit 1; }

emit() { python "$PROJECT/pipeline/emit.py" "$@"; }
fail() {  # fail <stage> <message> [log file]
  echo "@@ERROR $1 $2"
  [ -n "$3" ] && grep -vE "^\s*$" "$3" | grep -iE "error|exception|failed|caused" | tail -n 12 | sed 's/^/@@LOG /'
  exit 1
}
# pick rows by id (first column) from tab-separated files, in the order of $IDS
pick() {
  awk -F'\t' -v ids="$IDS" 'BEGIN { n = split(ids, a, ","); for (i = 1; i <= n; i++) want[a[i]] = i }
    ($1 in want) { row[want[$1]] = $0 }
    END { for (i = 1; i <= n; i++) if (i in row) print row[i] }'
}

LAST=$(cat "$STATE/last_id" 2>/dev/null || echo 0)

# ---------------------------------------------------------------- 1. MySQL
echo "@@BEGIN mysql"; t0=$(now_ms)
HIGH=$(mysql_q -N -e "SELECT COALESCE(MAX(id), 0) FROM events")
[ -z "$HIGH" ] && fail mysql "Cannot reach MySQL at $DB_HOST:$DB_PORT (is the Docker container running?)"
NEW=$((HIGH - LAST))
B=$HIGH                                   # batch name = highest id it contains
echo "@@INFO newRows=$NEW lastId=$LAST highId=$HIGH"

if [ "$NEW" -le 0 ]; then
  echo "No new rows since the last sync (last imported id: $LAST)." > "$W/notes"
  for s in mysql sqoop pig hive spark; do emit stage $s done 0 0 0 "$W/notes" /dev/null /dev/null; done
  echo "@@DONE"; rm -rf "$W"; exit 0
fi

# sample rows followed through every layer: the newest row with a missing brand
# or category (so Pig's filling is visible), the newest normal rows (3 in total),
# then one row of a bot session (if any) so the tracker shows Pig removing it
BOT_SESSION=$(mysql_q -N -e "SELECT user_session FROM events WHERE id > $LAST AND id <= $HIGH
                             GROUP BY user_session HAVING COUNT(*) > $BOT_LIMIT ORDER BY MAX(id) DESC LIMIT 1")
HUMAN="id > $LAST AND id <= $HIGH AND price > 0 AND user_session <> '' AND user_session <> '$BOT_SESSION'"
MISSING_ID=$(mysql_q -N -e "SELECT MAX(id) FROM events WHERE $HUMAN
                              AND (brand IS NULL OR brand = '' OR category_code IS NULL OR category_code = '')")
[ "$MISSING_ID" = "NULL" ] && MISSING_ID=""
HUMAN_IDS=$(mysql_q -N -e "SELECT id FROM (
                             SELECT id FROM events WHERE $HUMAN AND id <> '${MISSING_ID:-0}'
                             ORDER BY id DESC LIMIT $([ -n "$MISSING_ID" ] && echo 2 || echo 3)) t
                           UNION SELECT '${MISSING_ID:-0}' FROM DUAL WHERE '${MISSING_ID:-0}' <> '0'
                           ORDER BY id" | paste -sd,)
BOT_ID=""
[ -n "$BOT_SESSION" ] && BOT_ID=$(mysql_q -N -e "SELECT MAX(id) FROM events WHERE id > $LAST AND id <= $HIGH AND user_session = '$BOT_SESSION'")
IDS=$(echo "$HUMAN_IDS,$BOT_ID" | sed 's/^,//; s/,$//')
mysql_q -e "SELECT * FROM events WHERE id IN ($IDS) ORDER BY FIELD(id, $IDS)" > "$W/mysql.tsv"

{ echo "$NEW new rows since the last sync (ids $((LAST + 1)) to $HIGH)."
  echo "Raw format, as the shop wrote it: event_time ends with ' UTC', missing brand or category are empty or NULL."
} > "$W/notes"
emit stage mysql done $(( $(now_ms) - t0 )) $NEW $NEW "$W/notes" "$W/mysql.tsv" "$W/mysql.tsv"

# ---------------------------------------------------------------- 2. Sqoop
echo "@@BEGIN sqoop"; t0=$(now_ms)
# Always YARN: Sqoop's local mode fails on this VM (old commons-io in Sqoop's lib
# folder is loaded first because the newer MySQL driver must come first).
if [ "$NEW" -gt 50000 ]; then MAPPERS=4; else MAPPERS=1; fi
FW=yarn
bash "$PROJECT/sqoop/import_batch.sh" "$B" "$LAST" "$HIGH" "$MAPPERS" "$FW" > "$W/sqoop.log" 2>&1 \
  || fail sqoop "Sqoop import failed." "$W/sqoop.log"
IMPORTED=$(grep -o 'Retrieved [0-9]* records' "$W/sqoop.log" | grep -o '[0-9]*' | tail -1)
[ -z "$IMPORTED" ] && IMPORTED=$(hdfs dfs -cat "$RAW_DIR/batch=$B/part-*" | wc -l)

{ printf 'id\tevent_time\tevent_date\tevent_hour\tevent_type\tproduct_id\tcategory_code\tbrand\tprice\tuser_id\tuser_session\n'
  hdfs dfs -cat "$RAW_DIR/batch=$B/part-*" 2>/dev/null | pick; } > "$W/sqoop.tsv"
{ echo "Imported $IMPORTED of $NEW rows into HDFS $RAW_DIR/batch=$B ($MAPPERS mapper(s), $FW mode)."
  echo "Removed the ' UTC' suffix from event_time."
  echo "Added event_date and event_hour, derived from event_time."
  echo "Dropped category_id; NULL values became empty fields."
  [ "$IMPORTED" -lt "$NEW" ] && echo "Dropped $((NEW - IMPORTED)) rows with price <= 0 or an invalid type or time."
} > "$W/notes"
emit stage sqoop done $(( $(now_ms) - t0 )) $NEW $IMPORTED "$W/notes" "$W/mysql.tsv" "$W/sqoop.tsv"

# ---------------------------------------------------------------- 3. Pig
echo "@@BEGIN pig"; t0=$(now_ms)
# local = one JVM, still reading and writing HDFS: fast for small demo batches.
# mapreduce = YARN containers with capped memory: needed for big batches on this 2.4 GB VM.
if [ -z "$PIG_MODE" ]; then
  if [ "$IMPORTED" -gt 50000 ]; then PIG_MODE=mapreduce; else PIG_MODE=local; fi
fi
hdfs dfs -rm -r -f -skipTrash "$CLEAN_DIR/batch=$B" "$LABEL_DIR/batch=$B" "$STATS_DIR/batch=$B" >/dev/null 2>&1
pig -x "$PIG_MODE" \
    -param IN="$NN$RAW_DIR/batch=$B" -param OUT="$NN$CLEAN_DIR/batch=$B" \
    -param LABELS="$NN$LABEL_DIR/batch=$B" -param STATS="$NN$STATS_DIR/batch=$B" \
    -param BOT_LIMIT="$BOT_LIMIT" \
    -f "$PROJECT/pig/clean_events.pig" > "$W/pig.log" 2>&1 \
  || fail pig "Pig cleaning failed." "$W/pig.log"

hdfs dfs -cat "$STATS_DIR/batch=$B/part-*" > "$W/pig.stats" 2>/dev/null
stat() { v=$(awk -F'\t' -v k="$1" '$1 == k { print $2 }' "$W/pig.stats"); echo "${v:-0}"; }
P_RAW=$(stat raw); P_VALID=$(stat after_filter); P_DEDUP=$(stat after_dedup); P_CLEAN=$(stat after_bots)
P_BOTS=$(stat bot_sessions); P_BOTEV=$(stat bot_events); P_FB=$(stat filled_brand); P_FC=$(stat filled_category)
P_SESS=$(stat sessions)

{ printf 'id\tevent_time\tevent_date\tevent_hour\tevent_type\tproduct_id\tcategory_code\tbrand\tprice\tuser_id\tuser_session\tcat_main\tcat_sub\n'
  hdfs dfs -cat "$CLEAN_DIR/batch=$B/part-*" 2>/dev/null | pick; } > "$W/pig.tsv"
{ echo "Row counts: raw $P_RAW, after filter $P_VALID, after dedup $P_DEDUP, after bot removal $P_CLEAN."
  echo "Removed $((P_RAW - P_VALID)) invalid rows (no session or user, price <= 0 or >= 10000)."
  echo "Removed $((P_VALID - P_DEDUP)) duplicate events."
  if [ "$P_BOTS" -gt 0 ]; then echo "Removed $P_BOTEV events from $P_BOTS bot session(s) (more than $BOT_LIMIT events)."
  else echo "No bot sessions (none with more than $BOT_LIMIT events)."; fi
  echo "Filled $P_FB missing brands and $P_FC missing categories with 'unknown'."
  echo "Split category_code into cat_main and cat_sub."
  echo "Labelled $P_SESS sessions (purchased = 1 if the session contains a purchase)."
} > "$W/notes"
emit stage pig done $(( $(now_ms) - t0 )) $IMPORTED $P_CLEAN "$W/notes" "$W/sqoop.tsv" "$W/pig.tsv"

# ---------------------------------------------------------------- 4. Hive
echo "@@BEGIN hive"; t0=$(now_ms)
SESSIONS=$(tail -n +2 "$W/pig.tsv" | cut -f11 | sort -u | sed "s/.*/'&'/" | paste -sd,)
[ -z "$SESSIONS" ] && SESSIONS="''"
if [ "$P_CLEAN" -gt 50000 ]; then HIVE_LOCAL=false; else HIVE_LOCAL=true; fi
hive -S --hivevar B="$B" --hivevar SESSIONS="$SESSIONS" --hivevar LOCAL="$HIVE_LOCAL" \
     -f "$PROJECT/hive/02_cycle.hql" \
     > "$W/hive.out" 2> "$W/hive.log" \
  || fail hive "Hive load or analytics failed." "$W/hive.log"
echo "$HIGH" > "$STATE/last_id"            # the batch is in the warehouse

TOTAL=$(awk -F'\t' '$1 == "TOTAL" { print $2 }' "$W/hive.out"); DAYS=$(awk -F'\t' '$1 == "TOTAL" { print $3 }' "$W/hive.out")
H_SESS=$(awk -F'\t' '$1 == "SESSIONS" { print $2 }' "$W/hive.out")
{ printf 'user_session\tn_events\tn_views\tn_carts\tn_products\tn_categories\tavg_price\tmax_price\tduration_sec\tpurchased\n'
  awk -F'\t' -v OFS='\t' '$1 == "FEAT" { $1 = ""; sub(/^\t/, ""); print }' "$W/hive.out"; } > "$W/hive.tsv"
{ echo "Appended $P_CLEAN events to shop.events_clean (Parquet, partitioned by event_date)."
  echo "The warehouse now holds ${TOTAL:-?} events in ${DAYS:-?} day partition(s)."
  echo "Rebuilt shop.session_features: ${H_SESS:-?} sessions, one row per session, from view and cart events only."
  echo "Rebuilt funnel, top_brands, peak_hours, top_categories and user_rfm."
} > "$W/notes"
emit stage hive done $(( $(now_ms) - t0 )) $P_CLEAN $P_CLEAN "$W/notes" "$W/pig.tsv" "$W/hive.tsv"
emit analytics "$W/hive.out"

# ---------------------------------------------------------------- 5. Spark
echo "Spark ML (purchase-intent model, K-Means segments) is the next step of the project; it does not run yet." > "$W/notes"
emit stage spark skipped 0 0 0 "$W/notes" "$W/hive.tsv" /dev/null

echo "@@DONE"
rm -rf "$W"
