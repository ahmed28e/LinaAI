const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { GoogleGenAI } = require('@google/genai');

function buildAgentToolDeclarations() {
  return [
    {
      functionDeclarations: [
        {
          name: 'launch_windows_app',
          description: 'Open any Windows app or shortcut (Excel, Word, PowerPoint, Edge, Chrome, WhatsApp, VS Code, Notepad, Calculator, Settings, File Explorer, Spotify, etc.).',
          parameters: {
            type: 'OBJECT',
            properties: {
              app_name: { type: 'STRING', description: 'App name or alias in Arabic or English.' },
            },
            required: ['app_name'],
          },
        },
        {
          name: 'open_website_url',
          description: 'Open any website URL or web alias (YouTube, Google, Gmail, ChatGPT, Gemini, GitHub, etc.) in the browser.',
          parameters: {
            type: 'OBJECT',
            properties: {
              url: { type: 'STRING', description: 'URL or alias.' },
              browser: { type: 'STRING', description: 'Optional browser ("msedge", "chrome").' },
            },
            required: ['url'],
          },
        },
        {
          name: 'search_youtube_or_google',
          description: 'Search directly on YouTube or Google in the user browser.',
          parameters: {
            type: 'OBJECT',
            properties: {
              query: { type: 'STRING', description: 'Search query text.' },
              site: { type: 'STRING', description: '"youtube" or "google".' },
              browser: { type: 'STRING', description: 'Optional browser.' },
            },
            required: ['query'],
          },
        },
        {
          name: 'open_windows_folder_or_file',
          description: 'Open Desktop, Downloads, Documents, Pictures, or any local Windows folder/file.',
          parameters: {
            type: 'OBJECT',
            properties: {
              path: { type: 'STRING', description: 'Folder keyword or full path.' },
            },
            required: ['path'],
          },
        },
        {
          name: 'list_installed_windows_apps',
          description: 'List or search installed Windows apps.',
          parameters: {
            type: 'OBJECT',
            properties: {
              filter: { type: 'STRING', description: 'Optional filter text.' },
            },
          },
        },
        {
          name: 'control_windows_or_media',
          description: 'Control open windows (focus, maximize, minimize, restore, close) or system media (volume_up, volume_down, volume_mute, play_pause, next_track, prev_track).',
          parameters: {
            type: 'OBJECT',
            properties: {
              kind: { type: 'STRING', description: '"window" or "media".' },
              command: { type: 'STRING', description: 'Window or media command.' },
              window_title: { type: 'STRING', description: 'Partial window title when kind is "window".' },
            },
            required: ['kind', 'command'],
          },
        },
        {
          name: 'run_windows_powershell',
          description: 'Run a safe Windows PowerShell command for diagnostics, file tasks, or automation.',
          parameters: {
            type: 'OBJECT',
            properties: {
              command: { type: 'STRING', description: 'PowerShell command.' },
            },
            required: ['command'],
          },
        },
        {
          name: 'inspect_screen_or_windows',
          description: 'Inspect open windows ("windows"), screen bounds ("screen"), or capture a desktop screenshot ("screenshot").',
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
          description: 'Type Arabic or English text, press a single key, or press a keyboard shortcut into the focused window.',
          parameters: {
            type: 'OBJECT',
            properties: {
              mode: { type: 'STRING', description: '"text", "key", or "hotkey".' },
              value: { type: 'STRING', description: 'Text to type or key name.' },
              keys: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Keys for hotkey mode.' },
              press_enter: { type: 'BOOLEAN', description: 'Press Enter after typing.' },
            },
            required: ['mode'],
          },
        },
        {
          name: 'mouse_action',
          description: 'Perform a coordinate-verified mouse click, move, or scroll on Windows.',
          parameters: {
            type: 'OBJECT',
            properties: {
              action: { type: 'STRING', description: '"click", "move", or "scroll".' },
              x: { type: 'NUMBER', description: 'Screen X pixel coordinate.' },
              y: { type: 'NUMBER', description: 'Screen Y pixel coordinate.' },
              button: { type: 'STRING', description: '"left", "right", or "middle".' },
              clicks: { type: 'NUMBER', description: 'Click count or scroll wheel ticks.' },
            },
            required: ['action'],
          },
        },
        {
          name: 'list_workspace_files',
          description: 'List files inside the user configured working directory (or relative subfolder).',
          parameters: {
            type: 'OBJECT',
            properties: {
              subpath: { type: 'STRING', description: 'Optional relative subfolder.' },
            },
          },
        },
        {
          name: 'read_workspace_file',
          description: 'Read a text file inside the user working directory (max 40 KB).',
          parameters: {
            type: 'OBJECT',
            properties: {
              relative_path: { type: 'STRING', description: 'Relative path inside workspace.' },
            },
            required: ['relative_path'],
          },
        },
        {
          name: 'write_workspace_file',
          description: 'Create or update a text/code/markdown file inside the user working directory.',
          parameters: {
            type: 'OBJECT',
            properties: {
              relative_path: { type: 'STRING', description: 'Relative path inside workspace.' },
              content: { type: 'STRING', description: 'Full file contents.' },
            },
            required: ['relative_path', 'content'],
          },
        },
      ],
    },
  ];
}

