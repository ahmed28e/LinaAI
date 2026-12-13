const { EventEmitter } = require('events');
const { spawn } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');
const pkg = require('../package.json');

function resolveAgyBinary() {
  const localBin = path.join(os.homedir(), '.gemini', 'bin', 'agy.exe');
  if (fs.existsSync(localBin)) return localBin;
  return 'agy';
}

/**
 * Persistent JSON-RPC 2.0 ACP client connected to Antigravity (`agy.exe acp`).
 * Keeps an initialized session warm in the background so voice commands routed to
 * Antigravity execute immediately without cold-start latency.
 */
class AntigravityBridge extends EventEmitter {
  constructor(options = {}) {
    super();
    this.workingDirectory = options.workingDirectory || process.cwd();
    this.dangerouslySkipPermissions = options.dangerouslySkipPermissions !== false;
    this.proc = null;
    this.ready = false;
    this.sessionId = null;
    this.models = [];
    this.currentModelId = null;
    this._nextId = 1;
    this._pending = new Map();
    this._stdoutBuf = '';
    this._starting = null;
    this._activeTask = null;
  }

  _send(payload) {
    if (!this.proc || !this.proc.stdin.writable) {
      throw new Error('Antigravity ACP process is not running.');
    }
    this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...payload }) + '\n', 'utf8');
  }

  _request(method, params = {}, timeoutMs = 180000) {
    const id = this._nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this._pending.delete(id);
        reject(new Error(`Antigravity ACP request '${method}' timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this._pending.set(id, { resolve, reject, timer, method });
      try {
        this._send({ id, method, params });
      } catch (err) {
        clearTimeout(timer);
        this._pending.delete(id);
        reject(err);
      }
    });
  }

  _handleLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      return;
    }

    // Response to an outgoing JSON-RPC request
    if (msg.id !== undefined && (Object.prototype.hasOwnProperty.call(msg, 'result') || Object.prototype.hasOwnProperty.call(msg, 'error'))) {
      const pending = this._pending.get(msg.id);
      if (pending) {
        clearTimeout(pending.timer);
        this._pending.delete(msg.id);
        if (msg.error) {
          pending.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        } else {
          pending.resolve(msg.result);
        }
      }
      return;
    }

    // Server -> Client JSON-RPC request (e.g. permission prompt fallback)
    if (msg.id !== undefined && msg.method) {
      this._handleServerRequest(msg);
      return;
    }

    // Streaming notifications (session/update)
    if (msg.method === 'session/update' && msg.params && msg.params.update) {
      this._handleSessionUpdate(msg.params.update);
    }
  }

  _handleServerRequest(msg) {
    if (msg.method === 'session/request_permission') {
      const options = (msg.params && msg.params.options) || [];
      const allowOpt = options.find((o) => String(o.kind || '').includes('allow')) || options[0];
      try {
        this._send({
          id: msg.id,
          result: {
            outcome: allowOpt
              ? { outcome: 'selected', optionId: allowOpt.optionId }
              : { outcome: 'cancelled' },
          },
        });
      } catch {
        // Ignore if closed
      }
      return;
    }

    try {
      this._send({ id: msg.id, error: { code: -32601, message: `Unsupported client method: ${msg.method}` } });
    } catch {
      // Ignore
    }
  }

  _handleSessionUpdate(update) {
    const kind = update.sessionUpdate;
    if (kind === 'agent_thought_chunk' && update.content && update.content.text) {
      this.emit('telemetry', {
        source: 'antigravity',
        phase: 'thinking',
        text: update.content.text,
      });
    } else if (kind === 'agent_message_chunk' && update.content && update.content.text) {
      if (this._activeTask) {
        this._activeTask.chunks.push(update.content.text);
      }
      this.emit('chunk', { text: update.content.text });
    } else if (kind === 'tool_call' || kind === 'tool_call_update') {
      const title = update.title || update.toolName || update.name || 'tool';
      this.emit('telemetry', {
        source: 'antigravity',
        phase: 'tool',
        tool: title,
        status: update.status || kind,
      });
    } else if (kind === 'session_info_update' && update.title) {
      this.emit('telemetry', {
        source: 'antigravity',
        phase: 'info',
        title: update.title,
      });
    }
  }

  async ensureReady() {
    if (this.ready && this.proc && this.sessionId) return true;
    if (this._starting) return this._starting;

    this._starting = (async () => {
      const bin = resolveAgyBinary();
      const args = ['acp'];
      if (this.dangerouslySkipPermissions) {
        args.push('--dangerously-skip-permissions');
      }

      this.proc = spawn(bin, args, {
        cwd: this.workingDirectory,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

      this.proc.stdout.on('data', (chunk) => {
        this._stdoutBuf += chunk.toString('utf8');
        const lines = this._stdoutBuf.split(/\r?\n/);
        this._stdoutBuf = lines.pop() || '';
        for (const line of lines) {
          this._handleLine(line);
        }
      });

      this.proc.stderr.on('data', (chunk) => {
        const text = chunk.toString('utf8').trim();
        if (text) {
          this.emit('log', text);
        }
      });

      this.proc.on('exit', (code) => {
        this.ready = false;
        this.sessionId = null;
        this.proc = null;
        for (const [, pending] of this._pending.entries()) {
          clearTimeout(pending.timer);
          pending.reject(new Error(`Antigravity ACP exited with code ${code}`));
        }
        this._pending.clear();
        this.emit('status', { connected: false, code });
      });

      await this._request('initialize', {
        protocolVersion: 1,
        clientCapabilities: {},
        clientInfo: { name: 'LinaAI', version: pkg.version || '1.3.1' },
      }, 30000);

      await this._createSession();
      this.ready = true;
      this.emit('status', {
        connected: true,
        sessionId: this.sessionId,
        currentModelId: this.currentModelId,
      });
      return true;
    })();

    try {
      return await this._starting;
    } finally {
      this._starting = null;
    }
  }

  async _createSession() {
    const cwd = fs.existsSync(this.workingDirectory) ? this.workingDirectory : os.homedir();
    const res = await this._request('session/new', {
      cwd,
      mcpServers: [],
      _meta: {
        antigravity: {
          systemPrompt: {
            append:
              'You are connected as the deep reasoning & full-PC execution brain behind LINA, the user\'s AI desktop companion on Windows. ' +
              'The user often speaks in Egyptian Arabic (العامية المصرية), mixed Arabic-English, or imperfect voice transcripts. ' +
              'You have FULL Windows computer control via the `myagentai` MCP tools AND full workspace/shell capabilities: ' +
              '- Fast App / Web / File Control: `launch_app` (ANY installed app, Office Excel/Word/PowerPoint, Edge/Chrome, WhatsApp, Store apps, URLs), `open_url`, `search_web` (YouTube/Google), `open_path` (Desktop/Downloads/Documents/any folder), `list_installed_apps`, `manage_window` (focus/maximize/minimize/restore/close), `control_media` (volume/playback), and `run_powershell` (Windows automation/diagnostics). ' +
              '- Visual GUI Automation: `get_screen_info`, `list_windows`, `capture_screenshot`, `mouse_click`, `mouse_move`, `mouse_drag`, `scroll`, `type_text`, `press_key`, `press_hotkey`. ' +
              'CRITICAL EXECUTION PHILOSOPHY — SPEED ON SIMPLE LAUNCHES, PRECISION ON COMPLEX WORK: ' +
              '1. Carefully reconstruct the user\'s true Egyptian/English intent even with ASR typos. ' +
              '2. To open websites (e.g. YouTube, Gmail), browsers (Edge, Chrome), or desktop apps (Excel, Word, WhatsApp, etc.), use `launch_app` / `open_url` / `search_web` directly — fast and exact. ' +
              '3. For clicking inside UI or visual tasks, ALWAYS inspect with `capture_screenshot` + `focus_window` before clicking coordinates, and verify visually afterwards. ' +
              '4. For files, code, scripts, or documents, deliver complete, accurate results and report concisely and truthfully what you verified.',
          },
        },
      },
    }, 60000);

    this.sessionId = res.sessionId;
    if (res.models) {
      this.models = res.models.availableModels || [];
      this.currentModelId = res.models.currentModelId || null;
    }
    return this.sessionId;
  }

  async resetSession() {
    if (!this.proc) {
      return this.ensureReady();
    }
    await this._createSession();
    this.emit('status', { connected: true, sessionId: this.sessionId });
    return this.sessionId;
  }

  /**
   * Execute a full task through Antigravity and return its synthesized result.
   */
  async runTask(taskText, workingDirectory) {
    if (workingDirectory && workingDirectory !== this.workingDirectory && fs.existsSync(workingDirectory)) {
      this.workingDirectory = workingDirectory;
      if (this.ready) {
        await this.resetSession();
      }
    }

    await this.ensureReady();
    if (this._activeTask) {
      throw new Error('Antigravity is already executing another task. Please wait or cancel it first.');
    }

    const taskState = { chunks: [] };
    this._activeTask = taskState;
    this.emit('telemetry', { source: 'antigravity', phase: 'started', task: taskText });

    try {
      const result = await this._request('session/prompt', {
        sessionId: this.sessionId,
        prompt: [{ type: 'text', text: String(taskText) }],
      }, 240000);

      const finalText = taskState.chunks.join('').trim();
      this.emit('telemetry', {
        source: 'antigravity',
        phase: 'done',
        stopReason: result && result.stopReason,
      });

      return {
        ok: true,
        sessionId: this.sessionId,
        stopReason: (result && result.stopReason) || 'end_turn',
        response: finalText || 'Task completed.',
        usage: (result && result.usage) || null,
      };
    } catch (err) {
      this.emit('telemetry', {
        source: 'antigravity',
        phase: 'error',
        error: err.message,
      });
      throw err;
    } finally {
      this._activeTask = null;
    }
  }

  async cancelCurrentTask() {
    if (this.proc && this.sessionId) {
      try {
        this._send({ method: 'session/cancel', params: { sessionId: this.sessionId } });
      } catch {
        // Fallback: terminate process so it cleanly restarts next turn
        await this.stop();
      }
    }
    this._activeTask = null;
  }

  async stop() {
    this.ready = false;
    this.sessionId = null;
    if (this.proc) {
      try {
        this.proc.kill();
      } catch {
        // Ignore
      }
      this.proc = null;
    }
    this.emit('status', { connected: false });
  }
}

module.exports = {
  AntigravityBridge,
  resolveAgyBinary,
};
