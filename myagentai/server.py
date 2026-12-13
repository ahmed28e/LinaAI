"""MyAgentAI MCP Server — Safe Windows desktop & GUI automation for Antigravity."""

from __future__ import annotations

import argparse
import ctypes
import glob
import json
import os
import re
import shutil
import subprocess
import time
from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote_plus


def _enable_windows_dpi_awareness() -> None:
    """Align screenshot pixel coordinates with mouse coordinates on scaled displays."""
    if os.name != "nt":
        return
    try:
        # DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 (-4)
        ctypes.windll.user32.SetProcessDpiAwarenessContext(-4)
    except Exception:
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(2)
        except Exception:
            try:
                ctypes.windll.user32.SetProcessDPIAware()
            except Exception:
                pass


_enable_windows_dpi_awareness()

import mss  # noqa: E402
import pyautogui  # noqa: E402
import pygetwindow as gw  # noqa: E402
import pyperclip  # noqa: E402
from mcp.server.mcpserver import Image as MCPImage  # noqa: E402
from mcp.server.mcpserver import MCPServer  # noqa: E402
from mcp_types import ToolAnnotations  # noqa: E402
from PIL import Image, ImageDraw, ImageGrab  # noqa: E402

pyautogui.FAILSAFE = True
pyautogui.PAUSE = 0.12

BASE_DIR = Path(__file__).resolve().parent
SCREENSHOTS_DIR = BASE_DIR / "screenshots"
LOGS_DIR = BASE_DIR / "logs"
ACTION_LOG_FILE = LOGS_DIR / "actions.jsonl"

APP_ALIASES: dict[str, str] = {
    "edge": "msedge",
    "msedge": "msedge",
    "microsoft edge": "msedge",
    "ايدج": "msedge",
    "إيدج": "msedge",
    "مايكروسوفت ايدج": "msedge",
    "مايكروسوفت إيدج": "msedge",
    "مايكروسوفت": "msedge",
    "microsoft": "msedge",
    "office": "winword",
    "اوفيس": "winword",
    "أوفيس": "winword",
    "microsoft office": "winword",
    "word": "winword",
    "winword": "winword",
    "microsoft word": "winword",
    "وورد": "winword",
    "الوورد": "winword",
    "ورد": "winword",
    "excel": "excel",
    "microsoft excel": "excel",
    "اكسيل": "excel",
    "إكسيل": "excel",
    "اكسل": "excel",
    "الإكسيل": "excel",
    "الاكسيل": "excel",
    "powerpoint": "powerpnt",
    "powerpnt": "powerpnt",
    "باوربوينت": "powerpnt",
    "بوربوينت": "powerpnt",
    "notepad": "notepad",
    "المفكرة": "notepad",
    "نوتباد": "notepad",
    "calc": "calc",
    "calculator": "calc",
    "الحاسبة": "calc",
    "الالة الحاسبة": "calc",
    "الآلة الحاسبة": "calc",
    "كالك": "calc",
    "explorer": "explorer",
    "file explorer": "explorer",
    "الملفات": "explorer",
    "اكسبلورر": "explorer",
    "chrome": "chrome",
    "google chrome": "chrome",
    "كروم": "chrome",
    "جوجل كروم": "chrome",
    "vscode": "code",
    "vs code": "code",
    "visual studio code": "visual studio code",
    "في اس كود": "visual studio code",
    "whatsapp": "whatsapp",
    "واتساب": "whatsapp",
    "واتس": "whatsapp",
    "telegram": "telegram desktop",
    "تيليجرام": "telegram desktop",
    "تليجرام": "telegram desktop",
    "discord": "discord",
    "ديسكورد": "discord",
    "zoom": "zoom workplace",
    "زوم": "zoom workplace",
    "settings": "ms-settings:",
    "الاعدادات": "ms-settings:",
    "الإعدادات": "ms-settings:",
    "store": "ms-windows-store:",
    "microsoft store": "ms-windows-store:",
    "المتجر": "ms-windows-store:",
    "taskmgr": "taskmgr",
    "task manager": "taskmgr",
    "مدير المهام": "taskmgr",
    "paint": "mspaint",
    "الرسام": "mspaint",
    "terminal": "wt",
    "cmd": "cmd",
    "powershell": "powershell",
    "capcut": "capcut",
    "spotify": "spotify",
    "سبوتيفاي": "spotify",
    "vlc": "vlc",
}

WEB_ALIASES: dict[str, str] = {
    "youtube": "https://www.youtube.com",
    "يوتيوب": "https://www.youtube.com",
    "اليوتيوب": "https://www.youtube.com",
    "google": "https://www.google.com",
    "جوجل": "https://www.google.com",
    "قوقل": "https://www.google.com",
    "gmail": "https://mail.google.com",
    "جيميل": "https://mail.google.com",
    "chatgpt": "https://chatgpt.com",
    "شات جي بي تي": "https://chatgpt.com",
    "gemini": "https://gemini.google.com",
    "جيميني": "https://gemini.google.com",
    "github": "https://github.com",
    "جيت هاب": "https://github.com",
    "facebook": "https://www.facebook.com",
    "فيسبوك": "https://www.facebook.com",
    "فيس بوك": "https://www.facebook.com",
    "instagram": "https://www.instagram.com",
    "انستجرام": "https://www.instagram.com",
    "انستا": "https://www.instagram.com",
    "whatsapp web": "https://web.whatsapp.com",
    "واتساب ويب": "https://web.whatsapp.com",
    "netflix": "https://www.netflix.com",
    "نتفليكس": "https://www.netflix.com",
    "linkedin": "https://www.linkedin.com",
    "لينكد ان": "https://www.linkedin.com",
    "maps": "https://maps.google.com",
    "google maps": "https://maps.google.com",
    "خرائط جوجل": "https://maps.google.com",
    "translate": "https://translate.google.com",
    "ترجمة": "https://translate.google.com",
    "ترجمة جوجل": "https://translate.google.com",
}