function resolveSafeWorkspacePath(baseDir, relPath = '') {
  const root = path.resolve(baseDir && fs.existsSync(baseDir) ? baseDir : os.homedir());
  const target = path.resolve(root, String(relPath || ''));
  const rel = path.relative(root, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Access denied: path escapes the configured working directory.');
  }
  return target;
}

function ensurePlainObjectResponse(val) {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val;
  }
  return { result: val === undefined ? null : val };
}

/**
 * 100% BYOK (Bring Your Own Key) Autonomous Gemini Agent Engine.
 * Runs exclusively on the user's own Google Gemini API key (zero Antigravity tokens used),
 * combining Gemini 4 Hydrogen/Neon multi-step reasoning with LINA's Windows Desktop Engine
 * and safe workspace file tools.
 */
class GeminiAgentEngine extends EventEmitter {
  constructor(options = {}) {
    super();
    this.getApiKey = options.getApiKey;
    this.desktopBridge = options.desktopBridge;
    this.settings = options.settings || {};
    this.clientFactory = options.clientFactory || ((apiKey) => new GoogleGenAI({ apiKey }));
    this._history = [];
    this._active = false;
    this._cancelled = false;
  }

  updateSettings(next) {
    this.settings = { ...this.settings, ...next };
  }

  resetSession() {
    this._history = [];
    this.emit('telemetry', { source: 'gemini-agent', phase: 'info', message: 'BYOK agent session reset' });
  }

  cancelCurrentTask() {
    this._cancelled = true;
    this.emit('telemetry', { source: 'gemini-agent', phase: 'cancelled', message: 'BYOK agent task cancelled' });
  }

