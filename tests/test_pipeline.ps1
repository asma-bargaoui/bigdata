# End-to-end test of the pipeline: MySQL -> Sqoop -> Pig -> Hive -> Spark.
#   .\tests\test_pipeline.ps1            (about 8-10 minutes)
#   .\tests\test_pipeline.ps1 -NoSpark   (skip the Spark smoke test)
#
# 1. inserts a known test session into MySQL (Docker):
#      6 normal rows + 1 exact duplicate + 1 row with price 0 + 1 row without brand/category
#      and a bot session of 510 events
# 2. runs one pipeline cycle on the VM (the same script as the "Run sync" button)
# 3. checks that every layer applied its transformation to those rows
# Exit code 0 = all checks passed.
param([switch]$NoSpark)
$ErrorActionPreference = "Continue"
$root = Split-Path $PSScriptRoot -Parent
Push-Location $root
$results = New-Object System.Collections.ArrayList
function Add-Check($layer, $name, $expected, $actual) {
    $ok = "$expected" -eq "$actual"
    [void]$results.Add([pscustomobject]@{ Layer = $layer; Check = $name; Expected = $expected; Actual = $actual; Result = $(if ($ok) { "PASS" } else { "FAIL" }) })
}
function Invoke-Vm($cmd) { ssh -o BatchMode=yes -o LogLevel=ERROR cloudera $cmd }

# ------------------------------------------------------------ 0. preflight
Write-Host "== Preflight" -ForegroundColor Cyan
$db = docker ps --filter "name=ecommerce-mysql" --format "{{.Status}}"
if (-not $db) { Write-Host "MySQL container is not running: docker compose up -d" -ForegroundColor Red; exit 1 }
$vm = Invoke-Vm "hdfs dfs -test -d /data && echo ok"
if ($vm -ne "ok") { Write-Host "Cannot reach the VM or HDFS (ssh cloudera)" -ForegroundColor Red; exit 1 }
Write-Host "MySQL: $db / VM + HDFS: ok"

# copy the check scripts to the VM
Invoke-Vm "mkdir -p ~/project/tests"
scp -q -o LogLevel=ERROR "$PSScriptRoot\verify_layers.sh" "$PSScriptRoot\spark_smoke.py" "cloudera:project/tests/"
Invoke-Vm "sed -i 's/\r$//' ~/project/tests/*"

# ------------------------------------------------------------ 1. MySQL
$tag = "pt-" + (Get-Date -Format "yyyyMMdd-HHmmss")
Write-Host "`n== 1. MySQL: inserting test session $tag (+ bot $tag-bot)" -ForegroundColor Cyan
$sql = @"
INSERT INTO events (event_time, event_type, product_id, category_id, category_code, brand, price, user_id, user_session) VALUES
('2019-11-30 20:00:00 UTC', 'view',     1004856, 2053013555631882655, 'electronics.smartphone', 'samsung', 130.76, 590000001, '$tag'),
('2019-11-30 20:00:30 UTC', 'view',     1005115, 2053013555631882655, 'electronics.smartphone', 'apple',   949.99, 590000001, '$tag'),
('2019-11-30 20:00:30 UTC', 'view',     1005115, 2053013555631882655, 'electronics.smartphone', 'apple',   949.99, 590000001, '$tag'),
('2019-11-30 20:01:00 UTC', 'view',     4804056, NULL,                NULL,                     NULL,      160.00, 590000001, '$tag'),
('2019-11-30 20:01:30 UTC', 'view',     1004856, 2053013555631882655, 'electronics.smartphone', 'samsung',   0.00, 590000001, '$tag'),
('2019-11-30 20:02:00 UTC', 'cart',     1005115, 2053013555631882655, 'electronics.smartphone', 'apple',   949.99, 590000001, '$tag'),
('2019-11-30 20:03:00 UTC', 'purchase', 1005115, 2053013555631882655, 'electronics.smartphone', 'apple',   949.99, 590000001, '$tag');
INSERT INTO events (event_time, event_type, product_id, category_id, category_code, brand, price, user_id, user_session)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 510)
SELECT DATE_FORMAT(DATE_ADD('2019-11-30 21:00:00', INTERVAL n SECOND), '%Y-%m-%d %H:%i:%s UTC'),
       'view', 1004856, 2053013555631882655, 'electronics.smartphone', 'samsung', 130.76, 690000001, '$tag-bot'
FROM seq;
SELECT COUNT(*) FROM events WHERE user_session IN ('$tag', '$tag-bot');
"@
$inserted = ($sql | docker compose exec -T -e MYSQL_PWD=demo db mysql -uroot ecommerce -N) | Select-Object -Last 1
Add-Check "MySQL" "rows inserted (7 + 510 bot)" 517 $inserted