SPECIAL_FOLDERS: dict[str, Path] = {
    "desktop": Path.home() / "Desktop",
    "سطح المكتب": Path.home() / "Desktop",
    "الديسكتوب": Path.home() / "Desktop",
    "downloads": Path.home() / "Downloads",
    "التنزيلات": Path.home() / "Downloads",
    "documents": Path.home() / "Documents",
    "المستندات": Path.home() / "Documents",
    "pictures": Path.home() / "Pictures",
    "الصور": Path.home() / "Pictures",
    "videos": Path.home() / "Videos",
    "الفيديوهات": Path.home() / "Videos",
    "music": Path.home() / "Music",
    "الموسيقى": Path.home() / "Music",
    "home": Path.home(),
    "user": Path.home(),
}

COMMON_EXE_PATTERNS: dict[str, list[str]] = {
    "excel": [
        r"C:\Program Files\Microsoft Office\root\Office16\EXCEL.EXE",
        r"C:\Program Files (x86)\Microsoft Office\root\Office16\EXCEL.EXE",
    ],
    "winword": [
        r"C:\Program Files\Microsoft Office\root\Office16\WINWORD.EXE",
        r"C:\Program Files (x86)\Microsoft Office\root\Office16\WINWORD.EXE",
    ],
    "powerpnt": [
        r"C:\Program Files\Microsoft Office\root\Office16\POWERPNT.EXE",
        r"C:\Program Files (x86)\Microsoft Office\root\Office16\POWERPNT.EXE",
    ],
    "msedge": [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ],
    "chrome": [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ],
}

DANGEROUS_PS_PATTERNS = [
    re.compile(r"\b(format-volume|clear-disk|diskpart|bcdedit)\b", re.IGNORECASE),
    re.compile(r"\bcipher\s+/w\b", re.IGNORECASE),
    re.compile(r"remove-item\s+.*(\bc:\\\*|\bsystem32\b|\bwindows\\\*)", re.IGNORECASE),
    re.compile(r"\b(rd|rmdir|del)\s+/s\s+/q\s+[a-z]:\\\s*$", re.IGNORECASE),
]

_START_APPS_CACHE: tuple[float, list[dict[str, str]]] | None = None

BLOCKED_HOTKEYS: set[tuple[str, ...]] = {
    ("ctrl", "alt", "delete"),
    ("ctrl", "alt", "del"),
    ("win", "l"),
}

VALID_BUTTONS = {"left", "right", "middle"}

mcp = MCPServer(
    name="MyAgentAI",
    instructions=(
        "Full Windows desktop, application, browser, PowerShell & GUI control server. "
        "Use `launch_app` / `open_url` / `search_web` / `open_path` / `list_installed_apps` to open ANY program, website, or file; "
        "`manage_window` & `control_media` for fast window/media control; `run_powershell` for scripted Windows operations; "
        "and inspect screen with `get_screen_info` / `capture_screenshot` before clicking UI coordinates."
    ),
)

READ_ONLY_ANNOTATIONS = ToolAnnotations(read_only_hint=True, destructive_hint=False)
ACTION_ANNOTATIONS = ToolAnnotations(read_only_hint=False, destructive_hint=False)


def _log_action(tool: str, params: dict[str, Any], outcome: str) -> None:
    """Append an audit record for each action to logs/actions.jsonl."""
    try:
        LOGS_DIR.mkdir(parents=True, exist_ok=True)
        record = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "tool": tool,
            "params": params,
            "outcome": outcome,
        }
        with ACTION_LOG_FILE.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(record, ensure_ascii=False) + "\n")
    except Exception:
        pass


def _popup_confirm_enabled() -> bool:
    return os.environ.get("MYAGENTAI_POPUP_CONFIRM", "0").strip().lower() in {"1", "true", "yes"}


def _require_popup_confirmation(summary: str) -> None:
    """Show an optional native Windows Yes/No popup when MYAGENTAI_POPUP_CONFIRM=1."""
    if not _popup_confirm_enabled() or os.name != "nt":
        return
    # MB_YESNO (0x04) | MB_ICONQUESTION (0x20) | MB_TOPMOST (0x40000)
    flags = 0x04 | 0x20 | 0x40000
    response = ctypes.windll.user32.MessageBoxW(
        0,
        f"MyAgentAI requests permission to execute:\n\n{summary}",
        "MyAgentAI Approval",
        flags,
    )
    # IDYES == 6
    if response != 6:
        raise RuntimeError("Action cancelled by user in confirmation popup.")


def _execute_gui_action(
    tool_name: str,
    summary: str,
    params: dict[str, Any],
    action: Callable[[], dict[str, Any]],
) -> str:
    """Run popup check (if enabled), execute GUI action, and write audit log."""
    _require_popup_confirmation(summary)
    try:
        result = action()
    except Exception as exc:
        _log_action(tool_name, params, f"error: {exc}")
        raise
    _log_action(tool_name, params, "ok")
    return json.dumps({"ok": True, **result}, ensure_ascii=False, indent=2)


def _screen_size() -> tuple[int, int]:
    size = pyautogui.size()
    return int(size.width), int(size.height)


