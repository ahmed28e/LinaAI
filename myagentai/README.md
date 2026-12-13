# MyAgentAI — Windows Desktop & GUI MCP Server

Local **Model Context Protocol (MCP)** server (`server.py`) enabling **LINA AI** and **Antigravity** to inspect the Windows screen, manage open windows, launch installed apps/URLs/folders, control system audio/media, execute guarded PowerShell commands, and perform DPI-aware mouse & keyboard automation.

## Quick Setup

```powershell
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

## Run Modes

- **Stdio (default for MCP clients):**
  ```powershell
  python server.py
  ```
- **Streamable HTTP (used by LINA AI Electron Bridge):**
  ```powershell
  python server.py --transport streamable-http --host 127.0.0.1 --port 8765
  ```

## Registered Tools (20)

| Category | Tools |
| :--- | :--- |
| **Read-Only Inspection** | `get_screen_info`, `list_windows`, `capture_screenshot`, `list_installed_apps`, `wait_seconds` |
| **App, Web & Path Launch** | `launch_app`, `open_url`, `search_web`, `open_path` |
| **Window & Media Control** | `focus_window`, `manage_window`, `control_media` |
| **Input & GUI Automation** | `mouse_click`, `mouse_move`, `mouse_drag`, `scroll`, `type_text`, `press_key`, `press_hotkey` |
| **Shell Automation** | `run_powershell` |

## Safety Safeguards

- **Per-Monitor DPI Awareness V2:** Aligns screenshot grid pixels with mouse coordinates on scaled displays.
- **PyAutoGUI Fail-Safe:** Moving the mouse rapidly to any screen corner aborts active GUI calls.
- **Blocked Hotkeys & Destructive PowerShell Guard:** Rejects `ctrl+alt+del` / `win+l` and dangerous formatting/system-deletion PowerShell patterns.
- **Optional Popup Approval:** Set `MYAGENTAI_POPUP_CONFIRM=1` to require native Windows Yes/No confirmation before every action.
- **Audit Logging:** All executed actions are recorded to `logs/actions.jsonl`.

## Running Tests

```powershell
python -m unittest discover -s tests -v
```
