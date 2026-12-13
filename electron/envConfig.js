const fs = require('fs');
const path = require('path');
const os = require('os');
const dotenv = require('dotenv');
const { GoogleGenAI } = require('@google/genai');

const HOME_ENV_PATH = path.join(os.homedir(), '.env');

const PLACEHOLDER_PATTERNS = [
  /^your[_-]?gemini[_-]?api[_-]?key/i,
  /^your[_-]?api[_-]?key/i,
  /^paste[_-]?your/i,
  /^<.*>$/,
  /^replace[_-]?me/i,
  /^sk-/,
  /^ghp_/,
];

function getSafeStorage() {
  try {
    const electron = require('electron');
    if (electron && electron.safeStorage && typeof electron.safeStorage.isEncryptionAvailable === 'function') {
      return electron.safeStorage;
    }
  } catch {
    // Non-Electron runtime (e.g. Node unit tests)
  }
  return null;
}

function getBaseConfigDir(userDataDir) {
  return userDataDir || path.join(os.homedir(), '.lina-ai');
}

/**
 * Resolve persistent settings.json path stored outside the installation directory.
 */
function getSettingsFilePath(userDataDir) {
  return path.join(getBaseConfigDir(userDataDir), 'settings.json');
}

/**
 * Resolve encrypted local API key vault path stored per-user inside Electron userData.
 */
function getKeyVaultPath(userDataDir) {
  return path.join(getBaseConfigDir(userDataDir), 'gemini-key.enc');
}

function resolveDefaultWorkingDirectory() {
  const envDir = process.env.LINA_WORKDIR && process.env.LINA_WORKDIR.trim();
  if (envDir && fs.existsSync(envDir)) {
    return envDir;
  }
  return os.homedir();
}

const DEFAULT_SETTINGS = {
  settingsVersion: 4,
  backgroundMode: true,
  launchAtStartup: false,
  wakePhrase: 'Open Computer Lina',
  voiceName: 'Aoede',
  liveModel: 'gemini-4-live',
  agentModel: 'gemini-4-hydrogen',
  thinkingLevel: 'minimal',
  enableAntigravity: false,
  workingDirectory: resolveDefaultWorkingDirectory(),
  myAgentAiDir: '',
  particleDensity: 'high',
  digitalPulseEnabled: true,
  digitalPulseVolume: 0.16,
  confirmSensitiveActions: true,
  autoHideOnScreenCapture: true,
  alwaysListenWhenOpen: true,
};

function loadEnvMap(envPath = HOME_ENV_PATH) {
  try {
    if (!fs.existsSync(envPath)) return {};
    return dotenv.parse(fs.readFileSync(envPath, 'utf8'));
  } catch {
    return {};
  }
}

function maskApiKey(key) {
  const clean = String(key || '').trim();
  if (!clean) return '';
  if (clean.length <= 10) return `${clean.slice(0, 2)}••••`;
  return `${clean.slice(0, 6)}••••••${clean.slice(-4)}`;
}

/**
 * Fast local format validation before making any network request to Google AI Studio.
 */
function precheckApiKeyFormat(rawKey) {
  const cleaned = String(rawKey || '').trim();
  if (!cleaned) {
    return {
      valid: false,
      code: 'EMPTY_KEY',
      messageAr: 'من فضلك أدخل مفتاح Google Gemini API الخاص بك.',
      messageEn: 'Please enter your personal Google Gemini API key.',
    };
  }
  if (/\s/.test(cleaned)) {
    return {
      valid: false,
      code: 'INVALID_FORMAT',
      messageAr: 'المفتاح يحتوي على مسافات غير صالحة — تأكد من نسخه بشكل كامل وصحيح.',
      messageEn: 'API key contains whitespace. Please copy the exact key without spaces.',
    };
  }
  for (const pat of PLACEHOLDER_PATTERNS) {
    if (pat.test(cleaned)) {
      return {
        valid: false,
        code: 'PLACEHOLDER_OR_WRONG_PROVIDER',
        messageAr: 'هذا ليس مفتاح Google Gemini صالحاً. احصل على مفتاح شخصي (AIza... أو AQ....) من Google AI Studio.',
        messageEn: 'This does not look like a Google Gemini API key. Get a personal key (AIza... or AQ....) from Google AI Studio.',
      };
    }
  }
  if (cleaned.length < 20) {
    return {
      valid: false,
      code: 'TOO_SHORT',
      messageAr: 'المفتاح قصير جداً وغير صالح. تأكد من نسخ مفتاح Google Gemini API بالكامل من Google AI Studio.',
      messageEn: 'API key appears too short. Please copy your complete Google Gemini API key from Google AI Studio.',
    };
  }
  return { valid: true, cleaned };
}

