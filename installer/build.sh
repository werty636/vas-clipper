#!/usr/bin/env bash
# Сборка Vas_Clipper_Setup.exe (кросс-компиляция под Windows). Нужны: go, python3 + pillow, zip.
set -euo pipefail
cd "$(dirname "$0")/.."
VER=$(sed -n 's/^APP_VERSION = "\(.*\)"/\1/p' core/runtime.py)
rm -f installer/payload.zip
bad=$(find . -path ./.git -prune -o -name '*[:*?"<>|]*' -print | head -3)
[ -z "$bad" ] || { echo "Недопустимые для Windows имена файлов: $bad"; exit 1; }
zip -qr installer/payload.zip . \
  -x 'installer/*' '.git/*' '.github/*' '*/node_modules/*' 'studio/web/node_modules/*' '*/__pycache__/*' \
     '.venv/*' 'tests/*' '*.db' '*.log' 'hardware_probe.json' '.env' 'config.local.json'
python3 installer/make_syso.py assets/icon.png installer/resource_windows_amd64.syso
(cd installer && GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o "../Vas_Clipper_Setup_${VER}.exe" .)
rm -f installer/payload.zip
echo "Готово: Vas_Clipper_Setup_${VER}.exe"
