const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const envConfig = require('../electron/envConfig');
const {
  buildWakePhrases,
  buildSapiPhoneticChoices,
  normalizePhraseText,
  isWakeMatch,
} = require('../electron/wakeWordService');
const {
  MyAgentAiBridge,
  resolveMyAgentAiPaths,
  resolveDefaultMyAgentDir,
} = require('../electron/myAgentAiBridge');
const {
  NativeWindowsEngine,
  NATIVE_TOOL_NAMES,
  validatePowerShellCommand,
  validateHotkeyList,
  normalizeUrlTarget,
  resolveSpecialFolder,
} = require('../electron/nativeWindowsEngine');
const {
  GeminiAgentEngine,
  buildAgentToolDeclarations,
  resolveSafeWorkspacePath,
} = require('../electron/geminiAgentEngine');
const { AntigravityBridge, resolveAgyBinary } = require('../electron/antigravityBridge');
const {
  GeminiLiveBridge,
  translateEnglishToArabic,
  buildToolDeclarations,
  buildSystemInstruction,
  isDeepReasoningLevel,
} = require('../electron/geminiLiveBridge');

test('envConfig encrypts, reads, masks, clears BYOK API key vault and migrates settings to v4', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lina-unit-vault-'));
  const prev = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const mockCrypto = {
    encrypt: (txt) => Buffer.from(`ENC:${txt}`, 'utf8'),
    decrypt: (buf) => buf.toString('utf8').replace(/^ENC:/, ''),
  };

  try {
    assert.equal(envConfig.hasGeminiApiKey({ userDataDir: tmpDir, allowEnvFallback: false }), false);

    const fakeKey = 'AIzaSyFakeTestKeyForUnitTesting123456789';
    const saved = envConfig.saveGeminiApiKey(fakeKey, { userDataDir: tmpDir }, mockCrypto);
    assert.equal(saved.saved, true);
    assert.equal(saved.encrypted, true);

    // Ensure raw plaintext key is NOT stored directly in the encrypted vault file
    const vaultRaw = fs.readFileSync(envConfig.getKeyVaultPath(tmpDir), 'utf8');
    assert.equal(vaultRaw.includes(fakeKey), false);
    assert.ok(vaultRaw.includes('"scheme": "dpapi"'));

    assert.equal(envConfig.getGeminiApiKey({ userDataDir: tmpDir, cryptoHooks: mockCrypto }), fakeKey);
    const info = envConfig.getApiKeyInfo({ userDataDir: tmpDir, cryptoHooks: mockCrypto });
    assert.equal(info.hasApiKey, true);
    assert.equal(info.source, 'vault');
    assert.equal(info.encrypted, true);
    assert.equal(info.maskedKey.startsWith('AIzaSy'), true);
    assert.equal(info.maskedKey.endsWith('6789'), true);
    assert.equal(info.maskedKey.includes(fakeKey), false);

    // Sign out / clear key removes vault cleanly
    envConfig.clearGeminiApiKey(tmpDir);
    assert.equal(envConfig.hasGeminiApiKey({ userDataDir: tmpDir, allowEnvFallback: false }), false);

    // Legacy v1 settings migrate automatically to v4 defaults (gemini-4-live + Antigravity OFF)
    const settingsPath = envConfig.getSettingsFilePath(tmpDir);
    fs.writeFileSync(settingsPath, JSON.stringify({ settingsVersion: 1, liveModel: 'gemini-3.8-live', enableAntigravity: true }), 'utf8');
    const migrated = envConfig.loadSettings(tmpDir);
    assert.equal(migrated.settingsVersion, 4);
    assert.equal(migrated.liveModel, 'gemini-4-live');
    assert.equal(migrated.agentModel, 'gemini-4-hydrogen');
    assert.equal(migrated.thinkingLevel, 'minimal');
    assert.equal(migrated.enableAntigravity, false);
  } finally {
    if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
    else delete process.env.GEMINI_API_KEY;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('validateGeminiApiKey rejects invalid formats and classifies live API responses cleanly', async () => {
  assert.equal((await envConfig.validateGeminiApiKey('')).code, 'EMPTY_KEY');
  assert.equal((await envConfig.validateGeminiApiKey('AIza has spaces 1234567890')).code, 'INVALID_FORMAT');
  assert.equal((await envConfig.validateGeminiApiKey('your_gemini_api_key_here')).code, 'PLACEHOLDER_OR_WRONG_PROVIDER');
  assert.equal((await envConfig.validateGeminiApiKey('sk-openai-key-12345678901234567890')).code, 'PLACEHOLDER_OR_WRONG_PROVIDER');
  assert.equal((await envConfig.validateGeminiApiKey('short')).code, 'TOO_SHORT');

  const validCandidate = 'AIzaSyValidMockKey12345678901234567890';
  const okRes = await envConfig.validateGeminiApiKey(validCandidate, {
    clientFactory: () => ({ models: { list: async () => ({ page: [] }) } }),
  });
  assert.equal(okRes.valid, true);
  assert.equal(okRes.code, 'OK');

  const badRes = await envConfig.validateGeminiApiKey(validCandidate, {
    clientFactory: () => ({
      models: {
        list: async () => {
          const e = new Error('API key not valid. Please pass a valid API key.');
          e.status = 400;
          throw e;
        },
      },
    }),
  });
  assert.equal(badRes.valid, false);
  assert.equal(badRes.code, 'INVALID_KEY');

  const quotaRes = await envConfig.validateGeminiApiKey(validCandidate, {
    clientFactory: () => ({
      models: {
        list: async () => {
          const e = new Error('RESOURCE_EXHAUSTED: quota exceeded');
          e.status = 429;
          throw e;
        },
      },
    }),
  });
  assert.equal(quotaRes.valid, false);
  assert.equal(quotaRes.code, 'QUOTA_EXCEEDED');
});

test('NativeWindowsEngine enforces strict security guardrails and Arabic/English aliases', () => {
  assert.equal(NATIVE_TOOL_NAMES.length, 20);
  assert.equal(normalizeUrlTarget('يوتيوب'), 'https://www.youtube.com');
  assert.equal(normalizeUrlTarget('google.com'), 'https://google.com');
  assert.throws(() => normalizeUrlTarget('javascript:alert(1)'), /Unsupported or unsafe URL/);

  assert.ok(resolveSpecialFolder('الديسكتوب').endsWith('Desktop'));
  assert.ok(resolveSpecialFolder('التنزيلات').endsWith('Downloads'));

  assert.throws(() => validatePowerShellCommand('Format-Volume -DriveLetter C'), /Blocked/);
  assert.throws(() => validatePowerShellCommand('diskpart'), /Blocked/);
  assert.throws(() => validatePowerShellCommand('shutdown /s /t 0'), /Blocked/);
  assert.equal(validatePowerShellCommand('Get-Date'), 'Get-Date');

  assert.throws(() => validateHotkeyList(['ctrl', 'alt', 'delete']), /Blocked/);
  assert.throws(() => validateHotkeyList(['win', 'l']), /Blocked/);
  assert.deepEqual(validateHotkeyList(['Ctrl', 'C']), ['ctrl', 'c']);

  const engine = new NativeWindowsEngine();
  assert.equal(typeof engine.execute, 'function');
});

test('GeminiAgentEngine executes BYOK multi-step tool loop and guards workspace paths', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lina-unit-agent-'));
  try {
    assert.equal(buildAgentToolDeclarations()[0].functionDeclarations.length, 13);

    // Path traversal blocked
    assert.throws(() => resolveSafeWorkspacePath(tmpDir, '../../outside.txt'), /Access denied/);
    const safeFile = resolveSafeWorkspacePath(tmpDir, 'notes/hello.txt');
    assert.ok(safeFile.startsWith(tmpDir));

    // Rejects immediately when no user API key is configured
    const keylessAgent = new GeminiAgentEngine({ getApiKey: () => '' });
    await assert.rejects(() => keylessAgent.runTask('hello'), /API_KEY_REQUIRED/);

    // Mock 2-turn autonomous tool call -> final answer using ONLY user's own API key
    let stepCalls = 0;
    const calledTools = [];
    const agent = new GeminiAgentEngine({
      getApiKey: () => 'AIzaSyUserPersonalKey123456789012345678',
      desktopBridge: {
        callTool: async (name, args) => {
          calledTools.push({ name, args });
          return { ok: true, result: { launched: args.target }, hasImage: false };
        },
      },
      settings: { workingDirectory: tmpDir, agentModel: 'gemini-4-hydrogen' },
      clientFactory: () => ({
        models: {
          generateContent: async () => {
            stepCalls++;
            if (stepCalls === 1) {
              return {
                candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'launch_windows_app', args: { app_name: 'excel' } } }] } }],
                functionCalls: [{ name: 'launch_windows_app', args: { app_name: 'excel' } }],
              };
            }
            return {
              text: 'Opened Microsoft Excel for you, Sir.',
              candidates: [{ content: { role: 'model', parts: [{ text: 'Opened Microsoft Excel for you, Sir.' }] } }],
              functionCalls: [],
            };
          },
        },
      }),
    });

    const out = await agent.runTask('افتح الاكسيل يا لينا', tmpDir);
    assert.equal(out.ok, true);
    assert.equal(out.response, 'Opened Microsoft Excel for you, Sir.');
    assert.equal(calledTools.length, 1);
    assert.equal(calledTools[0].name, 'launch_app');
    assert.equal(calledTools[0].args.target, 'excel');

    // Verify automatic 429 quota fallback from gemini-4-neon -> gemini-4-hydrogen & string tool result wrapping
    const seenModels = [];
    const fallbackAgent = new GeminiAgentEngine({
      getApiKey: () => 'AQ.Ab8MockValidGoogleApiKey123456789012345',
      desktopBridge: { callTool: async () => ({ ok: true, result: 'raw plain string result', hasImage: false }) },
      settings: { workingDirectory: tmpDir, agentModel: 'gemini-4-neon' },
      clientFactory: () => ({
        models: {
          generateContent: async ({ model }) => {
            seenModels.push(model);
            if (model === 'gemini-4-neon') {
              const e = new Error('RESOURCE_EXHAUSTED: quota exceeded');
              e.status = 429;
              throw e;
            }
            return { text: 'Fallback succeeded, Sir.', candidates: [{ content: { role: 'model', parts: [{ text: 'Fallback succeeded, Sir.' }] } }], functionCalls: [] };
          },
        },
      }),
    });
    const fbOut = await fallbackAgent.runTask('test fallback', tmpDir);
    assert.equal(fbOut.ok, true);
    assert.deepEqual(seenModels, ['gemini-4-neon', 'gemini-4-hydrogen']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('wakeWordService matches ONLY exact wake phrase and phonetic variants while rejecting decoys', () => {
  const phrases = buildWakePhrases('Open Computer Lina');
  assert.deepEqual(phrases, ['Open Computer Lina']);

  const sapiChoices = buildSapiPhoneticChoices(phrases);
  assert.ok(sapiChoices.includes('Open Computer Lina'));
  assert.ok(sapiChoices.includes('Open Computer Leena'));
  assert.ok(sapiChoices.includes('Open Computer Lena'));

  assert.equal(normalizePhraseText('  Open, Computer Leena! '), 'open computer lina');
  assert.ok(isWakeMatch('Open Computer Lina', phrases));
  assert.ok(isWakeMatch('please open computer lina now', phrases));
  assert.ok(isWakeMatch('open computer leena', phrases));
  assert.equal(isWakeMatch('Hey Lina!', phrases), false);
  assert.equal(isWakeMatch('Open Lina!', phrases), false);
  assert.equal(isWakeMatch('Computer Lina', phrases), false);
  assert.equal(isWakeMatch('open notepad please', phrases), false);
});

test('MyAgentAiBridge resolves bundled and custom directories portably without hardcoded user paths', () => {
  const defaultDir = resolveDefaultMyAgentDir();
  assert.ok(fs.existsSync(path.join(defaultDir, 'server.py')), `Expected server.py inside ${defaultDir}`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lina-unit-myagent-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'server.py'), '# mock server\n', 'utf8');
    const resolvedCustom = resolveMyAgentAiPaths(tmpDir);
    assert.equal(resolvedCustom.baseDir, tmpDir);
    assert.equal(resolvedCustom.serverScript, path.join(tmpDir, 'server.py'));

    const prevEnv = process.env.LINA_MYAGENTAI_DIR;
    process.env.LINA_MYAGENTAI_DIR = tmpDir;
    try {
      assert.equal(resolveDefaultMyAgentDir(), tmpDir);
    } finally {
      if (prevEnv !== undefined) process.env.LINA_MYAGENTAI_DIR = prevEnv;
      else delete process.env.LINA_MYAGENTAI_DIR;
    }

    const bridge = new MyAgentAiBridge({ myAgentDir: tmpDir });
    assert.equal(bridge.customDir, tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('AntigravityBridge parses JSON-RPC server messages and handles permission requests', () => {
  const bin = resolveAgyBinary();
  assert.ok(typeof bin === 'string' && bin.length > 0);

  const agy = new AntigravityBridge({ workingDirectory: process.cwd() });
  const sentPayloads = [];
  agy._send = (payload) => sentPayloads.push(payload);

  const updates = [];
  agy.on('telemetry', (ev) => updates.push(ev));

  agy._handleLine(JSON.stringify({
    jsonrpc: '2.0',
    id: 42,
    method: 'session/request_permission',
    params: {
      options: [
        { optionId: 'deny', kind: 'reject_once' },
        { optionId: 'allow_once', kind: 'allow_once' },
      ],
    },
  }));
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].id, 42);
  assert.deepEqual(sentPayloads[0].result.outcome, { outcome: 'selected', optionId: 'allow_once' });

  agy._handleLine(JSON.stringify({
    jsonrpc: '2.0',
    method: 'session/update',
    params: {
      update: {
        sessionUpdate: 'tool_call',
        title: 'launch_app',
        status: 'in_progress',
      },
    },
  }));
  assert.equal(updates.length, 1);
  assert.equal(updates[0].tool, 'launch_app');
});

test('GeminiLiveBridge uses Gemini 4 Live declarations, thinking helper, and blocks missing API key', async () => {
  const tools = buildToolDeclarations();
  assert.equal(tools.length, 1);
  const decls = tools[0].functionDeclarations;
  assert.equal(decls.length, 12);

  const names = new Set(decls.map((d) => d.name));
  for (const expected of [
    'launch_windows_app',
    'open_website_url',
    'search_youtube_or_google',
    'open_windows_folder_or_file',
    'list_installed_windows_apps',
    'control_windows_or_media',
    'run_windows_powershell',
    'inspect_screen_or_windows',
    'type_or_press_keys',
    'execute_deep_agent_task',
    'emergency_stop_agents',
    'sleep_to_background',
  ]) {
    assert.ok(names.has(expected), `Missing tool declaration: ${expected}`);
  }

  assert.equal(isDeepReasoningLevel('minimal'), false);
  assert.equal(isDeepReasoningLevel('low'), true);
  assert.equal(isDeepReasoningLevel('medium'), true);
  assert.equal(isDeepReasoningLevel('high'), true);

  const sysPrompt = buildSystemInstruction({ confirmSensitiveActions: true });
  assert.ok(sysPrompt.includes('CRITICAL PC ACCESS RULES'));
  assert.ok(sysPrompt.includes('ALWAYS speak aloud exclusively in crisp, warm, natural English'));

  const mockAi = { models: { generateContent: async () => { throw new Error('Should not be called'); } } };
  const kept = await translateEnglishToArabic(mockAi, 'أهلاً يا فندم، لينا جاهزة');
  assert.equal(kept, 'أهلاً يا فندم، لينا جاهزة');

  const live = new GeminiLiveBridge({ getApiKey: () => '' });
  await assert.rejects(() => live.connect(), /GEMINI_API_KEY is not configured/);
  await assert.rejects(() => live.sendTextMessage('hello'), /GEMINI_API_KEY is not configured/);
});

test('Repository contains no hardcoded local user paths or leaked secrets and package metadata is consistent', () => {
  const root = path.resolve(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '2.0.0');
  assert.equal(pkg.license, 'MIT');

  const filesToScan = [
    'package.json',
    'electron/main.js',
    'electron/preload.js',
    'electron/envConfig.js',
    'electron/nativeWindowsEngine.js',
    'electron/geminiAgentEngine.js',
    'electron/antigravityBridge.js',
    'electron/myAgentAiBridge.js',
    'electron/geminiLiveBridge.js',
    'electron/wakeWordService.js',
    'renderer/index.html',
    'renderer/app.js',
    'renderer/face3d.js',
    'renderer/audioEngine.js',
    'scripts/build-installer.cjs',
    'tests/test_bridges.cjs',
    'myagentai/server.py',
  ];

  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.equal(/C:\\\\?Users\\\\?TEESLA/i.test(content), false, `Hardcoded user path found in ${rel}`);
    assert.equal(/AIza[0-9A-Za-z\-_]{30,}/.test(content), false, `Leaked Google API key found in ${rel}`);
    assert.equal(/ghp_[0-9A-Za-z]{20,}/.test(content), false, `Leaked GitHub token found in ${rel}`);
  }
});
