const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const NATIVE_TOOL_NAMES = [
  'get_screen_info',
  'list_windows',
  'capture_screenshot',
  'mouse_click',
  'mouse_move',
  'mouse_drag',
  'scroll',
  'type_text',
  'press_key',
  'press_hotkey',
  'focus_window',
  'launch_app',
  'open_url',
  'search_web',
  'open_path',
  'list_installed_apps',
  'manage_window',
  'control_media',
  'run_powershell',
  'wait_seconds',
];

const APP_ALIASES = {
  // Browsers
  edge: 'msedge',
  msedge: 'msedge',
  'microsoft edge': 'msedge',
  'ايدج': 'msedge',
  'إيدج': 'msedge',
  'مايكروسوفت ايدج': 'msedge',
  'مايكروسوفت إيدج': 'msedge',
  chrome: 'chrome',
  'google chrome': 'chrome',
  'كروم': 'chrome',
  'جوجل كروم': 'chrome',
  firefox: 'firefox',
  brave: 'brave',
  // Office
  excel: 'excel',
  'microsoft excel': 'excel',
  'اكسل': 'excel',
  'إكسل': 'excel',
  'اكسيل': 'excel',
  'إكسيل': 'excel',
  'مايكروسوفت اكسل': 'excel',
  'مايكروسوفت إكسيل': 'excel',
  word: 'winword',
  winword: 'winword',
  'microsoft word': 'winword',
  'وورد': 'winword',
  'الورد': 'winword',
  'الوورد': 'winword',
  'مايكروسوفت وورد': 'winword',
  powerpoint: 'powerpnt',
  powerpnt: 'powerpnt',
  'باوربوينت': 'powerpnt',
  'بوربوينت': 'powerpnt',
  outlook: 'outlook',
  // Core Windows utilities
  notepad: 'notepad',
  'المفكرة': 'notepad',
  'نوتباد': 'notepad',
  calc: 'calc',
  calculator: 'calc',
  'الحاسبة': 'calc',
  'الالة الحاسبة': 'calc',
  'الآلة الحاسبة': 'calc',
  paint: 'mspaint',
  mspaint: 'mspaint',
  'الرسام': 'mspaint',
  explorer: 'explorer',
  'file explorer': 'explorer',
  'الملفات': 'explorer',
  settings: 'ms-settings:',
  'الاعدادات': 'ms-settings:',
  'الإعدادات': 'ms-settings:',
  cmd: 'cmd',
  terminal: 'wt',
  powershell: 'powershell',
  taskmgr: 'taskmgr',
  'task manager': 'taskmgr',
  // Popular apps
  vscode: 'code',
  'vs code': 'code',
  'visual studio code': 'code',
  whatsapp: 'whatsapp:',
  'واتساب': 'whatsapp:',
  'واتس': 'whatsapp:',
  telegram: 'tg:',
  'تيليجرام': 'tg:',
  spotify: 'spotify:',
  'سبوتيفاي': 'spotify:',
  discord: 'discord',
  'ديسكورد': 'discord',
};

const WEB_ALIASES = {
  youtube: 'https://www.youtube.com',
  'يوتيوب': 'https://www.youtube.com',
  'اليوتيوب': 'https://www.youtube.com',
  google: 'https://www.google.com',
  'جوجل': 'https://www.google.com',
  gmail: 'https://mail.google.com',
  'جيميل': 'https://mail.google.com',
  chatgpt: 'https://chatgpt.com',
  gemini: 'https://gemini.google.com',
  github: 'https://github.com',
  facebook: 'https://www.facebook.com',
  'فيسبوك': 'https://www.facebook.com',
  instagram: 'https://www.instagram.com',
  'انستجرام': 'https://www.instagram.com',
  linkedin: 'https://www.linkedin.com',
  'whatsapp web': 'https://web.whatsapp.com',
  netflix: 'https://www.netflix.com',
  twitter: 'https://x.com',
  x: 'https://x.com',
  aistudio: 'https://aistudio.google.com/apikey',
};

const BLOCKED_HOTKEY_COMBOS = [
  'ctrl+alt+delete',
  'ctrl+alt+del',
  'control+alt+delete',
  'control+alt+del',
  'win+l',
  'windows+l',
];

