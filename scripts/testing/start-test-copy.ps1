# Starts this FreeShow build on a COPY of your FreeShow data, so the installed version is left alone.
# The copy is made the first time. Delete the "FreeShow-Test" folder in your user folder to start over.
param([string]$Exe = (Join-Path $PSScriptRoot "FreeShow.exe"), [string]$TestRoot = (Join-Path $HOME "FreeShow-Test"))
$ErrorActionPreference = "Stop"

if (Get-Process -Name "FreeShow" -ErrorAction SilentlyContinue) {
    Write-Host "FreeShow is already running. Close it first, then start this again."
    exit 1
}

$testConfig = Join-Path $TestRoot "Config"
$testData = Join-Path $TestRoot "Data"
$ready = Join-Path $TestRoot "copied.txt"

if (-not (Test-Path $ready)) {
    $appData = Join-Path $env:APPDATA "freeshow"
    $source = ""
    $noAcceleration = $false
    $configFile = Join-Path $appData "config.json"
    if (Test-Path $configFile) {
        $saved = Get-Content -Raw -Encoding UTF8 $configFile | ConvertFrom-Json
        if ($saved.dataPath) { $source = $saved.dataPath }
        $noAcceleration = $saved.disableHardwareAcceleration -eq $true
    }
    if (-not $source) { $source = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "FreeShow" }
    if (-not (Test-Path (Join-Path $source "Shows"))) {
        Write-Host "Could not find your FreeShow library in $source"
        exit 1
    }

    Write-Host "Copying your FreeShow library from $source"
    Write-Host "Your original files are only read, not changed."
    New-Item -ItemType Directory -Force $testConfig, $testData | Out-Null

    # sign-ins (ACCESS, DRIVE_API_KEY) and sync state are left out, so the test copy can't sync anything
    foreach ($name in "settings.json", "shows.json", "media.json") {
        $file = Join-Path $appData $name
        if (Test-Path $file) { Copy-Item $file $testConfig -Force }
    }
    foreach ($name in "settings_synced", "themes", "projects", "stage", "overlays", "templates", "events") {
        $file = Join-Path (Join-Path $source "Config") "$name.json"
        if (Test-Path $file) { Copy-Item $file $testConfig -Force }
    }
    foreach ($name in "Shows", "Bibles") {
        $folder = Join-Path $source $name
        if (Test-Path $folder) { Copy-Item $folder $testData -Recurse -Force }
    }

    # written without a BOM, which the app can't read
    $json = @{ dataPath = $testData; disableHardwareAcceleration = $noAcceleration } | ConvertTo-Json
    [IO.File]::WriteAllText((Join-Path $testConfig "config.json"), $json)
    [IO.File]::WriteAllText($ready, (Get-Date).ToString())
    Write-Host "Done."
    if ($noAcceleration) {
        Write-Host ""
        Write-Host "NOTE: Hardware acceleration is turned OFF in your FreeShow settings. That can make it slow."
        Read-Host "Press Enter to start"
    }
}

$env:FS_MOCK_STORE_PATH = $testConfig
Start-Process $Exe
