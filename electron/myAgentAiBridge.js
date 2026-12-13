const { EventEmitter } = require('events');
const { spawn } = require('child_process');
const net = require('net');
const path = require('path');
const fs = require('fs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const pkg = require('../package.json');
const { NativeWindowsEngine, NATIVE_TOOL_NAMES } = require('./nativeWindowsEngine');

/**
 * Resolve the MyAgentAI directory portably across packaged builds, bundled repo copy,
 * sibling workspace checkouts, and explicit LINA_MYAGENTAI_DIR overrides.
 */
function resolveDefaultMyAgentDir() {
  const envDir = process.env.LINA_MYAGENTAI_DIR && process.env.LINA_MYAGENTAI_DIR.trim();
  if (envDir && fs.existsSync(path.join(envDir, 'server.py'))) {
    return envDir;
  }

  const packagedDir = process.resourcesPath ? path.join(process.resourcesPath, 'myagentai') : '';
  const bundledDir = path.resolve(__dirname, '..', 'myagentai');
  const siblingDir = path.resolve(__dirname, '..', '..', 'MyAgentAI');

  if (packagedDir && fs.existsSync(path.join(packagedDir, 'server.py'))) {
    return packagedDir;
  }

  if (fs.existsSync(path.join(bundledDir, '.venv', 'Scripts', 'python.exe'))) {
    return bundledDir;
  }
  if (
    fs.existsSync(path.join(siblingDir, 'server.py')) &&
    fs.existsSync(path.join(siblingDir, '.venv', 'Scripts', 'python.exe'))
  ) {
    return siblingDir;
  }
  if (fs.existsSync(path.join(bundledDir, 'server.py'))) {
    return bundledDir;
  }
  return siblingDir;
}

function resolveMyAgentAiPaths(customDir) {
  const baseDir = customDir && fs.existsSync(path.join(customDir, 'server.py'))
    ? customDir
    : resolveDefaultMyAgentDir();
  const venvPython = path.join(baseDir, '.venv', 'Scripts', 'python.exe');
  const pythonExe = fs.existsSync(venvPython) ? venvPython : (process.env.LINA_PYTHON_EXE || 'python');
  const serverScript = path.join(baseDir, 'server.py');
  return { baseDir, pythonExe, serverScript };
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : 8765;
      srv.close(() => resolve(port));
    });
  });
}

function waitForTcpPort(port, host = '127.0.0.1', timeoutMs = 6000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tryConnect = () => {
      const sock = net.createConnection({ port, host });
      sock.once('connect', () => {
        sock.destroy();
        resolve();
      });
      sock.once('error', () => {
        sock.destroy();
        if (Date.now() - start >= timeoutMs) {
          reject(new Error(`MyAgentAI HTTP server did not open port ${port} within ${timeoutMs}ms`));
        } else {
          setTimeout(tryConnect, 150);
        }
      });
    };
    tryConnect();
  });
}

/**
 * Hybrid Windows Automation Bridge:
 * 1. Connects to the bundled Python MyAgentAI MCP Server over local streamable-http when Python + MCP are available.
 * 2. Automatically falls back to the built-in zero-dependency NativeWindowsEngine on fresh Windows PCs without Python,
 *    ensuring downloaded GitHub Releases work 100% out-of-the-box with zero extra installation steps.
 */
class MyAgentAiBridge extends EventEmitter {
  constructor(options = {}) {
    super();
    this.customDir = options.myAgentDir || resolveDefaultMyAgentDir();
    this.beforeScreenAction = options.beforeScreenAction || null;
    this.afterScreenAction = options.afterScreenAction || null;
    this.dataDir = options.dataDir || undefined;
    this.nativeEngine = new NativeWindowsEngine({ dataDir: this.dataDir });

    this.proc = null;
    this.port = null;
    this.client = null;
    this.transport = null;
    this.tools = [];
    this.mode = 'disconnected'; // 'python-mcp' | 'native-windows' | 'disconnected'
    this.connected = false;
    this.aborted = false;
    this._closing = false;
    this._connecting = null;
  }

