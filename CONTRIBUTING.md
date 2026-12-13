# Contributing to LINA AI

Thank you for your interest in contributing to **LINA AI**! Contributions that improve reliability, 3D rendering performance, Egyptian Arabic / English NLP UX, Windows automation safety, or documentation are warmly welcome.

## Development Workflow

1. **Fork & Clone** the repository:
   ```powershell
   git clone https://github.com/ahmed28e/LinaAI.git
   cd LinaAI
   ```
2. **Install Node.js dependencies:**
   ```powershell
   npm install
   ```
3. **Optional — Set up the bundled `myagentai` Python environment:**
   ```powershell
   cd myagentai
   python -m venv .venv
   .\.venv\Scripts\pip install -r requirements.txt
   cd ..
   ```
4. **Create a feature branch:**
   ```powershell
   git checkout -b feat/your-feature-name
   ```

## Quality Gates Before Opening a Pull Request

Run all offline verification checks before submitting:

```powershell
npm run lint:syntax
npm test
python -m unittest discover -s myagentai/tests -v
```

If you have a valid `GEMINI_API_KEY` in `~/.env` and `agy.exe` available locally, also run:

```powershell
npm run test:integration
```

## Coding Standards

- Keep Electron main/renderer boundaries strict (`contextIsolation: true`, `nodeIntegration: false`, expose only narrow IPC bridges in `electron/preload.js`).
- Never hardcode machine-specific paths (e.g., `C:\Users\<name>\...`) or API keys anywhere in code, tests, or docs.
- Keep `renderer/vendor/three/` self-contained if modifying Three.js post-processing imports in `renderer/index.html` and `renderer/face3d.js`.
- Follow existing conventions (`node --test` with `node:assert/strict` for JS/CJS, `unittest` for Python).
