import { CyberFaceScene } from './face3d.js';
import { AudioEngine } from './audioEngine.js';

const AI_STUDIO_KEY_URL = 'https://aistudio.google.com/apikey';
const $ = (id) => document.getElementById(id);

const ui = {
  appVersionTag: $('app-version-tag'),
  faceHost: $('face-canvas-host'),
  hudStateBadge: $('hud-state-badge'),
  hudWakePhrase: $('hud-wake-phrase'),
  hudTelemetryLine: $('hud-telemetry-line'),
  spectrumCanvas: $('spectrum-canvas'),
  userHeardLine: $('user-heard-line'),
  arabicSubtitle: $('arabic-subtitle'),
  englishCaption: $('english-caption'),

  pillLive: $('pill-live'),
  pillAgent: $('pill-agent'),
  pillMyAgent: $('pill-myagent'),
  pillWake: $('pill-wake'),

  btnVoiceOrb: $('btn-voice-orb'),
  orbLabel: $('orb-label'),
  btnToggleChat: $('btn-toggle-chat'),
  btnCloseChat: $('btn-close-chat'),
  chatDrawer: $('chat-drawer'),
  chatMessages: $('chat-messages'),
  chatForm: $('chat-form'),
  chatInput: $('chat-input'),
  telemetryFeed: $('telemetry-feed'),

  btnEmergencyStop: $('btn-emergency-stop'),
  btnPulseToggle: $('btn-pulse-toggle'),
  btnSleep: $('btn-sleep'),
  btnSettings: $('btn-settings'),
  btnMin: $('btn-min'),
  btnMax: $('btn-max'),
  btnClose: $('btn-close'),

  // Mandatory First-Run BYOK API Key Onboarding Gate
  onboardingModal: $('onboarding-modal'),
  onboardingForm: $('onboarding-form'),
  onboardingApiKey: $('onboarding-api-key'),
  btnToggleOnboardingEye: $('btn-toggle-onboarding-eye'),
  onboardingFeedback: $('onboarding-feedback'),
  btnOpenAiStudio: $('btn-open-aistudio'),
  btnVerifyStart: $('btn-verify-start'),

  // Settings Modal
  settingsModal: $('settings-modal'),
  btnCloseSettings: $('btn-close-settings'),
  btnSaveSettings: $('btn-save-settings'),
  setBackgroundMode: $('set-background-mode'),
  setStartup: $('set-startup'),
  setConfirmSensitive: $('set-confirm-sensitive'),
  setAutoHide: $('set-autohide'),
  setWakePhrase: $('set-wake-phrase'),
  setVoice: $('set-voice'),
  setThinking: $('set-thinking'),
  setAgentModel: $('set-agent-model'),
  setDensity: $('set-density'),
  setPulseEnabled: $('set-pulse-enabled'),
  setPulseVolume: $('set-pulse-volume'),
  setWorkdir: $('set-workdir'),
  setEnableAgy: $('set-enable-agy'),
  setApiKey: $('set-api-key'),
  btnSaveKey: $('btn-save-key'),
  btnClearKey: $('btn-clear-key'),
  btnSettingsAiStudio: $('btn-settings-aistudio'),
  apiKeyStatus: $('api-key-status'),
  btnTestMyAgent: $('btn-test-myagent'),
  btnResetAgy: $('btn-reset-agy'),
};

let faceScene = null;
let audioEngine = null;
let liveConnected = false;
let voiceActivating = false;
let hasValidKey = false;
let micMuted = false;
let isSleeping = false;
let currentSettings = {};
const renderedMessageIds = new Set();
const spectrumCtx = ui.spectrumCanvas ? ui.spectrumCanvas.getContext('2d') : null;

function pushTelemetryChip(text) {
  const chip = document.createElement('span');
  chip.className = 'tele-chip';
  chip.textContent = text;
  ui.telemetryFeed.prepend(chip);
  while (ui.telemetryFeed.children.length > 14) {
    ui.telemetryFeed.removeChild(ui.telemetryFeed.lastChild);
  }
  ui.hudTelemetryLine.textContent = text;
}

