"""Самопроверка окружения Vas Clipper: сеть, ffmpeg, yt-dlp, модель, диск, прокси."""
from __future__ import annotations

import os
import shutil
from pathlib import Path

from core import network, paths, runtime

OK, WARN, FAIL = "ok", "warn", "fail"


def _item(cid: str, title: str, status: str, detail: str = "", hint: str = "") -> dict:
    return {"id": cid, "title": title, "status": status, "detail": detail, "hint": hint}


def _safe(cid: str, title: str, fn) -> dict:
    try:
        return fn()
    except Exception as exc:  # noqa: BLE001
        return _item(cid, title, WARN, f"проверка не выполнена: {exc}")


def _dir_size_mb(path: Path) -> int:
    total = 0
    for root, _dirs, files in os.walk(path):
        for name in files:
            try:
                total += os.path.getsize(os.path.join(root, name))
            except OSError:
                pass
    return total // (1024 * 1024)


def run_diagnostics() -> dict:
    from core import downloader

    items: list[dict] = []

    def internet() -> dict:
        proxy = network.resolve_active_proxy()
        bad = network.host_unreachable_reason("https://www.youtube.com/", timeout=5.0)
        if bad:
            return _item("youtube", "Доступ к YouTube", FAIL, bad,
                         "Включите VPN в режиме «весь трафик» (TUN) и нажмите «Проверить заново».")
        return _item("youtube", "Доступ к YouTube", OK,
                     f"через прокси {proxy}" if proxy else "напрямую")

    def hf() -> dict:
        bad = network.host_unreachable_reason("https://huggingface.co/", timeout=5.0)
        model_dir = Path(paths.MODELS_CACHE_DIR)
        size = _dir_size_mb(model_dir) if model_dir.exists() else 0
        if size >= 100:
            return _item("model", "Модель Whisper", OK, f"в кэше {size} МБ ({model_dir})")
        if bad:
            return _item("model", "Модель Whisper", FAIL,
                         f"модель не скачана ({size} МБ), а huggingface.co недоступен",
                         "Включите VPN и запустите нарезку: модель скачается один раз.")
        return _item("model", "Модель Whisper", WARN, f"ещё не скачана ({size} МБ)",
                     "Скачается автоматически при первой нарезке (несколько минут).")

    def ffmpeg() -> dict:
        ff, fp = runtime.find_ffmpeg(), runtime.find_ffprobe()
        if ff and fp:
            return _item("ffmpeg", "ffmpeg и ffprobe", OK, ff)
        return _item("ffmpeg", "ffmpeg и ffprobe", FAIL, "не найдены",
                     "Выполните в PowerShell: bocut update — программа докачает недостающее.")

    def ytdlp() -> dict:
        ver = downloader.get_ytdlp_version()
        if ver:
            return _item("ytdlp", "yt-dlp", OK, f"версия {ver}")
        return _item("ytdlp", "yt-dlp", FAIL, "не найден", "Выполните в PowerShell: bocut update")

    def jsrt() -> dict:
        rt = downloader.detect_js_runtime()
        if rt:
            return _item("deno", "JS-движок для YouTube", OK, str(rt))
        return _item("deno", "JS-движок для YouTube", WARN, "deno не найден",
                     "Часть видео с YouTube может не скачиваться. bocut update докачает deno.")

    def disk() -> dict:
        free = round(paths.free_gb(paths.STORAGE_ROOT), 1)
        detail = f"свободно {free} ГБ на {paths.STORAGE_ROOT}"
        if free < 5:
            return _item("disk", "Место на диске", FAIL, detail, "Освободите место или выберите другой диск в настройках.")
        if free < 20:
            return _item("disk", "Место на диске", WARN, detail, "Для длинных стримов нужно 20+ ГБ.")
        return _item("disk", "Место на диске", OK, detail)

    def writable() -> dict:
        probe = Path(paths.STORAGE_ROOT) / ".bocut_write_test"
        try:
            probe.parent.mkdir(parents=True, exist_ok=True)
            probe.write_text("1")
            probe.unlink()
        except OSError as exc:
            return _item("write", "Запись в папку данных", FAIL, str(exc),
                         "Выберите папку данных, в которую у вас есть права записи.")
        return _item("write", "Запись в папку данных", OK, str(paths.STORAGE_ROOT))

    def encoder() -> dict:
        from utils.system_check import check_system
        info = check_system()
        enc = getattr(info, "encoder", "") or "cpu"
        return _item("encoder", "Видеокодировщик", OK if getattr(info, "nvenc", False) else WARN,
                     f"{enc}" + (" (GPU NVIDIA)" if getattr(info, "nvenc", False) else " (на процессоре — рендер медленнее)"))

    items.append(_safe("youtube", "Доступ к YouTube", internet))
    items.append(_safe("model", "Модель Whisper", hf))
    items.append(_safe("ffmpeg", "ffmpeg и ffprobe", ffmpeg))
    items.append(_safe("ytdlp", "yt-dlp", ytdlp))
    items.append(_safe("deno", "JS-движок для YouTube", jsrt))
    items.append(_safe("disk", "Место на диске", disk))
    items.append(_safe("write", "Запись в папку данных", writable))
    items.append(_safe("encoder", "Видеокодировщик", encoder))

    worst = FAIL if any(i["status"] == FAIL for i in items) else (
        WARN if any(i["status"] == WARN for i in items) else OK)
    return {"status": worst, "version": runtime.APP_VERSION, "items": items}


def format_report(data: dict) -> str:
    mark = {OK: "OK  ", WARN: "WARN", FAIL: "FAIL"}
    lines = [f"Vas Clipper {data.get('version', '')} — диагностика"]
    for i in data["items"]:
        lines.append(f"[{mark[i['status']]}] {i['title']}: {i['detail']}")
        if i["hint"] and i["status"] != OK:
            lines.append(f"       → {i['hint']}")
    return "\n".join(lines)