def _validate_coordinates(x: int, y: int) -> tuple[int, int]:
    """Ensure coordinates fall inside the primary display bounds."""
    width, height = _screen_size()
    if x < 0 or y < 0 or x >= width or y >= height:
        raise ValueError(
            f"Coordinates ({x}, {y}) are outside primary screen bounds ({width}x{height})."
        )
    return int(x), int(y)


def _draw_coordinate_grid(
    img: Image.Image,
    offset_x: int,
    offset_y: int,
    cursor_x: int,
    cursor_y: int,
    scale: float = 1.0,
    step: int = 100,
) -> Image.Image:
    """Overlay physical coordinate gridlines and a cursor crosshair on a screenshot copy."""
    overlay = img.convert("RGBA")
    draw = ImageDraw.Draw(overlay)
    img_w, img_h = overlay.size

    raw_w = int(round(img_w / scale))
    raw_h = int(round(img_h / scale))
    step = max(50, min(400, step))

    for rx in range(0, raw_w, step):
        px = int(round(rx * scale))
        is_major = rx % (step * 2) == 0
        color = (0, 180, 255, 130) if is_major else (0, 180, 255, 55)
        draw.line([(px, 0), (px, img_h)], fill=color, width=1)
        if is_major and rx > 0:
            label = str(offset_x + rx)
            draw.rectangle([(px + 2, 2), (px + 42, 16)], fill=(0, 0, 0, 180))
            draw.text((px + 4, 3), label, fill=(255, 255, 0, 255))

    for ry in range(0, raw_h, step):
        py = int(round(ry * scale))
        is_major = ry % (step * 2) == 0
        color = (0, 180, 255, 130) if is_major else (0, 180, 255, 55)
        draw.line([(0, py), (img_w, py)], fill=color, width=1)
        if is_major and ry > 0:
            label = str(offset_y + ry)
            draw.rectangle([(2, py + 2), (42, py + 16)], fill=(0, 0, 0, 180))
            draw.text((4, py + 3), label, fill=(255, 255, 0, 255))

    # Draw cursor crosshair if inside this capture
    cx = int(round((cursor_x - offset_x) * scale))
    cy = int(round((cursor_y - offset_y) * scale))
    if 0 <= cx < img_w and 0 <= cy < img_h:
        r = 10
        draw.ellipse([(cx - r, cy - r), (cx + r, cy + r)], outline=(255, 40, 40, 240), width=2)
        draw.line([(cx - 16, cy), (cx + 16, cy)], fill=(255, 40, 40, 240), width=2)
        draw.line([(cx, cy - 16), (cx, cy + 16)], fill=(255, 40, 40, 240), width=2)

    return overlay.convert("RGB")


def _format_window_info(win: Any, active_title: str | None) -> dict[str, Any]:
    title = (getattr(win, "title", "") or "").strip()
    return {
        "title": title,
        "left": int(getattr(win, "left", 0)),
        "top": int(getattr(win, "top", 0)),
        "width": int(getattr(win, "width", 0)),
        "height": int(getattr(win, "height", 0)),
        "is_minimized": bool(getattr(win, "isMinimized", False)),
        "is_maximized": bool(getattr(win, "isMaximized", False)),
        "is_active": bool(active_title and title == active_title),
    }


def _safe_visible_windows() -> list[dict[str, Any]]:
    active_win = gw.getActiveWindow()
    active_title = getattr(active_win, "title", None) if active_win else None
    results: list[dict[str, Any]] = []
    for win in gw.getAllWindows():
        title = (getattr(win, "title", "") or "").strip()
        if not title:
            continue
        if getattr(win, "width", 0) <= 0 or getattr(win, "height", 0) <= 0:
            continue
        results.append(_format_window_info(win, active_title))
    return results


def _bring_window_to_front(win: Any) -> None:
    """Restore and focus a pygetwindow window reliably on Windows."""
    if getattr(win, "isMinimized", False):
        win.restore()
        time.sleep(0.15)
    hwnd = getattr(win, "_hWnd", None)
    if os.name == "nt" and hwnd:
        # SW_RESTORE = 9 if iconic
        if ctypes.windll.user32.IsIconic(hwnd):
            ctypes.windll.user32.ShowWindow(hwnd, 9)
        ctypes.windll.user32.SetForegroundWindow(hwnd)
        return
    try:
        win.activate()
    except Exception as exc:
        if "Error code from Windows: 0" not in str(exc):
            raise


def _resolve_save_path(save_name: str) -> Path:
    """Resolve screenshot filename inside screenshots/ without path traversal."""
    clean_name = Path(save_name or "latest.png").name
    if not clean_name.lower().endswith(".png"):
        clean_name = f"{clean_name}.png"
    SCREENSHOTS_DIR.mkdir(parents=True, exist_ok=True)
    return SCREENSHOTS_DIR / clean_name


@mcp.tool(annotations=READ_ONLY_ANNOTATIONS)
def get_screen_info() -> str:
    """Get screen resolution, monitor bounds, mouse cursor coordinates, and open windows."""
    width, height = _screen_size()
    cursor = pyautogui.position()
    with mss.MSS() as sct:
        monitors = [dict(mon) for mon in sct.monitors]
    active_win = gw.getActiveWindow()
    payload = {
        "primary_screen": {"width": width, "height": height},
        "monitors": monitors,
        "cursor": {"x": int(cursor.x), "y": int(cursor.y)},
        "active_window": getattr(active_win, "title", None) if active_win else None,
        "open_windows": _safe_visible_windows(),
    }
    return json.dumps(payload, ensure_ascii=False, indent=2)


