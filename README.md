<div align="center">

  <!-- Self-Hosted Cyber Hero Banner -->
  <img src="docs/assets/banner.svg" width="100%" alt="LINA AI v2.0.0 — 360° Holographic Neural Workstation Banner" />

  <br/><br/>

  <!-- Verified Status & Tech Badges -->
  <p>
    <a href="https://github.com/ahmed28e/LinaAI/releases/latest"><img src="https://img.shields.io/badge/Download-v2.0.0_Release-00E5FF?style=for-the-badge&logo=github&logoColor=white" alt="Download Latest Release" /></a>
    <a href="https://aistudio.google.com/apikey"><img src="https://img.shields.io/badge/Powered_By-Gemini_4_Live_(BYOK)-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Gemini 4 Live BYOK" /></a>
    <a href="#-النسخة-العربية-الكاملة"><img src="https://img.shields.io/badge/Docs-النسخة_العربية-8B5CF6?style=for-the-badge" alt="Arabic Documentation" /></a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Tests-18_Passing-10B981?style=flat-square" alt="18 Automated Tests Passing" />
    <img src="https://img.shields.io/badge/Version-2.0.0-00E5FF?style=flat-square" alt="Version 2.0.0" />
    <img src="https://img.shields.io/badge/License-MIT-10B981?style=flat-square" alt="MIT License" />
    <img src="https://img.shields.io/badge/Platform-Windows_10_%2F_11_x64-0078D6?style=flat-square" alt="Windows 10/11 x64" />
    <img src="https://img.shields.io/badge/Electron-45.6-47848F?style=flat-square&logo=electron&logoColor=white" alt="Electron 45.6" />
    <img src="https://img.shields.io/badge/Three.js-0.187-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js 0.187" />
    <img src="https://img.shields.io/badge/API_Key-100%25_BYOK_(DPAPI)-10B981?style=flat-square" alt="100% BYOK DPAPI Encrypted" />
    <img src="https://img.shields.io/badge/Desktop_Engine-Zero_Python_Required-8B5CF6?style=flat-square" alt="Zero Python Required" />
  </p>

  <p>
    <a href="#-download--quick-start-windows">⬇️ Download Release</a> •
    <a href="#-bring-your-own-key-byok--privacy">🔐 BYOK Security</a> •
    <a href="#-live-visual-showcase">📸 Screenshots</a> •
    <a href="#-what-lina-ai-can-do">✨ Capabilities</a> •
    <a href="docs/ARCHITECTURE.md">🏛️ Architecture</a> •
    <a href="docs/TOOLS_AND_MCP.md">🧰 20+ Tools</a> •
    <a href="#-النسخة-العربية-الكاملة">🇪🇬 العربية</a>
  </p>

</div>

---

## 🌟 What is LINA AI?

**LINA AI** is a next-generation, open-source **Windows Desktop AI Assistant** that combines a **360° audio-reactive 3D Holographic Brain HUD (Three.js)** with **real-time bidirectional Gemini 4 Live voice streaming**, **Egyptian Arabic & English understanding**, a **private offline wake-word listener (`"Open Computer Lina"`)**, and **full Windows OS & app automation** — running **100% on your own personal Google Gemini API key (BYOK)** with **zero Python setup required**.

> [!IMPORTANT]
> **🔐 100% Personal API Key (BYOK) Architecture:** LINA AI **never** ships with hardcoded developer keys and **never** consumes anyone else's Antigravity or Google quota. On first launch, LINA guides you to enter **your own free Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey), validates it live, and encrypts it locally on your Windows PC using **Windows DPAPI (`safeStorage`)**.

---

## ⬇️ Download & Quick Start (Windows)

Anyone can install and run **LINA AI** in under 60 seconds — **no coding, no Python, and no terminal required**:

### Option A: Official GitHub Releases *(Recommended for All Users)*

