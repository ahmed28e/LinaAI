# Changelog

All notable changes to **LINA AI** are documented in this file.

## [2.0.0] — 2026-12-13

### Added
- **Mandatory First-Run BYOK (Bring Your Own Key) Onboarding Gate (`renderer/index.html`, `renderer/app.js`, `renderer/styles.css`):**
  - Guides every user to connect their own personal Google Gemini API key from Google AI Studio (`aistudio.google.com/apikey`), validates keys live with zero token generation cost (`models.list`), displays clear localized diagnostics for invalid/quota errors, and supports one-click key sign-out/reset from Settings.
- **Windows DPAPI Encrypted Local Credential Vault (`electron/envConfig.js`):**
  - Stores user-entered Gemini API keys encrypted with Electron `safeStorage` (`userData/gemini-key.enc`) bound to the local Windows user account; never bundles or leaks plaintext keys.
- **100% BYOK Autonomous Gemini Agent Engine (`electron/geminiAgentEngine.js`):**
  - Native multi-step function-calling engine powered exclusively by the user's own Google Gemini API key (`gemini-4-hydrogen` / `gemini-4-neon`), supporting 13 desktop & safe workspace tools plus multimodal desktop screenshot vision — completely eliminating any dependency on Antigravity CLI or shared developer tokens.
- **Zero-Dependency Built-In Native Windows Desktop Engine (`electron/nativeWindowsEngine.js`):**
  - Full 20-tool Windows automation fallback (Arabic/English app & web aliases, window & media controls, DPI-aware screen inspection & screenshots, Unicode-safe clipboard typing, guarded PowerShell, blocked dangerous hotkeys, JSONL audit trail) so downloaded GitHub Release binaries work 100% out-of-the-box without requiring Python installation.
- **Standalone Portable `.exe` & SHA256 Checksums Packaging (`scripts/build-installer.cjs` & `.github/workflows/release.yml`):**
  - Release builds now produce `LINA-AI-Setup-2.0.0.exe`, `LINA-AI-Portable-2.0.0.exe`, and `SHA256SUMS.txt`.

### Changed
- **Upgraded Live Voice Core to `gemini-4-live` (`electron/geminiLiveBridge.js`):**
  - Migrated from legacy `gemini-3.8-live` to unified `gemini-4-live` (`v1beta`), supporting both ultra-fast `minimal` mode (>3x faster Time to First Audio) and background reasoning (`low`/`medium`/`high`) with compliant `serverContent.interactionStatus` tracking and graceful `1008` inactivity standby recovery.
- **Strict Opt-In for Local Antigravity CLI:**
  - Disabled `enableAntigravity` by default (`settingsVersion: 4`) so regular users never hit `agy.exe ENOENT` and zero third-party Antigravity tokens are ever touched.
- **Respectful Default Startup:**
  - Changed `launchAtStartup` default to `false` (opt-in via Settings or System Tray).

---

## [1.3.1] — 2026-12-07

### Added
- Bundled companion **MyAgentAI** MCP server (`myagentai/`), offline unit tests, CI/Release workflows, and comprehensive bilingual documentation.

## [1.3.0] — 2026-12-04

### Added
- 360° 3D AI Brain Workstation (`renderer/face3d.js`), bilingual voice HUD (`renderer/audioEngine.js`), exclusive `"Open Computer Lina"` Windows SAPI wake word, and Windows NSIS installer.