  async _executeTool(name, args = {}, workingDir) {
    const autoHide = this.settings.autoHideOnScreenCapture !== false;
    const baseDir = workingDir || this.settings.workingDirectory || os.homedir();

    if (name === 'list_workspace_files') {
      const dir = resolveSafeWorkspacePath(baseDir, args.subpath || '');
      const entries = fs.readdirSync(dir, { withFileTypes: true }).slice(0, 80).map((e) => ({
        name: e.name,
        type: e.isDirectory() ? 'dir' : 'file',
      }));
      return { payload: { ok: true, directory: dir, entries } };
    }

    if (name === 'read_workspace_file') {
      const target = resolveSafeWorkspacePath(baseDir, args.relative_path);
      const stat = fs.statSync(target);
      if (stat.size > 45000) {
        return { payload: { ok: false, error: 'File exceeds 45 KB read limit.' } };
      }
      return { payload: { ok: true, path: target, content: fs.readFileSync(target, 'utf8') } };
    }

    if (name === 'write_workspace_file') {
      const target = resolveSafeWorkspacePath(baseDir, args.relative_path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, String(args.content ?? ''), 'utf8');
      return { payload: { ok: true, path: target, bytes: Buffer.byteLength(String(args.content ?? ''), 'utf8') } };
    }

    if (!this.desktopBridge) {
      return { payload: { ok: false, error: 'Desktop automation engine is not connected.' } };
    }

    let toolRes;
    if (name === 'launch_windows_app') {
      toolRes = await this.desktopBridge.callTool('launch_app', { target: String(args.app_name || '') }, { autoHide });
    } else if (name === 'open_website_url') {
      toolRes = await this.desktopBridge.callTool('open_url', { url: String(args.url || ''), browser: String(args.browser || '') }, { autoHide });
    } else if (name === 'search_youtube_or_google') {
      toolRes = await this.desktopBridge.callTool('search_web', { query: String(args.query || ''), site: String(args.site || 'google'), browser: String(args.browser || '') }, { autoHide });
    } else if (name === 'open_windows_folder_or_file') {
      toolRes = await this.desktopBridge.callTool('open_path', { target_path: String(args.path || '') }, { autoHide });
    } else if (name === 'list_installed_windows_apps') {
      toolRes = await this.desktopBridge.callTool('list_installed_apps', { filter_text: String(args.filter || '') }, { autoHide });
    } else if (name === 'control_windows_or_media') {
      if (String(args.kind || '').toLowerCase() === 'media') {
        toolRes = await this.desktopBridge.callTool('control_media', { command: String(args.command || '') }, { autoHide });
      } else {
        toolRes = await this.desktopBridge.callTool('manage_window', { title_contains: String(args.window_title || ''), action: String(args.command || 'focus') }, { autoHide });
      }
    } else if (name === 'run_windows_powershell') {
      toolRes = await this.desktopBridge.callTool('run_powershell', { command: String(args.command || '') }, { autoHide });
    } else if (name === 'inspect_screen_or_windows') {
      const mode = String(args.mode || 'windows').toLowerCase();
      if (mode === 'screen') {
        toolRes = await this.desktopBridge.callTool('get_screen_info', {}, { autoHide });
      } else if (mode === 'screenshot') {
        toolRes = await this.desktopBridge.callTool('capture_screenshot', { monitor_index: 1, with_grid: true }, { autoHide });
      } else {
        toolRes = await this.desktopBridge.callTool('list_windows', { filter_text: String(args.filter || '') }, { autoHide });
      }
    } else if (name === 'type_or_press_keys') {
      const mode = String(args.mode || 'text').toLowerCase();
      if (mode === 'hotkey') {
        toolRes = await this.desktopBridge.callTool('press_hotkey', { keys: Array.isArray(args.keys) ? args.keys : [] }, { autoHide });
      } else if (mode === 'key') {
        toolRes = await this.desktopBridge.callTool('press_key', { key: String(args.value || 'enter') }, { autoHide });
      } else {
        toolRes = await this.desktopBridge.callTool('type_text', { text: String(args.value || ''), press_enter: Boolean(args.press_enter) }, { autoHide });
      }
    } else if (name === 'mouse_action') {
      const act = String(args.action || 'click').toLowerCase();
      if (act === 'move') {
        toolRes = await this.desktopBridge.callTool('mouse_move', { x: args.x, y: args.y }, { autoHide });
      } else if (act === 'scroll') {
        toolRes = await this.desktopBridge.callTool('scroll', { clicks: args.clicks || -3, x: args.x, y: args.y }, { autoHide });
      } else {
        toolRes = await this.desktopBridge.callTool('mouse_click', { x: args.x, y: args.y, button: args.button || 'left', clicks: args.clicks || 1 }, { autoHide });
      }
    } else {
      return { payload: { ok: false, error: `Unknown tool: ${name}` } };
    }

    return {
      payload: toolRes.hasImage
        ? { ok: toolRes.ok, metadata: toolRes.result, note: 'Screenshot captured and attached for visual inspection.' }
        : toolRes.result,
      imageBase64: toolRes.hasImage ? toolRes.imageBase64 : null,
    };
  }