@mcp.tool(annotations=READ_ONLY_ANNOTATIONS)
def list_windows(filter_text: str = "") -> str:
    """List visible Windows application windows, optionally filtered by title substring."""
    needle = filter_text.strip().lower()
    windows = _safe_visible_windows()
    if needle:
        windows = [w for w in windows if needle in w["title"].lower()]
    return json.dumps({"count": len(windows), "windows": windows}, ensure_ascii=False, indent=2)


def _grab_monitor_image(monitor_index: int) -> tuple[Image.Image, dict[str, int]]:
    """Capture monitor image via mss, falling back to PIL ImageGrab if GDI BitBlt fails."""
    with mss.MSS() as sct:
        if monitor_index < 0 or monitor_index >= len(sct.monitors):
            raise ValueError(
                f"Invalid monitor_index {monitor_index}; available: 0..{len(sct.monitors) - 1}."
            )
        monitor = dict(sct.monitors[monitor_index])
        try:
            raw = sct.grab(monitor)
            return Image.frombytes("RGB", raw.size, raw.bgra, "raw", "BGRX"), monitor
        except Exception as mss_err:
            try:
                if monitor_index == 0:
                    grabbed = ImageGrab.grab(all_screens=True)
                else:
                    bbox = (
                        int(monitor["left"]),
                        int(monitor["top"]),
                        int(monitor["left"]) + int(monitor["width"]),
                        int(monitor["top"]) + int(monitor["height"]),
                    )
                    grabbed = ImageGrab.grab(bbox=bbox, all_screens=True)
                return grabbed.convert("RGB"), monitor
            except Exception as grab_err:
                raise RuntimeError(
                    "Desktop capture failed (screen may be locked or running inside an isolated "
                    f"Windows desktop session). mss={mss_err}; ImageGrab={grab_err}"
                ) from grab_err