function setOnboardingFeedback(text, kind = 'info') {
  if (!ui.onboardingFeedback) return;
  if (!text) {
    ui.onboardingFeedback.classList.add('hidden');
    ui.onboardingFeedback.textContent = '';
    return;
  }
  ui.onboardingFeedback.className = `onboarding-feedback ${kind}`;
  ui.onboardingFeedback.textContent = text;
}

function showOnboardingGate(show) {
  if (!ui.onboardingModal) return;
  ui.onboardingModal.classList.toggle('hidden', !show);
  if (show && ui.onboardingApiKey) {
    setTimeout(() => ui.onboardingApiKey.focus(), 120);
  }
}

function renderKeyStatusLabel(keyInfo) {
  if (!ui.apiKeyStatus) return;
  if (keyInfo && keyInfo.hasApiKey) {
    const lockTag = keyInfo.encrypted ? '🔒 مشفّر محلياً (Windows DPAPI)' : (keyInfo.source === 'env' ? '⚙ من متغير البيئة GEMINI_API_KEY' : '✓ محفوظ محلياً');
    ui.apiKeyStatus.className = 'hint-text';
    ui.apiKeyStatus.textContent = `${lockTag} · ${keyInfo.maskedKey || ''}`;
  } else {
    ui.apiKeyStatus.className = 'hint-text warn';
    ui.apiKeyStatus.textContent = '⚠ لا يوجد مفتاح Google Gemini API محفوظ حالياً.';
  }
}

