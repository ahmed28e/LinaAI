const { EventEmitter } = require('events');
const { spawn } = require('child_process');

/**
 * Return ONLY the single configured wake phrase (default: "Open Computer Lina")
 * so background sleep wakes exclusively on this exact command.
 */
function buildWakePhrases(customPhrase = 'Open Computer Lina') {
  const cleaned = String(customPhrase || '').replace(/\s+/g, ' ').trim();
  return [cleaned || 'Open Computer Lina'];
}

/**
 * Expand phonetic SAPI pronunciation variants ONLY for the exact configured wake phrase
 * (e.g. UK English recognizer hearing Egyptian-accented "Lina" as "Leena" or "Lena"),
 * without allowing partial shortcuts like "Hey Lina" or "Open Lina".
 */
function buildSapiPhoneticChoices(phrases = buildWakePhrases()) {
  const out = new Set();
  for (const phrase of phrases) {
    const clean = String(phrase || '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    out.add(clean);
    if (/\blina\b/i.test(clean)) {
      out.add(clean.replace(/\blina\b/gi, 'Leena'));
      out.add(clean.replace(/\blina\b/gi, 'Lena'));
      out.add(clean.replace(/\blina\b/gi, 'Lyna'));
    }
  }
  return Array.from(out);
}

function normalizePhraseText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\b(leena|lena|lyna)\b/g, 'lina')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isWakeMatch(transcript, phrases = buildWakePhrases()) {
  const norm = normalizePhraseText(transcript);
  if (!norm) return false;
  return phrases.some((p) => {
    const target = normalizePhraseText(p);
    return Boolean(target) && norm.includes(target);
  });
}

/**
 * Passive Windows background wake-word listener using built-in System.Speech.Recognition.
 * Wakes ONLY on the configured phrase ("Open Computer Lina") with a noise-decoy grammar
 * to reject partial words or background chatter while consuming minimal CPU.
 */
class WakeWordService extends EventEmitter {
  constructor(options = {}) {
    super();
    this.phrases = buildWakePhrases(options.wakePhrase);
    this.minConfidence = typeof options.minConfidence === 'number' ? options.minConfidence : 0.36;
    this.proc = null;
    this.running = false;
    this._shouldRun = false;
    this._restartTimer = null;
    this._stdoutBuf = '';
    this._fatalRecognizerMissing = false;
  }

  setWakePhrase(phrase) {
    const next = buildWakePhrases(phrase);
    const changed = JSON.stringify(next) !== JSON.stringify(this.phrases);
    this.phrases = next;
    if (changed && this.running) {
      this.restart();
    }
  }

  start() {
    if (process.platform !== 'win32') return;
    this._shouldRun = true;
    this._fatalRecognizerMissing = false;
    if (this.running) return;
    this._spawnListener();
  }

