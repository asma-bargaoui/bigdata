# Copies the pipeline scripts from the PC to the Cloudera VM (~/project).
#   .\pipeline\deploy.ps1
$ErrorActionPreference = "Continue"
$root = Split-Path $PSScriptRoot -Parent
ssh cloudera "mkdir -p ~/project/pipeline ~/project/sqoop ~/project/pig ~/project/hive ~/project/state"
foreach ($d in "pipeline", "sqoop", "pig", "hive") {
    Get-ChildItem (Join-Path $root $d) -File | Where-Object { $_.Extension -in ".sh", ".py", ".pig", ".hql" } | ForEach-Object {
        scp -q $_.FullName "cloudera:project/$d/"
    }
}
# Windows editors may save CRLF line endings, which bash refuses
ssh cloudera "sed -i 's/\r$//' ~/project/*/*.sh ~/project/*/*.py ~/project/*/*.pig ~/project/*/*.hql; chmod +x ~/project/*/*.sh; ls -R ~/project | head -30"
