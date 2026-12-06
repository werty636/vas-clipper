"""Сетевые утилиты Vas Clipper: единый резолвер активного прокси.

Прокси нужен инструментам, которые НЕ читают системный прокси Windows сами
(yt-dlp, OpenAI-совместимые SDK, huggingface_hub): без явной передачи они ходят
напрямую, а прямые TLS-соединения к YouTube / Hugging Face / Gemini из РФ
обрываются (SSL EOF). Браузер при этом работает, потому что использует системный
прокси. Здесь собирается тот же прокси, что видит браузер.
"""
from __future__ import annotations

import os
import sys


def resolve_active_proxy() -> str | None:
    """Активный прокси из env (HTTP(S)_PROXY) или системных настроек Windows.

    Возвращает URL вида ``http://127.0.0.1:7890`` либо ``None``, если прокси нет.
    """
    for var in ("HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"):
        value = os.environ.get(var)
        if value:
            return value
    if sys.platform.startswith("win"):
        try:
            import winreg

            with winreg.OpenKey(
                winreg.HKEY_CURRENT_USER,
                r"Software\Microsoft\Windows\CurrentVersion\Internet Settings",
            ) as key:
                enable, _ = winreg.QueryValueEx(key, "ProxyEnable")
                server, _ = winreg.QueryValueEx(key, "ProxyServer")
            if enable and server:
                if "=" in server:
                    parts = dict(p.split("=", 1) for p in server.split(";") if "=" in p)
                    server = parts.get("https") or parts.get("http") or ""
                if server:
                    return server if "://" in server else f"http://{server}"
        except OSError:
            pass
    return None


def host_unreachable_reason(url: str, timeout: float = 5.0) -> str | None:
    """Быстрая проверка (несколько секунд), что сайт из ссылки вообще достижим.

    Возвращает понятное объяснение, если нет, и None, если всё в порядке.
    Без неё yt-dlp при сломанном DNS/VPN минутами перебирает повторы и клиентов.
    """
    import socket
    import threading
    import time
    from urllib.parse import urlparse

    parsed = urlparse((url or "").strip())
    host = parsed.hostname
    if not host or parsed.scheme not in ("http", "https"):
        return None

    proxy = resolve_active_proxy()
    if proxy:
        pp = urlparse(proxy if "://" in proxy else f"http://{proxy}")
        if not pp.hostname:
            return None
        try:
            socket.create_connection((pp.hostname, pp.port or 80), timeout=timeout).close()
            return None
        except OSError as exc:
            return (
                f"Прокси {proxy} не отвечает ({exc}). Запустите VPN/прокси-программу "
                "или отключите системный прокси в Windows и повторите."
            )

    result: dict = {}

    def _resolve() -> None:
        for attempt in range(2):
            try:
                socket.getaddrinfo(host, parsed.port or 443, proto=socket.IPPROTO_TCP)
                result["ok"] = True
                return
            except OSError as exc:
                result["err"] = exc
                if attempt == 0:
                    time.sleep(1.0)

    worker = threading.Thread(target=_resolve, daemon=True)
    worker.start()
    worker.join(timeout + 2.0)
    if result.get("ok"):
        return None
    detail = result.get("err")
    return (
        f"Не удаётся найти сайт {host}: интернет или DNS не отвечает"
        + (f" ({detail})" if detail else " (таймаут)")
        + ". Включите VPN в режиме «весь трафик» (TUN) либо задайте системный прокси и повторите."
    )
