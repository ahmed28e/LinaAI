# System Architecture — LINA AI v2.0.0

LINA AI uses a **security-isolated, 100% BYOK (Bring Your Own Key) hybrid desktop architecture** separating the Chromium WebGL/Audio renderer, Electron main orchestrator, encrypted Windows DPAPI credential vault, Gemini 4 Live + Native BYOK Agentic Engine, and Hybrid Windows Desktop Automation Engine (**Built-in Zero-Python Native Windows Engine** + optional **MyAgentAI Python MCP Server**).

## High-Level Topology

```mermaid
flowchart TB
    subgraph Renderer["Chromium Renderer (contextIsolation: true, nodeIntegration: false)"]
        Gate["🔐 First-Run BYOK API Key Gate (Live Google AI Studio Validation)"]
        UI["HUD & Bilingual Chat Drawer (index.html / app.js / styles.css)"]
        Brain3D["360° 3D AI Brain Workstation (face3d.js + Three.js v0.187.0)"]
        Audio["AudioWorklet 16kHz In / 24kHz Out + Digital Pulse Synth (audioEngine.js)"]
    end

    Preload["Preload Bridge (preload.js -> window.linaAPI)"]

    subgraph Main["Electron Main Process (main.js)"]
        Config["DPAPI Vault & Settings Manager (envConfig.js -> gemini-key.enc & settings.json)"]
        Wake["Wake Word Daemon (wakeWordService.js -> PowerShell SAPI)"]
        Live["Gemini 4 Live Bridge & Translator (geminiLiveBridge.js)"]
        Agent["BYOK Autonomous Gemini Agent (geminiAgentEngine.js)"]
        Desktop["Hybrid Desktop Bridge (myAgentAiBridge.js + nativeWindowsEngine.js)"]
        AgyOpt["Optional Local Antigravity CLI Bridge (OFF by default)"]
    end

    subgraph External["External APIs & Local Runtimes"]
        Gemini["Google Gemini API — User's Own Key (gemini-4-live / gemini-4-hydrogen / gemini-3.5-flash-lite)"]
        WinOS["Windows 10/11 Native Win32 + PowerShell (Zero Python Required)"]
        McpSrv["Optional MyAgentAI Python MCP Server (myagentai/server.py over Streamable HTTP)"]
    end

    Gate --> Preload
    UI <--> Preload
    Brain3D <--> UI
    Audio <--> UI
    Preload <--> Main

    Wake -- "WAKE_MATCH: Open Computer Lina" --> Main
    Config --> Live
    Config --> Agent
    Live <--> Gemini
    Agent <--> Gemini
    Live -- "12 Non-Blocking Tools" --> Desktop
    Agent -- "13 Desktop & Workspace Tools" --> Desktop
    Desktop -- "Zero-Dependency Built-In" --> WinOS
    Desktop -- "If Python + MCP Present" --> McpSrv
```

---

## Layer Breakdown

### 1. Security-Isolated Renderer (`renderer/`)
- **`index.html` & `styles.css`:** Frameless window shell (`1240x820`, min `920x640`) enforcing strict Content Security Policy (`default-src 'self' 'unsafe-inline' blob:`), loading vendored Three.js ES modules via `<script type="importmap">`. Features the mandatory **First-Run BYOK Onboarding Gate** cleanly positioned below the `46px` draggable window titlebar so window controls always remain accessible.
- **`face3d.js` (`CyberFaceScene`):** Procedural dual-hemisphere cerebrum, cerebellum, and brainstem (`65K` / `120K` / `210K` nodes), GLSL cortical fold shaders, synaptic flares, 4 gyroscopic telemetry rings, 8 orbiting drones, 32 PCB traces, holographic radar floor, and `UnrealBloomPass` with automatic background pause (`setPaused(true)`).
- **`audioEngine.js` (`AudioEngine`):** 16 kHz mono Int16 PCM `AudioWorklet` mic capture, 24 kHz gapless PCM playback with instant barge-in interruption, live spectrum visualizer, and auto-ducking digital neural pulse synthesizer.

### 2. Preload & IPC Contract (`electron/preload.js`)
- Exposes `window.linaAPI` strictly via `contextBridge.exposeInMainWorld`.
- Raw API keys **never** cross back from main to renderer — only `{ hasApiKey, source, encrypted, maskedKey }` is returned.
- External browser launches (`lina:open-external-url`) are strictly allowlisted to official Google AI Studio and GitHub repository URLs.

### 3. Main Process, Encrypted Vault & Hybrid Engines (`electron/`)
- **`envConfig.js`:**
  - Encrypts user API keys using Electron `safeStorage` (**Windows DPAPI**) stored in `userData/gemini-key.enc`.
  - Validates entered keys live against Google's `v1beta` `models.list` endpoint (zero generation token cost) before persisting.
  - Manages versioned `settings.json` (`settingsVersion: 4`) defaulting to `gemini-4-live`, `gemini-4-hydrogen`, `thinkingLevel: 'minimal'`, `enableAntigravity: false`, and `launchAtStartup: false`.
- **`geminiLiveBridge.js` (`GeminiLiveBridge`):**
  - Connects to **`gemini-4-live`** (`v1beta`) with `Modality.AUDIO`, prebuilt voices (`Aoede`, `Leda`, `Kore`, `Zephyr`, `Puck`), bidirectional transcription, sliding-window context compression, session resumption, `serverContent.interactionStatus` tracking, graceful `1008` inactivity standby recovery, and Egyptian-Arabic HUD translation (`gemini-3.5-flash-lite` with `gemini-4-hydrogen` fallback).
- **`geminiAgentEngine.js` (`GeminiAgentEngine`):**
  - 100% BYOK multi-step autonomous tool-calling agent (`gemini-4-hydrogen` or `gemini-4-neon`, up to 8 steps) billed strictly to the user's own Google Gemini API key, supporting desktop actions, multimodal screenshot vision, and workspace-confined file read/write tools.
- **`nativeWindowsEngine.js` & `myAgentAiBridge.js`:**
  - Automatically connects to Python `myagentai/server.py` (Streamable HTTP MCP) when a ready Python environment exists, and seamlessly falls back to the built-in zero-dependency **`NativeWindowsEngine`** (all 20 desktop tools + safety guardrails + JSONL audit log) on fresh Windows PCs without Python.
- **`wakeWordService.js` (`WakeWordService`):**
  - Local offline Windows `.NET System.Speech.Recognition` listener matching `"Open Computer Lina"` (plus phonetic variants `Leena`/`Lena`/`Lyna`) while rejecting decoy chatter.
