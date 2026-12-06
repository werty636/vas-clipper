<#
.SYNOPSIS
    Терминальный установщик Vas Clipper (open-source, без Nuitka/PyInstaller).
.DESCRIPTION
    Ставит uv, Python 3.12, зависимости, бинарники (ffmpeg/yt-dlp/deno) и ярлыки.
    Работает в Windows PowerShell 5.1 и PowerShell 7. Код отдельно от данных:
    обновления (bocut update) не затирают проекты и настройки.
.PARAMETER InstallDir
    Папка программы (по умолчанию %LOCALAPPDATA%\boCut\app).
.PARAMETER DataDir
    Папка данных пользователя (по умолчанию %LOCALAPPDATA%\boCut\data).
.PARAMETER Branch
    Ветка GitHub для удалённой установки (по умолчанию main).
.PARAMETER Repo
    Репозиторий GitHub (владелец/имя) для установки и обновлений.
.PARAMETER Update
    Быстрое обновление поверх существующей установки.
.PARAMETER Uninstall
    Аккуратное удаление программы и ярлыков.
#>
[CmdletBinding()]
param(
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA "boCut\app"),
    [string]$DataDir = (Join-Path $env:LOCALAPPDATA "boCut\data"),
    [string]$Branch = "main",
    [string]$Repo = "werty636/vas-clipper",
    [switch]$Update,
    [switch]$Uninstall
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = "SilentlyContinue"
$env:PYTHONIOENCODING = "utf-8"
$env:PYTHONUTF8 = "1"

function Write-Step($msg)  { Write-Host "==> $msg" -ForegroundColor Cyan }
function Write-Ok($msg)    { Write-Host "  [OK] $msg" -ForegroundColor Green }
function Write-Warn2($msg) { Write-Host "  [!] $msg" -ForegroundColor Yellow }
function Write-Err2($msg)  { Write-Host "  [X] $msg" -ForegroundColor Red }
function Fail($msg)        { Write-Err2 $msg; throw $msg }