function readVaultRecord(userDataDir, cryptoHooks = null) {
  const vaultPath = getKeyVaultPath(userDataDir);
  if (!fs.existsSync(vaultPath)) {
    return { key: '', encrypted: false };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(vaultPath, 'utf8'));
    if (!raw || typeof raw.payload !== 'string') {
      return { key: '', encrypted: false };
    }
    if (raw.scheme === 'dpapi') {
      const decryptFn =
        (cryptoHooks && cryptoHooks.decrypt) ||
        ((buf) => {
          const ss = getSafeStorage();
          if (!ss || !ss.isEncryptionAvailable()) {
            throw new Error('OS encryption unavailable');
          }
          return ss.decryptString(buf);
        });
      const decrypted = String(decryptFn(Buffer.from(raw.payload, 'base64')) || '').trim();
      return { key: decrypted, encrypted: true };
    }
    if (raw.scheme === 'local-b64') {
      const decoded = Buffer.from(raw.payload, 'base64').toString('utf8').trim();
      return { key: decoded, encrypted: false };
    }
    return { key: '', encrypted: false };
  } catch {
    return { key: '', encrypted: false };
  }
}

function writeVaultRecord(cleanedKey, userDataDir, cryptoHooks = null) {
  const vaultPath = getKeyVaultPath(userDataDir);
  fs.mkdirSync(path.dirname(vaultPath), { recursive: true });

  let record;
  const ss = getSafeStorage();
  if (cryptoHooks && typeof cryptoHooks.encrypt === 'function') {
    const encBuf = cryptoHooks.encrypt(cleanedKey);
    record = {
      version: 1,
      scheme: 'dpapi',
      payload: Buffer.from(encBuf).toString('base64'),
      updatedAt: new Date().toISOString(),
    };
  } else if (ss && ss.isEncryptionAvailable()) {
    const encBuf = ss.encryptString(cleanedKey);
    record = {
      version: 1,
      scheme: 'dpapi',
      payload: Buffer.from(encBuf).toString('base64'),
      updatedAt: new Date().toISOString(),
    };
  } else {
    record = {
      version: 1,
      scheme: 'local-b64',
      payload: Buffer.from(cleanedKey, 'utf8').toString('base64'),
      updatedAt: new Date().toISOString(),
    };
  }

  fs.writeFileSync(vaultPath, JSON.stringify(record, null, 2), { encoding: 'utf8', mode: 0o600 });
  return { encrypted: record.scheme === 'dpapi', vaultPath };
}

/**
 * Retrieve the active user's GEMINI_API_KEY strictly from their local encrypted vault
 * (or explicit process.env / explicit envPath during dev/tests). Never exposes secrets to renderer DOM.
 */
