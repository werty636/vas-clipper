"""Единый конфиг хранения тяжёлых файлов: видео, temp, рендер, кэш Whisper, баннеры и проекты.

STORAGE_ROOT (например D:\\clips_data) уводит загрузки/рендер/кэши с
системного SSD; код проекта остаётся на месте. Пустой STORAGE_ROOT =
старое поведение (папки внутри проекта). Читает os.environ после load_dotenv.
"""
from __future__ import annotations

import os
import re
import shutil
from pathlib import Path
from typing import Iterable
from urllib.parse import quote, parse_qs, urlparse

from core import runtime

PROJECT_ROOT = runtime.app_dir()

BANNER_EXTENSIONS = frozenset({
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp4", ".webm", ".mov",
})

_WINDOWS_RESERVED_NAMES = frozenset({
    "CON", "PRN", "AUX", "NUL",
    *(f"COM{i}" for i in range(1, 10)),
    *(f"LPT{i}" for i in range(1, 10)),
})
_EMOJI_RE = re.compile(
    r"[\U00010000-\U0010ffff\u2600-\u27bf\u2300-\u23ff\ufe0e\ufe0f\u200d]+"
)
_WIN_FORBIDDEN_RE = re.compile(r'[<>:"/\\|?*\x00-\x1f]+')


class StorageError(RuntimeError):
    pass


STORAGE_ROOT = runtime.default_storage_root()
TEMP_DIR = Path(os.environ.get("TEMP_DIR") or str(STORAGE_ROOT / "temp"))
OUTPUT_DIR = Path(os.environ.get("OUTPUT_DIR") or str(STORAGE_ROOT / "output"))
MODELS_CACHE_DIR = Path(os.environ.get("MODELS_CACHE_DIR") or str(STORAGE_ROOT / "models_cache"))
try:
    MIN_FREE_GB = float(os.environ.get("MIN_FREE_GB") or 3)
except ValueError:
    MIN_FREE_GB = 3.0


def _refresh() -> None:
    """Перечитывает env: модуль могли импортировать до load_dotenv."""
    global STORAGE_ROOT, TEMP_DIR, OUTPUT_DIR, MODELS_CACHE_DIR, MIN_FREE_GB
    STORAGE_ROOT = runtime.default_storage_root()
    TEMP_DIR = Path(os.environ.get("TEMP_DIR") or str(STORAGE_ROOT / "temp"))
    OUTPUT_DIR = Path(os.environ.get("OUTPUT_DIR") or str(STORAGE_ROOT / "output"))
    MODELS_CACHE_DIR = Path(os.environ.get("MODELS_CACHE_DIR") or str(STORAGE_ROOT / "models_cache"))
    try:
        MIN_FREE_GB = float(os.environ.get("MIN_FREE_GB") or 3)
    except ValueError:
        MIN_FREE_GB = 3.0


def configure() -> None:
    """Создаёт каталоги хранения и уводит переменные окружения с диска C:.

    Вызывать после load_dotenv и ДО импорта faster_whisper/yt-dlp-вызовов.
    Отключённый диск - понятная ошибка сразу, а не посреди рендера.
    """
    runtime.ensure_user_data_ready()
    _refresh()
    for directory in (STORAGE_ROOT, TEMP_DIR, OUTPUT_DIR, MODELS_CACHE_DIR):
        if directory.drive:
            drive_root = Path(directory.drive + "/")
            if not drive_root.exists():
                raise StorageError(
                    f"Диск {directory.drive} недоступен (STORAGE_ROOT={STORAGE_ROOT}). "
                    "Подключите диск хранения или поправьте STORAGE_ROOT в .env.")
        directory.mkdir(parents=True, exist_ok=True)
    # Whisper/HuggingFace и любые tempfile/yt-dlp процесса пишут на HDD.
    os.environ["HF_HOME"] = str(MODELS_CACHE_DIR)
    os.environ["HUGGINGFACE_HUB_CACHE"] = str(MODELS_CACHE_DIR)
    os.environ.setdefault("HF_HUB_DOWNLOAD_TIMEOUT", "120")
    os.environ.setdefault("HF_HUB_ETAG_TIMEOUT", "60")
    os.environ["TMP"] = str(TEMP_DIR)
    os.environ["TEMP"] = str(TEMP_DIR)


