# Demo guide: from a click in the shop to Hive

This guide is for the live demo and the oral defense. Part A gets everything running,
part B is the demo script (what to click, what to say), part C explains every layer,
part D lists questions the teacher may ask, part E is troubleshooting.

```
 PC (Windows)                                   Cloudera VM (VirtualBox, CDH 5.13)
 ┌───────────────────────────┐                  ┌──────────────────────────────────────────────┐
 │ React shop :5173          │                  │                                              │
 │   │ every click            │                  │  Sqoop ──► HDFS /data/raw/events/batch=N     │
 │   ▼                       │   10.0.2.2:3308  │              │                               │
 │ Spring Boot API :8090 ────┼──► MySQL 8 ◄─────┼── Sqoop      ▼                               │
 │   │  "Run sync"           │   (Docker)       │  Pig  ──► HDFS /data/clean/events/batch=N    │
 │   └── ssh cloudera ───────┼─────────────────►│              │                               │
 │       run_cycle.sh        │   port 2222      │              ▼                               │
 │                           │                  │  Hive ──► shop.events_clean (Parquet,        │
 │ Hue in the browser :8888 ─┼─────────────────►│           partitioned by event_date)         │
 │                           │                  │           + funnel, top_brands, peak_hours,  │
 └───────────────────────────┘                  │             session_features, user_rfm ...   │
                                                └──────────────────────────────────────────────┘
```

---

## A. Start everything (about 10 minutes before the demo)

Order matters: the VM takes the longest, start it first.

1. **Start the Cloudera VM** Box and wait until its desktop appears
   (about 5 minutes; Hadoop services start by themselves).

2. **Check SSH and HDFS** (PowerShell on the PC):
   ```powershell
   ssh cloudera "hdfs dfs -ls /data"
   ```
   Expected: `/data/clean`, `/data/raw`, `/data/stats`.

