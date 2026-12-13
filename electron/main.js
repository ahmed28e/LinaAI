const path = require('path');
const os = require('os');
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  globalShortcut,
  ipcMain,
  nativeImage,
  session,
  shell,
} = require('electron');

const pkg = require('../package.json');
const {
  getGeminiApiKey,
  getApiKeyInfo,
  hasGeminiApiKey,
  validateGeminiApiKey,
  saveGeminiApiKey,
  clearGeminiApiKey,
  loadSettings,
  saveSettings,
} = require('./envConfig');
const { MyAgentAiBridge } = require('./myAgentAiBridge');
const { GeminiAgentEngine } = require('./geminiAgentEngine');
const { AntigravityBridge } = require('./antigravityBridge');
const { WakeWordService } = require('./wakeWordService');
const { GeminiLiveBridge } = require('./geminiLiveBridge');

const ALLOWED_EXTERNAL_PREFIXES = [
  'https://aistudio.google.com/',
  'https://ai.google.dev/',
  'https://github.com/ahmed28e/LinaAI',
];

const isSmokeRun = process.argv.some((a) => a.startsWith('--smoke-out='));
const isSmokeOnboarding = process.argv.includes('--smoke-onboarding');
if (isSmokeRun) {
  app.setPath('userData', path.join(os.tmpdir(), `lina-smoke-${process.pid}`));
} else {
  const gotSingleInstanceLock = app.requestSingleInstanceLock();
  if (!gotSingleInstanceLock) {
    app.quit();
  }
}

let mainWindow = null;
let tray = null;
let isQuitting = false;
let settings = null;

let myAgentAiBridge = null;
let geminiAgentEngine = null;
let antigravityBridge = null;
let wakeWordService = null;
let geminiLiveBridge = null;

const statusSnapshot = {
  geminiLive: { connected: false },
  byokAgent: { ready: false, model: 'gemini-4-hydrogen' },
  antigravity: { connected: false, enabled: false },
  myAgentAi: { connected: false, mode: 'disconnected', tools: [] },
  wakeWord: { listening: false },
  hasApiKey: false,
  keyInfo: { hasApiKey: false, source: 'none', encrypted: false, maskedKey: '' },
};

function getKeyOptions() {
  const userDataDir = app.getPath('userData');
  // In --smoke-onboarding mode, force empty key state to visually verify the First-Run Gate
  if (isSmokeOnboarding) {
    return { userDataDir, allowEnvFallback: false };
  }
  return { userDataDir, allowEnvFallback: !app.isPackaged };
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
    mainWindow.webContents.send(channel, payload);
  }
}

function refreshKeyStatus() {
  const info = getApiKeyInfo(getKeyOptions());
  statusSnapshot.hasApiKey = info.hasApiKey;
  statusSnapshot.keyInfo = info;
  statusSnapshot.byokAgent = {
    ready: info.hasApiKey,
    model: (settings && settings.agentModel) || 'gemini-4-hydrogen',
  };
  statusSnapshot.antigravity.enabled = Boolean(settings && settings.enableAntigravity);
}

function broadcastStatus() {
  refreshKeyStatus();
  sendToRenderer('lina:connection-status', { ...statusSnapshot });
}

function getIconPath() {
  return path.join(__dirname, '..', 'build', 'icon.png');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createTray() {
  if (tray) return;
  const iconImg = nativeImage.createFromPath(getIconPath()).resize({ width: 16, height: 16 });
  tray = new Tray(iconImg);
  tray.setToolTip(`LINA AI v${pkg.version} — 3D Cyber Assistant`);
  updateTrayMenu();
  tray.on('double-click', () => {
    wakeAndShowInterface(false);
  });
}

function updateTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: 'Open LINA Interface',
      click: () => wakeAndShowInterface(false),
    },
    {
      label: 'Test Wake Greeting ("Open, Sir")',
      click: () => wakeAndShowInterface(true),
    },
    { type: 'separator' },
    {
      label: 'Background Wake Mode ("Open Computer Lina")',
      type: 'checkbox',
      checked: Boolean(settings && settings.backgroundMode),
      click: (item) => {
        settings = saveSettings({ backgroundMode: item.checked }, app.getPath('userData'));
        if (!item.checked && wakeWordService) {
          wakeWordService.stop();
        } else if (item.checked && mainWindow && !mainWindow.isVisible() && wakeWordService) {
          wakeWordService.start();
        }
        updateTrayMenu();
      },
    },
    {
      label: 'Launch at Windows Startup',
      type: 'checkbox',
      checked: Boolean(settings && settings.launchAtStartup),
      click: (item) => {
        settings = saveSettings({ launchAtStartup: item.checked }, app.getPath('userData'));
        applyStartupSetting(item.checked);
        updateTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: 'Emergency Stop Agents',
      click: () => triggerEmergencyStop(),
    },
    {
      label: 'Quit LINA AI',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function applyStartupSetting(enabled) {
  if (!app.isPackaged) return;
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(enabled),
      args: ['--background'],
    });
  } catch {
    // Ignore on unsupported configurations
  }
}