# Нормализация путей: bocut.cmd передаёт "...\app\." — без неё update копировал
# бы папку саму в себя, а uninstall не находил бы запись в PATH.
$InstallDir = [System.IO.Path]::GetFullPath($InstallDir).TrimEnd('\')
$markerPath = Join-Path $InstallDir ".bocut_install.json"
if (($Update -or $Uninstall) -and (Test-Path $markerPath)) {
    $old = Get-Content $markerPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if (-not $PSBoundParameters.ContainsKey("DataDir") -and $old.data_dir) { $DataDir = $old.data_dir }
    if (-not $PSBoundParameters.ContainsKey("Branch") -and $old.branch) { $Branch = $old.branch }
    if (-not $PSBoundParameters.ContainsKey("Repo") -and $old.repo) { $Repo = $old.repo }
}
$DataDir = [System.IO.Path]::GetFullPath($DataDir).TrimEnd('\')

function Get-AppVersion($root) {
    $file = Join-Path $root "core\runtime.py"
    if (Test-Path $file) {
        $m = Select-String -Path $file -Pattern '^APP_VERSION\s*=\s*"([\d.]+)"' | Select-Object -First 1
        if ($m) { return [version]$m.Matches[0].Groups[1].Value }
    }
    return $null
}

# Загрузка файла с повторами (сеть/прокси/raw.githubusercontent порой обрываются).
function Invoke-DownloadRetry($Url, $OutFile, $Attempts = 5) {
    $lastErr = $null
    for ($i = 1; $i -le $Attempts; $i++) {
        try {
            Invoke-WebRequest -Uri $Url -OutFile $OutFile -UseBasicParsing -TimeoutSec 90
            if ((Test-Path $OutFile) -and ((Get-Item $OutFile).Length -gt 0)) { return $true }
        } catch {
            $lastErr = $_.Exception.Message
            Write-Warn2 "Загрузка не удалась (попытка $i/$Attempts): $lastErr"
            Start-Sleep -Seconds (2 * $i)
        }
    }
    if ($lastErr) { Write-Warn2 "Последняя ошибка загрузки: $lastErr" }
    return $false
}

$RepoUrl = "https://github.com/" + ($Repo -replace "^https?://github.com/", "").Trim("/")

# Автоподхват системного прокси Windows для uv/загрузок (uv не читает системный прокси сам).
if (-not $env:HTTPS_PROXY -and -not $env:HTTP_PROXY) {
    try {
        $reg = Get-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings" -ErrorAction Stop
        if ($reg.ProxyEnable -eq 1 -and $reg.ProxyServer) {
            $ps = [string]$reg.ProxyServer
            if ($ps -match "=") {
                $parts = @{}
                foreach ($kv in ($ps -split ";")) {
                    if ($kv -match "=") { $k, $v = $kv -split "=", 2; $parts[$k] = $v }
                }
                if ($parts["https"]) { $ps = $parts["https"] } elseif ($parts["http"]) { $ps = $parts["http"] }
            }
            if ($ps -and $ps -notmatch "://") { $ps = "http://$ps" }
            if ($ps) {
                $env:HTTP_PROXY = $ps; $env:HTTPS_PROXY = $ps
                Write-Ok "Системный прокси подхвачен: $ps"
            }
        }
    } catch { }
}

# ---------------------------------------------------------------- Uninstall
if ($Uninstall) {
    Write-Step "Удаление Vas Clipper"
    if ((Test-Path $InstallDir) -and (-not (Test-Path $markerPath) -or (Test-Path (Join-Path $InstallDir ".git")))) {
        Fail "$InstallDir не похожа на папку установки Vas Clipper — удаление отменено"
    }
    $shell = New-Object -ComObject WScript.Shell
    foreach ($lnk in @(
        (Join-Path ([Environment]::GetFolderPath("Desktop")) "Vas Clipper.lnk"),
        (Join-Path ([Environment]::GetFolderPath("Desktop")) "boCut Studio.lnk"),
        (Join-Path ([Environment]::GetFolderPath("Programs")) "boCut Studio.lnk"),
        (Join-Path ([Environment]::GetFolderPath("Programs")) "Vas Clipper.lnk")
    )) {
        if (Test-Path $lnk) { Remove-Item $lnk -Force; Write-Ok "Ярлык удалён: $lnk" }
    }
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    if ($userPath -and ($userPath -split ";" | Where-Object { $_ -eq $InstallDir })) {
        $newPath = (($userPath -split ";") | Where-Object { $_ -and $_ -ne $InstallDir }) -join ";"
        [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
        Write-Ok "InstallDir убран из PATH"
    }
    $removeData = Read-Host "Удалить также проекты и настройки ($DataDir)? [y/N]"
    if ($removeData -eq "y" -or $removeData -eq "Y") {
        if (Test-Path $DataDir) { Remove-Item $DataDir -Recurse -Force; Write-Ok "Данные удалены" }
    } else {
        Write-Warn2 "Данные сохранены: $DataDir"
    }
    if (Test-Path $InstallDir) {
        Remove-Item $InstallDir -Recurse -Force
        Write-Ok "Программа удалена: $InstallDir"
    }
    Write-Host "Vas Clipper удалён." -ForegroundColor Green
    return
}

Write-Host ""
Write-Host "  Vas Clipper — установка через терминал (uv)" -ForegroundColor Magenta
Write-Host "  Код: $InstallDir" -ForegroundColor DarkGray
Write-Host "  Данные: $DataDir" -ForegroundColor DarkGray
Write-Host ""

# Мягкое предупреждение при запуске от администратора (выполнение не блокируем).
try {
    $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if ($isAdmin) {
        Write-Warn2 "Скрипт запущен от имени администратора. Рекомендуется запускать из обычного PowerShell."
    }
} catch { }

# ---------------------------------------------------------------- Этап 1: uv
Write-Step "Этап 1/5: проверка uv"
$uvCmd = Get-Command uv -ErrorAction SilentlyContinue
$uvLocal = Join-Path $env:USERPROFILE ".local\bin\uv.exe"
if (-not $uvCmd -and (Test-Path $uvLocal)) {
    $env:PATH = (Join-Path $env:USERPROFILE ".local\bin") + ";" + $env:PATH
    $uvCmd = Get-Command uv -ErrorAction SilentlyContinue
}
if (-not $uvCmd) {
    Write-Warn2 "uv не найден — устанавливаю официальный uv"
    try {
        Invoke-RestMethod -Uri "https://astral.sh/uv/install.ps1" | Invoke-Expression
    } catch {
        Fail "Не удалось установить uv: $($_.Exception.Message)"
    }
    $env:PATH = (Join-Path $env:USERPROFILE ".local\bin") + ";" + $env:PATH
    $uvCmd = Get-Command uv -ErrorAction SilentlyContinue
    if (-not $uvCmd) { Fail "uv не появился в PATH после установки" }
}
Write-Ok ("uv: " + (& uv --version))

# ---------------------------------------------------------------- Этап 2: исходники
Write-Step "Этап 2/5: исходники Vas Clipper"
$localSource = $null
if (-not $Update -and $PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "pyproject.toml")) -and (Test-Path (Join-Path $PSScriptRoot "studio\desktop.py"))) {
    $localSource = $PSScriptRoot
}

if ($localSource -and ((Resolve-Path $localSource).Path -eq (Resolve-Path $InstallDir -ErrorAction SilentlyContinue).Path)) {
    Write-Ok "Запуск из уже установленной папки — копирую не требуется"
} elseif ($localSource) {
    Write-Ok "Локальный источник: $localSource"
    New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
    $rc = (Start-Process robocopy -ArgumentList @(
        "`"$localSource`"", "`"$InstallDir`"", "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NP",
        "/XD", ".git", ".venv", "node_modules", "__pycache__", "data", "logs", "temp", "output",
        "projects", "models_cache", "tools", "bin", ".qwen", "desktop.build", "desktop.dist", "staged_app",
        "/XF", "*.mp4", "*.mkv", "*.wav", "*.db", "*.db-wal", "*.db-shm", "*.log", "*.map",
        ".env", "config.local.json", "bot_last_settings.json", "presets_webcams.json",
        "youtube_cookies.txt", "hardware_probe.json", "nuitka-crash-report.xml", ".bocut_install.json"
    ) -Wait -NoNewWindow -PassThru).ExitCode
    if ($rc -ge 8) { Fail "robocopy завершился с ошибкой (код $rc)" }
    Write-Ok "Исходники скопированы в $InstallDir"
} else {
    if (-not $Repo) { Fail "Адрес репозитория не задан. Установите программу из установщика Vas_Clipper_Setup.exe или запустите install.ps1 из распакованной папки проекта." }
    Write-Warn2 "Удалённая установка: скачиваю архив $RepoUrl ($Branch)"
    $tmpZip = Join-Path $env:TEMP "bocut-$Branch.zip"
    $tmpExtract = Join-Path $env:TEMP "bocut-extract-$([guid]::NewGuid().ToString('N'))"
    if (-not (Invoke-DownloadRetry "$RepoUrl/archive/refs/heads/$Branch.zip" $tmpZip 5)) {
        Fail "Не удалось скачать архив после 5 попыток (проверьте сеть/прокси): $RepoUrl"
    }
    Expand-Archive -Path $tmpZip -DestinationPath $tmpExtract -Force
    $inner = Get-ChildItem -Path $tmpExtract -Directory | Select-Object -First 1
    if (-not $inner) { Fail "Архив пуст" }
    $newVer = Get-AppVersion $inner.FullName
    $curVer = Get-AppVersion $InstallDir
    if ($newVer -and $curVer -and $newVer -lt $curVer) {
        Fail "На GitHub версия $newVer, а установлена более новая $curVer — обновление отменено"
    }
    New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
    $rc = (Start-Process robocopy -ArgumentList @(
        "`"$($inner.FullName)`"", "`"$InstallDir`"", "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NP",
        "/XD", ".venv", "data", "bin",
        "/XF", ".bocut_install.json"
    ) -Wait -NoNewWindow -PassThru).ExitCode
    if ($rc -ge 8) { Fail "robocopy архива завершился с ошибкой (код $rc)" }
    Remove-Item $tmpZip -Force -ErrorAction SilentlyContinue
    Remove-Item $tmpExtract -Recurse -Force -ErrorAction SilentlyContinue
    Write-Ok "Исходники распакованы в $InstallDir"
}

if (-not (Test-Path (Join-Path $InstallDir "studio\desktop.py"))) {
    Fail "В $InstallDir нет studio\desktop.py — установка невозможна"
}

# ---------------------------------------------------------------- Хелперы Python 3.12
function Test-PythonExecutable($ExePath) {
    if (-not $ExePath -or -not (Test-Path $ExePath)) { return $false }
    try {
        $prev = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        & $ExePath -c "import sys; assert sys.version_info[:2] == (3, 12)" *> $null
        $ok = ($LASTEXITCODE -eq 0)
        $ErrorActionPreference = $prev
        return $ok
    } catch {
        return $false
    }
}

function Find-SystemPython312 {
    # 1. Утилита py (официальный лаунчер python.org).
    $py = Get-Command py -ErrorAction SilentlyContinue
    if ($py) {
        try {
            $exe = (& py -3.12 -c "import sys; print(sys.executable)" 2>$null | Out-String).Trim()
            if ($exe -and (Test-PythonExecutable $exe)) { return $exe }
        } catch { }
    }
    # 2. Стандартные пути установки python.org.
    $cands = @(
        (Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"),
        "C:\Program Files\Python312\python.exe",
        (Join-Path $env:ProgramFiles "Python312\python.exe")
    )
    foreach ($c in $cands) {
        if (Test-PythonExecutable $c) { return $c }
    }
    # 3. python/python3 из PATH (не заглушка Microsoft Store и строго 3.12).
    foreach ($name in @("python", "python3")) {
        $cmd = Get-Command $name -ErrorAction SilentlyContinue
        if ($cmd -and $cmd.Source -and ($cmd.Source -notmatch "WindowsApps")) {
            if (Test-PythonExecutable $cmd.Source) { return $cmd.Source }
        }
    }
    return $null
}

function Remove-BrokenVenv($VenvDir) {
    if (Test-Path $VenvDir) {
        Remove-Item $VenvDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

function New-BoCutVenv($VenvDir, $VenvPy) {
    # Попытка 1: системный подписанный Python 3.12 (если уже установлен).
    $sysPy = Find-SystemPython312
    if ($sysPy) {
        Write-Ok "Найден системный Python 3.12: $sysPy"
        try { & uv venv --python "$sysPy" --no-managed-python "$VenvDir" *> $null } catch { }
        if (-not (Test-PythonExecutable $VenvPy)) {
            Remove-BrokenVenv $VenvDir
            try { & $sysPy -m venv "$VenvDir" *> $null } catch { }
        }
        if (Test-PythonExecutable $VenvPy) { return $true }
    } else {
        # Попытка 2: штатный uv с предпочтением системного Python.
        try { $out = (& uv venv --python 3.12 --python-preference system "$VenvDir" 2>&1 | Out-String) } catch { $out = "" }
        if (Test-PythonExecutable $VenvPy) { return $true }
    }

    # Попытка 3: починка битого кэша uv (0xc0e90002 / сбой запуска).
    Write-Warn2 "Сбой запуска встроенного Python из uv — пробую переустановить кэш Python 3.12..."
    try { & uv python uninstall 3.12 *> $null } catch { }
    try { & uv python install --reinstall 3.12 *> $null } catch { }
    Remove-BrokenVenv $VenvDir
    try { $out = (& uv venv --python 3.12 "$VenvDir" 2>&1 | Out-String) } catch { $out = "" }
    if (Test-PythonExecutable $VenvPy) { return $true }

    # Попытка 4: официальный подписанный Python 3.12 через winget.
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if ($winget) {
        Write-Warn2 "Windows или антивирус блокирует портативный Python из uv (0xc0e90002). Ставлю официальный подписанный Python 3.12..."
        try {
            & winget install -e --id Python.Python.3.12 --scope user --accept-source-agreements --accept-package-agreements
        } catch { }
        $sysPy = Find-SystemPython312
        if ($sysPy) {
            Remove-BrokenVenv $VenvDir
            try { & uv venv --python "$sysPy" --no-managed-python "$VenvDir" *> $null } catch { }
            if (-not (Test-PythonExecutable $VenvPy)) {
                Remove-BrokenVenv $VenvDir
                try { & $sysPy -m venv "$VenvDir" *> $null } catch { }
            }
            if (Test-PythonExecutable $VenvPy) { return $true }
        }
    }
    return $false
}

# ---------------------------------------------------------------- Этап 3: Python + зависимости
Write-Step "Этап 3/5: Python 3.12 и зависимости (uv)"
$venvDir = Join-Path $InstallDir ".venv"
$venvPy = Join-Path $venvDir "Scripts\python.exe"
if (Test-PythonExecutable $venvPy) {
    Write-Ok "venv уже существует и исправен — переиспользую (без пересоздания)"
} else {
    Remove-BrokenVenv $venvDir
    if (-not (New-BoCutVenv $venvDir $venvPy)) {
        Write-Err2 "Не удалось создать рабочее окружение Python 3.12."
        Write-Host ""
        Write-Host "  Что сделать:" -ForegroundColor Yellow
        Write-Host "  1. Установите официальный Python 3.12 (Windows installer 64-bit) с https://www.python.org/downloads/" -ForegroundColor Yellow
        Write-Host "     обязательно с галочкой 'Add python.exe to PATH'." -ForegroundColor Yellow
        Write-Host "  2. Закройте PowerShell, откройте обычный PowerShell (без прав администратора)" -ForegroundColor Yellow
        Write-Host "     и снова запустите команду установки Vas Clipper." -ForegroundColor Yellow
        Write-Host ""
        Fail "Установка прервана: нет рабочего Python 3.12"
    }
}
Write-Ok "venv: $venvDir"

$reqFile = Join-Path $InstallDir "requirements.txt"
& uv pip install --python "$venvPy" -r "$reqFile"
if ($LASTEXITCODE -ne 0) {
    Write-Warn2 "uv pip install не удался — пробую pip внутри проверенного venv"
    try { & "$venvPy" -m ensurepip --upgrade *> $null } catch { }
    & "$venvPy" -m pip install --disable-pip-version-check -r "$reqFile"
    if ($LASTEXITCODE -ne 0) { Fail "Не удалось установить зависимости (uv и pip)" }
}
Write-Ok "Зависимости установлены"

# ---------------------------------------------------------------- Этап 4: бинарники
Write-Step "Этап 4/5: бинарники ffmpeg/ffprobe/yt-dlp/deno"
$binDir = Join-Path $InstallDir "bin"
$modelsDir = Join-Path $InstallDir "assets\models"
& $venvPy (Join-Path $InstallDir "build\prepare_vendor.py") --bin-dir $binDir --models-dir $modelsDir
if ($LASTEXITCODE -ne 0) { Fail "prepare_vendor не подготовил бинарники" }
Write-Ok "Бинарники готовы: $binDir"

# ---------------------------------------------------------------- Этап 5: запуск, PATH, ярлыки
Write-Step "Этап 5/5: команда bocut, PATH и ярлыки"
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null

# Маркер установки: код отдельно от данных (обновления не затирают DataDir).
$marker = @{
    install_dir = $InstallDir
    data_dir    = $DataDir
    branch      = $Branch
    repo        = ($Repo -replace "^https?://github.com/", "").Trim("/")
    version     = "3.0.0"
} | ConvertTo-Json
[System.IO.File]::WriteAllText((Join-Path $InstallDir ".bocut_install.json"), $marker, (New-Object System.Text.UTF8Encoding $false))

# bocut.cmd
$cmdPath = Join-Path $InstallDir "bocut.cmd"
$cmdContent = @'
@echo off
setlocal
set "BOCUT_HOME=%~dp0"
if "%~1"=="" goto run
if /i "%~1"=="update" goto update
if /i "%~1"=="doctor" goto doctor
if /i "%~1"=="uninstall" goto uninstall
echo Unknown command: %~1  (use: bocut ^| update ^| doctor ^| uninstall)
exit /b 1
:run
start "" "%BOCUT_HOME%.venv\Scripts\pythonw.exe" "%BOCUT_HOME%studio\desktop.py"
exit /b 0
:update
powershell -NoProfile -ExecutionPolicy Bypass -File "%BOCUT_HOME%install.ps1" -Update -InstallDir "%BOCUT_HOME%."
exit /b 0
:doctor
"%BOCUT_HOME%.venv\Scripts\python.exe" "%BOCUT_HOME%studio\desktop.py" --doctor
exit /b 0
:uninstall
powershell -NoProfile -ExecutionPolicy Bypass -File "%BOCUT_HOME%install.ps1" -Uninstall -InstallDir "%BOCUT_HOME%."
exit /b 0
'@
[System.IO.File]::WriteAllText($cmdPath, $cmdContent, (New-Object System.Text.UTF8Encoding $false))
Write-Ok "bocut.cmd создан"

# PATH (HKCU\Environment)
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if (-not $userPath) { $userPath = "" }
if (-not (($userPath -split ";") | Where-Object { $_ -eq $InstallDir })) {
    $newPath = if ($userPath.TrimEnd(";")) { $userPath.TrimEnd(";") + ";" + $InstallDir } else { $InstallDir }
    [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
    Write-Ok "InstallDir добавлен в пользовательский PATH (новые окна терминала)"
} else {
    Write-Ok "InstallDir уже в PATH"
}

# Ярлыки (Рабочий стол + Пуск), запуск через pythonw.exe без консоли.
$shell = New-Object -ComObject WScript.Shell
$pythonw = Join-Path $venvDir "Scripts\pythonw.exe"
$icon = Join-Path $InstallDir "assets\vas_clipper.ico"
foreach ($folder in @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("Programs"))) {
    $lnk = Join-Path $folder "Vas Clipper.lnk"
    $sc = $shell.CreateShortcut($lnk)
    $sc.TargetPath = $pythonw
    $sc.Arguments = "`"$(Join-Path $InstallDir 'studio\desktop.py')`""
    $sc.WorkingDirectory = $InstallDir
    if (Test-Path $icon) { $sc.IconLocation = "$icon,0" }
    $sc.Description = "Vas Clipper — нарезка видео в Shorts/Reels"
    $sc.Save()
}
Write-Ok "Ярлыки созданы (Рабочий стол и меню Пуск)"
try { Start-Process -FilePath "ie4uinit.exe" -ArgumentList "-ClearIconCache" -WindowStyle Hidden -ErrorAction SilentlyContinue } catch { }

Write-Host ""
Write-Host "  Готово! Vas Clipper установлен." -ForegroundColor Green
Write-Host ""
Write-Host "  Запуск:    bocut   (или ярлык 'Vas Clipper' на рабочем столе)" -ForegroundColor White
Write-Host "  Обновление: bocut update" -ForegroundColor White
Write-Host "  Диагностика: bocut doctor" -ForegroundColor White
Write-Host "  Удаление:  bocut uninstall" -ForegroundColor White
Write-Host ""
Write-Host "  Откройте НОВОЕ окно терминала, чтобы команда bocut появилась в PATH." -ForegroundColor DarkGray
Write-Host "  Данные и проекты: $DataDir" -ForegroundColor DarkGray
Write-Host ""