  _activateNativeFallback(reason) {
    this.mode = 'native-windows';
    this.connected = true;
    this.aborted = false;
    this.tools = NATIVE_TOOL_NAMES.map((name) => ({ name }));
    this.emit('telemetry', {
      source: 'desktop',
      phase: 'ready',
      message: `Native Windows Engine active (${NATIVE_TOOL_NAMES.length} tools — zero Python required)`,
      detail: reason,
    });
    this.emit('status', {
      connected: true,
      mode: 'native-windows',
      tools: NATIVE_TOOL_NAMES,
    });
    return true;
  }

  async _connectPythonMcp() {
    const { baseDir, pythonExe, serverScript } = resolveMyAgentAiPaths(this.customDir);
    if (!fs.existsSync(serverScript)) {
      throw new Error(`MyAgentAI server.py not found at: ${serverScript}`);
    }

    this.port = await getFreePort();
    let earlyExited = false;
    let earlyErr = '';

    this.proc = spawn(
      pythonExe,
      [serverScript, '--transport', 'streamable-http', '--host', '127.0.0.1', '--port', String(this.port)],
      {
        cwd: baseDir,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        env: {
          ...process.env,
          MYAGENTAI_POPUP_CONFIRM: '0',
          PYTHONIOENCODING: 'utf-8',
        },
      }
    );

    this.proc.on('error', (err) => {
      earlyExited = true;
      earlyErr = err.message;
    });

    this.proc.on('exit', (code) => {
      earlyExited = true;
      if (this.mode === 'python-mcp') {
        this.proc = null;
        if (!this._closing && !this.aborted) {
          this._activateNativeFallback(`Python MCP exited (${code})`);
        }
      }
    });

    this.proc.stderr.on('data', (d) => {
      const msg = d.toString('utf8').trim();
      if (msg) {
        earlyErr = msg;
        this.emit('log', msg);
      }
    });

    // Wait briefly so immediate ENOENT / ModuleNotFoundError fails fast into Native Fallback
    await new Promise((r) => setTimeout(r, 250));
    if (earlyExited) {
      throw new Error(earlyErr || 'Python MCP exited immediately');
    }

    await waitForTcpPort(this.port, '127.0.0.1', 6000);

    const endpoint = new URL(`http://127.0.0.1:${this.port}/mcp`);
    this.transport = new StreamableHTTPClientTransport(endpoint);
    this.client = new Client(
      { name: pkg.name || 'lina-ai-desktop', version: pkg.version || '2.0.0' },
      { capabilities: {} }
    );

    this.transport.onclose = () => {
      if (this.mode === 'python-mcp' && !this._closing && !this.aborted) {
        this._activateNativeFallback('Python MCP transport closed');
      }
    };

    this.transport.onerror = (err) => {
      if (this._closing || (err && /AbortError|aborted/i.test(String(err.message || err)))) {
        return;
      }
      this.emit('log', `MyAgentAI transport notice: ${err.message}`);
    };

    await this.client.connect(this.transport);
    const listResp = await this.client.listTools();
    this.tools = (listResp && listResp.tools) || [];
    this.mode = 'python-mcp';
    this.connected = true;
    this.aborted = false;
    this.emit('status', {
      connected: true,
      mode: 'python-mcp',
      port: this.port,
      tools: this.tools.map((t) => t.name),
    });
    return true;
  }

  async connect() {
    if (this.connected && (this.mode === 'native-windows' || this.client)) return true;
    if (this._connecting) return this._connecting;

    this._closing = false;
    this._connecting = (async () => {
      try {
        return await this._connectPythonMcp();
      } catch (err) {
        await this._cleanupPythonOnly();
        return this._activateNativeFallback(err.message);
      }
    })();

    try {
      return await this._connecting;
    } finally {
      this._connecting = null;
    }
  }