function getGeminiApiKey(options = {}) {
  // Support legacy signature getGeminiApiKey(envPathString)
  if (typeof options === 'string') {
    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
      return process.env.GEMINI_API_KEY.trim();
    }
    const parsed = loadEnvMap(options);
    return parsed.GEMINI_API_KEY ? String(parsed.GEMINI_API_KEY).trim() : '';
  }

  const { userDataDir, allowEnvFallback = true, cryptoHooks = null } = options || {};
  const vault = readVaultRecord(userDataDir, cryptoHooks);
  if (vault.key) {
    return vault.key;
  }

  if (allowEnvFallback && process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    const envKey = process.env.GEMINI_API_KEY.trim();
    if (precheckApiKeyFormat(envKey).valid) {
      return envKey;
    }
  }

  return '';
}

function getApiKeyInfo(options = {}) {
  const { userDataDir, allowEnvFallback = true, cryptoHooks = null } = options || {};
  const vault = readVaultRecord(userDataDir, cryptoHooks);
  if (vault.key) {
    return {
      hasApiKey: true,
      source: 'vault',
      encrypted: vault.encrypted,
      maskedKey: maskApiKey(vault.key),
    };
  }
  if (allowEnvFallback && process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    const envKey = process.env.GEMINI_API_KEY.trim();
    if (precheckApiKeyFormat(envKey).valid) {
      return {
        hasApiKey: true,
        source: 'env',
        encrypted: false,
        maskedKey: maskApiKey(envKey),
      };
    }
  }
  return {
    hasApiKey: false,
    source: 'none',
    encrypted: false,
    maskedKey: '',
  };
}

function hasGeminiApiKey(options = {}) {
  return Boolean(getGeminiApiKey(options));
}

/**
 * Validate a user-provided Google Gemini API key live against Google AI Studio
 * using a zero-token metadata endpoint (`models.list`).
 */
async function validateGeminiApiKey(rawKey, options = {}) {
  const pre = precheckApiKeyFormat(rawKey);
  if (!pre.valid) {
    return pre;
  }

  const apiKey = pre.cleaned;
  const timeoutMs = Number(options.timeoutMs || 12000);
  const clientFactory =
    options.clientFactory ||
    ((key) => new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion: 'v1beta', timeout: timeoutMs } }));

  try {
    const ai = clientFactory(apiKey);
    const listPromise = ai.models.list({ config: { pageSize: 1 } });
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('ETIMEDOUT: Verification timed out')), timeoutMs)
    );
    await Promise.race([listPromise, timeoutPromise]);
    return {
      valid: true,
      code: 'OK',
      cleaned: apiKey,
      maskedKey: maskApiKey(apiKey),
      messageAr: 'تم التحقق من مفتاح Google Gemini API بنجاح.',
      messageEn: 'Google Gemini API key verified successfully.',
    };
  } catch (err) {
    const msg = String((err && err.message) || err || '');
    const status = Number((err && (err.status || err.code)) || 0);

    if (
      status === 400 ||
      status === 401 ||
      /API_KEY_INVALID|API key not valid|invalid api key|UNAUTHENTICATED/i.test(msg)
    ) {
      return {
        valid: false,
        code: 'INVALID_KEY',
        messageAr: 'مفتاح API غير صحيح أو ملغي. تأكد من نسخ المفتاح الكامل من Google AI Studio.',
        messageEn: 'Invalid or revoked API key. Please check your key in Google AI Studio.',
      };
    }
    if (status === 403 || /PERMISSION_DENIED|disabled|forbidden/i.test(msg)) {
      return {
        valid: false,
        code: 'PERMISSION_DENIED',
        messageAr: 'هذا المفتاح لا يملك صلاحية الوصول إلى Gemini API. فعّل Generative Language API في Google AI Studio.',
        messageEn: 'API key lacks permission for Gemini API. Ensure Gemini API access is enabled in Google AI Studio.',
      };
    }
    if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
      return {
        valid: false,
        code: 'QUOTA_EXCEEDED',
        messageAr: 'تم تجاوز الحصة المتاحة لهذا المفتاح (Quota Exceeded). راجع خطتك أو استخدم مفتاحاً آخر.',
        messageEn: 'API key quota exceeded. Check your Google AI Studio billing/limits or use another key.',
      };
    }
    return {
      valid: false,
      code: 'NETWORK_ERROR',
      messageAr: `تعذر الاتصال بخوادم Google للتحقق من المفتاح: ${msg}`,
      messageEn: `Could not reach Google Gemini servers to verify the key: ${msg}`,
    };
  }
}

