const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const envConfig = require('../electron/envConfig');
const { buildWakePhrases, isWakeMatch } = require('../electron/wakeWordService');
const { MyAgentAiBridge } = require('../electron/myAgentAiBridge');
const { AntigravityBridge } = require('../electron/antigravityBridge');
const { GeminiLiveBridge, translateEnglishToArabic } = require('../electron/geminiLiveBridge');
const { GoogleGenAI } = require('@google/genai');

test('envConfig reads/writes GEMINI_API_KEY and settings safely in temp paths', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lina-env-'));
  const envFile = path.join(tmpDir, '.env');
  fs.writeFileSync(envFile, 'OTHER_KEY=123\n', 'utf8');

  const prev = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    assert.equal(envConfig.hasGeminiApiKey(envFile), false);
    envConfig.saveGeminiApiKey('test-secret-value-xyz', envFile);
    assert.equal(envConfig.getGeminiApiKey(envFile), 'test-secret-value-xyz');

    const raw = fs.readFileSync(envFile, 'utf8');
    assert.ok(raw.includes('OTHER_KEY=123'));
    assert.ok(raw.includes('GEMINI_API_KEY=test-secret-value-xyz'));

    const settings = envConfig.saveSettings({ wakePhrase: 'Open Computer Lina', voiceName: 'Leda' }, tmpDir);
    assert.equal(settings.wakePhrase, 'Open Computer Lina');
    assert.equal(settings.voiceName, 'Leda');
    assert.equal(envConfig.loadSettings(tmpDir).voiceName, 'Leda');
  } finally {
    if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
    else delete process.env.GEMINI_API_KEY;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('wakeWordService matches ONLY "Open Computer Lina" and phonetic spellings', () => {
  const phrases = buildWakePhrases('Open Computer Lina');
  assert.ok(isWakeMatch('Open Computer Lina', phrases));
  assert.ok(isWakeMatch('please open computer lina now', phrases));
  assert.ok(isWakeMatch('open computer leena', phrases));
  assert.equal(isWakeMatch('Hey Lina!', phrases), false);
  assert.equal(isWakeMatch('Open Lina!', phrases), false);
  assert.equal(isWakeMatch('Computer Lina', phrases), false);
  assert.equal(isWakeMatch('open notepad please', phrases), false);
});

test('MyAgentAiBridge connects to real MyAgentAI MCP server and exposes full Windows access tools', async () => {
  let hidCount = 0;
  let restoredCount = 0;

  const bridge = new MyAgentAiBridge({
    beforeScreenAction: async () => {
      hidCount++;
      return true;
    },
    afterScreenAction: async () => {
      restoredCount++;
    },
  });

  try {
    const ok = await bridge.connect();
    assert.equal(ok, true);
    const names = bridge.tools.map((t) => t.name);
    for (const requiredTool of [
      'get_screen_info',
      'launch_app',
      'open_url',
      'search_web',
      'open_path',
      'list_installed_apps',
      'manage_window',
      'control_media',
      'run_powershell',
    ]) {
      assert.ok(names.includes(requiredTool), `Expected tool missing: ${requiredTool}`);
    }

    const info = await bridge.callTool('get_screen_info', {});
    assert.equal(info.ok, true);
    assert.ok(info.result && info.result.primary_screen);
    assert.equal(hidCount, 1);
    assert.equal(restoredCount, 1);
  } finally {
    await bridge.disconnect();
  }
});

test('AntigravityBridge connects to real agy.exe acp and completes a turn', async () => {
  const agy = new AntigravityBridge({
    workingDirectory: path.resolve(__dirname, '..'),
  });
  try {
    const res = await agy.runTask('Reply with ONLY the exact text: LINA_AGY_OK');
    assert.equal(res.ok, true);
    assert.ok(res.response.includes('LINA_AGY_OK'), `Unexpected response: ${res.response}`);
  } finally {
    await agy.stop();
  }
});

test('GeminiLiveBridge connects to gemini-4-live, triggers real desktop tool call, speaks English, and emits Arabic translation', async () => {
  const apiKey = envConfig.getGeminiApiKey();
  assert.ok(apiKey, 'GEMINI_API_KEY must be configured in vault or process.env');

  const textAi = new GoogleGenAI({ apiKey });
  const ar = await translateEnglishToArabic(textAi, 'Systems online, Sir.');
  assert.ok(/[\u0600-\u06FF]/.test(ar), `Expected Arabic chars in translation: ${ar}`);

  const myAgent = new MyAgentAiBridge();
  await myAgent.connect();

  const live = new GeminiLiveBridge({
    getApiKey: () => envConfig.getGeminiApiKey(),
    myAgentAiBridge: myAgent,
    settings: {
      voiceName: 'Aoede',
      liveModel: 'gemini-4-live',
      thinkingLevel: 'minimal',
    },
  });

  let gotAudio = false;
  let finalSubtitle = null;
  const toolEvents = [];

  live.on('audioOutput', (chunk) => {
    if (chunk && chunk.data) gotAudio = true;
  });
  live.on('telemetry', (ev) => {
    if (ev && ev.source === 'lina-router') toolEvents.push(ev);
  });

  try {
    await live.connect();

    let toolDone = false;
    const turnDone = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for tool + Arabic subtitle')), 25000);
      const checkDone = () => {
        if (toolDone && finalSubtitle && gotAudio) {
          clearTimeout(timer);
          resolve();
        }
      };
      live.on('telemetry', (ev) => {
        if (ev && ev.source === 'lina-router' && ev.phase === 'tool_end' && ev.tool === 'list_installed_windows_apps' && ev.ok) {
          toolDone = true;
          checkDone();
        }
      });
      live.on('subtitle', (sub) => {
        if (sub.final) {
          finalSubtitle = sub;
          checkDone();
        }
      });
    });
    await live.sendTextMessage('Check if Excel is installed in my Windows apps right now using your installed-apps tool, and confirm briefly in English.');
    await turnDone;

    assert.equal(gotAudio, true, 'Expected 24kHz audio output from Gemini 3.8 Live');
    assert.ok(finalSubtitle && finalSubtitle.textEn.length > 0);
    assert.ok(/[\u0600-\u06FF]/.test(finalSubtitle.textAr), `Expected Arabic display text, got: ${finalSubtitle.textAr}`);
    assert.ok(
      toolEvents.some((e) => e.phase === 'tool_end' && e.tool === 'list_installed_windows_apps' && e.ok),
      `Expected list_installed_windows_apps tool execution, got: ${JSON.stringify(toolEvents)}`
    );
  } finally {
    await live.disconnect();
    await myAgent.disconnect();
  }
});
