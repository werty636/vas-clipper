"""Проверка и запуск обновления Vas Clipper (установка через install.ps1)."""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from core import network, runtime

# Репозиторий для автообновлений в формате "логин/репо". Пока пусто — обновления выключены,
# а блок «Обновление» в настройках скрыт. Можно задать и без правки кода: переменная BOCUT_REPO
# или поле "repo" в .bocut_install.json.
DEFAULT_REPO = "werty636/vas-clipper"
_CACHE: dict = {"at": 0.0, "data": None}
_CACHE_TTL = 600.0


def _install_root() -> Path:
    return Path(runtime._REPO_ROOT)


def _marker() -> dict:
    try:
        return json.loads((_install_root() / ".bocut_install.json").read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return {}


def get_repo_and_branch() -> tuple[str, str]:
    m = _marker()
    repo = (os.environ.get("BOCUT_REPO") or m.get("repo") or DEFAULT_REPO).strip().strip("/")
    repo = re.sub(r"^https?://github\.com/", "", repo)
    branch = (os.environ.get("BOCUT_BRANCH") or m.get("branch") or "main").strip()
    return repo, branch


def parse_version(text: str) -> tuple[int, ...]:
    return tuple(int(x) for x in re.findall(r"\d+", text or "")[:4]) or (0,)


def check_update(force: bool = False, timeout: float = 8.0) -> dict:
    now = time.monotonic()
    if not force and _CACHE["data"] is not None and now - _CACHE["at"] < _CACHE_TTL:
        return _CACHE["data"]
    repo, branch = get_repo_and_branch()
    current = runtime.APP_VERSION
    if not repo:
        return {"current": current, "latest": "", "available": False, "error": "", "repo": "",
                "branch": branch, "can_apply": False, "configured": False}
    result = {
        "current": current, "latest": "", "available": False, "error": "",
        "repo": repo, "branch": branch, "configured": True,
        "can_apply": sys.platform == "win32" and (_install_root() / "install.ps1").is_file()
                     and (_install_root() / ".bocut_install.json").is_file(),
    }
    url = f"https://raw.githubusercontent.com/{repo}/{branch}/core/runtime.py"
    try:
        reason = network.host_unreachable_reason(url, timeout=4.0)
        if reason:
            raise RuntimeError(reason)
        req = urllib.request.Request(url, headers={"User-Agent": "VasClipper-updater"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            text = resp.read(200_000).decode("utf-8", "replace")
        m = re.search(r'^APP_VERSION\s*=\s*"([\d.]+)"', text, re.M)
        if not m:
            raise RuntimeError("не удалось определить версию в репозитории")
        result["latest"] = m.group(1)
        result["available"] = parse_version(m.group(1)) > parse_version(current)
    except Exception as exc:  # noqa: BLE001 — сеть всегда может подвести
        result["error"] = str(exc)[:300]
    _CACHE.update(at=now, data=result)
    return result


def apply_update() -> str:
    """Запускает install.ps1 -Update в отдельном окне. Возвращает пустую строку или текст ошибки."""
    if sys.platform != "win32":
        return "Автообновление работает только в Windows"
    root = _install_root()
    script = root / "install.ps1"
    if not script.is_file() or not (root / ".bocut_install.json").is_file():
        return "Программа запущена не из установки Vas Clipper — обновите вручную (bocut update)"
    cmd = ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(script),
           "-Update", "-InstallDir", str(root)]
    repo, _ = get_repo_and_branch()
    cmd += ["-Repo", repo]
    flags = getattr(subprocess, "CREATE_NEW_CONSOLE", 0)
    try:
        subprocess.Popen(cmd, creationflags=flags, close_fds=True)
    except OSError as exc:
        return f"Не удалось запустить обновление: {exc}"
    return ""