/**
 * Save user's GEMINI_API_KEY into the local encrypted per-user vault (Windows DPAPI via safeStorage).
 * Also preserves backward compatibility when an explicit envPath string is passed in tests.
 */
function saveGeminiApiKey(newKey, target = null, cryptoHooks = null) {
  const cleaned = String(newKey || '').trim();
  if (!cleaned) {
    throw new Error('GEMINI_API_KEY cannot be empty.');
  }

  // Legacy path mode: saveGeminiApiKey(key, '/path/to/.env')
  if (typeof target === 'string' && path.basename(target).startsWith('.env')) {
    let lines = [];
    if (fs.existsSync(target)) {
      lines = fs.readFileSync(target, 'utf8').split(/\r?\n/);
    }
    let replaced = false;
    const updated = lines.map((line) => {
      if (/^\s*GEMINI_API_KEY\s*=/.test(line)) {
        replaced = true;
        return `GEMINI_API_KEY=${cleaned}`;
      }
      return line;
    });
    if (!replaced) {
      if (updated.length > 0 && updated[updated.length - 1] !== '') {
        updated.push('');
      }
      updated.push(`GEMINI_API_KEY=${cleaned}`);
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, updated.join(os.EOL), 'utf8');
    return { saved: true, encrypted: false, maskedKey: maskApiKey(cleaned) };
  }

  const userDataDir = typeof target === 'string' ? target : (target && target.userDataDir);
  const res = writeVaultRecord(cleaned, userDataDir, cryptoHooks);
  return { saved: true, encrypted: res.encrypted, maskedKey: maskApiKey(cleaned) };
}

/**
 * Delete the locally stored encrypted API key so the user can sign out or enter a different key.
 */
function clearGeminiApiKey(userDataDir) {
  const vaultPath = getKeyVaultPath(userDataDir);
  try {
    if (fs.existsSync(vaultPath)) {
      fs.unlinkSync(vaultPath);
    }
  } catch {
    // Ignore missing file errors
  }
  return true;
}

function loadSettings(userDataDir) {
  const filePath = getSettingsFilePath(userDataDir);
  try {
    if (!fs.existsSync(filePath)) {
      return { ...DEFAULT_SETTINGS };
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const merged = { ...DEFAULT_SETTINGS, ...raw };
    const storedVer = Number(raw.settingsVersion || 0);
    if (storedVer < DEFAULT_SETTINGS.settingsVersion) {
      merged.liveModel = DEFAULT_SETTINGS.liveModel;
      merged.agentModel = DEFAULT_SETTINGS.agentModel;
      merged.thinkingLevel = DEFAULT_SETTINGS.thinkingLevel;
      merged.enableAntigravity = false;
      merged.settingsVersion = DEFAULT_SETTINGS.settingsVersion;
      try {
        fs.writeFileSync(filePath, JSON.stringify(merged, null, 2), 'utf8');
      } catch {
        // Ignore read-only write errors
      }
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(partial, userDataDir) {
  const filePath = getSettingsFilePath(userDataDir);
  const current = loadSettings(userDataDir);
  const next = { ...current, ...(partial || {}) };
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

module.exports = {
  DEFAULT_SETTINGS,
  HOME_ENV_PATH,
  resolveDefaultWorkingDirectory,
  getSettingsFilePath,
  getKeyVaultPath,
  maskApiKey,
  precheckApiKeyFormat,
  validateGeminiApiKey,
  getGeminiApiKey,
  getApiKeyInfo,
  hasGeminiApiKey,
  saveGeminiApiKey,
  clearGeminiApiKey,
  loadSettings,
  saveSettings,
};