# ------------------------------------------------------------ 2. pipeline cycle
Write-Host "`n== 2. Running one pipeline cycle on the VM (Sqoop, Pig, Hive: ~7-8 min)" -ForegroundColor Cyan
$start = Get-Date
$batch = $null; $done = $false; $err = $null
Invoke-Vm "bash ~/project/pipeline/run_cycle.sh" | ForEach-Object {
    $line = "$_"
    if ($line -match '^@@BEGIN (\S+)') { Write-Host ("  [{0:mm\:ss}] {1} started" -f ((Get-Date) - $start), $matches[1]) }
    elseif ($line -match '^@@INFO .*highId=(\d+)') { $batch = $matches[1] }
    elseif ($line -match '^@@STAGE (.*)') {
        $s = $matches[1] | ConvertFrom-Json
        Write-Host ("  [{0:mm\:ss}] {1}: {2}, {3} -> {4} rows, {5:N0} s" -f ((Get-Date) - $start), $s.name, $s.status, $s.rowsIn, $s.rowsOut, ($s.durationMs / 1000))
    }
    elseif ($line -match '^@@(ERROR|LOG) (.*)') { $err += $matches[2] + "`n"; Write-Host "  $line" -ForegroundColor Red }
    elseif ($line -eq '@@DONE') { $done = $true }
}
Add-Check "Pipeline" "cycle finished without error" "True" ($done -and -not $err)
if (-not $done -or -not $batch) {
    $results | Format-Table -AutoSize; Pop-Location; exit 1
}

# ------------------------------------------------------------ 3. per-layer checks
Write-Host "`n== 3. Checking batch $batch in HDFS and Hive (~1-2 min)" -ForegroundColor Cyan
$checks = @{}
Invoke-Vm "bash ~/project/tests/verify_layers.sh $tag $batch" | ForEach-Object {
    if ("$_" -match '^CHECK (\S+) (\S+) (.*)$') { $checks["$($matches[1]).$($matches[2])"] = $matches[3].Trim() }
    else { Write-Host "  $_" }
}
Add-Check "Sqoop" "test rows in HDFS (price 0 dropped)"     6 $checks["sqoop.human_rows"]
Add-Check "Sqoop" "bot rows in HDFS (Sqoop keeps them)"     510 $checks["sqoop.bot_rows"]
Add-Check "Sqoop" "rows still ending in ' UTC'"              0 $checks["sqoop.utc_left"]
Add-Check "Sqoop" "rows with event_date 2019-11-30"          6 $checks["sqoop.event_date_added"]
Add-Check "Pig"   "test rows after cleaning (dup removed)"   5 $checks["pig.human_rows"]
Add-Check "Pig"   "bot rows after cleaning"                  0 $checks["pig.bot_rows"]
Add-Check "Pig"   "brand filled with 'unknown'"              1 $checks["pig.brand_unknown"]
Add-Check "Pig"   "category filled with 'unknown'"           1 $checks["pig.category_unknown"]
Add-Check "Pig"   "category split electronics/smartphone"    4 $checks["pig.category_split"]
Add-Check "Hive"  "rows in shop.events_clean"                5 $checks["hive.warehouse_rows"]
Add-Check "Hive"  "bot rows in shop.events_clean"            0 $checks["hive.warehouse_bot_rows"]
Add-Check "Hive"  "partition event_date"                     "2019-11-30" $checks["hive.partition"]
Add-Check "Hive"  "session_features events/views/carts/purchased" "4/3/1/1" $checks["hive.feature_row"]

# ------------------------------------------------------------ 4. Spark
if (-not $NoSpark) {
    Write-Host "`n== 4. Spark smoke test: reading Hive's Parquet output (~1 min)" -ForegroundColor Cyan
    Invoke-Vm "spark-submit --master local[1] --driver-memory 512m ~/project/tests/spark_smoke.py $tag 2>/tmp/spark_smoke.log || tail -5 /tmp/spark_smoke.log" | ForEach-Object {
        if ("$_" -match '^CHECK (\S+) (\S+) (.*)$') { $checks["$($matches[1]).$($matches[2])"] = $matches[3].Trim() }
        else { Write-Host "  $_" }
    }
    $sessions = [int]("0" + $checks["spark.sessions_read"])
    Add-Check "Spark" "can read session_features (rows > 0)" "True" ($sessions -gt 0)
    Add-Check "Spark" "sees the test session 4/3/1/1"        "4/3/1/1" $checks["spark.feature_row"]
}

# ------------------------------------------------------------ report
Write-Host ("`n== Result (total {0:mm\:ss})" -f ((Get-Date) - $start)) -ForegroundColor Cyan
$results | Format-Table -AutoSize
$failed = @($results | Where-Object { $_.Result -eq "FAIL" }).Count
if ($failed -eq 0) { Write-Host "ALL $($results.Count) CHECKS PASSED" -ForegroundColor Green }
else { Write-Host "$failed OF $($results.Count) CHECKS FAILED" -ForegroundColor Red }
Write-Host "Test session: $tag (look it up in Hue: SELECT * FROM shop.events_clean WHERE user_session = '$tag';)"
Pop-Location
exit $failed