const BLOCKED_PS_PATTERNS = [
  /\bformat-volume\b/i,
  /\bclear-disk\b/i,
  /\bdiskpart\b/i,
  /\bbcdedit\b/i,
  /\bcipher\s+\/w/i,
  /\bremove-item\b[^\n]*(-recurse|-r)[^\n]*([a-z]:\\(windows|system32|\s*$)|\/)/i,
  /\b(rd|rmdir|del)\b[^\n]*\/s[^\n]*[a-z]:\\(windows|system32|\s*$)/i,
  /\brm\s+-rf\s+\/(\s|$)/i,
  /\b(stop-computer|restart-computer)\b/i,
  /\bshutdown\s+\/[sr]/i,
];

const SENDKEYS_MAP = {
  enter: '{ENTER}',
  return: '{ENTER}',
  tab: '{TAB}',
  esc: '{ESC}',
  escape: '{ESC}',
  backspace: '{BACKSPACE}',
  delete: '{DELETE}',
  del: '{DELETE}',
  up: '{UP}',
  down: '{DOWN}',
  left: '{LEFT}',
  right: '{RIGHT}',
  home: '{HOME}',
  end: '{END}',
  pageup: '{PGUP}',
  pagedown: '{PGDN}',
  space: ' ',
  f1: '{F1}',
  f2: '{F2}',
  f3: '{F3}',
  f4: '{F4}',
  f5: '{F5}',
  f6: '{F6}',
  f7: '{F7}',
  f8: '{F8}',
  f9: '{F9}',
  f10: '{F10}',
  f11: '{F11}',
  f12: '{F12}',
};

function validatePowerShellCommand(command) {
  const clean = String(command || '').trim();
  if (!clean) {
    throw new Error('PowerShell command cannot be empty.');
  }
  for (const pat of BLOCKED_PS_PATTERNS) {
    if (pat.test(clean)) {
      throw new Error(`Blocked potentially destructive PowerShell pattern: ${pat}`);
    }
  }
  return clean;
}

function validateHotkeyList(keys) {
  if (!Array.isArray(keys) || keys.length === 0) {
    throw new Error('Hotkey keys must be a non-empty array.');
  }
  const normalized = keys.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean);
  const signature = normalized.join('+');
  for (const blocked of BLOCKED_HOTKEY_COMBOS) {
    if (signature === blocked) {
      throw new Error(`Blocked dangerous system hotkey: ${signature}`);
    }
  }
  return normalized;
}