  _spawnListener() {
    if (!this._shouldRun || this.running || process.platform !== 'win32') return;
    this.running = true;

    const sapiChoices = buildSapiPhoneticChoices(this.phrases);
    const escapedPhrases = sapiChoices
      .map((p) => `'${p.replace(/'/g, "''")}'`)
      .join(', ');

    const decoyWords = [
      'open',
      'computer',
      'lina',
      'open lina',
      'computer lina',
      'hey lina',
      'wake up lina',
      'lina online',
      'hello',
      'okay',
      'yes',
      'no',
      'please',
      'thank you',
      'the',
      'um',
    ]
      .filter((w) => !sapiChoices.some((s) => s.toLowerCase() === w))
      .map((w) => `'${w}'`)
      .join(', ');

    const canonicalWake = (this.phrases[0] || 'Open Computer Lina').replace(/'/g, "''");

    const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$installed = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers()
if ($installed.Count -eq 0) {
  Write-Output 'WAKE_ERR:NO_RECOGNIZER'
  exit 1
}
$selectedCulture = $installed[0].Culture
foreach ($r in $installed) {
  if ($r.Culture.Name -like 'en-*') { $selectedCulture = $r.Culture; break }
}
$engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine($selectedCulture)

$wakeChoices = New-Object System.Speech.Recognition.Choices(@(${escapedPhrases}))
$wakeGb = New-Object System.Speech.Recognition.GrammarBuilder($wakeChoices)
$wakeGb.Culture = $selectedCulture
$wakeGrammar = New-Object System.Speech.Recognition.Grammar($wakeGb)
$wakeGrammar.Name = 'WAKE'
$wakeGrammar.Priority = 1
$wakeGrammar.Weight = 0.85
$engine.LoadGrammar($wakeGrammar)

$decoyChoices = New-Object System.Speech.Recognition.Choices(@(${decoyWords}))
$decoyGb = New-Object System.Speech.Recognition.GrammarBuilder($decoyChoices)
$decoyGb.Culture = $selectedCulture
$decoyGrammar = New-Object System.Speech.Recognition.Grammar($decoyGb)
$decoyGrammar.Name = 'DECOY'
$decoyGrammar.Priority = 0
$decoyGrammar.Weight = 0.35
$engine.LoadGrammar($decoyGrammar)

$engine.BabbleTimeout = [TimeSpan]::FromSeconds(2)
$engine.InitialSilenceTimeout = [TimeSpan]::Zero
$engine.EndSilenceTimeout = [TimeSpan]::FromMilliseconds(420)
$engine.EndSilenceTimeoutAmbiguous = [TimeSpan]::FromMilliseconds(550)

try {
  $engine.SetInputToDefaultAudioDevice()
} catch {
  Write-Output ("WAKE_ERR:AUDIO_DEVICE:" + $_.Exception.Message)
  exit 2
}

$script:stopping = $false
Register-ObjectEvent -InputObject $engine -EventName SpeechRecognized -Action {
  $res = $Event.SourceEventArgs.Result
  if ($res -ne $null -and $res.Grammar -ne $null -and $res.Grammar.Name -eq 'WAKE') {
    $conf = [Math]::Round($res.Confidence, 3)
    Write-Host ("WAKE_MATCH:" + $conf + ":${canonicalWake}")
  }
} | Out-Null

Register-ObjectEvent -InputObject $engine -EventName RecognizeCompleted -Action {
  if (-not $script:stopping) {
    $args = $Event.SourceEventArgs
    if ($args.Error -ne $null) {
      Write-Host ("WAKE_ERR:RECOGNIZE:" + $args.Error.Message)
    } else {
      try { $engine.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple) } catch {}
    }
  }
} | Out-Null

$engine.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
Write-Host "WAKE_READY:$($selectedCulture.Name)"

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq 'QUIT' -or $line -eq $null) { break }
}
$script:stopping = $true
$engine.RecognizeAsyncCancel()
$engine.Dispose()
`;

    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    this._stdoutBuf = '';
    const handleOutput = (chunk) => {
      this._stdoutBuf += chunk.toString('utf8');
      const lines = this._stdoutBuf.split(/\r?\n/);
      this._stdoutBuf = lines.pop() || '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        if (line.startsWith('WAKE_READY:')) {
          this.emit('status', {
            listening: true,
            culture: line.slice(11),
            phrase: this.phrases[0] || 'Open Computer Lina',
          });
        } else if (line.startsWith('WAKE_MATCH:')) {
          const rest = line.slice(11);
          const sep = rest.indexOf(':');
          const conf = sep >= 0 ? parseFloat(rest.slice(0, sep)) : 0;
          const text = sep >= 0 ? rest.slice(sep + 1) : rest;
          if (conf >= this.minConfidence && isWakeMatch(text, this.phrases)) {
            this.emit('wake', { phrase: this.phrases[0] || text, confidence: conf });
          }
        } else if (line.startsWith('WAKE_ERR:')) {
          if (line.includes('NO_RECOGNIZER') || line.includes('AUDIO_DEVICE')) {
            this._fatalRecognizerMissing = true;
          }
          this.emit('error', new Error(line));
        }
      }
    };

    this.proc.stdout.on('data', handleOutput);
    this.proc.stderr.on('data', (chunk) => {
      const msg = chunk.toString('utf8').trim();
      if (msg) this.emit('log', msg);
    });

    this.proc.on('exit', () => {
      this.proc = null;
      this.running = false;
      this.emit('status', { listening: false });
      if (this._shouldRun && !this._fatalRecognizerMissing) {
        clearTimeout(this._restartTimer);
        this._restartTimer = setTimeout(() => {
          if (this._shouldRun && !this.running) {
            this._spawnListener();
          }
        }, 1500);
      }
    });
  }

  stop() {
    this._shouldRun = false;
    clearTimeout(this._restartTimer);
    if (!this.proc) {
      this.running = false;
      this.emit('status', { listening: false });
      return;
    }
    try {
      this.proc.stdin.write('QUIT\n');
    } catch {
      // Ignore
    }
    const p = this.proc;
    this.proc = null;
    this.running = false;
    setTimeout(() => {
      try {
        p.kill();
      } catch {
        // Ignore
      }
    }, 250);
    this.emit('status', { listening: false });
  }

  restart() {
    const keepRunning = this._shouldRun;
    this.stop();
    if (keepRunning) {
      this._shouldRun = true;
      setTimeout(() => this._spawnListener(), 320);
    }
  }
}

module.exports = {
  WakeWordService,
  buildWakePhrases,
  buildSapiPhoneticChoices,
  normalizePhraseText,
  isWakeMatch,
};
