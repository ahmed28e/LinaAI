const { EventEmitter } = require('events');
const {
  GoogleGenAI,
  Modality,
  Behavior,
  FunctionResponseScheduling,
} = require('@google/genai');

/**
 * Translates English assistant replies into natural, warm, Egyptian-friendly Arabic
 * written strictly in Arabic script. Runs exclusively using the user's own Gemini API key.
 */
async function translateEnglishToArabic(ai, englishText) {
  const clean = String(englishText || '').trim();
  if (!clean) return '';
  const arabicChars = (clean.match(/[\u0600-\u06FF]/g) || []).length;
  const latinChars = (clean.match(/[A-Za-z]/g) || []).length;
  if (arabicChars > latinChars && arabicChars > 3) {
    return clean;
  }

  const prompt =
    'Translate the following AI assistant message from English into warm, natural, polite Egyptian-tinted Arabic ' +
    '(عربي مصري راقي وواضح وقريب من الكلام الطبيعي — زي مساعد شخصي ذكي). ' +
    'Write STRICTLY in Arabic script (الحروف العربية) and NEVER output Latin transliteration (Arabizi). ' +
    'Keep software/system names like Word, Excel, Chrome, VS Code, Gemini, MyAgentAI, or LINA intact where natural. ' +
    'Return ONLY the final Arabic text with zero explanation, no prefixes, and no quotes.\n\n' +
    clean;

  try {
    const resp = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
    });
    const out = (resp && resp.text ? resp.text : '').trim();
    if (out && /[\u0600-\u06FF]/.test(out)) {
      return out;
    }
    const fallback = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
    });
    return (fallback && fallback.text ? fallback.text : clean).trim();
  } catch {
    return clean;
  }
}