def free_gb(path: Path) -> float:
    return shutil.disk_usage(path).free / (1024 ** 3)


def check_free_space(min_gb: float | None = None) -> list[str]:
    """Проблемы с местом на дисках TEMP/OUTPUT; пустой список = можно стартовать."""
    limit = MIN_FREE_GB if min_gb is None else min_gb
    problems = []
    for label, directory in (("TEMP_DIR", TEMP_DIR), ("OUTPUT_DIR", OUTPUT_DIR)):
        try:
            free = free_gb(directory)
        except OSError as exc:
            problems.append(f"{label} ({directory}) недоступен: {exc}")
            continue
        if free < limit:
            problems.append(
                f"На диске с {label} ({directory.drive or '?'}) свободно "
                f"{free:.1f} ГБ < {limit:.0f} ГБ.")
    return problems


# ------------------------------------------------------------------ баннеры
def primary_banners_dir() -> Path:
    """Основная writable-папка баннеров (dev: assets/banners, frozen: USER_DATA_DIR/banners)."""
    bdir = runtime.banners_dir()
    bdir.mkdir(parents=True, exist_ok=True)
    return bdir


def banner_search_dirs() -> list[Path]:
    """Порядок сканирования баннеров: USER_DATA_DIR/banners (+ APP_DIR/assets/banners в frozen)."""
    dirs: list[Path] = []
    primary = runtime.banners_dir()
    dirs.append(primary)
    app_banners = runtime.app_dir() / "assets" / "banners"
    try:
        same = primary.resolve() == app_banners.resolve()
    except OSError:
        same = str(primary) == str(app_banners)
    if not same and app_banners.is_dir():
        dirs.append(app_banners)
    return dirs


def scan_banners() -> list[dict]:
    """Динамически сканирует папки баннеров с диска (без кэширования)."""
    seen: set[str] = set()
    items: list[dict] = []
    for folder in banner_search_dirs():
        if not folder.is_dir():
            continue
        try:
            entries = sorted(folder.iterdir(), key=lambda p: p.name.lower())
        except OSError:
            continue
        for p in entries:
            if not p.is_file() or p.suffix.lower() not in BANNER_EXTENSIONS:
                continue
            key = p.name.lower()
            if key in seen:
                continue
            seen.add(key)
            try:
                size = int(p.stat().st_size)
            except OSError:
                size = 0
            items.append({
                "name": p.name,
                "ext": p.suffix.lower().lstrip("."),
                "size": size,
                "path": str(p),
                "url": f"/api/media/banner/{quote(p.name)}",
            })
    items.sort(key=lambda it: it["name"].lower())
    return items


def resolve_banner_file(name: str) -> Path | None:
    """Находит файл баннера по имени в папках баннеров или по прямому пути."""
    raw = (name or "").strip()
    if not raw:
        return None
    direct = Path(raw)
    if direct.is_file() and direct.suffix.lower() in BANNER_EXTENSIONS:
        return direct
    safe_name = direct.name
    if not safe_name:
        return None
    for folder in banner_search_dirs():
        cand = folder / safe_name
        if cand.is_file() and cand.suffix.lower() in BANNER_EXTENSIONS:
            return cand
    return None


def save_uploaded_banner(original_name: str, data: bytes) -> Path:
    """Проверяет расширение, санитизирует имя и сохраняет баннер в основную папку."""
    if not data:
        raise ValueError("Файл баннера пуст")
    raw_name = Path((original_name or "").replace("\\", "/")).name
    suffix = Path(raw_name).suffix.lower()
    if suffix not in BANNER_EXTENSIONS:
        allowed = ", ".join(sorted(BANNER_EXTENSIONS))
        raise ValueError(f"Неподдерживаемый формат файла '{suffix or '?'}'. Разрешены: {allowed}")
    stem = sanitize_windows_name(Path(raw_name).stem, max_len=55, fallback="banner")
    dest_dir = primary_banners_dir()
    candidate = dest_dir / f"{stem}{suffix}"
    n = 2
    while candidate.exists():
        candidate = dest_dir / f"{stem} ({n}){suffix}"
        n += 1
    candidate.write_bytes(data)
    return candidate