Go to the **[Releases Page](https://github.com/ahmed28e/LinaAI/releases/latest)** and pick your preferred package:

| Release Artifact | Best For | Requirements |
| :--- | :--- | :--- |
| **`LINA-AI-Setup-2.0.0.exe`** | Standard Windows Installer (Desktop shortcut, Start Menu, clean Uninstaller) | Windows 10 / 11 (x64) |
| **`LINA-AI-Portable-2.0.0.exe`** | Zero-install Standalone Portable Edition — double-click and run directly, no installation | Windows 10 / 11 (x64) |
| **`SHA256SUMS.txt`** | Cryptographic SHA-256 verification hashes for both downloads | Optional integrity check |

### 3-Step First-Run Setup

1. **Install & Launch** `LINA AI` from Desktop or Start Menu.
2. **Enter Your Own Google Gemini API Key** in the First-Run Gate:
   - Click **"فتح Google AI Studio للحصول على مفتاح API"** (opens [`aistudio.google.com/apikey`](https://aistudio.google.com/apikey) in your browser).
   - Create a free personal key (`AIza...`), paste it into LINA, and click **Verify & Launch**.
3. **Talk or Type Naturally** — speak in **Egyptian Arabic or English**, press the glowing center Voice Orb, or minimize LINA to the System Tray and wake her hands-free by saying **`"Open Computer Lina"`** (or pressing `Ctrl + Shift + L`).

---

## 📸 Live Visual Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <b>🧠 360° 3D Holographic Brain HUD</b><br/><br/>
      <img src="docs/assets/lina-hud-preview.webp" alt="LINA AI 360° 3D Holographic Neural Workstation HUD" width="100%" />
      <br/><sub><i>Real-time Three.js 210K-node neural cloud, gyroscopic rings, FFT audio spectrum &amp; live Arabic subtitles</i></sub>
    </td>
    <td width="50%" align="center">
      <b>🔐 Mandatory First-Run BYOK API Key Gate</b><br/><br/>
      <img src="docs/assets/lina-byok-onboarding.png" alt="LINA AI First-Run BYOK Google Gemini API Key Gate" width="100%" />
      <br/><sub><i>Live Google API verification, 1-click AI Studio link &amp; local Windows DPAPI encryption</i></sub>
    </td>
  </tr>
</table>

---

## ✨ What LINA AI Can Do

| Capability | What Users Actually Experience | Implementation |
| :--- | :--- | :--- |
| **🎙️ Real-Time Voice (`Gemini 4 Live`)** | Talk naturally in **Egyptian Arabic (`العامية المصرية`) or English**. LINA responds aloud in crisp 24 kHz English with instant barge-in interruption while displaying live warm Egyptian-Arabic subtitles and chat history. | [`electron/geminiLiveBridge.js`](electron/geminiLiveBridge.js) |
| **🧠 360° Audio-Reactive 3D Brain HUD** | Up to `210,000` cortical point-cloud nodes (dual-hemisphere cerebrum, cerebellum & brainstem), GLSL fold shaders, synaptic flares, 4 gyroscopic telemetry rings, 32 PCB traces, `UnrealBloom`, and automatic background GPU sleep. | [`renderer/face3d.js`](renderer/face3d.js) |
| **🤖 Autonomous BYOK Multi-Step Agent** | Type or speak complex multi-step requests (create/edit workspace files, inspect the desktop visually via screenshots, chain multiple actions) powered **100% by your own Google Gemini API key** (`gemini-4-hydrogen` / `gemini-4-neon`). | [`electron/geminiAgentEngine.js`](electron/geminiAgentEngine.js) |
| **🖥️ 20-Tool Windows Control (Zero Python Needed!)** | Open **any app** (Excel, Word, PowerPoint, Edge, Chrome, WhatsApp, VS Code, Spotify, Store apps), search **YouTube & Google**, open folders (`Desktop`, `Downloads`, `Documents`), control **volume/media/windows**, type Arabic/English text, capture screenshots, and run guarded PowerShell — works out-of-the-box via the built-in **Native Windows Engine** (and automatically upgrades to Python MyAgentAI MCP when installed). | [`electron/nativeWindowsEngine.js`](electron/nativeWindowsEngine.js), [`electron/myAgentAiBridge.js`](electron/myAgentAiBridge.js), [`myagentai/server.py`](myagentai/server.py) |
| **🌙 Private Offline Wake Word** | Minimize to System Tray to pause 3D rendering and cloud streaming. Local Windows `.NET System.Speech.Recognition` listens offline exclusively for **`"Open Computer Lina"`** (ignoring decoys like `"Hey Lina"`). | [`electron/wakeWordService.js`](electron/wakeWordService.js) |
| **🛡️ Enterprise-Grade Guardrails** | Windows DPAPI key encryption (`safeStorage`), strict renderer isolation (`contextIsolation: true`), blocked destructive PowerShell commands (`Format-Volume`, `diskpart`, `shutdown`) & dangerous hotkeys (`Ctrl+Alt+Del`, `Win+L`), workspace path-traversal protection, local JSONL audit logs, and an instant **Emergency Stop** button. | [`electron/envConfig.js`](electron/envConfig.js), [`SECURITY.md`](SECURITY.md) |

---

## 🔐 Bring Your Own Key (BYOK) & Privacy

| Security Guarantee | How LINA AI Enforces It |
| :--- | :--- |
| **Zero Bundled Keys** | Automated unit tests scan every source file to guarantee zero hardcoded keys, tokens, or developer paths. |
| **Live Verification Before Launch** | Every entered key is verified directly against Google's `v1beta` metadata endpoint (`models.list`, **zero generation token cost**) with clear Arabic & English error feedback. |
| **Windows DPAPI Encryption** | Keys are encrypted via Electron `safeStorage.encryptString()` tied to your local Windows account (`userData/gemini-key.enc`) — never stored in plaintext and never sent back to the browser DOM. |
| **Zero Shared Antigravity Quota** | Optional local Antigravity CLI bridging is **strictly disabled by default** (`enableAntigravity: false`). All voice, chat, translation, and multi-step desktop tasks run exclusively on the user's own Gemini API key. |
| **One-Click Sign Out** | Click **⚙ Settings → حذف المفتاح / تسجيل الخروج** anytime to wipe the local encrypted vault and switch keys. |

---

## 🏛️ System Architecture (`v2.0.0`)

```mermaid
flowchart TB
    User["👤 Windows User (Voice / Text / Wake Phrase)"] --> Gate["🔐 First-Run BYOK API Key Gate (Live Validation)"]
    Gate --> Vault["🛡️ Windows DPAPI Vault (safeStorage -> userData/gemini-key.enc)"]
    Vault --> Live["🎙️ Gemini 4 Live Bridge (v1beta Audio + Egyptian Arabic Translation)"]
    Vault --> Agent["🧠 BYOK Gemini Agent Engine (gemini-4-hydrogen / neon Tool Loop)"]
    Live --> Router["⚡ Unified Desktop Tool Dispatcher"]
    Agent --> Router
    Router --> Hybrid["🖥️ Hybrid Desktop Bridge (myAgentAiBridge.js)"]
    Hybrid -- "Built-In Default (Zero Python)" --> WinNative["🪟 Native Windows Engine (20 Tools + Guardrails)"]
    Hybrid -- "When Python + MCP Ready" --> PyMCP["🐍 MyAgentAI Python MCP Server (20 Tools)"]
    Live --> HUD["🧠 Three.js 360° 3D Brain HUD + Bilingual Chat Drawer"]
```

> 📖 Dive deeper in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**, **[docs/TOOLS_AND_MCP.md](docs/TOOLS_AND_MCP.md)**, and **[SECURITY.md](SECURITY.md)**.

---

## 🛠️ For Developers: Build & Test From Source

```powershell
# 1. Clone the repository
git clone https://github.com/ahmed28e/LinaAI.git
cd LinaAI

# 2. Install Node.js & Electron dependencies (Node.js 20+ required)
npm install

# 3. Launch LINA AI in development mode
npm start

# 4. Run full verification suite
npm run lint:syntax   # JS/CJS syntax verification across all modules
npm test              # Offline deterministic unit test suite (9 suites)
npm run test:py       # Optional: MyAgentAI Python MCP unit tests (9 tests)

# 5. Build official Windows Release artifacts (Setup.exe + Portable.exe + SHA256SUMS.txt)
npm run dist
```

*(Optional)* To use the standalone Python MCP server backend during development:
```powershell
cd myagentai
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
```

---

<div dir="rtl">

## 🇪🇬 النسخة العربية الكاملة

**LINA AI (لينا — الإصدار 2.0.0)** هو مساعد ذكاء اصطناعي احترافي ومفتوح المصدر لسطح المكتب على نظام **Windows 10/11**، يجمع بين **واجهة دماغ ثلاثية الأبعاد بزاوية 360° (Three.js)**، والمحادثة الصوتية الحية عبر **`Gemini 4 Live`**، والتحكم الكامل الذكي بالكمبيوتر — **ويعمل بالكامل بمفتاح Google Gemini API الخاص بكل مستخدم** مع تثبيت مباشر من **[GitHub Releases](https://github.com/ahmed28e/LinaAI/releases/latest)** بدون الحاجة لتثبيت Python أو أي إعدادات برمجية معقدة.

### 🚀 ماذا تستطيع الأداة فعله؟
- **🗣️ تفهم العامية المصرية والإنجليزية وترد بصوت طبيعي وترجمة عربية فورية:** تحدث معها بشكل طبيعي بالعربي المصري أو الإنجليزي؛ ترد عليك بصوت إنجليزي فائق السرعة (`Gemini 4 Live`) مع ترجمة عربية مصرية فورية على الشاشة وداخل درج المحادثة.
- **🧠 واجهة 3D هولوجرامية تفاعلية مع الصوت:** سحابة عصبية تصل إلى `210,000` نقطة ثلاثية الأبعاد، حلقات جيروسكوب، مسارات دوائر إلكترونية وإضاءة `UnrealBloom` تتفاعل لحظياً مع نبرات صوتك وحالة التفكير والتنفيذ.
- **🖥️ تحكم شامل بالويندوز (`20` أداة مدمجة تعمل بدون Python!):**
  - فتح أي برنامج (`Excel`، `Word`، `PowerPoint`، `Edge`، `Chrome`، `WhatsApp`، `VS Code`، `Spotify`، الإعدادات، أو أي تطبيق مثبّت).
  - فتح أي موقع والبحث المباشر في **YouTube** و**Google**.
  - فتح المجلدات (`الديسكتوب`، `التنزيلات`، `المستندات` أو أي مسار).
  - التحكم بالنوافذ (تكبير، تصغير، تركيز، إغلاق) والتحكم بالصوت والميديا (رفع/خفض/كتم/تشغيل/إيقاف).
  - كتابة النصوص العربية والإنجليزية والاختصارات والتقاط الشاشة وتحليلها بصرياً عبر Gemini Vision، بالإضافة لتنفيذ مهام متعددة الخطوات وإدارة ملفات مجلد العمل.
- **🌙 استيقاظ صوتي خاص بدون إنترنت (`"Open Computer Lina"`):** عند تصغير البرنامج إلى شريط المهام (`System Tray`) تتوقف الرسوميات ثلاثية الأبعاد والميكروفون السحابي لتوفير موارد الجهاز، وتستيقظ لينا فوراً بمجرد قول **`Open Computer Lina`** أو الضغط على `Ctrl + Shift + L`.
- **🔐 أمان تام بنظام BYOK (مفتاحك الخاص فقط):**
  - عند فتح البرنامج لأول مرة، تطلب الأداة من المستخدم إدخال **مفتاح Google Gemini API الخاص به** مع زر مباشر للحصول على مفتاح مجاني من Google AI Studio.
  - يتم التحقق الحي من المفتاح ثم تشفيره محلياً على جهاز المستخدم عبر **Windows DPAPI (`safeStorage`)**.
  - تعمل جميع ميزات الصوت والدردشة والـ Agent الذاتي بنسبة **100% بمفتاح المستخدم الخاص** دون استخدام أي توكنز من حساب المطوّر أو Antigravity.
  - حماية مدمجة ضد أوامر PowerShell التدميرية والاختصارات الخطيرة + زر **إيقاف فوري** في أي لحظة.

### ⬇️ خطوات التنزيل والتشغيل في دقيقة واحدة
1. ادخل إلى صفحة **[الإصدارات (Releases)](https://github.com/ahmed28e/LinaAI/releases/latest)** وحمّل:
   - **`LINA-AI-Setup-2.0.0.exe`** (ملف التثبيت الرسمي الكامل للويندوز) **أو**
   - **`LINA-AI-Portable-2.0.0.exe`** (النسخة المحمولة بملف واحد بدون تثبيت — اضغط وشغّل فوراً).
2. شغّل **LINA AI** — ستظهر لك شاشة التفعيل لأول مرة.
3. اضغط زر **فتح Google AI Studio** لإنشاء مفتاح API مجاني خاص بك، ألصقه في الخانة واضغط **تحقق من المفتاح وشغّل LINA AI** — وستبدأ لينا بالعمل فوراً!

</div>

---

## 📄 License & Author

Distributed under the **MIT License** — see [`LICENSE`](LICENSE) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

Engineered by **Ahmed Abdel Fattah (`AHMIX`)** — Computer Science & AI Student at Benha University (BFCAI), Software & Generative AI Engineer.

<div align="center">
  <p>
    <a href="https://ahmed28e.github.io/AHMIX/"><img src="https://img.shields.io/badge/Portfolio-AHMIX-8B5CF6?style=for-the-badge&logo=githubpages&logoColor=white" alt="AHMIX Portfolio" /></a>
    <a href="https://github.com/ahmed28e"><img src="https://img.shields.io/badge/GitHub-ahmed28e-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Profile" /></a>
    <a href="https://www.linkedin.com/in/ahmed-abdel-fattah-8b5212442"><img src="https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=for-the-badge&logo=data:image/svg%2Bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0iI2ZmZiI%2BPHBhdGggZD0iTTE5IDNhMiAyIDAgMCAxIDIgMnYxNGEyIDIgMCAwIDEtMiAySDVhMiAyIDAgMCAxLTItMlY1YTIgMiAwIDAgMSAyLTJoMTRtLS41IDE1LjV2LTUuM2EzLjI2IDMuMjYgMCAwIDAtMy4yNi0zLjI2Yy0uODUgMC0xLjg0LjUyLTIuMjggMS4zdi0xLjExaC0yLjc5djguMzdoMi43OXYtNC45M2MwLS43Ny42Mi0xLjQgMS4zOS0xLjRhMS40IDEuNCAwIDAgMSAxLjQgMS40djQuOTNoMi43NU02Ljg4IDguNTZhMS42OCAxLjY4IDAgMCAwIDEuNjgtMS42OGMwLS45My0uNzUtMS42OS0xLjY4LTEuNjlhMS42OSAxLjY5IDAgMCAwLTEuNjkgMS42OWMwIC45My43NiAxLjY4IDEuNjkgMS42OG0xLjM5IDkuOTR2LTguMzdINS41djguMzdoMi43N3oiLz48L3N2Zz4%3D" alt="LinkedIn" /></a>
    <a href="mailto:ahmedabdlfattah.ai@gmail.com"><img src="https://img.shields.io/badge/Email-Contact-EA4335?style=for-the-badge&logo=gmail&logoColor=white" alt="Email" /></a>
  </p>
  <br/>
  <img src="docs/assets/footer.svg" width="100%" alt="LINA AI Footer Banner" />
</div>