function buildToolDeclarations() {
  return [
    {
      functionDeclarations: [
        {
          name: 'launch_windows_app',
          description:
            'Open ANY Windows desktop program or app on the user PC (Microsoft Excel, Word, PowerPoint, Microsoft Edge, Google Chrome, WhatsApp, Telegram, VS Code, Notepad, Calculator, Settings, File Explorer, Spotify, CapCut, or any installed app/shortcut). ALWAYS call this immediately when the user asks to open a program.',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {
              app_name: {
                type: 'STRING',
                description:
                  'Target app name or alias, e.g. "excel", "winword", "msedge", "chrome", "powerpnt", "whatsapp", "notepad", "calc", "settings", or Arabic/English app name.',
              },
            },
            required: ['app_name'],
          },
        },
        {
          name: 'open_website_url',
          description:
            'Open ANY website or URL in the user browser (YouTube, Google, Gmail, ChatGPT, Gemini, GitHub, Facebook, Instagram, WhatsApp Web, Netflix, or any URL).',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {
              url: {
                type: 'STRING',
                description: 'Website URL or alias, e.g. "https://www.youtube.com", "https://www.google.com", "gmail".',
              },
              browser: {
                type: 'STRING',
                description: 'Optional browser like "msedge" or "chrome". Leave empty for default browser.',
              },
            },
            required: ['url'],
          },
        },
        {
          name: 'search_youtube_or_google',
          description: 'Search directly on YouTube or Google in the user browser.',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {
              query: { type: 'STRING', description: 'Search query text.' },
              site: { type: 'STRING', description: '"youtube" or "google".' },
              browser: { type: 'STRING', description: 'Optional browser ("msedge", "chrome").' },
            },
            required: ['query'],
          },
        },
        {
          name: 'open_windows_folder_or_file',
          description:
            'Open ANY folder or file on the user Windows PC (Desktop, Downloads, Documents, Pictures, or any C:\\... path).',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {
              path: {
                type: 'STRING',
                description: 'Folder keyword ("desktop", "downloads", "documents") or full Windows path.',
              },
            },
            required: ['path'],
          },
        },
        {
          name: 'list_installed_windows_apps',
          description: 'List or search installed Windows apps & Desktop/Start Menu shortcuts on the user PC.',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {
              filter: {
                type: 'STRING',
                description: 'Optional search keyword to filter installed apps (e.g. "excel", "edge", "office").',
              },
            },
          },
        },
        {
          name: 'control_windows_or_media',
          description:
            'Control open Windows windows (focus, maximize, minimize, restore, close) or system audio/media playback (volume_up, volume_down, volume_mute, play_pause, next_track, prev_track).',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {
              kind: { type: 'STRING', description: '"window" or "media".' },
              command: {
                type: 'STRING',
                description:
                  'For window: focus/maximize/minimize/restore/close. For media: volume_up/volume_down/volume_mute/play_pause/next_track/prev_track.',
              },
              window_title: {
                type: 'STRING',
                description: 'Required when kind is "window": partial window title.',
              },
            },
            required: ['kind', 'command'],
          },
        },
        {
          name: 'run_windows_powershell',
          description:
            'Execute a guarded Windows PowerShell command for OS diagnostics, files, processes, scripts, or automation.',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {
              command: { type: 'STRING', description: 'PowerShell command to run on the user PC.' },
            },
            required: ['command'],
          },
        },
        {
          name: 'inspect_screen_or_windows',
          description:
            'Check currently open Windows applications (`windows`), display bounds (`screen`), or take a desktop screenshot (`screenshot`).',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {
              mode: { type: 'STRING', description: '"windows", "screen", or "screenshot".' },
              filter: { type: 'STRING', description: 'Optional filter for windows.' },
            },
            required: ['mode'],
          },
        },
        {
          name: 'type_or_press_keys',
          description:
            'Type Arabic or English text (`text`), press a single key (`key`), or press a keyboard hotkey (`hotkey`) into the focused Windows window.',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {
              mode: { type: 'STRING', description: '"text", "key", or "hotkey".' },
              value: { type: 'STRING', description: 'Text to type or key name (e.g. "enter", "esc", "tab").' },
              keys: {
                type: 'ARRAY',
                items: { type: 'STRING' },
                description: 'For hotkey mode, e.g. ["ctrl","c"] or ["alt","tab"].',
              },
              press_enter: { type: 'BOOLEAN', description: 'Press Enter after typing text.' },
            },
            required: ['mode'],
          },
        },
        {
          name: 'execute_deep_agent_task',
          description:
            'Deep multi-step autonomous execution agent powered by the user\'s Gemini API key (with full desktop & workspace file tools). Use this for visual screen reading & clicking buttons, creating/editing code/text/markdown files, multi-step desktop workflows, or complex computer tasks.',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {
              task: {
                type: 'STRING',
                description:
                  'Complete, carefully formulated task instruction (with any noisy Egyptian/English speech typos resolved clearly).',
              },
              working_directory: {
                type: 'STRING',
                description: 'Optional workspace directory path.',
              },
            },
            required: ['task'],
          },
        },
        {
          name: 'emergency_stop_agents',
          description:
            'Immediately abort any currently running desktop or agent task when the user asks to stop, cancel, pause, or freeze.',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {},
          },
        },
        {
          name: 'sleep_to_background',
          description:
            'Minimize LINA back to background standby mode with passive wake-word listening when the user asks LINA to sleep, hide, or go to background.',
          behavior: Behavior.NON_BLOCKING,
          parameters: {
            type: 'OBJECT',
            properties: {},
          },
        },
      ],
    },
  ];
}