async function enterBackgroundSleep() {
  sendToRenderer('lina:enter-sleep', { reason: 'background' });
  if (geminiLiveBridge && geminiLiveBridge.connected) {
    await geminiLiveBridge.disconnect();
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.hide();
  }
  if (settings && settings.backgroundMode && wakeWordService) {
    wakeWordService.start();
  }
}

async function wakeAndShowInterface(withWakeGreeting = true, wakeMeta = null) {
  if (wakeWordService && wakeWordService.running) {
    wakeWordService.stop();
  }

  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow(false);
  }

  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.focus();
  setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setAlwaysOnTop(false);
    }
  }, 450);

  sendToRenderer('lina:wake-triggered', {
    withGreeting: withWakeGreeting,
    wakeMeta: wakeMeta || { phrase: settings.wakePhrase || 'Open Computer Lina' },
  });

  if (hasGeminiApiKey(getKeyOptions()) && geminiLiveBridge) {
    try {
      await geminiLiveBridge.connect();
      if (withWakeGreeting) {
        geminiLiveBridge.triggerWakeGreeting();
      }
    } catch (err) {
      sendToRenderer('lina:error', { message: `Live connect failed: ${err.message}` });
    }
  }
}

async function triggerEmergencyStop() {
  try {
    if (myAgentAiBridge) await myAgentAiBridge.emergencyStop();
    if (geminiAgentEngine) geminiAgentEngine.cancelCurrentTask();
    if (antigravityBridge) await antigravityBridge.cancelCurrentTask();
    sendToRenderer('lina:telemetry', {
      source: 'system',
      phase: 'emergency_stop',
      message: 'Emergency stop executed across Desktop & AI Agents',
    });
  } catch (err) {
    sendToRenderer('lina:error', { message: err.message });
  }
}

