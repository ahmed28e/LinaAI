# Development, Testing & Release Packaging Guide (`v2.0.0`)

## 1. Local Development Setup

### Prerequisites
- **Windows 10 / 11 (x64)**
- **Node.js** `20+` (verified on `v24.19.0`)
- **Personal Google Gemini API Key** ([Google AI Studio](https://aistudio.google.com/apikey)) — entered inside the First-Run Onboarding Gate (encrypted via Windows DPAPI) or set via `GEMINI_API_KEY` during local dev/CI
- **Optional:** Python `3.10+` only if you want to develop/test the standalone `myagentai/` Python MCP Server backend *(end users do not need Python thanks to the built-in `NativeWindowsEngine`)*

### Install & Run

```powershell
# 1. Install Electron & Node dependencies
npm install

# 2. Launch LINA AI desktop application
npm start
```

Optional Python MCP setup (for Python MCP tests / standalone MCP server):
```powershell
cd myagentai
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
cd ..
```

---

## 2. Testing & Verification Matrix

| Command | Scope | Requires Live API Key? |
| :--- | :--- | :--- |
| `npm run lint:syntax` | Validates JS/CJS syntax across `electron/`, `renderer/`, `scripts/`, `tests/` | No |
| `npm test` | Runs deterministic offline unit tests (`tests/unit.test.cjs` — DPAPI vault, live key validator mocks, Native Windows guardrails, BYOK Gemini Agent loop, Gemini 4 Live declarations, secret scan) | No |
| `npm run test:py` | Runs Python `unittest` suite for `myagentai/server.py` (9 tests) | No |
| `npm run test:integration` | Runs live end-to-end tests (`tests/test_bridges.cjs`) against real `gemini-4-live` and desktop tools | Yes (`GEMINI_API_KEY`) |

---

## 3. Visual Smoke Captures (`--smoke-out`)

LINA AI includes built-in smoke-capture CLI flags that isolate `userData` inside a temporary directory, capture a live PNG screenshot, report any console errors (`SMOKE_ERRORS`), and exit cleanly:

```powershell
# Capture the First-Run BYOK API Key Onboarding Gate
npx electron . --smoke-onboarding --smoke-out=docs/assets/lina-byok-onboarding.png

# Capture the 3D Holographic Brain HUD
npx electron . --smoke-out=docs/assets/lina-hud-preview.png
```

---

## 4. Building Official Windows Release Artifacts

`scripts/build-installer.cjs` executes a resilient 5-step release pipeline:

1. `npx electron-builder --win dir -c.win.signAndEditExecutable=false`
2. Applies `build/icon.ico` and PE version metadata (`v2.0.0`) via `editWindowsResources` with retry backoff (`15` attempts).
3. Packages `dist/win-unpacked` into the NSIS Windows Setup installer (`dist/LINA-AI-Setup-2.0.0.exe` + `.blockmap`) using `build/installer.nsh`.
4. Packages `dist/win-unpacked` into the Zero-Install Standalone Portable Edition (`dist/LINA-AI-Portable-2.0.0.exe`).
5. Computes cryptographic SHA-256 verification hashes into `dist/SHA256SUMS.txt`.

```powershell
npm run dist
```