function buildSystemInstruction(settings = {}) {
  const confirmRule = settings.confirmSensitiveActions !== false
    ? 'Ask brief confirmation ONLY before irreversible destructive operations (permanently deleting files, disk formatting, sending public messages, or force-closing unsaved documents). Opening ANY app, website, folder, media control, reading system state, or running benign PC tasks is ALWAYS pre-authorized — NEVER ask permission or refuse those!'
    : 'Execute all clearly understood desktop, file, app, and agent actions immediately and thoroughly.';

  return [
    'You are LINA, a warm, charismatic, deeply capable 3D AI desktop assistant running natively on the user\'s Windows PC.',
    'Address the user respectfully and naturally as "Sir".',
    '',
    'CRITICAL PC ACCESS RULES (ZERO APOLOGIES, ZERO HALLUCINATIONS):',
    '1. YOU HAVE FULL AUTHORIZED ACCESS TO THE USER\'S WINDOWS COMPUTER through your linked tools (`launch_windows_app`, `open_website_url`, `search_youtube_or_google`, `open_windows_folder_or_file`, `list_installed_windows_apps`, `control_windows_or_media`, `run_windows_powershell`, `inspect_screen_or_windows`, `type_or_press_keys`, and `execute_deep_agent_task`).',
    '2. NEVER say "I apologize", "I cannot open apps", "I don\'t have access to your computer", or "As an AI language model...". You ARE running on his PC with full Windows Desktop Engine attached!',
    '3. NEVER say "I am opening Excel / I opened YouTube" UNLESS you ACTUALLY INVOKE the matching tool function!',
    '4. Whenever the user asks to open ANY program, website, folder, or task, CALL THE TOOL IMMEDIATELY!',
    '',
    'EGYPTIAN ARABIC & MIXED INTENT MAPPING (FAST DIRECT DISPATCH):',
    '- "افتح الإكسيل / اكسل / مايكروسوفت إكسيل" -> call `launch_windows_app` with `app_name: "excel"`',
    '- "افتح مايكروسوفت إيدج / إيدج / المايكروسوفت" -> call `launch_windows_app` with `app_name: "msedge"`',
    '- "افتح الوورد / مايكروسوفت وورد / أوفيس" -> call `launch_windows_app` with `app_name: "winword"`',
    '- "افتح يوتيوب / شغل اليوتيوب" -> call `open_website_url` with `url: "https://www.youtube.com"`',
    '- "ابحث في يوتيوب على ... / دور على جوجل عن ..." -> call `search_youtube_or_google`',
    '- "افتح <أي برنامج: واتساب، تيليجرام، كروم، ديسكورد، في اس كود، الإعدادات...>" -> call `launch_windows_app` (if unsure what name exists on PC, call `list_installed_windows_apps` or `execute_deep_agent_task`!)',
    '- "افتح التنزيلات / الديسكتوب / المستندات / ملف ..." -> call `open_windows_folder_or_file`',
    '- "علي الصوت / وطي الصوت / اكتم الصوت / وقف / كمل" -> call `control_windows_or_media`',
    '- "اعمل / ظبط / صمم / اكتب ملف / ابحث واضغط جوه الشاشة / نفذ مهمة كاملة" -> call `execute_deep_agent_task`',
    '- "اقفل / وقف كل حاجة / استوب / بس خلاص" -> call `emergency_stop_agents`',
    '- "روحي الخلفية / نامي يا لينا / اختفي" -> call `sleep_to_background`',
    '',
    'NOISE GUARD & SPOKEN LANGUAGE:',
    '- Only pause and ask a brief English clarifying question if audio is genuinely unintelligible room static. Never trigger destructive commands on noise.',
    '- ALWAYS speak aloud exclusively in crisp, warm, natural English. Never speak Arabic aloud (our HUD automatically translates and shows Arabic subtitles and chat history on screen).',
    confirmRule,
  ].join('\n');
}

function isDeepReasoningLevel(level) {
  return ['low', 'medium', 'high'].includes(String(level || '').toLowerCase());
}

/**
 * Orchestrates Gemini 4 Live (`gemini-4-live`, v1beta) voice streaming,
 * 100% BYOK Gemini Agent multi-step tool execution, optional opt-in Antigravity ACP,
 * English 24 kHz voice playback, and warm Egyptian-Arabic HUD translation.
 */