function initializeBridges() {
  const userDataDir = app.getPath('userData');
  const readActiveKey = () => getGeminiApiKey(getKeyOptions());

  myAgentAiBridge = new MyAgentAiBridge({
    myAgentDir: settings.myAgentAiDir || undefined,
    dataDir: userDataDir,
    beforeScreenAction: async () => {
      if (
        settings.autoHideOnScreenCapture !== false &&
        mainWindow &&
        !mainWindow.isDestroyed() &&
        mainWindow.isVisible()
      ) {
        mainWindow.hide();
        await sleep(220);
        return true;
      }
      return false;
    },
    afterScreenAction: async () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        await sleep(80);
        mainWindow.showInactive();
      }
    },
  });

  geminiAgentEngine = new GeminiAgentEngine({
    getApiKey: readActiveKey,
    desktopBridge: myAgentAiBridge,
    settings,
  });

  antigravityBridge = new AntigravityBridge({
    workingDirectory: settings.workingDirectory,
    dangerouslySkipPermissions: true,
  });

  wakeWordService = new WakeWordService({
    wakePhrase: settings.wakePhrase,
  });

  geminiLiveBridge = new GeminiLiveBridge({
    getApiKey: readActiveKey,
    geminiAgentEngine,
    antigravityBridge,
    myAgentAiBridge,
    settings,
    onSleepRequested: () => enterBackgroundSleep(),
  });

  // Wire events -> renderer
  myAgentAiBridge.on('status', (st) => {
    statusSnapshot.myAgentAi = st;
    broadcastStatus();
  });
  myAgentAiBridge.on('telemetry', (ev) => sendToRenderer('lina:telemetry', ev));
  myAgentAiBridge.on('error', (err) => sendToRenderer('lina:error', { message: `Desktop Engine: ${err.message}` }));

  geminiAgentEngine.on('telemetry', (ev) => sendToRenderer('lina:telemetry', ev));

  antigravityBridge.on('status', (st) => {
    statusSnapshot.antigravity = { ...st, enabled: Boolean(settings && settings.enableAntigravity) };
    broadcastStatus();
  });
  antigravityBridge.on('telemetry', (ev) => sendToRenderer('lina:telemetry', ev));
  antigravityBridge.on('error', (err) => sendToRenderer('lina:error', { message: `Antigravity: ${err.message}` }));

  wakeWordService.on('status', (st) => {
    statusSnapshot.wakeWord = st;
    broadcastStatus();
  });
  wakeWordService.on('wake', (info) => {
    wakeAndShowInterface(true, info);
  });
  wakeWordService.on('error', (err) => sendToRenderer('lina:error', { message: `WakeWord: ${err.message}` }));

  geminiLiveBridge.on('status', (st) => {
    statusSnapshot.geminiLive = st;
    broadcastStatus();
  });
  geminiLiveBridge.on('state', (st) => sendToRenderer('lina:state-change', st));
  geminiLiveBridge.on('audioOutput', (chunk) => sendToRenderer('lina:audio-output', chunk));
  geminiLiveBridge.on('audioInterrupted', () => sendToRenderer('lina:audio-interrupted', {}));
  geminiLiveBridge.on('subtitle', (sub) => sendToRenderer('lina:subtitle', sub));
  geminiLiveBridge.on('userTranscriptDelta', (d) => sendToRenderer('lina:user-transcript-delta', d));
  geminiLiveBridge.on('assistantEnglishDelta', (d) => sendToRenderer('lina:assistant-english-delta', d));
  geminiLiveBridge.on('chatMessage', (msg) => sendToRenderer('lina:chat-message', msg));
  geminiLiveBridge.on('telemetry', (ev) => sendToRenderer('lina:telemetry', ev));
  geminiLiveBridge.on('error', (err) => sendToRenderer('lina:error', { message: err.message }));

  // Warm Hybrid Desktop Engine (Python MCP if present, else built-in zero-dependency Native Windows Engine)
  myAgentAiBridge.connect().catch((err) => {
    sendToRenderer('lina:telemetry', {
      source: 'desktop',
      phase: 'warn',
      message: err.message,
    });
  });

  // NEVER auto-start Antigravity CLI unless explicitly opted in by a power user (0 shared Antigravity tokens!)
  if (settings.enableAntigravity === true) {
    antigravityBridge.ensureReady().catch((err) => {
      sendToRenderer('lina:telemetry', {
        source: 'antigravity',
        phase: 'warn',
        message: err.message,
      });
    });
  }
}

function createMainWindow(startHidden = false) {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 920,
    minHeight: 640,
    show: !startHidden,
    frame: false,
    transparent: false,
    backgroundColor: '#040814',
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  const smokeArg = process.argv.find((a) => a.startsWith('--smoke-out='));
  if (smokeArg) {
    const outPath = smokeArg.slice('--smoke-out='.length);
    const consoleErrors = [];
    mainWindow.webContents.on('console-message', (ev) => {
      const lvl = ev.level;
      if (lvl === 'warning' || lvl === 'error' || Number(lvl) >= 2) {
        consoleErrors.push(`[${lvl}] ${ev.message} (${ev.sourceId}:${ev.lineNumber})`);
      }
    });
    mainWindow.webContents.on('render-process-gone', (_ev, details) => {
      consoleErrors.push(`render-process-gone: ${JSON.stringify(details)}`);
    });
    mainWindow.webContents.on('did-fail-load', (_ev, code, desc) => {
      consoleErrors.push(`did-fail-load ${code}: ${desc}`);
    });
    mainWindow.webContents.once('did-finish-load', () => {
      const delayMs = isSmokeOnboarding ? 3500 : 7500;
      setTimeout(async () => {
        try {
          const img = await mainWindow.webContents.capturePage();
          require('fs').mkdirSync(path.dirname(outPath), { recursive: true });
          require('fs').writeFileSync(outPath, img.toPNG());
          console.log('SMOKE_CAPTURED=' + outPath);
          console.log('SMOKE_ERRORS=' + JSON.stringify(consoleErrors));
          console.log('SMOKE_STATUS=' + JSON.stringify(statusSnapshot));
        } finally {
          isQuitting = true;
          app.quit();
        }
      }, delayMs);
    });
  }

  mainWindow.on('close', (event) => {
    if (!isQuitting && settings && settings.backgroundMode) {
      event.preventDefault();
      enterBackgroundSleep();
    }
  });

  mainWindow.on('minimize', () => {
    if (settings && settings.backgroundMode) {
      enterBackgroundSleep();
    }
  });
}

