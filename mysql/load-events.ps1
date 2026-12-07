# Loads a REES46 CSV from .\dataset into ecommerce.events (Docker MySQL).
#   .\mysql\load-events.ps1                       # loads dataset\nov_1M.csv
#   .\mysql\load-events.ps1 -File other.csv -Truncate
# The file must be inside .\dataset (mounted read-only at /dataset in the container).
param(
    [string]$File = "nov_1M.csv",
    [switch]$Truncate
)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$path = Join-Path $root "dataset\$File"
if (-not (Test-Path -LiteralPath $path)) { throw "Not found: $path" }

# Detect Windows (CRLF) or Unix (LF) line endings from the first line, so that
# user_session never ends with a hidden \r.
$fs = [System.IO.File]::OpenRead($path)
try {
    $buf = New-Object byte[] 4096
    $n = $fs.Read($buf, 0, $buf.Length)
} finally { $fs.Dispose() }
$lf = [Array]::IndexOf($buf, [byte]10, 0, $n)
if ($lf -lt 1) { throw "No line break in the first 4 KB of $File" }
$eol = if ($buf[$lf - 1] -eq 13) { '\r\n' } else { '\n' }
Write-Output "Line endings: $eol"

$sql = @"
$(if ($Truncate) { 'TRUNCATE TABLE events;' })
SET @t0 = NOW(6);
LOAD DATA LOCAL INFILE '/dataset/$File'
INTO TABLE events
CHARACTER SET utf8mb4
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '$eol'
IGNORE 1 LINES
(event_time, event_type, product_id, category_id, category_code, brand, price, user_id, user_session);
SELECT ROW_COUNT() AS rows_loaded, TIMESTAMPDIFF(MICROSECOND, @t0, NOW(6)) / 1e6 AS seconds;
"@

$sql | docker compose -f (Join-Path $root "docker-compose.yml") exec -T -e MYSQL_PWD=demo db mysql --local-infile=1 -uroot ecommerce
if ($LASTEXITCODE -ne 0) { throw "LOAD DATA failed (exit $LASTEXITCODE)." }