function appendChatBubble(msg) {
  if (!msg || !msg.id || renderedMessageIds.has(msg.id)) return;
  renderedMessageIds.add(msg.id);

  const bubble = document.createElement('div');
  bubble.className = `msg-bubble ${msg.role === 'user' ? 'user' : 'assistant'}`;

  const mainText = document.createElement('div');
  mainText.textContent = msg.role === 'user' ? msg.text : (msg.textAr || msg.textEn || '');
  bubble.appendChild(mainText);

  const meta = document.createElement('div');
  meta.className = 'msg-meta';
  const timeStr = new Date(msg.timestamp || Date.now()).toLocaleTimeString('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const tag = document.createElement('span');
  tag.textContent = msg.role === 'user' ? `أنت · ${timeStr}` : `لينا · ${timeStr}`;
  meta.appendChild(tag);

  if (msg.role !== 'user' && msg.textEn && msg.textEn !== msg.textAr) {
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'msg-en-toggle';
    toggleBtn.textContent = 'النص الإنجليزي';

    const enBox = document.createElement('div');
    enBox.className = 'msg-en-box hidden';
    enBox.textContent = msg.textEn;

    toggleBtn.addEventListener('click', () => {
      enBox.classList.toggle('hidden');
    });

    meta.appendChild(toggleBtn);
    bubble.appendChild(meta);
    bubble.appendChild(enBox);
  } else {
    bubble.appendChild(meta);
  }

  ui.chatMessages.appendChild(bubble);
  ui.chatMessages.scrollTop = ui.chatMessages.scrollHeight;
}

function updateConnectionPills(status) {
  if (!status) return;
  hasValidKey = Boolean(status.hasApiKey);

  ui.pillLive.classList.toggle('online', Boolean(status.geminiLive && status.geminiLive.connected));
  if (ui.pillAgent) {
    ui.pillAgent.classList.toggle('online', Boolean(status.byokAgent && status.byokAgent.ready));
  }
  ui.pillMyAgent.classList.toggle('online', Boolean(status.myAgentAi && status.myAgentAi.connected));
  if (status.myAgentAi && status.myAgentAi.mode) {
    ui.pillMyAgent.title =
      status.myAgentAi.mode === 'python-mcp'
        ? 'Desktop Engine: MyAgentAI Python MCP Server (20 Tools)'
        : 'Desktop Engine: Built-in Native Windows Engine (Zero Python Required)';
  }

  const wakeListening = Boolean(status.wakeWord && status.wakeWord.listening);
  ui.pillWake.classList.toggle('listening-wake', wakeListening);

  liveConnected = Boolean(status.geminiLive && status.geminiLive.connected);
  updateVoiceOrbUI();

  if (status.keyInfo) {
    renderKeyStatusLabel(status.keyInfo);
  }
}

function updateVoiceOrbUI() {
  ui.btnVoiceOrb.classList.toggle('active', liveConnected && !micMuted);
  ui.btnVoiceOrb.classList.toggle('muted', liveConnected && micMuted);
  if (!hasValidKey) {
    ui.orbLabel.textContent = 'API KEY';
  } else if (!liveConnected) {
    ui.orbLabel.textContent = 'CONNECT';
  } else if (micMuted) {
    ui.orbLabel.textContent = 'MUTED';
  } else {
    ui.orbLabel.textContent = 'LIVE';
  }
}

function setHudState(phase) {
  const clean = String(phase || 'idle').toUpperCase();
  ui.hudStateBadge.textContent = clean;
  if (faceScene) {
    faceScene.setState(phase || 'idle');
  }
  if (audioEngine) {
    audioEngine.setPhase(phase || 'idle');
  }
}

function drawSpectrum(levels) {
  if (!spectrumCtx || !ui.spectrumCanvas) return;
  const w = ui.spectrumCanvas.width;
  const h = ui.spectrumCanvas.height;
  spectrumCtx.clearRect(0, 0, w, h);

  const bars = 40;
  const energy = Math.max(levels.voiceLevel || 0, (levels.micLevel || 0) * 0.75);
  const now = performance.now() * 0.006;

  for (let i = 0; i < bars; i++) {
    const centerDist = Math.abs(i - bars / 2) / (bars / 2);
    const envelope = 1.0 - centerDist * 0.75;
    const wave = 0.2 + 0.8 * Math.abs(Math.sin(now + i * 0.42));
    const barH = Math.max(3, (4 + energy * 36 * wave) * envelope);
    const x = (i / bars) * w + 2;
    const y = (h - barH) / 2;

    spectrumCtx.fillStyle = levels.voiceLevel > 0.08 ? 'rgba(94, 252, 255, 0.9)' : 'rgba(0, 196, 255, 0.55)';
    spectrumCtx.fillRect(x, y, 6, barH);
  }
}

async function activateVoiceSession() {
  if (!hasValidKey) {
    showOnboardingGate(true);
    return;
  }
  if (!currentSettings || voiceActivating) return;
  voiceActivating = true;
  try {
    setHudState('connecting');
    await audioEngine.ensureContext();
    await window.linaAPI.connectLive();
    const micOk = await audioEngine.startMic();
    if (!micOk) {
      pushTelemetryChip('[MIC] Microphone unavailable — text chat remains ready');
    } else {
      micMuted = false;
      audioEngine.setMicMuted(false);
    }
    setHudState('listening');
    updateVoiceOrbUI();
  } catch (err) {
    setHudState('idle');
    const msg = String((err && err.message) || err || '');
    if (/429|quota|RESOURCE_EXHAUSTED/i.test(msg)) {
      ui.arabicSubtitle.textContent = 'تم استهلاك حصة مفتاح API مؤقتاً (Quota 429) — جرّب بعد قليل أو حدّث المفتاح من الإعدادات ⚙.';
    } else if (/API_KEY_INVALID|invalid|UNAUTHENTICATED|403/i.test(msg)) {
      ui.arabicSubtitle.textContent = 'مفتاح Google Gemini API غير صالح — برجاء تحديثه من الإعدادات ⚙.';
    } else {
      ui.arabicSubtitle.textContent = `تعذر الاتصال الصوتي: ${msg}`;
    }
  } finally {
    voiceActivating = false;
  }
}

async function init() {
  const initial = await window.linaAPI.getInitialState();
  currentSettings = initial.settings || {};
  if (ui.appVersionTag && initial.version) {
    ui.appVersionTag.textContent = `v${initial.version}`;
  }

  faceScene = new CyberFaceScene(
    ui.faceHost,
    currentSettings.particleDensity || 'high'
  );
  faceScene.onAvatarClick = async () => {
    if (!hasValidKey) {
      showOnboardingGate(true);
      return;
    }
    audioEngine.playCue('wake');
    if (!liveConnected && currentSettings) {
      await activateVoiceSession();
    }
  };
  faceScene.triggerBootAnimation();

  audioEngine = new AudioEngine({
    onMicChunk: (base64Pcm) => {
      window.linaAPI.sendAudioChunk(base64Pcm);
    },
    onError: (err) => {
      pushTelemetryChip(`[AUDIO] ${err.message}`);
    },
  });
  audioEngine.setPulseEnabled(currentSettings.digitalPulseEnabled !== false);
  audioEngine.setPulseVolume(
    typeof currentSettings.digitalPulseVolume === 'number' ? currentSettings.digitalPulseVolume : 0.16
  );
  if (ui.btnPulseToggle) {
    ui.btnPulseToggle.style.opacity = currentSettings.digitalPulseEnabled !== false ? '1' : '0.45';
  }

  ui.hudWakePhrase.textContent = `"${currentSettings.wakePhrase || 'Open Computer Lina'}"`;
  updateConnectionPills(initial.status);

  const syncAudioLoop = () => {
    if (!isSleeping && !document.hidden) {
      const levels = audioEngine.getTelemetryLevels();
      if (faceScene) {
        faceScene.setAudioLevels(levels);
        if (audioEngine.isOutputPlaying() && faceScene.state !== 'speaking') {
          setHudState('speaking');
        } else if (!audioEngine.isOutputPlaying() && faceScene.state === 'speaking') {
          setHudState(liveConnected ? 'listening' : 'idle');
        }
      }
      drawSpectrum(levels);
    }
    requestAnimationFrame(syncAudioLoop);
  };
  requestAnimationFrame(syncAudioLoop);

  document.addEventListener('visibilitychange', () => {
    if (faceScene) {
      faceScene.setPaused(document.hidden || isSleeping);
    }
  });

  // Wire Main -> Renderer events
  window.linaAPI.onConnectionStatus((status) => updateConnectionPills(status));

  window.linaAPI.onStateChange(({ phase, tool }) => {
    setHudState(phase);
    if (tool) pushTelemetryChip(`[EXEC] ${tool}`);
  });

  window.linaAPI.onAudioOutput(({ data }) => {
    audioEngine.enqueuePcm24k(data);
  });

  window.linaAPI.onAudioInterrupted(() => {
    audioEngine.interruptOutput();
  });

  window.linaAPI.onUserTranscriptDelta(({ text }) => {
    ui.userHeardLine.textContent = text ? `🎙️ ${text}` : '';
  });

  window.linaAPI.onAssistantEnglishDelta(({ text }) => {
    if (text) {
      ui.englishCaption.textContent = text;
    }
  });

  window.linaAPI.onSubtitle(({ textAr, textEn, final }) => {
    if (textAr) {
      ui.arabicSubtitle.textContent = textAr;
    }
    if (textEn) {
      ui.englishCaption.textContent = textEn;
    }
    if (final) {
      setTimeout(() => {
        ui.userHeardLine.textContent = '';
      }, 2500);
    }
  });

  window.linaAPI.onChatMessage((msg) => appendChatBubble(msg));

  window.linaAPI.onTelemetry((ev) => {
    if (!ev) return;
    const tag = String(ev.source || 'SYS').toUpperCase();
    const msg = ev.tool ? `${ev.phase}: ${ev.tool}` : (ev.message || ev.title || ev.phase || 'event');
    pushTelemetryChip(`[${tag}] ${msg}`);
    if (ev.phase === 'tool_start') {
      audioEngine.playCue('tool');
    }
  });

  window.linaAPI.onWakeTriggered(async ({ wakeMeta }) => {
    isSleeping = false;
    if (faceScene) {
      faceScene.setPaused(false);
      faceScene.triggerBootAnimation();
    }
    if (!hasValidKey) {
      showOnboardingGate(true);
      return;
    }
    await audioEngine.ensureContext();
    await audioEngine.resumeFromSleep();
    audioEngine.playCue('wake');
    pushTelemetryChip(`[WAKE] "${(wakeMeta && wakeMeta.phrase) || 'Open Computer Lina'}"`);
    await audioEngine.startMic();
    micMuted = false;
    audioEngine.setMicMuted(false);
    setHudState('listening');
    updateVoiceOrbUI();
  });

  window.linaAPI.onEnterSleep(async () => {
    isSleeping = true;
    if (faceScene) {
      faceScene.setPaused(true);
    }
    if (audioEngine) {
      await audioEngine.suspendForSleep();
    }
    setHudState('standby');
    pushTelemetryChip('[SLEEP] Background Wake Listening ("Open Computer Lina")');
  });

  window.linaAPI.onError(({ message }) => {
    pushTelemetryChip(`[ERR] ${message}`);
    ui.arabicSubtitle.textContent = `تنبيه: ${message}`;
  });

  // Enforce mandatory BYOK First-Run Onboarding Gate if no personal API key is configured
  if (initial.status && initial.status.hasApiKey) {
    showOnboardingGate(false);
    activateVoiceSession();
  } else {
    ui.arabicSubtitle.textContent = 'أدخل مفتاح Google Gemini API الخاص بك لتفعيل LINA AI.';
    showOnboardingGate(true);
  }

  bindUiInteractions();
}

function bindUiInteractions() {
  // First-Run BYOK Onboarding Gate Interactions
  if (ui.btnOpenAiStudio) {
    ui.btnOpenAiStudio.addEventListener('click', () => {
      window.linaAPI.openExternalUrl(AI_STUDIO_KEY_URL);
    });
  }

  if (ui.btnSettingsAiStudio) {
    ui.btnSettingsAiStudio.addEventListener('click', () => {
      window.linaAPI.openExternalUrl(AI_STUDIO_KEY_URL);
    });
  }

  if (ui.btnToggleOnboardingEye && ui.onboardingApiKey) {
    ui.btnToggleOnboardingEye.addEventListener('click', () => {
      ui.onboardingApiKey.type = ui.onboardingApiKey.type === 'password' ? 'text' : 'password';
    });
  }

  if (ui.onboardingForm) {
    ui.onboardingForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawKey = ui.onboardingApiKey.value.trim();
      if (!rawKey) {
        setOnboardingFeedback('من فضلك أدخل مفتاح Google Gemini API أولاً.', 'error');
        return;
      }

      ui.btnVerifyStart.disabled = true;
      setOnboardingFeedback('⏳ جاري التحقق من المفتاح مباشرة مع خوادم Google Gemini...', 'info');
      try {
        const res = await window.linaAPI.validateAndSaveApiKey(rawKey);
        if (!res.ok) {
          setOnboardingFeedback(`⚠ ${res.messageAr || res.messageEn}`, 'error');
          return;
        }
        hasValidKey = true;
        ui.onboardingApiKey.value = '';
        setOnboardingFeedback('✓ تم التحقق من المفتاح وتشفيره محلياً بنجاح! جاري تشغيل LINA AI...', 'success');
        pushTelemetryChip('[BYOK] Personal Gemini API key verified & encrypted');
        setTimeout(async () => {
          showOnboardingGate(false);
          setOnboardingFeedback('', 'info');
          ui.arabicSubtitle.textContent = 'أهلاً يا فندم، لينا جاهزة وتعمل بمفتاحك الشخصي بأمان.';
          await activateVoiceSession();
        }, 750);
      } catch (err) {
        setOnboardingFeedback(`⚠ خطأ أثناء التحقق: ${err.message}`, 'error');
      } finally {
        ui.btnVerifyStart.disabled = false;
      }
    });
  }

  ui.btnVoiceOrb.addEventListener('click', async () => {
    if (!hasValidKey) {
      showOnboardingGate(true);
      return;
    }
    if (!liveConnected) {
      await activateVoiceSession();
    } else {
      micMuted = !micMuted;
      audioEngine.setMicMuted(micMuted);
      if (micMuted) {
        window.linaAPI.sendAudioEnd();
      }
      updateVoiceOrbUI();
    }
  });

  ui.btnToggleChat.addEventListener('click', () => {
    ui.chatDrawer.classList.toggle('open');
  });

  ui.btnCloseChat.addEventListener('click', () => {
    ui.chatDrawer.classList.remove('open');
  });

  ui.chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!hasValidKey) {
      showOnboardingGate(true);
      return;
    }
    const text = ui.chatInput.value.trim();
    if (!text) return;
    ui.chatInput.value = '';
    await audioEngine.ensureContext();
    try {
      await window.linaAPI.sendChatText(text);
    } catch (err) {
      ui.arabicSubtitle.textContent = `تعذر إرسال الرسالة: ${err.message}`;
    }
  });

  ui.btnEmergencyStop.addEventListener('click', async () => {
    audioEngine.interruptOutput();
    audioEngine.playCue('abort');
    await window.linaAPI.emergencyStop();
    setHudState('idle');
    ui.arabicSubtitle.textContent = 'تم تنفيذ الإيقاف الفوري لكل الأدوات.';
  });

  if (ui.btnPulseToggle) {
    ui.btnPulseToggle.addEventListener('click', async () => {
      const nextEnabled = !audioEngine.pulseEnabled;
      await audioEngine.ensureContext();
      audioEngine.setPulseEnabled(nextEnabled);
      ui.btnPulseToggle.style.opacity = nextEnabled ? '1' : '0.45';
      currentSettings = await window.linaAPI.updateSettings({ digitalPulseEnabled: nextEnabled });
      pushTelemetryChip(`[AUDIO] Digital Pulse ${nextEnabled ? 'ON' : 'OFF'}`);
    });
  }

  ui.btnSleep.addEventListener('click', () => {
    if (!hasValidKey) {
      setOnboardingFeedback('أدخل مفتاح Google Gemini API أولاً لتفعيل وضع الخلفية والاستيقاظ الصوتي.', 'info');
      return;
    }
    window.linaAPI.minimizeToBackground();
  });
  ui.btnMin.addEventListener('click', () => window.linaAPI.minimizeWindow());
  ui.btnMax.addEventListener('click', () => window.linaAPI.toggleMaximize());
  ui.btnClose.addEventListener('click', () => window.linaAPI.closeWindow());

  // Settings Modal
  ui.btnSettings.addEventListener('click', async () => {
    if (!hasValidKey) {
      showOnboardingGate(true);
      setOnboardingFeedback('أكمل إدخال مفتاح Google Gemini API هنا أولاً، وبعدها ستفتح لك كافة الإعدادات.', 'info');
      return;
    }
    const { settings, keyInfo } = await window.linaAPI.getSettings();
    currentSettings = settings;
    ui.setBackgroundMode.checked = Boolean(settings.backgroundMode);
    ui.setStartup.checked = Boolean(settings.launchAtStartup);
    ui.setConfirmSensitive.checked = settings.confirmSensitiveActions !== false;
    ui.setAutoHide.checked = settings.autoHideOnScreenCapture !== false;
    ui.setWakePhrase.value = settings.wakePhrase || 'Open Computer Lina';
    ui.setVoice.value = settings.voiceName || 'Aoede';
    ui.setThinking.value = settings.thinkingLevel || 'minimal';
    if (ui.setAgentModel) {
      ui.setAgentModel.value = settings.agentModel || 'gemini-4-hydrogen';
    }
    ui.setDensity.value = settings.particleDensity || 'high';
    ui.setPulseEnabled.checked = settings.digitalPulseEnabled !== false;
    ui.setPulseVolume.value = String(
      typeof settings.digitalPulseVolume === 'number' ? settings.digitalPulseVolume : 0.16
    );
    ui.setWorkdir.value = settings.workingDirectory || '';
    if (ui.setEnableAgy) {
      ui.setEnableAgy.checked = Boolean(settings.enableAntigravity);
    }
    ui.setApiKey.value = '';
    renderKeyStatusLabel(keyInfo);
    ui.settingsModal.classList.remove('hidden');
  });

  ui.btnCloseSettings.addEventListener('click', () => {
    ui.settingsModal.classList.add('hidden');
  });

  ui.btnSaveKey.addEventListener('click', async () => {
    const val = ui.setApiKey.value.trim();
    if (!val) return;
    ui.btnSaveKey.disabled = true;
    ui.apiKeyStatus.className = 'hint-text';
    ui.apiKeyStatus.textContent = '⏳ جاري التحقق من المفتاح مع Google...';
    try {
      const res = await window.linaAPI.validateAndSaveApiKey(val);
      if (!res.ok) {
        ui.apiKeyStatus.className = 'hint-text error';
        ui.apiKeyStatus.textContent = `⚠ ${res.messageAr || res.messageEn}`;
        return;
      }
      ui.setApiKey.value = '';
      renderKeyStatusLabel(res.keyInfo);
      pushTelemetryChip('[BYOK] API key updated & verified');
    } catch (err) {
      ui.apiKeyStatus.className = 'hint-text error';
      ui.apiKeyStatus.textContent = `⚠ ${err.message}`;
    } finally {
      ui.btnSaveKey.disabled = false;
    }
  });

  if (ui.btnClearKey) {
    ui.btnClearKey.addEventListener('click', async () => {
      const res = await window.linaAPI.clearGeminiApiKey();
      renderKeyStatusLabel(res.keyInfo);
      if (!res.hasApiKey) {
        ui.settingsModal.classList.add('hidden');
        setOnboardingFeedback('تم حذف المفتاح من جهازك. أدخل مفتاحاً جديداً للمتابعة.', 'info');
        showOnboardingGate(true);
      }
    });
  }

  ui.btnSaveSettings.addEventListener('click', async () => {
    const next = await window.linaAPI.updateSettings({
      backgroundMode: ui.setBackgroundMode.checked,
      launchAtStartup: ui.setStartup.checked,
      confirmSensitiveActions: ui.setConfirmSensitive.checked,
      autoHideOnScreenCapture: ui.setAutoHide.checked,
      wakePhrase: ui.setWakePhrase.value.trim() || 'Open Computer Lina',
      voiceName: ui.setVoice.value,
      thinkingLevel: ui.setThinking.value,
      agentModel: ui.setAgentModel ? ui.setAgentModel.value : 'gemini-4-hydrogen',
      particleDensity: ui.setDensity.value,
      digitalPulseEnabled: ui.setPulseEnabled.checked,
      digitalPulseVolume: parseFloat(ui.setPulseVolume.value) || 0.16,
      workingDirectory: ui.setWorkdir.value.trim(),
      enableAntigravity: ui.setEnableAgy ? ui.setEnableAgy.checked : false,
    });
    currentSettings = next;
    ui.hudWakePhrase.textContent = `"${next.wakePhrase}"`;
    if (faceScene) {
      faceScene.setDensity(next.particleDensity);
    }
    if (audioEngine) {
      audioEngine.setPulseEnabled(next.digitalPulseEnabled !== false);
      audioEngine.setPulseVolume(next.digitalPulseVolume);
    }
    if (ui.btnPulseToggle) {
      ui.btnPulseToggle.style.opacity = next.digitalPulseEnabled !== false ? '1' : '0.45';
    }
    ui.settingsModal.classList.add('hidden');
    pushTelemetryChip('[SETTINGS] Saved');
  });

  ui.btnTestMyAgent.addEventListener('click', async () => {
    try {
      const res = await window.linaAPI.runQuickMyAgentTest();
      const modeLabel = res.mode === 'python-mcp' ? 'MyAgentAI MCP' : 'Native Windows Engine';
      pushTelemetryChip(`[DESKTOP] ${res.ok ? `${modeLabel} OK` : 'Error'}`);
      ui.apiKeyStatus.className = res.ok ? 'hint-text' : 'hint-text error';
      ui.apiKeyStatus.textContent = res.ok
        ? `✓ محرك التحكم متصل بنجاح (${modeLabel}).`
        : '⚠ تعذر اختبار محرك التحكم.';
    } catch (err) {
      ui.apiKeyStatus.className = 'hint-text error';
      ui.apiKeyStatus.textContent = `⚠ خطأ: ${err.message}`;
    }
  });

  ui.btnResetAgy.addEventListener('click', async () => {
    try {
      await window.linaAPI.resetAgentSession();
      ui.apiKeyStatus.className = 'hint-text';
      ui.apiKeyStatus.textContent = '✓ تم تجديد جلسة الـ Agent بنجاح.';
    } catch (err) {
      ui.apiKeyStatus.className = 'hint-text error';
      ui.apiKeyStatus.textContent = `⚠ خطأ: ${err.message}`;
    }
  });
}

init().catch((err) => {
  console.error(err);
  if (ui.arabicSubtitle) {
    ui.arabicSubtitle.textContent = `خطأ في التشغيل: ${err.message}`;
  }
});
