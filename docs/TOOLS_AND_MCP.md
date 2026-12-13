# Tools, Intent Routing & Hybrid Execution Reference (`v2.0.0`)

LINA AI executes all desktop and file capabilities using the user's own **Google Gemini API key (BYOK)** through a **two-tier hybrid strategy**:

- **Fast Direct Dispatch:** App launches, website URLs, YouTube/Google searches, folder openings, media keys, window management, keyboard actions, and screen inspection execute directly via the **Hybrid Desktop Engine** (`MyAgentAI` Python MCP when installed, or the built-in zero-dependency **Native Windows Engine** on any fresh Windows PC).
- **Autonomous Multi-Step Agent (`GeminiAgentEngine`):** Complex multi-step desktop workflows, visual screenshot inspection, and safe workspace file read/write tasks run through LINA's native **BYOK Gemini Agent** (`gemini-4-hydrogen` / `gemini-4-neon`) billed strictly to the user's own Google Gemini API key. *(Optional local Antigravity CLI bridging is strictly disabled by default and opt-in only for power users.)*

---

## 1. Gemini 4 Live Function Declarations (12 Non-Blocking Tools)

Defined in `electron/geminiLiveBridge.js` (`buildToolDeclarations`):

| Tool Name | Parameters | Purpose |
| :--- | :--- | :--- |
| `launch_windows_app` | `app_name` (required) | Opens any installed Windows program, Office suite app, browser, Store app, or Arabic/English alias |
| `open_website_url` | `url` (required), `browser` | Opens any `http`/`https` website URL or alias in the default or specified browser |
| `search_youtube_or_google` | `query` (required), `site`, `browser` | Searches YouTube or Google directly in the browser |
| `open_windows_folder_or_file` | `path` (required) | Opens Desktop, Downloads, Documents, Pictures, or any Windows file/folder path |
| `list_installed_windows_apps` | `filter` | Lists installed Windows StartApps and Desktop/Start Menu `.lnk` shortcuts |
| `control_windows_or_media` | `kind` (`window`/`media`), `command` (required), `window_title` | Focuses, maximizes, minimizes, restores, or closes windows; controls system volume & playback |
| `run_windows_powershell` | `command` (required) | Executes safety-screened PowerShell commands for OS diagnostics, files, or automation |
| `inspect_screen_or_windows` | `mode` (`windows`/`screen`/`screenshot`), `filter` | Inspects open windows, screen bounds, or captures a desktop screenshot |
| `type_or_press_keys` | `mode` (`text`/`key`/`hotkey`), `value`, `keys[]`, `press_enter` | Types Arabic/English text (clipboard-preserving) or sends keyboard keys/hotkeys |
| `execute_deep_agent_task` | `task` (required), `working_directory` | Delegates multi-step reasoning, visual UI workflows, or workspace file tasks to the BYOK Gemini Agent |
| `emergency_stop_agents` | *(none)* | Immediately aborts all active desktop and agent tasks |
| `sleep_to_background` | *(none)* | Hides HUD to the system tray and starts local offline `"Open Computer Lina"` wake listening |

---

## 2. Hybrid Desktop Engine Tools (20 Tools — Built-In Native Windows + Python MCP)

Implemented natively in `electron/nativeWindowsEngine.js` (zero Python required) and mirrored in `myagentai/server.py` (Python MCP Server):

### Read-Only Inspection Tools
- `get_screen_info()` — Monitor bounds, cursor `(x, y)`, and display metadata.
- `list_windows(filter_text="")` — Visible desktop windows filtered by partial title.
- `capture_screenshot(...)` — Captures primary monitor PNG with automatic LINA HUD hide/restore.
- `list_installed_apps(filter_text="")` — Scans StartApps / shortcuts (5-minute cache).
- `wait_seconds(seconds=1.5)` — Bounded wait (`0.1s` to `15.0s`).

### Application, Web & File Launchers
- `launch_app(target)` — Arabic/English alias map (`word`/`وورد`, `excel`/`إكسيل`, `msedge`/`إيدج`, `whatsapp`/`واتساب`, `vscode`, etc.), UWP StartApps, and `.lnk` shortcut resolution.
- `open_url(url, browser="")` — Strict `http`/`https` URL & web alias launcher (`youtube`/`يوتيوب`, `google`/`جوجل`, `gmail`, `chatgpt`, `gemini`, `github`, etc.).
- `search_web(query, site="google", browser="")` — Direct Google or YouTube search.
- `open_path(target_path)` — Opens Windows special folders (`desktop`/`الديسكتوب`, `downloads`/`التنزيلات`, `documents`/`المستندات`, etc.) or local paths.

### Window, Media & Guarded Shell Control
- `focus_window(title_contains, maximize=False)` — Brings matching window to foreground cleanly via Win32 `SetForegroundWindow`.
- `manage_window(title_contains, action="focus")` — `focus`, `maximize`, `minimize`, `restore`, or `close` (protects Windows shell processes).
- `control_media(command)` — `volume_up`, `volume_down`, `volume_mute`, `play_pause`, `next_track`, `prev_track`.
- `run_powershell(command, timeout_sec=20)` — Hidden UTF-8 PowerShell with destructive command screening (`Format-Volume`, `Clear-Disk`, `diskpart`, `bcdedit`, `cipher /w`, `shutdown`, recursive System32 deletes blocked).

### GUI & Keyboard Automation
- `mouse_click`, `mouse_move`, `mouse_drag`, `scroll` — Virtual-screen bounds-checked Win32 pointer actions.
- `type_text(text, press_enter=False)` — Unicode/Arabic-safe clipboard paste preserving existing clipboard text.
- `press_key(key, presses=1)` — Bounded single key execution (`1`–`20` presses).
- `press_hotkey(keys)` — Keyboard chord execution rejecting `ctrl+alt+delete`, `ctrl+alt+del`, and `win+l`.

### Workspace File Tools (`electron/geminiAgentEngine.js`)
- `list_workspace_files`, `read_workspace_file` (45 KB cap), `write_workspace_file` — Strictly confined inside the user's configured `workingDirectory` with path-traversal protection.
