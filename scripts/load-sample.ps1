param(
    [string]$CsvPath = ".\2019-Nov.csv\2019-Nov.csv",
    [int]$Rows = 100000,
    [switch]$PrepareOnly
)

$ErrorActionPreference = "Stop"

if ($Rows -lt 1) {
    throw "Rows must be at least 1."
}

$expectedHeader = "event_time,event_type,product_id,category_id,category_code,brand,price,user_id,user_session"
$inputPath = (Resolve-Path -LiteralPath $CsvPath).Path
$outputPath = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\data\events-sample.csv"))
$outputDirectory = [System.IO.Path]::GetDirectoryName($outputPath)
[System.IO.Directory]::CreateDirectory($outputDirectory) | Out-Null
$temporaryPath = "$outputPath.tmp"
$reader = [System.IO.StreamReader]::new($inputPath)
$writer = $null
$copied = 0

try {
    $header = $reader.ReadLine()
    if ($header -ne $expectedHeader) {
        throw "Unexpected CSV header in $inputPath."
    }

    $writer = [System.IO.StreamWriter]::new($temporaryPath, $false, [System.Text.UTF8Encoding]::new($false))
    $writer.Write($header)
    $writer.Write("`n")

    while ($copied -lt $Rows) {
        $line = $reader.ReadLine()
        if ($null -eq $line) {
            break
        }
        if ($line.Split(',').Length -ne 9) {
            throw "CSV row $($copied + 2) does not contain exactly 9 fields."
        }
        $writer.Write($line)
        $writer.Write("`n")
        $copied++
    }

    if ($copied -eq 0) {
        throw "The input CSV contains no event rows."
    }
    $writer.Flush()
    $writer.Dispose()
    $writer = $null
    Move-Item -LiteralPath $temporaryPath -Destination $outputPath -Force
    Write-Output "Wrote $copied event rows to $outputPath"
}
finally {
    $reader.Dispose()
    if ($null -ne $writer) {
        $writer.Dispose()
    }
    if (Test-Path -LiteralPath $temporaryPath) {
        Remove-Item -LiteralPath $temporaryPath -Force
    }
}

if ($PrepareOnly) {
    return
}

docker compose exec -T db mysql -uroot -pdemo ecommerce -e "source /scripts/load-events.sql"
if ($LASTEXITCODE -ne 0) {
    throw "LOAD DATA failed. Confirm the MySQL container is running and healthy."
}