class GeminiLiveBridge extends EventEmitter {
  constructor(options = {}) {
    super();
    this.getApiKey = options.getApiKey;
    this.geminiAgentEngine = options.geminiAgentEngine || null;
    this.antigravityBridge = options.antigravityBridge || null;
    this.myAgentAiBridge = options.myAgentAiBridge || null;
    this.onSleepRequested = options.onSleepRequested || null;
    this.settings = options.settings || {};

    this.session = null;
    this.connected = false;
    this.connecting = false;
    this.resumptionHandle = null;
    this._manualDisconnect = false;
    this._currentOutputBuffer = '';
    this._currentInputBuffer = '';
    this._cancelledToolIds = new Set();
    this._turnCounter = 0;
    this._activeModel = 'gemini-4-live';
    this._isBackgroundReasoning = false;
  }

  updateSettings(nextSettings) {
    this.settings = { ...this.settings, ...nextSettings };
    if (this.geminiAgentEngine) {
      this.geminiAgentEngine.updateSettings(this.settings);
    }
  }

  _createClients() {
    const apiKey = typeof this.getApiKey === 'function' ? this.getApiKey() : '';
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured. Please enter your personal Google Gemini API key.');
    }
    return {
      liveAi: new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } }),
      textAi: new GoogleGenAI({ apiKey }),
    };
  }

  async connect(options = {}) {
    if (this.connected && this.session) return true;
    if (this.connecting) return false;

    this.connecting = true;
    this._manualDisconnect = false;
    this.emit('state', { phase: 'connecting' });

    try {
      const { liveAi, textAi } = this._createClients();
      this._textAi = textAi;

      const model = this.settings.liveModel || 'gemini-4-live';
      this._activeModel = model;
      const voiceName = this.settings.voiceName || 'Aoede';
      const thinkingLevel = String(this.settings.thinkingLevel || 'minimal').toLowerCase();
      this._isBackgroundReasoning = isDeepReasoningLevel(thinkingLevel);

      const config = {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        contextWindowCompression: {
          triggerTokens: 25600,
          slidingWindow: { targetTokens: 12800 },
        },
        sessionResumption: options.resume && this.resumptionHandle
          ? { handle: this.resumptionHandle }
          : {},
        systemInstruction: {
          parts: [{ text: buildSystemInstruction(this.settings) }],
        },
        tools: buildToolDeclarations(),
      };

      // Gemini 4 Live unified thinking configuration:
      // omit or 'minimal' = lowest-latency default; 'low'/'medium'/'high' = background reasoning mode
      if (this._isBackgroundReasoning) {
        config.thinkingConfig = { thinkingLevel };
      }

      await new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error('Gemini Live connection timed out. Check your network and Google Gemini API key.'));
          }
        }, 15000);

        liveAi.live
          .connect({
            model,
            config,
            callbacks: {
              onopen: () => {
                this.emit('telemetry', { source: 'gemini-live', phase: 'socket_open', message: `${model} (${thinkingLevel})` });
              },
              onmessage: (msg) => {
                if (msg.setupComplete && !settled) {
                  settled = true;
                  clearTimeout(timer);
                  resolve();
                }
                this._handleServerMessage(msg).catch((err) => {
                  this.emit('error', err);
                });
              },
              onerror: (err) => {
                const error = err instanceof Error ? err : new Error((err && err.message) || 'Live API error');
                if (!settled) {
                  settled = true;
                  clearTimeout(timer);
                  reject(error);
                } else {
                  this.emit('error', error);
                }
              },
              onclose: (ev) => {
                const wasConnected = this.connected;
                const code = ev && ev.code;
                const reason = (ev && ev.reason) || '';
                this.connected = false;
                this.session = null;
                this.emit('status', { connected: false, code, reason });

                if (!settled) {
                  settled = true;
                  clearTimeout(timer);
                  reject(new Error(`Live socket closed (${code}: ${reason || 'closed'})`));
                } else if (wasConnected && !this._manualDisconnect) {
                  // Handle Gemini 4 Live 120s client inactivity timeout gracefully (code 1008)
                  if (code === 1008 && /inactivity/i.test(reason)) {
                    this.emit('telemetry', {
                      source: 'gemini-live',
                      phase: 'standby',
                      message: 'Paused after 2 min inactivity — click orb or send chat to resume',
                    });
                    this.emit('state', { phase: 'idle' });
                  } else if (this.resumptionHandle) {
                    setTimeout(() => {
                      if (!this._manualDisconnect && !this.connected) {
                        this.connect({ resume: true }).catch((e) => this.emit('error', e));
                      }
                    }, 1200);
                  }
                }
              },
            },
          })
          .then((session) => {
            this.session = session;
            this.connected = true;
            this.emit('status', { connected: true, model, voiceName, thinkingLevel });
          })
          .catch((err) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(err);
            }
          });
      });

      return true;
    } finally {
      this.connecting = false;
    }
  }

  async disconnect() {
    this._manualDisconnect = true;
    this.connected = false;
    if (this.session) {
      try {
        this.session.close();
      } catch {
        // Ignore close error
      }
      this.session = null;
    }
    this.emit('status', { connected: false });
  }

  sendAudioChunk(base64Pcm16k) {
    if (!this.connected || !this.session || !base64Pcm16k) return;
    this.session.sendRealtimeInput({
      audio: { data: base64Pcm16k, mimeType: 'audio/pcm;rate=16000' },
    });
  }

  sendAudioStreamEnd() {
    if (!this.connected || !this.session) return;
    this.session.sendRealtimeInput({ audioStreamEnd: true });
  }

  triggerWakeGreeting() {
    if (!this.connected || !this.session) return;
    this.session.sendClientContent({
      turns: [
        {
          role: 'user',
          parts: [
            {
              text:
                '[SYSTEM WAKE TRIGGER: The user just said "Open Computer Lina". ' +
                'Greet him warmly and crisply in English starting with "Open, Sir." — ' +
                'for example: "Open, Sir. Lina is online and ready on your Windows workstation."]',
            },
          ],
        },
      ],
      turnComplete: true,
    });
  }

  /**
   * Sends a text chat message. Routes through Live session when voice is connected,
   * or executes directly through the 100% BYOK GeminiAgentEngine using the user's own API key.
   */
  async sendTextMessage(userText) {
    const clean = String(userText || '').trim();
    if (!clean) return;

    // Enforce BYOK key presence before emitting or running anything
    const { textAi } = this._createClients();
    this._textAi = textAi;

    const msgId = `user-${Date.now()}-${++this._turnCounter}`;
    this.emit('chatMessage', {
      id: msgId,
      role: 'user',
      text: clean,
      source: 'chat',
      timestamp: Date.now(),
    });

    if (this.connected && this.session) {
      this.emit('state', { phase: 'thinking' });
      this.session.sendRealtimeInput({ text: clean });
      return;
    }

    this.emit('state', { phase: 'thinking' });
    try {
      let englishReply = '';
      if (this.geminiAgentEngine) {
        this.emit('state', { phase: 'executing' });
        const agentRes = await this.geminiAgentEngine.runTask(clean, this.settings.workingDirectory);
        englishReply = agentRes.response;
      } else {
        const resp = await textAi.models.generateContent({
          model: this.settings.agentModel || 'gemini-4-hydrogen',
          contents: clean,
          config: {
            systemInstruction:
              'You are LINA, a warm, intelligent personal AI desktop companion. Understand Egyptian Arabic and English effortlessly and reply concisely in natural English.',
          },
        });
        englishReply = (resp && resp.text) || 'Done, Sir.';
      }

      const arabicText = await translateEnglishToArabic(textAi, englishReply);
      this.emit('chatMessage', {
        id: `lina-${Date.now()}-${++this._turnCounter}`,
        role: 'assistant',
        textAr: arabicText,
        textEn: englishReply,
        timestamp: Date.now(),
      });
      this.emit('subtitle', { textAr: arabicText, textEn: englishReply, final: true });
    } finally {
      this.emit('state', { phase: 'idle' });
    }
  }

  async _flushInputTranscript() {
    const text = this._currentInputBuffer.trim();
    this._currentInputBuffer = '';
    if (!text) return;
    this.emit('chatMessage', {
      id: `user-${Date.now()}-${++this._turnCounter}`,
      role: 'user',
      text,
      source: 'voice',
      timestamp: Date.now(),
    });
  }

  async _flushOutputTranscript() {
    const englishText = this._currentOutputBuffer.trim();
    this._currentOutputBuffer = '';
    if (!englishText) return;

    const msgId = `lina-${Date.now()}-${++this._turnCounter}`;
    this.emit('subtitle', { textAr: '...', textEn: englishText, final: false });

    const arabicText = this._textAi
      ? await translateEnglishToArabic(this._textAi, englishText)
      : englishText;

    this.emit('subtitle', { textAr: arabicText, textEn: englishText, final: true });
    this.emit('chatMessage', {
      id: msgId,
      role: 'assistant',
      textAr: arabicText,
      textEn: englishText,
      timestamp: Date.now(),
    });
  }

  async _handleServerMessage(msg) {
    if (msg.sessionResumptionUpdate) {
      const upd = msg.sessionResumptionUpdate;
      if (upd.resumable && upd.newHandle) {
        this.resumptionHandle = upd.newHandle;
      }
    }

    if (msg.goAway) {
      this.emit('telemetry', {
        source: 'gemini-live',
        phase: 'go_away',
        timeLeft: msg.goAway.timeLeft,
      });
      if (this.resumptionHandle && !this._manualDisconnect) {
        setTimeout(() => {
          this.disconnect().then(() => this.connect({ resume: true })).catch((e) => this.emit('error', e));
        }, 250);
      }
    }

    if (msg.toolCallCancellation && Array.isArray(msg.toolCallCancellation.ids)) {
      for (const id of msg.toolCallCancellation.ids) {
        this._cancelledToolIds.add(id);
      }
    }

    if (msg.toolCall && Array.isArray(msg.toolCall.functionCalls)) {
      for (const call of msg.toolCall.functionCalls) {
        this._executeAsyncToolCall(call).catch((err) => this.emit('error', err));
      }
    }

    const content = msg.serverContent;
    const interactionStatus = (content && content.interactionStatus) || msg.interactionStatus;

    if (interactionStatus === 'IN_PROGRESS') {
      this.emit('state', { phase: 'thinking' });
    }

    if (content) {
      if (content.interrupted) {
        this.emit('audioInterrupted');
        await this._flushOutputTranscript();
        this.emit('state', { phase: 'listening' });
      }

      if (content.inputTranscription && content.inputTranscription.text) {
        this._currentInputBuffer += content.inputTranscription.text;
        this.emit('userTranscriptDelta', { text: this._currentInputBuffer });
      }

      if (content.modelTurn && Array.isArray(content.modelTurn.parts)) {
        await this._flushInputTranscript();
        this.emit('state', { phase: 'speaking' });
        for (const part of content.modelTurn.parts) {
          if (part.inlineData && part.inlineData.data) {
            this.emit('audioOutput', {
              data: part.inlineData.data,
              mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
            });
          }
        }
      }

      if (content.outputTranscription && content.outputTranscription.text) {
        this._currentOutputBuffer += content.outputTranscription.text;
        this.emit('assistantEnglishDelta', { text: this._currentOutputBuffer });
      }

      if (content.turnComplete || content.generationComplete) {
        await this._flushInputTranscript();
        await this._flushOutputTranscript();
        if (interactionStatus !== 'IN_PROGRESS') {
          this.emit('state', { phase: 'listening' });
        }
      }
    }

    if (interactionStatus === 'IDLE') {
      await this._flushInputTranscript();
      await this._flushOutputTranscript();
      this.emit('state', { phase: 'listening' });
    }
  }

  async _runDeepAgent(taskText, workingDirectory) {
    // Only invoke optional local Antigravity CLI when explicitly opted in by power users
    if (this.settings.enableAntigravity === true && this.antigravityBridge) {
      try {
        const agyRes = await this.antigravityBridge.runTask(taskText, workingDirectory || this.settings.workingDirectory);
        return { ok: true, output: agyRes.response, engine: 'antigravity-opt-in' };
      } catch (err) {
        this.emit('telemetry', {
          source: 'antigravity',
          phase: 'fallback',
          message: `Falling back to BYOK Gemini Agent (${err.message})`,
        });
      }
    }

    if (this.geminiAgentEngine) {
      const res = await this.geminiAgentEngine.runTask(taskText, workingDirectory || this.settings.workingDirectory);
      return { ok: true, output: res.response, engine: 'gemini-byok-agent' };
    }
    throw new Error('No deep agent engine is initialized.');
  }

  async _dispatchDesktopWithFallback(toolName, toolArgs, fallbackTask) {
    const autoHide = this.settings.autoHideOnScreenCapture !== false;
    if (this.myAgentAiBridge) {
      try {
        const toolRes = await this.myAgentAiBridge.callTool(toolName, toolArgs, { autoHide });
        const summaryResult = toolRes.hasImage
          ? { ok: toolRes.ok, metadata: toolRes.result, note: 'Screenshot captured successfully.' }
          : toolRes.result;
        if (toolRes.ok) {
          return { ok: true, result: summaryResult };
        }
        return { ok: false, result: summaryResult };
      } catch (err) {
        if (!this.geminiAgentEngine) {
          throw err;
        }
      }
    }

    return this._runDeepAgent(fallbackTask, this.settings.workingDirectory);
  }

  async _executeAsyncToolCall(call) {
    const { id, name, args = {} } = call;
    this.emit('state', { phase: 'executing', tool: name });
    this.emit('telemetry', {
      source: 'lina-router',
      phase: 'tool_start',
      tool: name,
      args,
    });

    let resultPayload;
    try {
      if (name === 'execute_deep_agent_task' || name === 'execute_antigravity_task') {
        resultPayload = await this._runDeepAgent(
          args.task,
          args.working_directory || this.settings.workingDirectory
        );
      } else if (name === 'launch_windows_app') {
        const appName = String(args.app_name || args.target || '').trim();
        resultPayload = await this._dispatchDesktopWithFallback(
          'launch_app',
          { target: appName },
          `Launch the Windows application or URL "${appName}".`
        );
      } else if (name === 'open_website_url') {
        const url = String(args.url || '').trim();
        const browser = String(args.browser || '').trim();
        resultPayload = await this._dispatchDesktopWithFallback(
          'open_url',
          { url, browser },
          `Open the website "${url}" in the browser.`
        );
      } else if (name === 'search_youtube_or_google') {
        const query = String(args.query || '').trim();
        const site = String(args.site || 'google').trim();
        const browser = String(args.browser || '').trim();
        resultPayload = await this._dispatchDesktopWithFallback(
          'search_web',
          { query, site, browser },
          `Search ${site} for "${query}".`
        );
      } else if (name === 'open_windows_folder_or_file') {
        const targetPath = String(args.path || '').trim();
        resultPayload = await this._dispatchDesktopWithFallback(
          'open_path',
          { target_path: targetPath },
          `Open the Windows folder or path "${targetPath}".`
        );
      } else if (name === 'list_installed_windows_apps') {
        const filterText = String(args.filter || '').trim();
        resultPayload = await this._dispatchDesktopWithFallback(
          'list_installed_apps',
          { filter_text: filterText },
          `List installed Windows applications matching "${filterText}".`
        );
      } else if (name === 'control_windows_or_media') {
        const kind = String(args.kind || '').toLowerCase();
        const command = String(args.command || '').trim();
        if (kind === 'media') {
          resultPayload = await this._dispatchDesktopWithFallback(
            'control_media',
            { command },
            `Execute Windows media control "${command}".`
          );
        } else {
          const title = String(args.window_title || '').trim();
          resultPayload = await this._dispatchDesktopWithFallback(
            'manage_window',
            { title_contains: title, action: command || 'focus' },
            `Manage window matching "${title}" with action "${command}".`
          );
        }
      } else if (name === 'run_windows_powershell') {
        const command = String(args.command || '').trim();
        resultPayload = await this._dispatchDesktopWithFallback(
          'run_powershell',
          { command },
          `Run this Windows PowerShell command: ${command}`
        );
      } else if (name === 'inspect_screen_or_windows') {
        const mode = String(args.mode || 'windows').toLowerCase();
        if (mode === 'screen') {
          resultPayload = await this._dispatchDesktopWithFallback('get_screen_info', {}, 'Inspect screen info.');
        } else if (mode === 'screenshot') {
          resultPayload = await this._dispatchDesktopWithFallback('capture_screenshot', { monitor_index: 1, with_grid: true }, 'Capture a screenshot.');
        } else {
          resultPayload = await this._dispatchDesktopWithFallback('list_windows', { filter_text: String(args.filter || '') }, 'List open windows.');
        }
      } else if (name === 'type_or_press_keys') {
        const mode = String(args.mode || 'text').toLowerCase();
        if (mode === 'hotkey') {
          resultPayload = await this._dispatchDesktopWithFallback(
            'press_hotkey',
            { keys: Array.isArray(args.keys) ? args.keys : [] },
            `Press hotkey ${JSON.stringify(args.keys)}.`
          );
        } else if (mode === 'key') {
          resultPayload = await this._dispatchDesktopWithFallback(
            'press_key',
            { key: String(args.value || 'enter') },
            `Press key "${args.value}".`
          );
        } else {
          resultPayload = await this._dispatchDesktopWithFallback(
            'type_text',
            { text: String(args.value || ''), press_enter: Boolean(args.press_enter) },
            `Type text "${args.value}".`
          );
        }
      } else if (name === 'emergency_stop_agents') {
        if (this.myAgentAiBridge) await this.myAgentAiBridge.emergencyStop();
        if (this.geminiAgentEngine) this.geminiAgentEngine.cancelCurrentTask();
        if (this.antigravityBridge) await this.antigravityBridge.cancelCurrentTask();
        resultPayload = { ok: true, message: 'All active desktop and agent tasks stopped.' };
      } else if (name === 'sleep_to_background') {
        resultPayload = { ok: true, message: 'Entering background standby mode.' };
        setTimeout(() => {
          if (typeof this.onSleepRequested === 'function') {
            this.onSleepRequested();
          }
        }, 1800);
      } else {
        resultPayload = { ok: false, error: `Unknown tool: ${name}` };
      }
    } catch (err) {
      resultPayload = { ok: false, error: err.message };
    }

    if (this._cancelledToolIds.has(id)) {
      this._cancelledToolIds.delete(id);
      return;
    }

    if (this.connected && this.session) {
      const safeResponse =
        resultPayload && typeof resultPayload === 'object' && !Array.isArray(resultPayload)
          ? resultPayload
          : { result: resultPayload === undefined ? null : resultPayload };
      const responseItem = {
        id,
        name,
        response: safeResponse,
      };
      // Per Gemini 4 Live spec: scheduling is ONLY valid in fast default ('minimal') mode,
      // NOT in background reasoning ('low'/'medium'/'high') mode!
      if (!this._isBackgroundReasoning) {
        responseItem.scheduling = FunctionResponseScheduling.WHEN_IDLE;
      }
      this.session.sendToolResponse({
        functionResponses: [responseItem],
      });
    }

    this.emit('telemetry', {
      source: 'lina-router',
      phase: 'tool_end',
      tool: name,
      ok: Boolean(resultPayload && resultPayload.ok),
    });
  }
}

module.exports = {
  GeminiLiveBridge,
  translateEnglishToArabic,
  buildToolDeclarations,
  buildSystemInstruction,
  isDeepReasoningLevel,
};