function normalizeUrlTarget(raw) {
  const clean = String(raw || '').trim();
  if (!clean) throw new Error('URL cannot be empty.');
  const lower = clean.toLowerCase();
  if (WEB_ALIASES[lower]) return WEB_ALIASES[lower];
  if (/^https?:\/\//i.test(clean)) return clean;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(clean)) return `https://${clean}`;
  throw new Error(`Unsupported or unsafe URL scheme: "${clean}". Only http/https URLs and known web aliases are allowed.`);
}

function resolveSpecialFolder(targetPath) {
  const clean = String(targetPath || '').trim();
  const lower = clean.toLowerCase();
  const home = os.homedir();
  const map = {
    desktop: path.join(home, 'Desktop'),
    'سطح المكتب': path.join(home, 'Desktop'),
    'الديسكتوب': path.join(home, 'Desktop'),
    downloads: path.join(home, 'Downloads'),
    'التنزيلات': path.join(home, 'Downloads'),
    documents: path.join(home, 'Documents'),
    'المستندات': path.join(home, 'Documents'),
    pictures: path.join(home, 'Pictures'),
    'الصور': path.join(home, 'Pictures'),
    videos: path.join(home, 'Videos'),
    'الفيديو': path.join(home, 'Videos'),
    music: path.join(home, 'Music'),
    'الموسيقى': path.join(home, 'Music'),
    home,
  };
  return map[lower] || clean;
}

function escapePsSingleQuoted(str) {
  return String(str || '').replace(/'/g, "''");
}

function toEncodedCommand(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

/**
 * Zero-dependency Windows automation engine built directly into LINA AI.
 * Guarantees full out-of-the-box desktop control on any Windows 10/11 PC downloaded from GitHub Releases
 * even when Python / MyAgentAI virtualenv is not installed.
 */
class NativeWindowsEngine {
  constructor(options = {}) {
    this.dataDir = options.dataDir || path.join(os.homedir(), '.lina-ai');
    this.logsDir = path.join(this.dataDir, 'logs');
    this.screenshotsDir = path.join(this.dataDir, 'screenshots');
    this._activeProcs = new Set();
    this._appsCache = null;
    this._appsCacheTime = 0;
  }

  _audit(tool, args, ok, detail = '') {
    try {
      fs.mkdirSync(this.logsDir, { recursive: true });
      const entry = {
        ts: new Date().toISOString(),
        engine: 'native-windows',
        tool,
        args,
        ok,
        detail: String(detail || '').slice(0, 300),
      };
      fs.appendFileSync(path.join(this.logsDir, 'actions.jsonl'), JSON.stringify(entry) + os.EOL, 'utf8');
    } catch {
      // Never break execution if log write fails
    }
  }

  _runPs(script, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const wrapped = `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; $OutputEncoding = [System.Text.Encoding]::UTF8; ${script}`;
      const proc = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', toEncodedCommand(wrapped)],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
      );
      this._activeProcs.add(proc);

      let stdout = '';
      let stderr = '';
      let done = false;

      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          try { proc.kill(); } catch {}
          reject(new Error(`PowerShell action timed out after ${timeoutMs}ms`));
        }
      }, timeoutMs);

      proc.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
      proc.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
      proc.on('error', (err) => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          this._activeProcs.delete(proc);
          reject(err);
        }
      });
      proc.on('close', (code) => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          this._activeProcs.delete(proc);
          resolve({ code, stdout: stdout.trim(), stderr: stderr.trim() });
        }
      });
    });
  }

  abortAll() {
    for (const proc of this._activeProcs) {
      try { proc.kill(); } catch {}
    }
    this._activeProcs.clear();
  }

  async execute(toolName, args = {}) {
    try {
      const res = await this._dispatch(toolName, args);
      this._audit(toolName, args, res.ok !== false, res.message || res.resolved || '');
      return res;
    } catch (err) {
      this._audit(toolName, args, false, err.message);
      throw err;
    }
  }

  async _dispatch(name, args) {
    switch (name) {
      case 'launch_app':
        return this.launchApp(args.target || args.app_name || '');
      case 'open_url':
        return this.openUrl(args.url || '', args.browser || '');
      case 'search_web':
        return this.searchWeb(args.query || '', args.site || 'google', args.browser || '');
      case 'open_path':
        return this.openPath(args.target_path || args.path || '');
      case 'list_installed_apps':
        return this.listInstalledApps(args.filter_text || args.filter || '');
      case 'list_windows':
        return this.listWindows(args.filter_text || args.filter || '');
      case 'focus_window':
        return this.manageWindow(args.title_contains || '', args.maximize ? 'maximize' : 'focus');
      case 'manage_window':
        return this.manageWindow(args.title_contains || '', args.action || 'focus');
      case 'control_media':
        return this.controlMedia(args.command || '');
      case 'run_powershell':
        return this.runPowerShell(args.command || '', args.timeout_sec || 20);
      case 'get_screen_info':
        return this.getScreenInfo();
      case 'capture_screenshot':
        return this.captureScreenshot(args);
      case 'type_text':
        return this.typeText(args.text || '', Boolean(args.press_enter));
      case 'press_key':
        return this.pressKey(args.key || 'enter', Number(args.presses || 1));
      case 'press_hotkey':
        return this.pressHotkey(args.keys || []);
      case 'mouse_click':
        return this.mouseClick(args.x, args.y, args.button || 'left', Number(args.clicks || 1));
      case 'mouse_move':
        return this.mouseMove(args.x, args.y);
      case 'mouse_drag':
        return this.mouseDrag(args.start_x, args.start_y, args.end_x, args.end_y, args.button || 'left');
      case 'scroll':
        return this.scroll(Number(args.clicks || 0), args.x, args.y);
      case 'wait_seconds': {
        const sec = Math.max(0.1, Math.min(15, Number(args.seconds || 1)));
        await new Promise((r) => setTimeout(r, sec * 1000));
        return { ok: true, result: { waited_seconds: sec } };
      }
      default:
        throw new Error(`Unsupported native Windows tool: ${name}`);
    }
  }

  async launchApp(rawTarget) {
    const clean = String(rawTarget || '').trim();
    if (!clean) throw new Error('Application target cannot be empty.');
    const lower = clean.toLowerCase();

    // Web alias or explicit URL
    if (WEB_ALIASES[lower] || /^https?:\/\//i.test(clean)) {
      return this.openUrl(WEB_ALIASES[lower] || clean);
    }

    const mapped = APP_ALIASES[lower] || clean;
    const escaped = escapePsSingleQuoted(mapped);
    const escapedOrig = escapePsSingleQuoted(clean);

    const script = `
      $target = '${escaped}'
      $orig = '${escapedOrig}'
      try {
        Start-Process -FilePath $target -ErrorAction Stop
        Write-Output "LAUNCHED_DIRECT:$target"
        exit 0
      } catch {}

      # Try Windows StartApps UWP/Store match
      try {
        $app = Get-StartApps | Where-Object { $_.Name -like "*$orig*" -or $_.Name -like "*$target*" } | Select-Object -First 1
        if ($app) {
          Start-Process ("shell:AppsFolder\\" + $app.AppID) -ErrorAction Stop
          Write-Output ("LAUNCHED_UWP:" + $app.Name)
          exit 0
        }
      } catch {}

      # Try Desktop / Start Menu .lnk shortcuts
      $dirs = @(
        [Environment]::GetFolderPath('Desktop'),
        [Environment]::GetFolderPath('CommonDesktopDirectory'),
        [Environment]::GetFolderPath('Programs'),
        [Environment]::GetFolderPath('CommonPrograms')
      ) | Where-Object { $_ -and (Test-Path $_) }
      foreach ($d in $dirs) {
        $lnk = Get-ChildItem -Path $d -Recurse -Filter "*.lnk" -ErrorAction SilentlyContinue | Where-Object { $_.BaseName -like "*$orig*" -or $_.BaseName -like "*$target*" } | Select-Object -First 1
        if ($lnk) {
          Start-Process -FilePath $lnk.FullName -ErrorAction Stop
          Write-Output ("LAUNCHED_LNK:" + $lnk.BaseName)
          exit 0
        }
      }

      Write-Error "Could not find installed application matching '$orig'"
      exit 1
    `;

    const res = await this._runPs(script, 12000);
    if (res.code !== 0) {
      throw new Error(res.stderr || `Failed to launch "${clean}"`);
    }
    return {
      ok: true,
      tool: 'launch_app',
      result: { ok: true, target: clean, resolved: res.stdout || mapped },
      hasImage: false,
    };
  }

  async openUrl(rawUrl, browser = '') {
    const url = normalizeUrlTarget(rawUrl);
    const cleanBrowser = String(browser || '').trim().toLowerCase();
    const browserBin = cleanBrowser ? (APP_ALIASES[cleanBrowser] || cleanBrowser) : '';
    const script = browserBin
      ? `Start-Process -FilePath '${escapePsSingleQuoted(browserBin)}' -ArgumentList '${escapePsSingleQuoted(url)}'`
      : `Start-Process '${escapePsSingleQuoted(url)}'`;
    const res = await this._runPs(script, 10000);
    if (res.code !== 0) {
      throw new Error(res.stderr || `Failed to open URL: ${url}`);
    }
    return {
      ok: true,
      tool: 'open_url',
      result: { ok: true, url, browser: browserBin || 'default' },
      hasImage: false,
    };
  }

  async searchWeb(query, site = 'google', browser = '') {
    const cleanQ = String(query || '').trim();
    if (!cleanQ) throw new Error('Search query cannot be empty.');
    const encoded = encodeURIComponent(cleanQ);
    const isYt = String(site || '').toLowerCase().includes('youtube') || String(site || '').includes('يوتيوب');
    const url = isYt
      ? `https://www.youtube.com/results?search_query=${encoded}`
      : `https://www.google.com/search?q=${encoded}`;
    const out = await this.openUrl(url, browser);
    return {
      ok: true,
      tool: 'search_web',
      result: { ok: true, query: cleanQ, site: isYt ? 'youtube' : 'google', url: out.result.url },
      hasImage: false,
    };
  }

  async openPath(rawPath) {
    const resolved = resolveSpecialFolder(rawPath);
    if (!resolved) throw new Error('Path cannot be empty.');
    if (!fs.existsSync(resolved)) {
      throw new Error(`Path does not exist: ${resolved}`);
    }
    const res = await this._runPs(`Start-Process -FilePath '${escapePsSingleQuoted(resolved)}'`, 10000);
    if (res.code !== 0) {
      throw new Error(res.stderr || `Failed to open path: ${resolved}`);
    }
    return {
      ok: true,
      tool: 'open_path',
      result: { ok: true, path: resolved },
      hasImage: false,
    };
  }

  async listInstalledApps(filterText = '') {
    const now = Date.now();
    if (!this._appsCache || now - this._appsCacheTime > 300000) {
      const script = `
        $list = @()
        try {
          $list += Get-StartApps | ForEach-Object { [PSCustomObject]@{ name = $_.Name; id = $_.AppID; source = 'startapps' } }
        } catch {}
        $list | Sort-Object name -Unique | Select-Object -First 300 | ConvertTo-Json -Compress
      `;
      const res = await this._runPs(script, 12000);
      try {
        const parsed = JSON.parse(res.stdout || '[]');
        this._appsCache = Array.isArray(parsed) ? parsed : [parsed];
        this._appsCacheTime = now;
      } catch {
        this._appsCache = [];
      }
    }
    const q = String(filterText || '').trim().toLowerCase();
    const filtered = q
      ? this._appsCache.filter((a) => String(a.name || '').toLowerCase().includes(q))
      : this._appsCache;
    return {
      ok: true,
      tool: 'list_installed_apps',
      result: { ok: true, count: filtered.length, apps: filtered.slice(0, 60) },
      hasImage: false,
    };
  }

  async listWindows(filterText = '') {
    const q = escapePsSingleQuoted(String(filterText || '').trim());
    const script = `
      $q = '${q}'
      $wins = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle } |
        ForEach-Object { [PSCustomObject]@{ pid = $_.Id; process = $_.ProcessName; title = $_.MainWindowTitle } }
      if ($q) { $wins = $wins | Where-Object { $_.title -like "*$q*" -or $_.process -like "*$q*" } }
      @($wins) | Select-Object -First 40 | ConvertTo-Json -Compress
    `;
    const res = await this._runPs(script, 10000);
    let windows = [];
    try {
      const parsed = JSON.parse(res.stdout || '[]');
      windows = Array.isArray(parsed) ? parsed : (parsed ? [parsed] : []);
    } catch {
      windows = [];
    }
    return {
      ok: true,
      tool: 'list_windows',
      result: { ok: true, count: windows.length, windows },
      hasImage: false,
    };
  }

  async manageWindow(titleContains, action = 'focus') {
    const cleanTitle = String(titleContains || '').trim();
    if (!cleanTitle) throw new Error('window title filter is required.');
    const cleanAction = String(action || 'focus').toLowerCase();
    if (!['focus', 'maximize', 'minimize', 'restore', 'close'].includes(cleanAction)) {
      throw new Error(`Unsupported window action: ${cleanAction}`);
    }
    const script = `
      Add-Type @"
        using System;
        using System.Runtime.InteropServices;
        public class LinaWin32 {
          [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
          [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
        }
"@
      $q = '${escapePsSingleQuoted(cleanTitle)}'
      $p = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -and ($_.MainWindowTitle -like "*$q*" -or $_.ProcessName -like "*$q*") } | Select-Object -First 1
      if (-not $p) { Write-Error "Window matching '$q' not found"; exit 1 }
      $h = $p.MainWindowHandle
      switch ('${cleanAction}') {
        'focus'    { [LinaWin32]::ShowWindow($h, 9) | Out-Null; [LinaWin32]::SetForegroundWindow($h) | Out-Null }
        'restore'  { [LinaWin32]::ShowWindow($h, 9) | Out-Null; [LinaWin32]::SetForegroundWindow($h) | Out-Null }
        'maximize' { [LinaWin32]::ShowWindow($h, 3) | Out-Null; [LinaWin32]::SetForegroundWindow($h) | Out-Null }
        'minimize' { [LinaWin32]::ShowWindow($h, 6) | Out-Null }
        'close'    {
          if ($p.ProcessName -in @('explorer', 'ShellExperienceHost', 'SearchHost')) {
            Write-Error "Protected system shell window cannot be closed"; exit 1
          }
          $p.CloseMainWindow() | Out-Null
        }
      }
      Write-Output ($p.MainWindowTitle)
    `;
    const res = await this._runPs(script, 10000);
    if (res.code !== 0) {
      throw new Error(res.stderr || `Could not ${cleanAction} window "${cleanTitle}"`);
    }
    return {
      ok: true,
      tool: 'manage_window',
      result: { ok: true, action: cleanAction, window: res.stdout || cleanTitle },
      hasImage: false,
    };
  }

  async controlMedia(command) {
    const cmd = String(command || '').trim().toLowerCase();
    const vkMap = {
      volume_mute: 0xAD,
      volume_down: 0xAE,
      volume_up: 0xAF,
      next_track: 0xB0,
      prev_track: 0xB1,
      play_pause: 0xB3,
    };
    const vk = vkMap[cmd];
    if (!vk) {
      throw new Error(`Unsupported media command: ${cmd}`);
    }
    const repeat = (cmd === 'volume_up' || cmd === 'volume_down') ? 4 : 1;
    const script = `
      Add-Type @"
        using System.Runtime.InteropServices;
        public class LinaMedia {
          [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, int dwExtraInfo);
        }
"@
      for ($i = 0; $i -lt ${repeat}; $i++) {
        [LinaMedia]::keybd_event(${vk}, 0, 0, 0)
        [LinaMedia]::keybd_event(${vk}, 0, 2, 0)
      }
    `;
    const res = await this._runPs(script, 8000);
    if (res.code !== 0) throw new Error(res.stderr || `Media control failed for ${cmd}`);
    return {
      ok: true,
      tool: 'control_media',
      result: { ok: true, command: cmd },
      hasImage: false,
    };
  }

  async runPowerShell(command, timeoutSec = 20) {
    const safeCmd = validatePowerShellCommand(command);
    const ms = Math.max(2000, Math.min(60000, Number(timeoutSec || 20) * 1000));
    const res = await this._runPs(safeCmd, ms);
    return {
      ok: res.code === 0,
      tool: 'run_powershell',
      result: {
        ok: res.code === 0,
        exit_code: res.code,
        stdout: res.stdout.slice(0, 6000),
        stderr: res.stderr.slice(0, 2000),
      },
      hasImage: false,
    };
  }

  async getScreenInfo() {
    const script = `
      Add-Type -AssemblyName System.Windows.Forms
      $screens = [System.Windows.Forms.Screen]::AllScreens | ForEach-Object {
        [PSCustomObject]@{
          device = $_.DeviceName
          primary = $_.Primary
          x = $_.Bounds.X; y = $_.Bounds.Y
          width = $_.Bounds.Width; height = $_.Bounds.Height
        }
      }
      $pos = [System.Windows.Forms.Cursor]::Position
      [PSCustomObject]@{
        ok = $true
        cursor = @{ x = $pos.X; y = $pos.Y }
        monitors = @($screens)
      } | ConvertTo-Json -Depth 4 -Compress
    `;
    const res = await this._runPs(script, 10000);
    let parsed = { ok: true, raw: res.stdout };
    try { parsed = JSON.parse(res.stdout); } catch {}
    return {
      ok: true,
      tool: 'get_screen_info',
      result: parsed,
      hasImage: false,
    };
  }

  async captureScreenshot(args = {}) {
    fs.mkdirSync(this.screenshotsDir, { recursive: true });
    const rawName = path.basename(String(args.save_name || 'latest.png')).replace(/[^a-zA-Z0-9._-]/g, '_');
    const fileName = rawName.endsWith('.png') ? rawName : `${rawName}.png`;
    const outPath = path.join(this.screenshotsDir, fileName);
    const maxWidth = Math.max(640, Math.min(1920, Number(args.max_width || 1280)));

    const script = `
      Add-Type -AssemblyName System.Windows.Forms
      Add-Type -AssemblyName System.Drawing
      $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
      $bmp = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height)
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      $g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
      $g.Dispose()
      $targetW = [Math]::Min($bounds.Width, ${maxWidth})
      $targetH = [int]([Math]::Round($bounds.Height * ($targetW / $bounds.Width)))
      $resized = New-Object System.Drawing.Bitmap($targetW, $targetH)
      $rg = [System.Drawing.Graphics]::FromImage($resized)
      $rg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $rg.DrawImage($bmp, 0, 0, $targetW, $targetH)
      $rg.Dispose()
      $bmp.Dispose()
      $resized.Save('${escapePsSingleQuoted(outPath)}', [System.Drawing.Imaging.ImageFormat]::Png)
      $resized.Dispose()
      [PSCustomObject]@{ width = $targetW; height = $targetH; screenWidth = $bounds.Width; screenHeight = $bounds.Height } | ConvertTo-Json -Compress
    `;
    const res = await this._runPs(script, 15000);
    if (res.code !== 0 || !fs.existsSync(outPath)) {
      throw new Error(res.stderr || 'Screenshot capture failed');
    }
    const imageBase64 = fs.readFileSync(outPath).toString('base64');
    let meta = {};
    try { meta = JSON.parse(res.stdout); } catch {}
    return {
      ok: true,
      tool: 'capture_screenshot',
      result: { ok: true, saved_path: outPath, ...meta },
      hasImage: true,
      imageBase64,
    };
  }

  async typeText(text, pressEnter = false) {
    const val = String(text || '');
    if (!val) throw new Error('Text to type cannot be empty.');
    const b64 = Buffer.from(val, 'utf8').toString('base64');
    const enterLine = pressEnter ? "Start-Sleep -Milliseconds 70; [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')" : '';
    const script = `
      Add-Type -AssemblyName System.Windows.Forms
      $txt = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}'))
      $prev = $null
      try { if ([System.Windows.Forms.Clipboard]::ContainsText()) { $prev = [System.Windows.Forms.Clipboard]::GetText() } } catch {}
      [System.Windows.Forms.Clipboard]::SetText($txt)
      Start-Sleep -Milliseconds 60
      [System.Windows.Forms.SendKeys]::SendWait('^v')
      ${enterLine}
      Start-Sleep -Milliseconds 90
      try { if ($null -ne $prev) { [System.Windows.Forms.Clipboard]::SetText($prev) } } catch {}
    `;
    const res = await this._runPs(script, 10000);
    if (res.code !== 0) throw new Error(res.stderr || 'Failed to type text');
    return {
      ok: true,
      tool: 'type_text',
      result: { ok: true, length: val.length, press_enter: pressEnter, method: 'clipboard' },
      hasImage: false,
    };
  }

  async pressKey(key, presses = 1) {
    const clean = String(key || '').trim().toLowerCase();
    const count = Math.max(1, Math.min(20, Number(presses || 1)));
    const token = SENDKEYS_MAP[clean] || (clean.length === 1 ? clean : `{${clean.toUpperCase()}}`);
    const script = `
      Add-Type -AssemblyName System.Windows.Forms
      for ($i = 0; $i -lt ${count}; $i++) {
        [System.Windows.Forms.SendKeys]::SendWait('${escapePsSingleQuoted(token)}')
        Start-Sleep -Milliseconds 40
      }
    `;
    const res = await this._runPs(script, 8000);
    if (res.code !== 0) throw new Error(res.stderr || `Failed to press key ${key}`);
    return {
      ok: true,
      tool: 'press_key',
      result: { ok: true, key: clean, presses: count },
      hasImage: false,
    };
  }

  async pressHotkey(keys) {
    const normalized = validateHotkeyList(keys);
    let prefix = '';
    const regular = [];
    for (const k of normalized) {
      if (k === 'ctrl' || k === 'control') prefix += '^';
      else if (k === 'alt') prefix += '%';
      else if (k === 'shift') prefix += '+';
      else regular.push(SENDKEYS_MAP[k] || k);
    }
    const seq = `${prefix}${regular.join('')}`;
    const script = `
      Add-Type -AssemblyName System.Windows.Forms
      [System.Windows.Forms.SendKeys]::SendWait('${escapePsSingleQuoted(seq)}')
    `;
    const res = await this._runPs(script, 8000);
    if (res.code !== 0) throw new Error(res.stderr || `Failed to press hotkey ${normalized.join('+')}`);
    return {
      ok: true,
      tool: 'press_hotkey',
      result: { ok: true, keys: normalized },
      hasImage: false,
    };
  }

  async mouseMove(x, y) {
    const nx = Math.round(Number(x));
    const ny = Math.round(Number(y));
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || nx < 0 || ny < 0) {
      throw new Error(`Invalid mouse coordinates: (${x}, ${y})`);
    }
    const script = `
      Add-Type -AssemblyName System.Windows.Forms
      $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
      if (${nx} -lt $b.Left -or ${nx} -ge $b.Right -or ${ny} -lt $b.Top -or ${ny} -ge $b.Bottom) {
        Write-Error "Coordinates out of bounds"; exit 1
      }
      [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${nx}, ${ny})
    `;
    const res = await this._runPs(script, 8000);
    if (res.code !== 0) throw new Error(res.stderr || 'mouse_move failed');
    return { ok: true, tool: 'mouse_move', result: { ok: true, x: nx, y: ny }, hasImage: false };
  }

  async mouseClick(x, y, button = 'left', clicks = 1) {
    const nx = Math.round(Number(x));
    const ny = Math.round(Number(y));
    const count = Math.max(1, Math.min(3, Number(clicks || 1)));
    const btn = String(button || 'left').toLowerCase();
    const downFlag = btn === 'right' ? 0x08 : (btn === 'middle' ? 0x20 : 0x02);
    const upFlag = btn === 'right' ? 0x10 : (btn === 'middle' ? 0x40 : 0x04);
    const script = `
      Add-Type -AssemblyName System.Windows.Forms
      Add-Type @"
        using System.Runtime.InteropServices;
        public class LinaMouse {
          [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, int dx, int dy, uint cButtons, int dwExtraInfo);
        }
"@
      $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
      if (${nx} -lt $b.Left -or ${nx} -ge $b.Right -or ${ny} -lt $b.Top -or ${ny} -ge $b.Bottom) {
        Write-Error "Coordinates out of bounds"; exit 1
      }
      [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${nx}, ${ny})
      Start-Sleep -Milliseconds 40
      for ($i = 0; $i -lt ${count}; $i++) {
        [LinaMouse]::mouse_event(${downFlag}, 0, 0, 0, 0)
        [LinaMouse]::mouse_event(${upFlag}, 0, 0, 0, 0)
        Start-Sleep -Milliseconds 60
      }
    `;
    const res = await this._runPs(script, 8000);
    if (res.code !== 0) throw new Error(res.stderr || 'mouse_click failed');
    return { ok: true, tool: 'mouse_click', result: { ok: true, x: nx, y: ny, button: btn, clicks: count }, hasImage: false };
  }

  async mouseDrag(sx, sy, ex, ey, button = 'left') {
    const x1 = Math.round(Number(sx));
    const y1 = Math.round(Number(sy));
    const x2 = Math.round(Number(ex));
    const y2 = Math.round(Number(ey));
    const downFlag = button === 'right' ? 0x08 : 0x02;
    const upFlag = button === 'right' ? 0x10 : 0x04;
    const script = `
      Add-Type -AssemblyName System.Windows.Forms
      Add-Type @"
        using System.Runtime.InteropServices;
        public class LinaDrag {
          [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, int dx, int dy, uint cButtons, int dwExtraInfo);
        }
"@
      [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${x1}, ${y1})
      Start-Sleep -Milliseconds 50
      [LinaDrag]::mouse_event(${downFlag}, 0, 0, 0, 0)
      Start-Sleep -Milliseconds 100
      [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${x2}, ${y2})
      Start-Sleep -Milliseconds 100
      [LinaDrag]::mouse_event(${upFlag}, 0, 0, 0, 0)
    `;
    const res = await this._runPs(script, 8000);
    if (res.code !== 0) throw new Error(res.stderr || 'mouse_drag failed');
    return { ok: true, tool: 'mouse_drag', result: { ok: true, from: [x1, y1], to: [x2, y2] }, hasImage: false };
  }

  async scroll(clicks, x = null, y = null) {
    const delta = Math.round(Number(clicks || 0) * 120);
    const moveCode = (x != null && y != null)
      ? `[System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${Math.round(Number(x))}, ${Math.round(Number(y))});`
      : '';
    const script = `
      Add-Type -AssemblyName System.Windows.Forms
      Add-Type @"
        using System.Runtime.InteropServices;
        public class LinaScroll {
          [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, int dx, int dy, int dwData, int dwExtraInfo);
        }
"@
      ${moveCode}
      [LinaScroll]::mouse_event(0x0800, 0, 0, ${delta}, 0)
    `;
    const res = await this._runPs(script, 8000);
    if (res.code !== 0) throw new Error(res.stderr || 'scroll failed');
    return { ok: true, tool: 'scroll', result: { ok: true, clicks }, hasImage: false };
  }
}

module.exports = {
  NativeWindowsEngine,
  NATIVE_TOOL_NAMES,
  APP_ALIASES,
  WEB_ALIASES,
  validatePowerShellCommand,
  validateHotkeyList,
  normalizeUrlTarget,
  resolveSpecialFolder,
};