  /**
   * Execute a conversational or multi-step desktop/file task using ONLY the user's own Gemini API key.
   */
  async runTask(userMessage, workingDirectory, maxSteps = 8) {
    const apiKey = typeof this.getApiKey === 'function' ? this.getApiKey() : '';
    if (!apiKey) {
      throw new Error('API_KEY_REQUIRED: Please enter your personal Google Gemini API key to use LINA AI.');
    }

    if (this._active) {
      throw new Error('LINA Agent is already executing a task. Please wait or press Emergency Stop.');
    }

    this._active = true;
    this._cancelled = false;
    const model = this.settings.agentModel || 'gemini-4-hydrogen';
    const ai = this.clientFactory(apiKey);

    this.emit('telemetry', { source: 'gemini-agent', phase: 'started', message: `${model} (BYOK)` });

    const systemInstruction = [
      'You are LINA, a warm, charismatic, deeply capable 3D AI desktop assistant running natively on the user\'s Windows PC.',
      'Address the user respectfully as "Sir". Understand Egyptian Arabic (العامية المصرية), Franco-Arabic, and English effortlessly.',
      'You have direct authorized Windows desktop control and workspace file tools — ALWAYS invoke the appropriate tools immediately instead of claiming you cannot access the PC.',
      'Before clicking GUI elements with `mouse_action`, inspect the screen via `inspect_screen_or_windows(mode="screenshot")` first.',
      'Reply concisely in natural, crisp English reporting truthfully what you executed (the HUD automatically translates your response into Egyptian Arabic for the user).',
    ].join('\n');

    const contents = [
      ...this._history.slice(-12),
      { role: 'user', parts: [{ text: String(userMessage) }] },
    ];

    try {
      let finalReply = '';
      let activeModel = model;

      for (let step = 0; step < maxSteps; step++) {
        if (this._cancelled) {
          throw new Error('Task cancelled by user.');
        }

        let resp;
        try {
          resp = await ai.models.generateContent({
            model: activeModel,
            contents,
            config: {
              systemInstruction,
              tools: buildAgentToolDeclarations(),
            },
          });
        } catch (genErr) {
          const msg = String((genErr && genErr.message) || genErr || '');
          const status = Number((genErr && (genErr.status || genErr.code)) || 0);
          if (
            activeModel !== 'gemini-4-hydrogen' &&
            (status === 429 || status === 404 || /quota|RESOURCE_EXHAUSTED|not found/i.test(msg))
          ) {
            activeModel = 'gemini-4-hydrogen';
            this.emit('telemetry', {
              source: 'gemini-agent',
              phase: 'fallback',
              message: 'Switched to gemini-4-hydrogen (quota/availability)',
            });
            resp = await ai.models.generateContent({
              model: activeModel,
              contents,
              config: {
                systemInstruction,
                tools: buildAgentToolDeclarations(),
              },
            });
          } else {
            throw genErr;
          }
        }

        const candidateContent =
          resp && resp.candidates && resp.candidates[0] && resp.candidates[0].content
            ? resp.candidates[0].content
            : null;
        if (candidateContent) {
          contents.push(candidateContent);
        }

        const calls = (resp && resp.functionCalls) || [];
        if (calls.length === 0) {
          finalReply = (resp && resp.text ? resp.text : '').trim() || 'Done, Sir.';
          break;
        }

        const responseParts = [];
        const attachedImages = [];

        for (const call of calls) {
          if (this._cancelled) {
            throw new Error('Task cancelled by user.');
          }
          this.emit('telemetry', {
            source: 'gemini-agent',
            phase: 'tool',
            tool: call.name,
            status: 'running',
          });
          let execResult;
          try {
            execResult = await this._executeTool(call.name, call.args || {}, workingDirectory);
          } catch (toolErr) {
            execResult = { payload: { ok: false, error: toolErr.message } };
          }
          responseParts.push({
            functionResponse: {
              name: call.name,
              response: ensurePlainObjectResponse(execResult.payload),
            },
          });
          if (execResult.imageBase64) {
            attachedImages.push(execResult.imageBase64);
          }
        }

        contents.push({ role: 'user', parts: responseParts });

        // Attach captured screenshot as visual context for the model's next reasoning step
        if (attachedImages.length > 0) {
          contents.push({
            role: 'user',
            parts: [
              { text: 'Here is the captured desktop screenshot from the tool call above.' },
              { inlineData: { mimeType: 'image/png', data: attachedImages[attachedImages.length - 1] } },
            ],
          });
        }
      }

      if (!finalReply) {
        finalReply = 'Completed the requested steps, Sir.';
      }

      // Persist clean text turns in session memory (avoid storing heavy screenshot blobs in history)
      this._history.push({ role: 'user', parts: [{ text: String(userMessage) }] });
      this._history.push({ role: 'model', parts: [{ text: finalReply }] });
      if (this._history.length > 20) {
        this._history = this._history.slice(-20);
      }

      this.emit('telemetry', { source: 'gemini-agent', phase: 'done', message: 'BYOK task complete' });
      return { ok: true, response: finalReply, model };
    } finally {
      this._active = false;
    }
  }
}

module.exports = {
  GeminiAgentEngine,
  buildAgentToolDeclarations,
  resolveSafeWorkspacePath,
};