3. **Free memory on the VM** (the services the project does not use come back at every reboot):
   ```powershell
   ssh cloudera "for s in impala-server impala-catalog impala-state-store oozie solr-server hbase-solr-indexer hbase-thrift hbase-rest hbase-regionserver hbase-master spark-history-server sqoop2-server flume-ng-agent; do sudo /sbin/service `$s stop; done; free -m"
   ```
   Do not open Firefox inside the VM; use Hue from the PC's browser instead.

4. **Start MySQL** (Docker Desktop must be running):
   ```powershell
   cd C:\Users\pc\Downloads\bigdata-main
   docker compose up -d db
   docker compose ps            # ecommerce-mysql ... (healthy)
   ```

5. **Start the backend** (new PowerShell window, leave it open):
   ```powershell
   cd C:\Users\pc\Downloads\bigdata-main
   java -jar target\ecommerce-clickstream-0.0.1-SNAPSHOT.jar
   ```
   Wait for `Started EcommerceApplication`. It listens on **http://localhost:8090**
   (8080 and 8081 are taken by Jenkins on this PC).
   After a code change, rebuild first:
   `& "C:\Program Files\JetBrains\IntelliJ IDEA 2025.2.2\plugins\maven\lib\maven3\bin\mvn.cmd" -DskipTests package`

6. **Start the frontend** (another PowerShell window, leave it open):
   ```powershell
   cd C:\Users\pc\Downloads\bigdata-main\front\wattline-frontend
   npm run dev
   ```
   Open **http://localhost:5173**. The top bar must **not** say "DEMO DATA"
   (if it does, `.env` has `VITE_MOCK=true`).

7. **Open Hue** in a second browser tab: **http://localhost:8888** → user `cloudera`,
   password `cloudera` → Query → Editor → Hive. Run `SHOW TABLES IN shop;` once so it is warm.

8. Optional, for screenshots: **MySQL Workbench** connection `127.0.0.1`, port `c`,
   `root` / `demo`, schema `ecommerce`.

---

## B. The demo script

Keep two windows side by side: the shop (left) and Hue (right).

### 1. "This is a normal online shop" (Shop page)
- Show the deal of the day, departments, search, product cards.
- Open a product → say: *"Opening a product page saved a **view** event in MySQL."*
  A message at the bottom left shows the row id, e.g. `Saved as row 1000005`.
- Click **Add to cart** → *"a **cart** event"*. Open the cart → **Proceed to checkout** →
  *"one **purchase** event per item."*
- Let the teacher do it herself: she can click any product, add to cart and buy.

### 2. "The click is in MySQL" (Pipeline page, bottom)
- Click **Pipeline** in the dark top bar. The table *Latest rows in MySQL* shows her clicks
  with the raw format: `2026-11-20 13:42:10 UTC`, empty brand for unbranded products.
- Optional: the same row in MySQL Workbench: `SELECT * FROM events ORDER BY id DESC LIMIT 5;`

### 3. Add a bot (to show cleaning)
- Click **add a bot with 600 events**. Say: *"A bot opened 600 pages in one session; a real
  customer never does that. Pig must remove it so it does not distort the statistics or the model."*

### 4. Run the pipeline
- Click **Run sync**. The backend runs `ssh cloudera "bash ~/project/pipeline/run_cycle.sh"`.
  The five layers turn blue (running) then green (done) one after the other. While it runs,
  explain each layer (part C). A cycle on a few hundred new rows takes about **7 to 8 minutes**
  on this VM (measured: Sqoop 64 s, Pig 149 s, Hive 224 s). Use that time: talk through
  MySQL while Sqoop runs, Sqoop's result while Pig runs, Pig's result while Hive runs.
  **Tip:** do one sync *before* the teacher arrives, so the Pipeline page and the Dashboard
  already show a finished run; then do a second, live one with her clicks.
- On the VM side the teacher can watch it live in YARN / Hue job browser, or with:
  `ssh cloudera "ls -t /tmp/cycle.*"`.

### 5. Compare before / after, layer by layer
Click each layer. Yellow cells were added or changed, red ones removed.
- **MySQL**: the new rows exactly as the shop wrote them (with `category_id`, ` UTC`, NULL / empty values).
- **Sqoop**: ` UTC` removed, `event_date` and `event_hour` added, `category_id` dropped,
  NULL became empty. Rows with price ≤ 0 would be dropped here.
- **Pig**: the bot row (last row, red) is gone; empty brand / category became `unknown`;
  `cat_main` / `cat_sub` added. The notes show the row counts after every step.
- **Hive**: many event rows became **one row per session** (`n_views`, `n_carts`, `duration_sec`,
  `purchased` ...). That table is the input of the AI model.
- **Spark**: shown as *Not run yet* (next step of the project, see D.10).

### 6. "Now look in Hive yourself" (Hue)
Under the Hive layer, the box **Check it yourself in Hive (Hue)** contains ready queries with the
ids of the rows on screen. Copy them into the Hue editor:
```sql
SELECT * FROM shop.events_clean WHERE id IN (...);          -- her clicks, cleaned, in the warehouse
SELECT * FROM shop.session_features WHERE user_session IN ('...');
SELECT event_date, COUNT(*) FROM shop.events_clean GROUP BY event_date;   -- a new partition for today
SELECT * FROM shop.funnel;
SHOW PARTITIONS shop.events_clean;
SHOW PARTITIONS shop.staging_events;                        -- one partition per sync (batch)
```
Also show the files: Hue → **Files** (HDFS browser) → `/data/raw/events/batch=<id>`
(Sqoop output, text) and `/user/hive/warehouse/shop.db/events_clean/event_date=2026-11-20`
(Parquet files written by Hive).

The bot is **not** in Hive:
```sql
SELECT COUNT(*) FROM shop.events_clean WHERE user_session = '<bot session id from the toast>';   -- 0
```

### 7. Dashboard
- Click **Dashboard**. The green label says *Computed in Hive at HH:MM over N clean events*.
  The funnel, brands, peak hours and categories are the Hive tables `funnel`, `top_brands`,
  `peak_hours`, `top_categories`, rebuilt by the cycle. Buy something, run sync again,
  and the purchase count of that brand goes up.

---

## C. What each layer does (for the defense)

| Layer | Runs where | Input → output | What it changes | Why it is there |
|---|---|---|---|---|
| **MySQL** | Docker on the PC | shop clicks → table `events` | nothing: raw format kept (`" UTC"`, NULL, `category_id`) | the shop's operational database, source of truth. An `id AUTO_INCREMENT` lets Sqoop split work and import only new rows |
| **Sqoop** | VM | MySQL rows `id > last_id` → HDFS `/data/raw/events/batch=N` (text, tab) | extraction-level: date format, `event_date`, `event_hour`, drops price ≤ 0 and bad types, drops `category_id`, NULL → empty | the bridge between a relational DB and Hadoop; parallel JDBC import (mappers split on `id`) |
| **Pig** | VM | raw batch → `/data/clean/events/batch=N` + `session_labels` + row counts | business cleaning: invalid rows, duplicates, **bots** (> 500 events/session), `unknown` filling, category split, session label `purchased` | dataflow language for cleaning large files without writing MapReduce code |
| **Hive** | VM | Pig folders → `shop.events_clean` (Parquet, partitioned by day) → analytics tables | aggregation: funnel, top brands, peak hours, categories, `session_features` (one row per session), `user_rfm` | SQL on Hadoop, a data warehouse; Parquet + partitions make queries read less data |
| **Spark** | VM (next step) | `session_features`, `user_rfm` → scores, segments | AI: Random Forest / GBT purchase intent (ROC-AUC, F1), K-Means on RFM, ALS recommendations | distributed machine learning (MLlib) |

**How one sync works** ([pipeline/run_cycle.sh](pipeline/run_cycle.sh)):
1. reads `last_id` (the highest MySQL id already in Hive) and the current `MAX(id)`;
2. Sqoop imports `last_id < id <= MAX(id)` (incremental import with a free-form `--query`,
   which must contain `$CONDITIONS`); always on YARN, 4 mappers for big batches, 1 for demo batches;
3. Pig cleans that batch (small batches in local mode: one JVM, but reading and writing HDFS;
   big batches as MapReduce jobs on YARN);
4. Hive adds the batch as a partition of `staging_events`, appends it to `events_clean` with
   **dynamic partitioning** on `event_date`, rebuilds the analytics, then `last_id` is updated;
5. each step prints its counts and sample rows; the backend shows them on the Pipeline page.

**Key commands** (scripts in the project folders, copied to `~/project` on the VM by
`.\pipeline\deploy.ps1`):

```bash
# Sqoop (sqoop/import_batch.sh)
sqoop import -libjars mysql-connector-java-5.1.49.jar \
  --connect "jdbc:mysql://10.0.2.2:3308/ecommerce?useSSL=false" --username sqoop --password sqoop \
  --query "SELECT id, DATE_FORMAT(STR_TO_DATE(LEFT(event_time,19), ...)) AS event_time, ...
           FROM events WHERE id > 1000000 AND id <= 1000650 AND price > 0 AND \$CONDITIONS" \
  --split-by id --num-mappers 1 --null-string '' --null-non-string '' \
  --fields-terminated-by '\t' --as-textfile --target-dir /data/raw/events/batch=1000650

