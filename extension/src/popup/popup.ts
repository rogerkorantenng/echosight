/**
 * EchoSight Popup Script
 */

// Production URLs
const DASHBOARD_URL = 'https://main.d3b70blj8317cd.amplifyapp.com';

// Elements
const voiceBtn = document.getElementById('voice-btn') as HTMLButtonElement;
const statusIndicator = document.querySelector('.status-indicator') as HTMLElement;
const statusText = document.querySelector('.status-text') as HTMLElement;
const commandBtns = document.querySelectorAll('.command-btn');
const dashboardLink = document.getElementById('dashboard-link') as HTMLAnchorElement;

// Settings elements (will be created dynamically)
let settingsPanel: HTMLElement | null = null;

// State
let isListening = false;

// User settings
interface UserSettings {
  voiceSpeed: number;
  voicePitch: number;
  language: string;
  autoSpeak: boolean;
  showIndicator: boolean;
}

const defaultSettings: UserSettings = {
  voiceSpeed: 1.0,
  voicePitch: 1.0,
  language: 'en-US',
  autoSpeak: true,
  showIndicator: true,
};

// Initialize
function init() {
  setupEventListeners();
  checkStatus();
}

function setupEventListeners() {
  // Voice button
  voiceBtn.addEventListener('click', toggleVoice);

  // Quick command buttons
  commandBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const command = btn.getAttribute('data-command');
      if (command) {
        executeCommand(command);
      }
    });
  });

  // Dashboard link — include installation ID for per-user data
  dashboardLink.addEventListener('click', async (e) => {
    e.preventDefault();
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_INSTALLATION_ID' });
      const id = response?.response || '';
      const url = id ? `${DASHBOARD_URL}?id=${encodeURIComponent(id)}` : DASHBOARD_URL;
      chrome.tabs.create({ url });
    } catch {
      chrome.tabs.create({ url: DASHBOARD_URL });
    }
  });

  // Settings button (add to popup HTML)
  const settingsBtn = document.getElementById('settings-btn');
  if (settingsBtn) {
    settingsBtn.addEventListener('click', toggleSettings);
  }
}

async function loadSettings(): Promise<UserSettings> {
  const result = await chrome.storage.sync.get('echosightSettings');
  return { ...defaultSettings, ...result.echosightSettings };
}

async function saveSettings(settings: UserSettings): Promise<void> {
  await chrome.storage.sync.set({ echosightSettings: settings });
  // Notify content script of settings change
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'SETTINGS_UPDATED', settings });
  }
}

function toggleSettings() {
  if (settingsPanel) {
    settingsPanel.remove();
    settingsPanel = null;
    return;
  }
  createSettingsPanel();
}

async function createSettingsPanel() {
  const settings = await loadSettings();

  settingsPanel = document.createElement('div');
  settingsPanel.className = 'settings-panel';
  settingsPanel.innerHTML = `
    <h3>Settings</h3>
    <div class="setting-item">
      <label>Voice Speed</label>
      <input type="range" id="voice-speed" min="0.5" max="2" step="0.1" value="${settings.voiceSpeed}">
      <span id="speed-value">${settings.voiceSpeed}x</span>
    </div>
    <div class="setting-item">
      <label>Voice Pitch</label>
      <input type="range" id="voice-pitch" min="0.5" max="2" step="0.1" value="${settings.voicePitch}">
      <span id="pitch-value">${settings.voicePitch}</span>
    </div>
    <div class="setting-item">
      <label>
        <input type="checkbox" id="auto-speak" ${settings.autoSpeak ? 'checked' : ''}>
        Auto-speak responses
      </label>
    </div>
    <div class="setting-item">
      <label>
        <input type="checkbox" id="show-indicator" ${settings.showIndicator ? 'checked' : ''}>
        Show visual indicator
      </label>
    </div>
    <button id="save-settings" class="btn-primary">Save Settings</button>
  `;

  document.body.appendChild(settingsPanel);

  // Event listeners for settings
  const speedSlider = document.getElementById('voice-speed') as HTMLInputElement;
  const pitchSlider = document.getElementById('voice-pitch') as HTMLInputElement;
  const speedValue = document.getElementById('speed-value');
  const pitchValue = document.getElementById('pitch-value');

  speedSlider?.addEventListener('input', () => {
    if (speedValue) speedValue.textContent = `${speedSlider.value}x`;
  });

  pitchSlider?.addEventListener('input', () => {
    if (pitchValue) pitchValue.textContent = pitchSlider.value;
  });

  document.getElementById('save-settings')?.addEventListener('click', async () => {
    const newSettings: UserSettings = {
      voiceSpeed: parseFloat(speedSlider.value),
      voicePitch: parseFloat(pitchSlider.value),
      language: settings.language,
      autoSpeak: (document.getElementById('auto-speak') as HTMLInputElement).checked,
      showIndicator: (document.getElementById('show-indicator') as HTMLInputElement).checked,
    };
    await saveSettings(newSettings);
    updateStatus('ready', 'Settings saved');
    toggleSettings();
  });
}

async function toggleVoice() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (tab?.id) {
      const response = await chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_VOICE' });

      if (response?.listening !== undefined) {
        isListening = response.listening;
        updateUI();
      }
    }
  } catch (error) {
    console.error('Failed to toggle voice:', error);
    showError('Could not activate voice');
  }
}

async function executeCommand(command: string) {
  try {
    updateStatus('processing', 'Processing...');

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (tab?.id) {
      // Route command through content script so it can:
      // 1. Gather full page context (elements, etc.)
      // 2. Speak the response via TTS
      const response = await chrome.tabs.sendMessage(tab.id, {
        type: 'RUN_COMMAND',
        command,
      });

      if (response?.success) {
        updateStatus('ready', 'Done');
      } else {
        updateStatus('error', response?.error || 'Error');
      }
    }
  } catch (error) {
    console.error('Failed to execute command:', error);
    showError('Command failed');
  }
}

function updateUI() {
  if (isListening) {
    voiceBtn.classList.add('listening');
    updateStatus('listening', 'Listening...');
  } else {
    voiceBtn.classList.remove('listening');
    updateStatus('ready', 'Ready');
  }
}

function updateStatus(status: 'ready' | 'listening' | 'processing' | 'error', text: string) {
  statusIndicator.className = `status-indicator ${status}`;
  statusText.textContent = text;
}

function showError(message: string) {
  updateStatus('error', message);
  setTimeout(() => updateStatus('ready', 'Ready'), 3000);
}

async function checkStatus() {
  // Check if extension is properly connected to content script
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab?.url?.startsWith('http')) {
      updateStatus('error', 'Not available on this page');
      voiceBtn.disabled = true;
    }
  } catch (error) {
    console.error('Status check failed:', error);
  }
}

// Initialize on load
document.addEventListener('DOMContentLoaded', init);
