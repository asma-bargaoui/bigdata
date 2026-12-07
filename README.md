# Big Data + AI: purchase intent and customer segments from clickstream

Big Data Advanced project. A simulated e-commerce shop writes every click to MySQL;
a Hadoop pipeline (Sqoop → HDFS → Pig → Hive → Spark ML) cleans, aggregates and
scores the data, and a real-time path (Kafka → Spark Structured Streaming → Cassandra)
scores sessions while they happen.

Dataset: *eCommerce behavior data from multi category store*, REES46 Marketing Platform,
published on Kaggle (https://www.kaggle.com/datasets/mkechinov/ecommerce-behavior-data-from-multi-category-store).
File used: `2019-Nov.csv` (~9 GB, 67M events). Development sample: `nov_1M.csv`
(header + the first 1,000,000 rows).

## Where things run

| Component | Where | Address |
|---|---|---|
| MySQL 8.0 (the shop's database) | Docker on the PC | `localhost:3308` (root / demo, sqoop / sqoop) |
| Spring Boot backend | PC | `http://localhost:8090` |
| React frontend | PC | `http://localhost:5173` |
| HDFS, Sqoop 1.4.6, Pig 0.12, Hive 1.1, Spark 1.6 | Cloudera QuickStart VM 5.13 (VirtualBox) | `ssh cloudera` |
| Hue (Hive editor, HDFS browser) | VM | `http://localhost:8888` (cloudera / cloudera) |

**For the live demo, follow [DEMO_GUIDE.md](./DEMO_GUIDE.md).**

Port 3306 on the PC is taken by a native Windows MySQL80 service, hence 3308;
8080 and 8081 are taken by Jenkins, hence 8090 for the backend.
From inside the VM, the PC (and so the Docker MySQL) is reachable at `10.0.2.2:3308`
(VirtualBox NAT gateway).

## Folders

    mysql/      schema.sql (tables + sqoop user), load-events.ps1 (CSV -> events)
    pipeline/   run_cycle.sh (one sync: Sqoop -> Pig -> Hive), env.sh, emit.py,
                deploy.ps1 (copies pipeline/ sqoop/ pig/ hive/ to ~/project on the VM)
    sqoop/      import_batch.sh, lib/ (MySQL Connector/J 5.1.49 for the VM)
    pig/        clean_events.pig
    hive/       01_schema.hql (run once), 02_cycle.hql (each sync)
    spark/      ML training and scoring            (step 7, not started)
    src/        Spring Boot backend
    front/      React frontend (wattline-frontend)
    dataset/    CSV files (not committed)

## Setup

### 1. VM access (done once)

VirtualBox NAT port forwarding on the Cloudera VM: host 2222 → guest 22.
`~/.ssh/config` on the PC:

    Host cloudera
        HostName 127.0.0.1
        Port 2222
        User cloudera
        IdentityFile ~/.ssh/cloudera_rsa
        IdentitiesOnly yes
        HostKeyAlgorithms +ssh-rsa
        PubkeyAcceptedAlgorithms +ssh-rsa

The VM runs OpenSSH 5.3, which only offers `ssh-rsa`, hence the two `+ssh-rsa` lines.
Check: `ssh cloudera "hdfs dfs -ls /"`.

### 2. MySQL in Docker

```powershell
docker compose up -d db          # first start runs mysql/schema.sql
.\mysql\load-events.ps1          # loads dataset\nov_1M.csv (about 90 s)
```

`load-events.ps1` uses `LOAD DATA LOCAL INFILE` and detects the file's line endings
(the sample made with PowerShell has Windows `\r\n` endings; loading it with `\n` would
leave a hidden `\r` at the end of every `user_session`). Options: `-File other.csv`
(any file in `dataset\`), `-Truncate` (empty `events` first).

`mysql/schema.sql` creates:

- `events`: the Kaggle columns in their original format (`event_time` keeps the
  `" UTC"` suffix) plus an auto-increment `id` used by Sqoop for splitting and
  incremental imports.
- `products`: the shop catalogue, seeded with 40 products by the backend.
- `user_segments`: filled at the end by `sqoop export` with the Spark K-Means segments.
- user `sqoop` with `mysql_native_password`, because the VM's MySQL Connector/J 5.1
  does not support MySQL 8's default `caching_sha2_password`.

The schema script runs only when the data volume is empty. To start over:
`docker compose down -v` (deletes all MySQL data), then the two commands above.

Check: `docker exec -e MYSQL_PWD=demo ecommerce-mysql mysql -uroot ecommerce -e "SELECT COUNT(*) FROM events"`.

### 3. Backend

Requirements: JDK 17 and Maven 3.8+ (the Maven bundled with IntelliJ IDEA works).

```powershell
& "C:\Program Files\JetBrains\IntelliJ IDEA 2025.2.2\plugins\maven\lib\maven3\bin\mvn.cmd" -DskipTests package
java -jar target\ecommerce-clickstream-0.0.1-SNAPSHOT.jar
```

It connects to `localhost:3308` by default (override with `DB_URL`, `DB_USERNAME`,
`DB_PASSWORD`; HTTP port with `PORT`, default 8090). "Run sync" executes
`ssh cloudera "bash ~/project/pipeline/run_cycle.sh"` (override with `PIPELINE_SSH_HOST`,
`PIPELINE_COMMAND`); the last Hive analytics are cached in `data/hive-analytics.json`. Hibernate does not change the schema
(`ddl-auto: none`); `mysql/schema.sql` owns the tables. On first start the backend
seeds 40 products. CORS allows `http://localhost:5173`.

### 4. Frontend

```powershell
cd front\wattline-frontend
copy .env.example .env           # VITE_MOCK=false -> real backend
npm install
npm run dev                      # http://localhost:5173
```

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/products` | Product catalogue |
| POST | `/api/events` | Insert a `view`, `cart` or `purchase` event |
| POST | `/api/simulate/session` | Insert view, view, cart, purchase for one new session |
| POST | `/api/simulate/bot` | Insert 600 views for one session |
| GET | `/api/events?limit=50&afterId=...` | Latest events, newest first |
| GET | `/api/analytics/funnel` | Distinct sessions per event type |
| GET | `/api/analytics/top-brands` | Top 10 brands by purchases, with revenue |
| GET | `/api/analytics/peak-hours` | Views per UTC hour |
| GET | `/api/analytics/summary` | Source of the figures (`hive` or `mysql`), time, warehouse size, top categories |
| POST | `/api/pipeline/sync` | Start a real pipeline run on the VM (409 if one is running) |
| GET | `/api/pipeline/runs/{runId}` | Stage status, row counts, notes, before/after samples |
| GET | `/api/pipeline/latest` | The most recent run |

The funnel, top brands and peak hours come from Hive once a sync has completed, from
MySQL before that.
| GET | `/api/sessions/{sessionId}/score` | Purchase probability (stub for now) |
| GET | `/api/users/{userId}/segment` | RFM segment (stub for now) |
| WebSocket | `/ws/scores` | Plain WebSocket: `sessionId`, `purchaseProbability`, `ts` |

Example calls are in [requests.http](./requests.http).

## Progress

1. VM and SSH: done.
2. `nov_1M.csv` in MySQL: done, 1,000,000 rows (load time 87 s).
3. Sqoop import, 4. Pig, 5. Hive: working end to end, triggered from the app (incremental
   batches). Not yet: the 1/2/4-mapper benchmark, `sqoop export` of segments, the Python UDFs
   in Pig and Hive.
6. Backend on the real pipeline: done (Pipeline page, Hive-backed dashboard).
   Score and segment endpoints are still stubs.
7. Spark ML, 8. Kafka / streaming / Cassandra, 9. benchmark and report: not started.

## Notes for the report

- Apache Sqoop was retired by the Apache Software Foundation in 2021 (moved to the Attic);
  it is used here because it is the course tool and is part of CDH 5.13.
- The 1M sample is the first 1,000,000 rows of November, so it covers only
  2019-11-01 00:00 to 15:32 UTC (one day, one Hive partition).