function registerIpcHandlers() {
  ipcMain.handle('lina:get-initial-state', () => {
    refreshKeyStatus();
    return {
      version: pkg.version,
      settings,
      status: { ...statusSnapshot },
    };
  });

  ipcMain.handle('lina:connect-live', async () => {
    if (!hasGeminiApiKey(getKeyOptions())) {
      throw new Error('API_KEY_REQUIRED: Please enter your personal Google Gemini API key first.');
    }
    if (wakeWordService && wakeWordService.running) {
      wakeWordService.stop();
    }
    await geminiLiveBridge.connect();
    return { ok: true };
  });

  ipcMain.handle('lina:disconnect-live', async () => {
    await geminiLiveBridge.disconnect();
    return { ok: true };
  });

  ipcMain.on('lina:audio-chunk', (_ev, base64Pcm) => {
    if (geminiLiveBridge && geminiLiveBridge.connected) {
      geminiLiveBridge.sendAudioChunk(base64Pcm);
    }
  });

  ipcMain.on('lina:audio-end', () => {
    if (geminiLiveBridge && geminiLiveBridge.connected) {
      geminiLiveBridge.sendAudioStreamEnd();
    }
  });

  ipcMain.handle('lina:send-chat-text', async (_ev, text) => {
    if (!hasGeminiApiKey(getKeyOptions())) {
      throw new Error('API_KEY_REQUIRED: Please enter your personal Google Gemini API key first.');
    }
    await geminiLiveBridge.sendTextMessage(text);
    return { ok: true };
  });

  ipcMain.handle('lina:emergency-stop', async () => {
    await triggerEmergencyStop();
    return { ok: true };
  });

  ipcMain.handle('lina:reset-agent-session', async () => {
    if (geminiAgentEngine) geminiAgentEngine.resetSession();
    if (settings && settings.enableAntigravity && antigravityBridge) {
      await antigravityBridge.resetSession();
    }
    return { ok: true };
  });

  ipcMain.handle('lina:reset-antigravity', async () => {
    if (settings && settings.enableAntigravity && antigravityBridge) {
      await antigravityBridge.resetSession();
      return { ok: true };
    }
    if (geminiAgentEngine) geminiAgentEngine.resetSession();
    return { ok: true };
  });

  ipcMain.handle('lina:test-myagentai', async () => {
    const info = await myAgentAiBridge.callTool('get_screen_info', {}, { autoHide: false });
    return { ...info, mode: myAgentAiBridge.mode };
  });

  ipcMain.handle('lina:sleep-to-background', async () => {
    await enterBackgroundSleep();
    return { ok: true };
  });

  ipcMain.handle('lina:minimize-window', () => {
    if (mainWindow) mainWindow.minimize();
  });

  ipcMain.handle('lina:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle('lina:close-window', () => {
    if (settings && settings.backgroundMode) {
      enterBackgroundSleep();
    } else {
      isQuitting = true;
      app.quit();
    }
  });

  ipcMain.handle('lina:open-external-url', async (_ev, url) => {
    const clean = String(url || '').trim();
    const allowed = ALLOWED_EXTERNAL_PREFIXES.some((prefix) => clean.startsWith(prefix));
    if (!allowed) {
      throw new Error('Blocked non-whitelisted external URL.');
    }
    await shell.openExternal(clean);
    return { ok: true };
  });

  ipcMain.handle('lina:get-settings', () => {
    refreshKeyStatus();
    return {
      settings,
      hasApiKey: statusSnapshot.hasApiKey,
      keyInfo: statusSnapshot.keyInfo,
    };
  });

  ipcMain.handle('lina:update-settings', async (_ev, partial) => {
    const prev = settings || {};
    settings = saveSettings(partial, app.getPath('userData'));
    if (geminiLiveBridge) {
      geminiLiveBridge.updateSettings(settings);
      const voiceChanged =
        (partial.voiceName && partial.voiceName !== prev.voiceName) ||
        (partial.thinkingLevel && partial.thinkingLevel !== prev.thinkingLevel) ||
        (partial.liveModel && partial.liveModel !== prev.liveModel);
      if (voiceChanged && geminiLiveBridge.connected) {
        await geminiLiveBridge.disconnect();
        await geminiLiveBridge.connect();
      }
    }
    if (wakeWordService && partial.wakePhrase) {
      wakeWordService.setWakePhrase(partial.wakePhrase);
    }
    if (Object.prototype.hasOwnProperty.call(partial || {}, 'launchAtStartup')) {
      applyStartupSetting(settings.launchAtStartup);
    }
    if (Object.prototype.hasOwnProperty.call(partial || {}, 'enableAntigravity')) {
      if (settings.enableAntigravity) {
        antigravityBridge.ensureReady().catch((err) => {
          sendToRenderer('lina:telemetry', { source: 'antigravity', phase: 'warn', message: err.message });
        });
      } else {
        await antigravityBridge.stop();
      }
    }
    broadcastStatus();
    updateTrayMenu();
    return settings;
  });

  ipcMain.handle('lina:validate-and-save-api-key', async (_ev, rawKey) => {
    const check = await validateGeminiApiKey(rawKey);
    if (!check.valid) {
      return {
        ok: false,
        code: check.code,
        messageAr: check.messageAr,
        messageEn: check.messageEn,
      };
    }

    const userDataDir = app.getPath('userData');
    saveGeminiApiKey(check.cleaned, { userDataDir });
    if (geminiAgentEngine) geminiAgentEngine.resetSession();
    broadcastStatus();

    if (geminiLiveBridge && geminiLiveBridge.connected) {
      await geminiLiveBridge.disconnect();
      await geminiLiveBridge.connect();
    }

    return {
      ok: true,
      hasApiKey: true,
      keyInfo: getApiKeyInfo(getKeyOptions()),
      messageAr: check.messageAr,
      messageEn: check.messageEn,
    };
  });

  // Backward-compatible alias that also runs live validation
  ipcMain.handle('lina:save-api-key', async (_ev, rawKey) => {
    const check = await validateGeminiApiKey(rawKey);
    if (!check.valid) {
      throw new Error(check.messageAr || check.messageEn);
    }
    const userDataDir = app.getPath('userData');
    saveGeminiApiKey(check.cleaned, { userDataDir });
    if (geminiAgentEngine) geminiAgentEngine.resetSession();
    broadcastStatus();
    if (geminiLiveBridge && geminiLiveBridge.connected) {
      await geminiLiveBridge.disconnect();
      await geminiLiveBridge.connect();
    }
    return { ok: true, hasApiKey: true, keyInfo: getApiKeyInfo(getKeyOptions()) };
  });

  ipcMain.handle('lina:clear-api-key', async () => {
    if (geminiLiveBridge && geminiLiveBridge.connected) {
      await geminiLiveBridge.disconnect();
    }
    if (geminiAgentEngine) geminiAgentEngine.resetSession();
    clearGeminiApiKey(app.getPath('userData'));
    broadcastStatus();
    return {
      ok: true,
      hasApiKey: statusSnapshot.hasApiKey,
      keyInfo: statusSnapshot.keyInfo,
    };
  });
}