# Pig (pig/clean_events.pig)
pig -x local -param IN=hdfs://quickstart.cloudera:8020/data/raw/events/batch=1000650 ... -f clean_events.pig

# Hive (hive/02_cycle.hql)
hive -S --hivevar B=1000650 --hivevar SESSIONS="'...'" -f 02_cycle.hql
```

`session_features` is updated **incrementally**: only the sessions of the new batch are
recomputed (from all their events), the other 237k rows are copied unchanged. A full
recompute takes about 7 minutes on YARN on this VM and does not fit in memory in local mode.

**Initial load** (done once, the 1,000,000 rows of `nov_1M.csv`, real measurements):

| Step | Result | Time |
|---|---|---|
| MySQL `LOAD DATA LOCAL INFILE` | 1,000,000 rows | 87 s |
| Sqoop, 4 mappers on YARN | 999,027 rows to HDFS (973 with price ≤ 0 dropped), 123.7 MB | 174 s |
| Pig, row counts | raw 999,027 → filter 999,027 → dedup 998,535 (**492 duplicates**) → bots 998,031 (**1 bot session, 504 events**) | 12.6 min (local mode) |
| Pig, filling | 145,678 brands and 315,917 categories set to `unknown`; 237,308 sessions labelled | |
| Hive | `events_clean` 998,031 rows; `session_features` 237,298 sessions (15,352 with a purchase); `user_rfm` 13,229 buyers | |

Funnel on the 1M sample (Hive `shop.funnel`): 237,246 sessions viewed, 9,640 added to cart,
15,362 bought. **More sessions buy than add to cart**: in the REES46 data many purchases
have no cart event in the same session (the cart step was in an earlier session or not
logged). Say so if asked; it is a property of the dataset, not a bug.

Tonight's tests also left test rows in MySQL and Hive (sessions `test-...`, ids 1000001 to
1000609, plus one 600-event bot that Pig removed). They are harmless.

---

## D. Questions the teacher may ask

1. **Why MySQL, if the data is in a CSV?** A real shop writes to a relational database; Sqoop
   exists to move data between such a database and Hadoop. MySQL is the "operational" side,
   Hadoop the "analytical" side.
2. **Why is MySQL in Docker and not in the VM?** The VM has MySQL 5.1 (2013) and little memory.
   MySQL 8 in Docker matches the backend and keeps the shop database separate from the cluster,
   like in a company. Sqoop reaches it through the VirtualBox gateway `10.0.2.2`.
3. **Why a newer MySQL driver?** The VM's Connector/J 5.1.34 fails against MySQL 8
   (`sendConnectionAttributes` handshake error); 5.1.49 fixes it. The `sqoop` MySQL user uses
   `mysql_native_password` because old drivers do not support MySQL 8's default login method.
4. **How is the import incremental?** Each batch imports only `id > last_id`. With a free-form
   query, Sqoop needs `$CONDITIONS` so each mapper can add its own id range.
   (Alternative: `--incremental append --check-column id --last-value N`, or a saved `sqoop job`.)
5. **What does a mapper do in Sqoop?** Sqoop splits the id range into N parts (`--split-by id`,
   `--num-mappers N`) and each map task reads its part over JDBC in parallel. Sqoop jobs have no reducers.
6. **Why remove sessions with more than 500 events?** No human views 500 pages in one session;
   such sessions are bots or crawlers. Keeping them inflates views, lowers the conversion rate and
   teaches the model wrong patterns.
7. **What is data leakage and how do you avoid it?** If purchase events were used as features,
   the model would "see" the answer. `session_features` counts only view and cart events; the
   purchase is used only for the label `purchased`.
8. **Why Parquet and partitions?** Parquet is columnar: a query reading 2 columns does not read
   the other 10, and it compresses well. Partitioning by `event_date` puts each day in its own
   folder, so `WHERE event_date = '2019-11-01'` reads one folder only (partition pruning).
9. **Why external tables for staging?** Hive only reads Pig's files; dropping the table does
   not delete them. The warehouse table (`events_clean`) is managed by Hive.
10. **Where is the AI?** `session_features` (one row per session, label `purchased`) and `user_rfm`
   are the model inputs built by Hive. Spark MLlib trains the purchase-intent classifier and the
   K-Means segmentation on them: that is the next step, and the Spark layer shows *Not run yet*
   until it is done. (Be honest about this in the defense.)
11. **Why does a sync take minutes for a few rows?** Each tool starts a Java process and a
   MapReduce job; on a 1-CPU, 2.4 GB VM that fixed cost dominates. Big Data tools pay this cost
   once and then scale to billions of rows; for tiny data a single machine is faster. The
   benchmark (step 9) shows where the cross-over is.
12. **Sqoop is retired?** Yes, Apache moved Sqoop to the Attic in 2021. It is still in CDH and in
   the course; today one would use Spark JDBC, Kafka Connect or a CDC tool such as Debezium.
13. **Dataset?** REES46 "eCommerce behavior data from multi category store" (Kaggle), file
   2019-Nov.csv (~9 GB, 67M events); the demo uses the first 1,000,000 rows.

---

## E. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Shop shows "cannot reach the API" | backend not running | step A.5; check http://localhost:8090/api/products |
| Top bar shows DEMO DATA | `.env` missing or `VITE_MOCK=true` | `front\wattline-frontend\.env` with `VITE_MOCK=false`, `VITE_API_URL=http://localhost:8090`, restart `npm run dev` |
| Sync fails at MySQL: "Cannot reach MySQL" | Docker container stopped | `docker compose up -d db` |
| Sync fails immediately, log mentions ssh | VM not started or SSH forward missing | start the VM; `ssh cloudera "echo ok"` |
| "Another pipeline run is already in progress" | a run is still going (or one from the terminal) | wait; if stuck: `ssh cloudera "rm -f ~/project/state/lock"` |
| Pig or Hive fails with memory / "GC overhead" | VM out of memory | step A.3 (stop services), close Firefox in the VM, retry |
| Sync failed at Hive, then you click Run sync again | | safe: the Hive insert only adds ids above the current maximum, so no row is duplicated |
| Hue does not open | VM still starting, or Hue service down | wait 2 minutes; `ssh cloudera "sudo /sbin/service hue restart"` |
| Backend fails: "Unable to determine Dialect without JDBC metadata" | MySQL not reachable (Docker Desktop not started) | start Docker Desktop, wait for "Engine running", `docker compose up -d db`, then restart the backend |
| `docker compose`: "open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file" | Docker Desktop not started | start Docker Desktop, wait 1 minute |
| Hue: "Could not connect to quickstart.cloudera:21050" | that is Impala, which we stop (A.3) | use Query → Editor → **Hive**, not Impala |
| Hive query by hand: "OutOfMemoryError: Java heap space" | the terminal did not load the project settings | `source ~/project/pipeline/env.sh` first (sets 1 GB for Hive) |
| "Call From quickstart.cloudera to quickstart.cloudera:8020 ... Connection refused" | HDFS NameNode down. Check `sudo /sbin/service hadoop-hdfs-namenode status`; if dead, its log (`/var/log/hadoop-hdfs/hadoop-hdfs-namenode-*.log`) said "Failed to load FSImage ... Premature EOF" on 2026-11-20: the VM was powered off while HDFS saved its metadata | move the newest **empty** `fsimage_*` (and its `.md5`) from `/var/lib/hadoop-hdfs/cache/hdfs/dfs/name/current/` to a backup folder, then `sudo /sbin/service hadoop-hdfs-namenode start`; HDFS loads the previous image plus the edit logs. **Prevent it: shut the VM down with `sudo shutdown -h now` or VirtualBox "ACPI Shutdown", never "Power off" or closing the window** |
| Need to redo everything from zero | | see "Reset" below |

**Reset the pipeline** (empties HDFS folders and Hive tables, keeps MySQL):
```bash
ssh cloudera "hive -e 'DROP DATABASE shop CASCADE;'; hdfs dfs -rm -r -skipTrash /data/raw/events/* /data/clean/events/* /data/clean/session_labels/* /data/stats/pig/*; rm -f ~/project/state/last_id; hive -f ~/project/hive/01_schema.hql"
```
Then **Run sync** once: the first cycle re-imports all MySQL rows (count on 20 to 30 minutes).
**Do not reset before the demo:** this full-reload path (Pig and Hive on YARN for big batches)
was changed tonight and has not been run end to end since.
