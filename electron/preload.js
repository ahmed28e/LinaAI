const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, handler) {
  const listener = (_event, payload) => handler(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('linaAPI', {
  // Lifecycle & Window controls
  getInitialState: () => ipcRenderer.invoke('lina:get-initial-state'),
  minimizeToBackground: () => ipcRenderer.invoke('lina:sleep-to-background'),
  minimizeWindow: () => ipcRenderer.invoke('lina:minimize-window'),
  toggleMaximize: () => ipcRenderer.invoke('lina:toggle-maximize'),
  closeWindow: () => ipcRenderer.invoke('lina:close-window'),
  openExternalUrl: (url) => ipcRenderer.invoke('lina:open-external-url', url),

  // Voice & Live session controls
  connectLive: () => ipcRenderer.invoke('lina:connect-live'),
  disconnectLive: () => ipcRenderer.invoke('lina:disconnect-live'),
  sendAudioChunk: (base64Pcm) => ipcRenderer.send('lina:audio-chunk', base64Pcm),
  sendAudioEnd: () => ipcRenderer.send('lina:audio-end'),

  // Chat & Direct Agent triggers
  sendChatText: (text) => ipcRenderer.invoke('lina:send-chat-text', text),
  emergencyStop: () => ipcRenderer.invoke('lina:emergency-stop'),
  resetAgentSession: () => ipcRenderer.invoke('lina:reset-agent-session'),
  resetAntigravitySession: () => ipcRenderer.invoke('lina:reset-antigravity'),
  runQuickMyAgentTest: () => ipcRenderer.invoke('lina:test-myagentai'),

  // Settings & Encrypted BYOK API Key management (raw key NEVER returned to renderer)
  getSettings: () => ipcRenderer.invoke('lina:get-settings'),
  updateSettings: (partial) => ipcRenderer.invoke('lina:update-settings', partial),
  validateAndSaveApiKey: (newKey) => ipcRenderer.invoke('lina:validate-and-save-api-key', newKey),
  saveGeminiApiKey: (newKey) => ipcRenderer.invoke('lina:save-api-key', newKey),
  clearGeminiApiKey: () => ipcRenderer.invoke('lina:clear-api-key'),

  // Event streams from Main -> Renderer
  onAudioOutput: (cb) => subscribe('lina:audio-output', cb),
  onAudioInterrupted: (cb) => subscribe('lina:audio-interrupted', cb),
  onStateChange: (cb) => subscribe('lina:state-change', cb),
  onSubtitle: (cb) => subscribe('lina:subtitle', cb),
  onUserTranscriptDelta: (cb) => subscribe('lina:user-transcript-delta', cb),
  onAssistantEnglishDelta: (cb) => subscribe('lina:assistant-english-delta', cb),
  onChatMessage: (cb) => subscribe('lina:chat-message', cb),
  onTelemetry: (cb) => subscribe('lina:telemetry', cb),
  onConnectionStatus: (cb) => subscribe('lina:connection-status', cb),
  onWakeTriggered: (cb) => subscribe('lina:wake-triggered', cb),
  onEnterSleep: (cb) => subscribe('lina:enter-sleep', cb),
  onError: (cb) => subscribe('lina:error', cb),
});