app.on('second-instance', () => {
  wakeAndShowInterface(false);
});

app.whenReady().then(async () => {
  settings = loadSettings(app.getPath('userData'));

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(!isSmokeRun && (permission === 'media' || permission === 'audioCapture'));
  });

  createTray();
  initializeBridges();
  registerIpcHandlers();

  const startInBackground = process.argv.includes('--background');
  createMainWindow(startInBackground);

  if (!isSmokeRun) {
    applyStartupSetting(Boolean(settings.launchAtStartup));
    globalShortcut.register('CommandOrControl+Shift+L', () => {
      if (mainWindow && mainWindow.isVisible()) {
        enterBackgroundSleep();
      } else {
        wakeAndShowInterface(true);
      }
    });
  }

  if (!isSmokeRun && startInBackground && settings.backgroundMode) {
    wakeWordService.start();
  }
});

app.on('will-quit', async () => {
  globalShortcut.unregisterAll();
  if (wakeWordService) wakeWordService.stop();
  if (geminiLiveBridge) await geminiLiveBridge.disconnect();
  if (myAgentAiBridge) await myAgentAiBridge.disconnect();
  if (antigravityBridge) await antigravityBridge.stop();
});

app.on('window-all-closed', (e) => {
  if (settings && settings.backgroundMode && !isQuitting) {
    e.preventDefault();
  } else {
    app.quit();
  }
});