@mcp.tool(annotations=READ_ONLY_ANNOTATIONS)
def capture_screenshot(
    monitor_index: int = 1,
    with_grid: bool = True,
    grid_step: int = 100,
    save_name: str = "latest.png",
) -> list[MCPImage | str]:
    """Capture the desktop screen (optionally with coordinate grid) and return image + metadata."""
    img, monitor = _grab_monitor_image(monitor_index)
    raw_w, raw_h = img.size
    scale = min(1.0, 1920.0 / raw_w) if raw_w > 1920 else 1.0
    if scale < 1.0:
        img = img.resize((int(round(raw_w * scale)), int(round(raw_h * scale))), Image.Resampling.LANCZOS)

    cursor = pyautogui.position()
    if with_grid:
        img = _draw_coordinate_grid(
            img=img,
            offset_x=int(monitor["left"]),
            offset_y=int(monitor["top"]),
            cursor_x=int(cursor.x),
            cursor_y=int(cursor.y),
            scale=scale,
            step=grid_step,
        )

    out_path = _resolve_save_path(save_name)
    img.save(out_path, format="PNG", optimize=True)

    active_win = gw.getActiveWindow()
    metadata = {
        "saved_path": str(out_path),
        "monitor_index": monitor_index,
        "monitor_bounds": {
            "left": int(monitor["left"]),
            "top": int(monitor["top"]),
            "width": raw_w,
            "height": raw_h,
        },
        "image_size": {"width": img.width, "height": img.height},
        "cursor": {"x": int(cursor.x), "y": int(cursor.y)},
        "active_window": getattr(active_win, "title", None) if active_win else None,
        "grid_enabled": with_grid,
        "coordinate_note": "Grid labels show actual screen (x, y) coordinates for mouse_click.",
    }
    _log_action("capture_screenshot", {"monitor_index": monitor_index, "with_grid": with_grid}, "ok")
    return [MCPImage(path=out_path), json.dumps(metadata, ensure_ascii=False, indent=2)]


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def mouse_click(x: int, y: int, button: str = "left", clicks: int = 1) -> str:
    """Move mouse cursor to screen coordinates (x, y) and click."""
    btn = button.strip().lower()
    if btn not in VALID_BUTTONS:
        raise ValueError(f"Unsupported button '{button}'. Choose from {sorted(VALID_BUTTONS)}.")
    if clicks < 1 or clicks > 3:
        raise ValueError("clicks must be between 1 and 3.")
    tx, ty = _validate_coordinates(x, y)
    params = {"x": tx, "y": ty, "button": btn, "clicks": clicks}

    def _run() -> dict[str, Any]:
        pyautogui.moveTo(tx, ty, duration=0.18)
        pyautogui.click(x=tx, y=ty, clicks=clicks, interval=0.08, button=btn)
        return params

    return _execute_gui_action(
        "mouse_click",
        f"Click {btn} button ({clicks}x) at ({tx}, {ty})",
        params,
        _run,
    )


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def mouse_move(x: int, y: int, duration: float = 0.2) -> str:
    """Move mouse cursor smoothly to screen coordinates (x, y)."""
    tx, ty = _validate_coordinates(x, y)
    clamped_duration = max(0.0, min(2.0, float(duration)))
    params = {"x": tx, "y": ty, "duration": clamped_duration}

    def _run() -> dict[str, Any]:
        pyautogui.moveTo(tx, ty, duration=clamped_duration)
        return params

    return _execute_gui_action("mouse_move", f"Move mouse to ({tx}, {ty})", params, _run)


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def mouse_drag(
    start_x: int,
    start_y: int,
    end_x: int,
    end_y: int,
    button: str = "left",
    duration: float = 0.35,
) -> str:
    """Click and drag from (start_x, start_y) to (end_x, end_y)."""
    btn = button.strip().lower()
    if btn not in VALID_BUTTONS:
        raise ValueError(f"Unsupported button '{button}'. Choose from {sorted(VALID_BUTTONS)}.")
    sx, sy = _validate_coordinates(start_x, start_y)
    ex, ey = _validate_coordinates(end_x, end_y)
    clamped_duration = max(0.1, min(3.0, float(duration)))
    params = {
        "start_x": sx,
        "start_y": sy,
        "end_x": ex,
        "end_y": ey,
        "button": btn,
    }

    def _run() -> dict[str, Any]:
        pyautogui.moveTo(sx, sy, duration=0.15)
        pyautogui.dragTo(ex, ey, duration=clamped_duration, button=btn)
        return params

    return _execute_gui_action(
        "mouse_drag",
        f"Drag ({sx}, {sy}) -> ({ex}, {ey}) with {btn} button",
        params,
        _run,
    )


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def scroll(clicks: int, x: int | None = None, y: int | None = None) -> str:
    """Scroll vertically (positive=up, negative=down), optionally at (x, y)."""
    if clicks == 0:
        raise ValueError("clicks cannot be 0.")
    if (x is None) != (y is None):
        raise ValueError("Provide both x and y, or neither.")
    target = _validate_coordinates(x, y) if (x is not None and y is not None) else None
    params = {"clicks": int(clicks), "x": target[0] if target else None, "y": target[1] if target else None}

    def _run() -> dict[str, Any]:
        if target:
            pyautogui.moveTo(target[0], target[1], duration=0.12)
        pyautogui.scroll(int(clicks))
        return params

    return _execute_gui_action("scroll", f"Scroll {clicks} clicks at {target or 'current position'}", params, _run)


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def type_text(text: str, press_enter: bool = False, method: str = "auto") -> str:
    """Type English, Arabic, or multi-line text into the active focused input."""
    if not text:
        raise ValueError("text cannot be empty.")
    mode = method.strip().lower()
    if mode not in {"auto", "clipboard", "keys"}:
        raise ValueError("method must be 'auto', 'clipboard', or 'keys'.")

    is_plain_ascii = all(32 <= ord(ch) <= 126 for ch in text)
    use_clipboard = mode == "clipboard" or (mode == "auto" and not is_plain_ascii)
    preview = text if len(text) <= 60 else f"{text[:57]}..."
    params = {"length": len(text), "press_enter": press_enter, "method": "clipboard" if use_clipboard else "keys"}

    def _run() -> dict[str, Any]:
        if use_clipboard:
            previous_clip: str | None = None
            try:
                previous_clip = pyperclip.paste()
            except Exception:
                previous_clip = None
            pyperclip.copy(text)
            time.sleep(0.05)
            pyautogui.hotkey("ctrl", "v")
            time.sleep(0.1)
            if previous_clip is not None:
                try:
                    pyperclip.copy(previous_clip)
                except Exception:
                    pass
        else:
            pyautogui.write(text, interval=0.02)

        if press_enter:
            pyautogui.press("enter")
        return {**params, "preview": preview}

    return _execute_gui_action("type_text", f"Type text: {preview!r}", params, _run)


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def press_key(key: str, presses: int = 1) -> str:
    """Press a keyboard key (e.g. enter, tab, esc, backspace, win, up, down)."""
    normalized = key.strip().lower()
    if not normalized:
        raise ValueError("key cannot be empty.")
    if presses < 1 or presses > 20:
        raise ValueError("presses must be between 1 and 20.")
    params = {"key": normalized, "presses": presses}

    def _run() -> dict[str, Any]:
        pyautogui.press(normalized, presses=presses, interval=0.05)
        return params

    return _execute_gui_action("press_key", f"Press key {normalized!r} ({presses}x)", params, _run)


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def press_hotkey(keys: list[str]) -> str:
    """Press a keyboard shortcut combination such as ['ctrl', 's'] or ['alt', 'tab']."""
    cleaned = [k.strip().lower() for k in keys if k.strip()]
    if len(cleaned) < 2:
        raise ValueError("Provide at least 2 keys for a hotkey combination.")
    if tuple(cleaned) in BLOCKED_HOTKEYS:
        raise ValueError(f"Blocked system hotkey combination: {cleaned}.")
    params = {"keys": cleaned}

    def _run() -> dict[str, Any]:
        pyautogui.hotkey(*cleaned)
        return params

    return _execute_gui_action("press_hotkey", f"Press hotkey {' + '.join(cleaned)}", params, _run)


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def focus_window(title_contains: str, maximize: bool = False) -> str:
    """Bring an open window matching title_contains to the foreground."""
    needle = title_contains.strip().lower()
    if not needle:
        raise ValueError("title_contains cannot be empty.")

    matches = [w for w in gw.getAllWindows() if needle in (w.title or "").lower()]
    if not matches:
        raise ValueError(f"No open window found matching '{title_contains}'.")

    win = matches[0]
    params = {"title": win.title, "maximize": maximize}

    def _run() -> dict[str, Any]:
        _bring_window_to_front(win)
        if maximize and not getattr(win, "isMaximized", False):
            win.maximize()
            time.sleep(0.15)
        return {"focused_window": _format_window_info(win, win.title)}

    return _execute_gui_action("focus_window", f"Focus window '{win.title}'", params, _run)


def _normalize_app_token(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip().lower())


def _normalize_url(raw_url: str) -> str:
    cleaned = raw_url.strip()
    lower = cleaned.lower()
    if lower in WEB_ALIASES:
        return WEB_ALIASES[lower]
    if lower.startswith(("http://", "https://", "ms-settings:", "ms-windows-store:", "file://", "mailto:")):
        return cleaned
    if re.match(r"^[a-z0-9.-]+\.(com|net|org|io|ai|edu|gov|eg|me|tv|app|dev)(/.*)?$", lower):
        return f"https://{cleaned}"
    return cleaned