  async _cleanupPythonOnly() {
    try {
      if (this.client) await this.client.close();
    } catch {}
    try {
      if (this.transport) await this.transport.close();
    } catch {}
    if (this.proc) {
      try { this.proc.kill(); } catch {}
      this.proc = null;
    }
    this.client = null;
    this.transport = null;
  }

  async disconnect() {
    this._closing = true;
    this.connected = false;
    this.mode = 'disconnected';
    this.nativeEngine.abortAll();
    await this._cleanupPythonOnly();
    this.emit('status', { connected: false, mode: 'disconnected' });
  }

  /**
   * Emergency stop: aborts active native or Python MCP actions cleanly.
   */
  async emergencyStop() {
    this.aborted = true;
    this.nativeEngine.abortAll();
    this.emit('telemetry', {
      source: 'desktop',
      phase: 'aborted',
      message: 'Emergency stop triggered on Desktop Engine',
    });
    if (this.mode === 'python-mcp') {
      await this._cleanupPythonOnly();
      this._activateNativeFallback('Reset after emergency stop');
    }
  }

  /**
   * Call a desktop tool safely, optionally hiding Lina's HUD before screen capture/clicks.
   */
  async callTool(name, args = {}, options = {}) {
    await this.connect();
    this.aborted = false;

    const needsClearScreen = new Set([
      'capture_screenshot',
      'mouse_click',
      'mouse_drag',
      'get_screen_info',
    ]).has(name);

    let hidWindow = false;
    if (needsClearScreen && options.autoHide !== false && typeof this.beforeScreenAction === 'function') {
      hidWindow = await this.beforeScreenAction(name);
    }

    this.emit('telemetry', {
      source: this.mode === 'python-mcp' ? 'myagentai' : 'desktop',
      phase: 'running',
      tool: name,
      args,
    });

    try {
      if (this.mode === 'native-windows' || !this.client) {
        const nativeRes = await this.nativeEngine.execute(name, args);
        this.emit('telemetry', {
          source: 'desktop',
          phase: 'done',
          tool: name,
          ok: nativeRes.ok !== false,
        });
        return nativeRes;
      }

      let response;
      try {
        response = await this.client.callTool({ name, arguments: args });
      } catch {
        // Seamlessly fall back to built-in Native Windows Engine if Python MCP drops mid-call
        await this._cleanupPythonOnly();
        this._activateNativeFallback('Switched to native fallback after MCP error');
        const nativeRes = await this.nativeEngine.execute(name, args);
        this.emit('telemetry', {
          source: 'desktop',
          phase: 'done',
          tool: name,
          ok: nativeRes.ok !== false,
        });
        return nativeRes;
      }

      const textParts = [];
      let imageBase64 = null;

      for (const block of (response && response.content) || []) {
        if (block.type === 'text') {
          textParts.push(block.text);
        } else if (block.type === 'image') {
          imageBase64 = block.data;
        }
      }

      const rawText = textParts.join('\n');
      let parsed = rawText;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        // Leave as plain text
      }

      this.emit('telemetry', {
        source: 'myagentai',
        phase: 'done',
        tool: name,
        ok: !(response && response.isError),
      });

      return {
        ok: !(response && response.isError),
        tool: name,
        result: parsed,
        hasImage: Boolean(imageBase64),
        imageBase64,
      };
    } catch (err) {
      this.emit('telemetry', {
        source: 'desktop',
        phase: 'error',
        tool: name,
        error: err.message,
      });
      throw err;
    } finally {
      if (hidWindow && typeof this.afterScreenAction === 'function') {
        await this.afterScreenAction(name);
      }
    }
  }
}

module.exports = {
  MyAgentAiBridge,
  resolveMyAgentAiPaths,
  resolveDefaultMyAgentDir,
};