# ----------------------------------------------------------- имена проектов
def sanitize_windows_name(name: str, *, max_len: int = 65, fallback: str = "Проект") -> str:
    """Санитизирует строку для имени проекта и папки в Windows."""
    clean = _EMOJI_RE.sub(" ", str(name or ""))
    clean = _WIN_FORBIDDEN_RE.sub(" ", clean)
    clean = re.sub(r"\s+", " ", clean).strip(" ._-")
    if len(clean) > max_len:
        cut = clean[:max_len].rstrip(" ._-")
        last_sp = cut.rfind(" ")
        if last_sp >= max_len // 2:
            cut = cut[:last_sp].rstrip(" ._-")
        clean = cut
    if not clean:
        clean = fallback
    if clean.upper() in _WINDOWS_RESERVED_NAMES:
        clean = f"{clean}_proj"[:max_len]
    return clean


def _fallback_url_label(url: str) -> str:
    parsed = urlparse(url.strip())
    host = (parsed.netloc or "").lower().removeprefix("www.").removeprefix("m.")
    qs = parse_qs(parsed.query)
    if "youtube.com" in host or "youtu.be" in host:
        vid = (qs.get("v") or [""])[0] or Path(parsed.path.rstrip("/")).name
        return f"YouTube — {vid}" if vid else "YouTube видео"
    if "twitch.tv" in host:
        parts = [p for p in parsed.path.split("/") if p]
        if len(parts) >= 2 and parts[0] == "videos":
            return f"Twitch VOD — {parts[1]}"
        if parts:
            return f"Twitch — {parts[0]}"
        return "Twitch стрим"
    stem = Path(parsed.path.rstrip("/")).name or "видео"
    return f"{host or 'Видео'} — {stem}"


def build_project_title(
    source: str,
    meta: dict | None = None,
    *,
    is_url: bool | None = None,
    max_len: int = 65,
) -> str:
    """Формирует понятное имя вида «Ник стримера — Название видео»."""
    src = (source or "").strip()
    if is_url is None:
        is_url = src.lower().startswith(("http://", "https://"))
    if not is_url:
        return sanitize_windows_name(Path(src).stem, max_len=max_len, fallback="Локальное видео")

    channel = ""
    title = ""
    if meta:
        channel = str(meta.get("uploader") or meta.get("channel") or meta.get("creator") or "").strip()
        title = str(meta.get("title") or meta.get("fulltitle") or "").strip()
    if channel and title:
        if title.lower().startswith(channel.lower()):
            raw = title
        else:
            raw = f"{channel} — {title}"
    elif title or channel:
        raw = title or channel
    else:
        raw = _fallback_url_label(src)
    return sanitize_windows_name(raw, max_len=max_len, fallback="Видеопроект")


def unique_project_name(desired: str, existing: Iterable[str], *, max_len: int = 65) -> str:
    """Добавляет (2), (3) при совпадении имён (без учёта регистра, как в Windows)."""
    base = sanitize_windows_name(desired, max_len=max_len)
    taken = {str(x).strip().lower() for x in existing if str(x).strip()}
    if base.lower() not in taken:
        return base
    n = 2
    while True:
        suffix = f" ({n})"
        prefix_len = max(8, max_len - len(suffix))
        cand = f"{base[:prefix_len].rstrip(' ._-')}{suffix}"
        if cand.lower() not in taken:
            return cand
        n += 1


def find_ytdlp() -> str | None:
    """Ищет yt-dlp.exe с приоритетом обновлённого USER_DATA_DIR/bin над APP_DIR/bin."""
    exe_name = "yt-dlp.exe" if os.name == "nt" else "yt-dlp"
    user_bin = runtime.user_data_dir() / "bin" / exe_name
    if user_bin.is_file():
        return str(user_bin)
    app_bin = runtime.app_dir() / "bin" / exe_name
    if app_bin.is_file():
        return str(app_bin)
    return runtime.find_ytdlp()


def allocate_project_dir(desired_name: str, base_root: Path | None = None) -> Path:
    """Создаёт и возвращает уникальную папку проекта на диске."""
    root = base_root if base_root is not None else (OUTPUT_DIR / "studio_projects")
    root.mkdir(parents=True, exist_ok=True)
    existing = [p.name for p in root.iterdir()]
    name = unique_project_name(desired_name, existing, max_len=65)
    folder = root / name
    folder.mkdir(parents=True, exist_ok=True)
    return folder