def _find_registry_app_path(exe_name: str) -> str | None:
    """Resolve an executable path via Windows App Paths registry keys or well-known paths."""
    if os.name != "nt":
        return None
    candidates = [exe_name if exe_name.lower().endswith(".exe") else f"{exe_name}.exe", exe_name]
    try:
        import winreg

        for root in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            for cand in candidates:
                subkey = rf"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{cand}"
                try:
                    with winreg.OpenKey(root, subkey) as key:
                        val, _ = winreg.QueryValueEx(key, None)
                        expanded = os.path.expandvars(str(val or "")).strip().strip('"')
                        if expanded and Path(expanded).exists():
                            return expanded
                except OSError:
                    continue
    except Exception:
        pass

    base = Path(exe_name).stem.lower()
    for path_str in COMMON_EXE_PATTERNS.get(base, []):
        for match in glob.glob(path_str) or [path_str]:
            if Path(match).exists():
                return match
    return None


def _discover_shortcuts() -> list[dict[str, str]]:
    """Scan Desktop and Start Menu .lnk shortcuts on Windows."""
    if os.name != "nt":
        return []
    roots = [
        Path.home() / "Desktop",
        Path(os.environ.get("PUBLIC", r"C:\Users\Public")) / "Desktop",
        Path(os.environ.get("APPDATA", "")) / r"Microsoft\Windows\Start Menu\Programs",
        Path(os.environ.get("PROGRAMDATA", r"C:\ProgramData")) / r"Microsoft\Windows\Start Menu\Programs",
    ]
    seen: set[str] = set()
    entries: list[dict[str, str]] = []
    for root in roots:
        if not root or not root.exists():
            continue
        for lnk in root.rglob("*.lnk"):
            key = str(lnk).lower()
            if key in seen:
                continue
            seen.add(key)
            entries.append({"name": lnk.stem, "path": str(lnk), "source": "shortcut"})
    return entries


