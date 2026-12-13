# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `2.0.x` | ✅ Actively maintained |
| `< 2.0.0` | ❌ Upgrade to `2.0.0+` |

## Security Architecture & Built-In Safeguards

1. **Zero-Shared-Quota BYOK (Bring Your Own Key) & Windows DPAPI Encryption (`electron/envConfig.js` & `electron/main.js`)**
   - **No bundled developer keys:** Release binaries (`Setup.exe` & `Portable.exe`) ship with **zero** embedded API keys, tokens, or credentials.
   - **Mandatory First-Run API Key Gate:** Every user must enter their own personal Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey). LINA validates the key live before saving and blocks all AI voice/chat/agent requests when no key is configured.
   - **OS-Level Encryption:** User API keys are encrypted locally using Electron `safeStorage` (**Windows DPAPI**, bound to the local Windows user account) inside Electron `userData/gemini-key.enc`.
   - **Strict Renderer Isolation:** Chromium runs with `contextIsolation: true`, `nodeIntegration: false`, and a strict `Content-Security-Policy` in `renderer/index.html`. Raw API keys never cross IPC to the renderer DOM (only a masked preview and boolean status are returned).
   - **No Automatic Antigravity Usage:** Optional local Antigravity CLI bridging is strictly **disabled by default** (`enableAntigravity: false`), preventing accidental invocation or third-party quota sharing.

2. **Windows Desktop Automation Guardrails (`electron/nativeWindowsEngine.js` & `myagentai/server.py`)**
   - **Blocked System Hotkeys:** Dangerous combinations (`ctrl+alt+delete`, `ctrl+alt+del`, `win+l`) are rejected before execution.
   - **PowerShell Destructive Command Screening:** Patterns including `Format-Volume`, `Clear-Disk`, `diskpart`, `bcdedit`, `cipher /w`, `Stop-Computer`, `Restart-Computer`, `shutdown /s /r`, and recursive root/System32 deletes are blocked.
   - **URL Scheme Allowlist:** External links opened from the renderer are restricted to whitelisted `https://` domains; `open_url` rejects `javascript:` and `file:` schemes.
   - **Workspace Path Traversal Protection:** File tools in `electron/geminiAgentEngine.js` strictly confine reads/writes inside the configured `workingDirectory`; screenshot saves strip paths via `path.basename`.
   - **Audit Trail & Emergency Stop:** Every desktop action is recorded locally in `actions.jsonl`, and the **Emergency Stop** button / tray menu terminates active tasks immediately.

3. **Background Wake Word Privacy (`electron/wakeWordService.js`)**
   - Passive wake-word recognition uses local Windows `.NET System.Speech.Recognition` with an exclusive phrase grammar (`Open Computer Lina`) and decoy-word rejection — **zero audio is streamed to cloud APIs while LINA is sleeping in the tray**.

## Reporting a Vulnerability

If you discover a security vulnerability, **do not open a public issue** with exploit details or exposed secrets. Report it privately:

- **Email:** [ahmedabdlfattah.ai@gmail.com](mailto:ahmedabdlfattah.ai@gmail.com)
- Include a clear description, reproduction steps, and affected file(s).
