# Starts this FreeShow build on a COPY of your FreeShow data, so the installed version is left alone.
# The copy is made the first time. Delete the "FreeShow-Test" folder in your user folder to start over.
# In a source checkout this starts the built source ("npm run build" first). Use -CopyOnly to only make the copy.
param([string]$Exe = (Join-Path $PSScriptRoot "FreeShow.exe"), [string]$TestRoot = (Join-Path $HOME "FreeShow-Test"), [switch]$CopyOnly)
$ErrorActionPreference = "Stop"

$appArguments = @()
$workingFolder = Split-Path $Exe
$sourceRoot = Split-Path (Split-Path $PSScriptRoot)
if (-not (Test-Path $Exe) -and (Test-Path (Join-Path $sourceRoot "package.json"))) {
    $Exe = Join-Path $sourceRoot "node_modules\electron\dist\electron.exe"
    $appArguments += "`"$sourceRoot`""
    $workingFolder = $sourceRoot
}
if (-not $CopyOnly -and -not (Test-Path $Exe)) {
    Write-Host "Could not find $Exe"
    exit 1
}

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

if ($CopyOnly) { exit 0 }

$env:FS_MOCK_STORE_PATH = $testConfig
$env:NODE_ENV = "production"
# the browser profile (cache, local storage) is also kept apart from the installed version
$appArguments += "--user-data-dir=`"$(Join-Path $TestRoot "Browser")`""
Start-Process $Exe -ArgumentList $appArguments -WorkingDirectory $workingFolder