def _discover_start_apps(force_refresh: bool = False) -> list[dict[str, str]]:
    """Discover installed Windows StartApps / Store AppUserModelIDs (cached for 5 minutes)."""
    global _START_APPS_CACHE
    if os.name != "nt":
        return []
    now = time.monotonic()
    if not force_refresh and _START_APPS_CACHE and (now - _START_APPS_CACHE[0]) < 300:
        return _START_APPS_CACHE[1]

    try:
        proc = subprocess.run(
            [
                "powershell.exe",
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; "
                "Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress",
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=10,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        raw = proc.stdout.strip()
        if raw:
            parsed = json.loads(raw)
            if isinstance(parsed, dict):
                parsed = [parsed]
            apps = [
                {"name": str(item.get("Name", "")).strip(), "app_id": str(item.get("AppID", "")).strip(), "source": "start_app"}
                for item in parsed
                if isinstance(item, dict) and item.get("Name") and item.get("AppID")
            ]
            _START_APPS_CACHE = (now, apps)
            return apps
    except Exception:
        pass
    return _START_APPS_CACHE[1] if _START_APPS_CACHE else []


def _match_best_entry(needle: str, items: list[dict[str, str]]) -> dict[str, str] | None:
    clean = _normalize_app_token(needle)
    if not clean:
        return None
    for item in items:
        if _normalize_app_token(item["name"]) == clean:
            return item
    for item in items:
        if _normalize_app_token(item["name"]).startswith(clean):
            return item
    for item in items:
        if clean in _normalize_app_token(item["name"]):
            return item
    return None


def _resolve_browser_executable(browser: str) -> str | None:
    b = _normalize_app_token(browser)
    if not b:
        return None
    mapped = APP_ALIASES.get(b, b)
    found = shutil.which(mapped) or _find_registry_app_path(mapped)
    return found


def _launch_target_smart(target: str, clean_args: list[str] | None = None) -> dict[str, Any]:
    """Resolve and launch any app, website, folder, Windows Store AppID, shortcut, or executable."""
    raw = target.strip()
    norm = _normalize_app_token(raw)
    args = list(clean_args or [])

    # 1. Website alias or URL
    url_candidate = WEB_ALIASES.get(norm) or _normalize_url(raw)
    if url_candidate.startswith(("http://", "https://", "ms-settings:", "ms-windows-store:", "mailto:", "file://")):
        os.startfile(url_candidate)  # noqa: S606
        return {"target": raw, "resolved": url_candidate, "strategy": "url_or_uri", "args": args}

    # 2. Known folder / local file path
    mapped = APP_ALIASES.get(norm, raw)
    mapped_norm = _normalize_app_token(mapped)
    if norm in SPECIAL_FOLDERS and SPECIAL_FOLDERS[norm].exists():
        folder = SPECIAL_FOLDERS[norm]
        os.startfile(str(folder))  # noqa: S606
        return {"target": raw, "resolved": str(folder), "strategy": "special_folder", "args": args}
    if mapped_norm in WEB_ALIASES:
        u = WEB_ALIASES[mapped_norm]
        os.startfile(u)  # noqa: S606
        return {"target": raw, "resolved": u, "strategy": "web_alias", "args": args}
    if mapped.startswith(("ms-settings:", "ms-windows-store:")):
        os.startfile(mapped)  # noqa: S606
        return {"target": raw, "resolved": mapped, "strategy": "windows_uri", "args": args}
    if Path(mapped).exists():
        if args:
            subprocess.Popen([mapped, *args])
        else:
            os.startfile(mapped)  # noqa: S606
        return {"target": raw, "resolved": mapped, "strategy": "existing_path", "args": args}

    # 3. Direct PATH or Registry App Paths / Office executable lookup
    exe_path = shutil.which(mapped) or _find_registry_app_path(mapped) or _find_registry_app_path(raw)
    if exe_path:
        subprocess.Popen([exe_path, *args])
        return {"target": raw, "resolved": exe_path, "strategy": "app_path_or_which", "args": args}

    # 4. Desktop & Start Menu .lnk shortcuts
    shortcuts = _discover_shortcuts()
    shortcut_match = _match_best_entry(raw, shortcuts) or _match_best_entry(mapped, shortcuts)
    if shortcut_match and not args:
        os.startfile(shortcut_match["path"])  # noqa: S606
        return {"target": raw, "resolved": shortcut_match["path"], "strategy": "shortcut_lnk", "args": args}

    # 5. Windows UWP / StartApps shell:AppsFolder launcher
    start_apps = _discover_start_apps()
    app_match = _match_best_entry(raw, start_apps) or _match_best_entry(mapped, start_apps)
    if app_match and os.name == "nt":
        subprocess.Popen(["explorer.exe", f"shell:AppsFolder\\{app_match['app_id']}"])
        return {
            "target": raw,
            "resolved": f"shell:AppsFolder\\{app_match['app_id']}",
            "app_name": app_match["name"],
            "strategy": "start_apps_folder",
            "args": args,
        }

    # 6. Final OS shell start fallback
    if os.name == "nt":
        if not args:
            try:
                os.startfile(mapped)  # noqa: S606
                return {"target": raw, "resolved": mapped, "strategy": "os_startfile", "args": args}
            except OSError:
                pass
        cmd = f'start "" "{mapped}"' + (" " + " ".join(f'"{a}"' for a in args) if args else "")
        subprocess.Popen(cmd, shell=True)
        return {"target": raw, "resolved": mapped, "strategy": "cmd_start", "args": args}

    subprocess.Popen([mapped, *args])
    return {"target": raw, "resolved": mapped, "strategy": "popen", "args": args}


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def launch_app(target: str, args: list[str] | None = None) -> str:
    """Launch ANY Windows application, Office suite app, Microsoft Edge/Chrome, Store app, file/folder, or website."""
    raw_target = target.strip()
    if not raw_target:
        raise ValueError("target cannot be empty.")

    clean_args = [str(a) for a in (args or [])]
    params = {"target": raw_target, "args": clean_args}

    def _run() -> dict[str, Any]:
        result = _launch_target_smart(raw_target, clean_args)
        time.sleep(0.45)
        return result

    return _execute_gui_action("launch_app", f"Launch '{raw_target}' {clean_args or ''}".strip(), params, _run)


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def open_url(url: str, browser: str = "") -> str:
    """Open any website URL or web alias (e.g. youtube, google, chatgpt, gmail) in default browser or specified browser."""
    raw = url.strip()
    if not raw:
        raise ValueError("url cannot be empty.")
    resolved_url = _normalize_url(raw)
    if not resolved_url.startswith(("http://", "https://", "ms-settings:", "ms-windows-store:", "file://")):
        resolved_url = f"https://{resolved_url}"
    params = {"url": resolved_url, "browser": browser.strip()}

    def _run() -> dict[str, Any]:
        browser_exe = _resolve_browser_executable(browser) if browser.strip() else None
        if browser_exe:
            subprocess.Popen([browser_exe, resolved_url])
        else:
            os.startfile(resolved_url)  # noqa: S606
        time.sleep(0.45)
        return {**params, "browser_exe": browser_exe or "default"}

    return _execute_gui_action("open_url", f"Open URL '{resolved_url}'", params, _run)


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def search_web(query: str, site: str = "google", browser: str = "") -> str:
    """Search Google or YouTube directly in the browser for fast answers, videos, or lookups."""
    clean_q = query.strip()
    if not clean_q:
        raise ValueError("query cannot be empty.")
    engine = _normalize_app_token(site)
    encoded = quote_plus(clean_q)
    if engine in {"youtube", "yt", "يوتيوب"}:
        target_url = f"https://www.youtube.com/results?search_query={encoded}"
    else:
        target_url = f"https://www.google.com/search?q={encoded}"

    params = {"query": clean_q, "site": engine or "google", "url": target_url, "browser": browser.strip()}

    def _run() -> dict[str, Any]:
        browser_exe = _resolve_browser_executable(browser) if browser.strip() else None
        if browser_exe:
            subprocess.Popen([browser_exe, target_url])
        else:
            os.startfile(target_url)  # noqa: S606
        time.sleep(0.45)
        return params

    return _execute_gui_action("search_web", f"Search {engine or 'google'} for '{clean_q}'", params, _run)


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def open_path(target_path: str) -> str:
    """Open any Windows folder, special folder (Desktop, Downloads, Documents), or local file."""
    raw = target_path.strip()
    if not raw:
        raise ValueError("target_path cannot be empty.")
    norm = _normalize_app_token(raw)
    resolved = SPECIAL_FOLDERS.get(norm, Path(os.path.expandvars(raw)))
    if not resolved.exists():
        raise FileNotFoundError(f"Path not found: {resolved}")
    params = {"path": str(resolved)}

    def _run() -> dict[str, Any]:
        os.startfile(str(resolved))  # noqa: S606
        time.sleep(0.3)
        return params

    return _execute_gui_action("open_path", f"Open path '{resolved}'", params, _run)


@mcp.tool(annotations=READ_ONLY_ANNOTATIONS)
def list_installed_apps(filter_text: str = "") -> str:
    """List installed Windows StartApps and Desktop/Start Menu shortcuts, optionally filtered by keyword."""
    needle = _normalize_app_token(filter_text)
    items = _discover_shortcuts() + _discover_start_apps()
    if needle:
        items = [it for it in items if needle in _normalize_app_token(it["name"])]
    deduped: list[dict[str, str]] = []
    seen_names: set[str] = set()
    for it in items:
        key = _normalize_app_token(it["name"])
        if key not in seen_names:
            seen_names.add(key)
            deduped.append(it)
    return json.dumps({"count": len(deduped), "apps": deduped[:120]}, ensure_ascii=False, indent=2)


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def manage_window(title_contains: str, action: str = "focus") -> str:
    """Control an open window: 'focus', 'maximize', 'minimize', 'restore', or 'close'."""
    needle = _normalize_app_token(title_contains)
    act = _normalize_app_token(action)
    if not needle:
        raise ValueError("title_contains cannot be empty.")
    if act not in {"focus", "maximize", "minimize", "restore", "close"}:
        raise ValueError("action must be focus, maximize, minimize, restore, or close.")

    matches = [w for w in gw.getAllWindows() if needle in (w.title or "").lower()]
    if not matches:
        raise ValueError(f"No open window found matching '{title_contains}'.")
    win = matches[0]
    params = {"title": win.title, "action": act}

    def _run() -> dict[str, Any]:
        if act == "focus":
            _bring_window_to_front(win)
        elif act == "maximize":
            _bring_window_to_front(win)
            win.maximize()
        elif act == "minimize":
            win.minimize()
        elif act == "restore":
            win.restore()
            _bring_window_to_front(win)
        elif act == "close":
            if win.title.strip().lower() in {"program manager", "windows input experience"}:
                raise RuntimeError("Refusing to close protected Windows shell.")
            win.close()
        time.sleep(0.15)
        return params

    return _execute_gui_action("manage_window", f"{act} window '{win.title}'", params, _run)


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def control_media(command: str) -> str:
    """Control Windows system audio & media playback: volume_up, volume_down, volume_mute, play_pause, next_track, prev_track."""
    cmd_map = {
        "volume_up": ("volumeup", 4),
        "up": ("volumeup", 4),
        "volume_down": ("volumedown", 4),
        "down": ("volumedown", 4),
        "volume_mute": ("volumemute", 1),
        "mute": ("volumemute", 1),
        "play_pause": ("playpause", 1),
        "pause": ("playpause", 1),
        "play": ("playpause", 1),
        "next_track": ("nexttrack", 1),
        "next": ("nexttrack", 1),
        "prev_track": ("prevtrack", 1),
        "prev": ("prevtrack", 1),
    }
    norm = _normalize_app_token(command)
    if norm not in cmd_map:
        raise ValueError(f"Unsupported media command '{command}'.")
    key_name, repeat = cmd_map[norm]
    params = {"command": norm, "key": key_name, "presses": repeat}

    def _run() -> dict[str, Any]:
        pyautogui.press(key_name, presses=repeat, interval=0.04)
        return params

    return _execute_gui_action("control_media", f"Media control: {norm}", params, _run)


@mcp.tool(annotations=ACTION_ANNOTATIONS)
def run_powershell(command: str, cwd: str = "", timeout_sec: int = 20) -> str:
    """Execute a safe Windows PowerShell command for file, process, system, or automation tasks."""
    cmd_text = command.strip()
    if not cmd_text:
        raise ValueError("command cannot be empty.")
    for pat in DANGEROUS_PS_PATTERNS:
        if pat.search(cmd_text):
            raise ValueError("Blocked potentially catastrophic system command.")

    clamped_timeout = max(2, min(60, int(timeout_sec)))
    work_dir = cwd.strip() if cwd and Path(cwd.strip()).exists() else str(Path.home())
    params = {"cwd": work_dir, "timeout_sec": clamped_timeout, "preview": cmd_text[:120]}

    def _run() -> dict[str, Any]:
        proc = subprocess.run(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", cmd_text],
            cwd=work_dir,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=clamped_timeout,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return {
            "returncode": proc.returncode,
            "stdout": proc.stdout[:8000],
            "stderr": proc.stderr[:4000],
        }

    return _execute_gui_action("run_powershell", f"Run PowerShell: {cmd_text[:60]}", params, _run)


@mcp.tool(annotations=READ_ONLY_ANNOTATIONS)
def wait_seconds(seconds: float = 1.5) -> str:
    """Pause briefly (0.1 to 15.0 seconds) while an application or page loads."""
    clamped = max(0.1, min(15.0, float(seconds)))
    time.sleep(clamped)
    return json.dumps({"ok": True, "waited_seconds": clamped})


def main() -> None:
    """Entry point for MyAgentAI MCP server (stdio by default, or local streamable-http)."""
    parser = argparse.ArgumentParser(description="MyAgentAI Windows Desktop MCP Server")
    parser.add_argument(
        "--transport",
        choices=["stdio", "streamable-http"],
        default="stdio",
        help="MCP transport protocol (default: stdio).",
    )
    parser.add_argument("--host", default="127.0.0.1", help="Host when using streamable-http.")
    parser.add_argument("--port", type=int, default=8765, help="Port when using streamable-http.")
    args = parser.parse_args()

    if args.transport == "streamable-http":
        mcp.run(transport="streamable-http", host=args.host, port=args.port)
    else:
        mcp.run(transport="stdio")


if __name__ == "__main__":
    main()
