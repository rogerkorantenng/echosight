/**
 * EchoSight Content Script
 * Handles page interaction, voice capture, and UI automation
 */

import {
  initAccessibility,
  navigateHeadings,
  goToLandmark,
  showNumberOverlay,
  clearNumberOverlay,
  clickNumberedElement,
  describeImages,
  toggleFocusAnnouncement,
  startContinuousReading,
  stopContinuousReading,
  readNextParagraph,
  readPrevParagraph,
  repeatLast,
  speedUp,
  slowDown,
  getPageTextForSummary,
  readTable,
  tableNextRow,
  tableNextCol,
  playTone,
  toggleSoundCues,
  toggleHighContrast,
  zoomIn,
  zoomOut,
  saveBookmark,
  listBookmarks,
  toggleMutationAnnouncement,
} from './accessibility';

// State
let isListening = false;
let isProcessing = false;
let continuousMode = false;
let recognition: SpeechRecognition | null = null;
let indicator: HTMLElement | null = null;
let floatingBtn: HTMLElement | null = null;
let voiceSpeed = 1.0;
let voicePitch = 1.0;

// Initialize
function init() {
  console.log('EchoSight content script loaded');
  createIndicator();
  createFloatingButton();
  initSpeechRecognition();
  setupMessageListener();
  initAccessibility(speak, () => voiceSpeed, (s: number) => { voiceSpeed = s; });

  // Restore continuous mode across page navigations
  chrome.storage.local.get('echosightContinuousMode', (result) => {
    if (result.echosightContinuousMode && recognition) {
      continuousMode = true;
      updateFloatingButton();
      // Delay start to let the new page settle, retry if it fails
      setTimeout(() => {
        if (continuousMode && !isListening) {
          try { recognition!.start(); } catch {
            // Retry once more after another delay
            setTimeout(() => {
              if (continuousMode && !isListening) {
                try { recognition!.start(); } catch { /* give up */ }
              }
            }, 1000);
          }
        }
      }, 500);
    }
  });
}

// Initialize speech recognition
function initSpeechRecognition() {
  const SpeechRecognitionClass =
    (window as unknown as { SpeechRecognition?: new () => SpeechRecognition }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition }).webkitSpeechRecognition;

  if (!SpeechRecognitionClass) {
    console.warn('Speech recognition not supported');
    return;
  }

  recognition = new SpeechRecognitionClass();
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.lang = 'en-US';

  recognition.onresult = (event: SpeechRecognitionEvent) => {
    if (isProcessing) return;

    const lastResult = event.results[event.results.length - 1];
    if (!lastResult.isFinal) return;

    const transcript = lastResult[0].transcript.trim();
    if (!transcript) return;

    console.log('Voice command:', transcript);

    // If speaking, interrupt it (ChatGPT-style voice interruption)
    if (isSpeaking) {
      stopSpeaking();
    }

    isProcessing = true;
    recognition?.stop();
    updateFloatingButton();
    handleVoiceResult(transcript);
  };

  recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
    if (event.error === 'no-speech' || event.error === 'aborted') return;
    console.error('Speech error:', event.error);
    playTone('error');
    updateIndicator('error', getErrorMessage(event.error));
    isListening = false;
    updateFloatingButton();
    if (!continuousMode) {
      setTimeout(hideIndicator, 3000);
    }
  };

  recognition.onend = () => {
    isListening = false;
    updateFloatingButton();

    if (isProcessing) return;

    if (continuousMode) {
      updateIndicator('listening', 'Listening...');
      setTimeout(() => {
        if (continuousMode && !isProcessing && !isListening) {
          try { recognition?.start(); } catch { /* ignore */ }
        }
      }, 100);
    } else {
      hideIndicator();
    }
  };

  recognition.onstart = () => {
    isListening = true;
    playTone('start');
    updateIndicator('listening', 'Listening...');
    updateFloatingButton();
  };
}

function getErrorMessage(error: string): string {
  switch (error) {
    case 'not-allowed': return 'Mic access denied';
    case 'no-speech': return 'No speech detected';
    case 'network': return 'Network error';
    case 'audio-capture': return 'No microphone';
    default: return 'Error';
  }
}

// Create visual indicator
function createIndicator() {
  if (document.getElementById('echosight-indicator')) return;

  indicator = document.createElement('div');
  indicator.id = 'echosight-indicator';
  indicator.innerHTML = `
    <div class="echosight-indicator-content">
      <div class="echosight-mic-icon">
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
          <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
        </svg>
      </div>
      <span class="echosight-status">Ready</span>
    </div>
  `;
  indicator.style.cssText = `
    position: fixed;
    bottom: 90px;
    right: 20px;
    z-index: 2147483647;
    background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
    color: white;
    padding: 12px 20px;
    border-radius: 30px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
    display: none;
    align-items: center;
    gap: 10px;
    transition: all 0.3s ease;
    border: 1px solid rgba(249, 115, 22, 0.3);
  `;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes echosight-pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.7; transform: scale(1.1); }
    }
    #echosight-indicator .echosight-mic-icon {
      width: 20px;
      height: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.3s ease;
    }
    #echosight-indicator .echosight-mic-icon svg {
      width: 100%;
      height: 100%;
    }
    #echosight-indicator .echosight-indicator-content {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    #echosight-indicator.listening .echosight-mic-icon {
      color: #f97316;
      animation: echosight-pulse 1s infinite;
    }
    #echosight-indicator.processing .echosight-mic-icon {
      color: #3b82f6;
    }
    #echosight-indicator.error .echosight-mic-icon {
      color: #ef4444;
    }
    .echosight-highlight {
      outline: 3px solid #f97316 !important;
      outline-offset: 2px !important;
    }
  `;
  document.head.appendChild(style);
  document.body.appendChild(indicator);
}

// Floating mic button
function createFloatingButton() {
  if (document.getElementById('echosight-fab')) return;

  floatingBtn = document.createElement('div');
  floatingBtn.id = 'echosight-fab';
  floatingBtn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="currentColor" width="24" height="24">
      <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
      <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
    </svg>
  `;
  floatingBtn.title = 'EchoSight — Click to start/stop voice commands';

  const style = document.createElement('style');
  style.textContent = `
    #echosight-fab {
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 2147483646;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: linear-gradient(135deg, #f97316, #ea580c);
      color: white;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 4px 20px rgba(249, 115, 22, 0.4);
      transition: transform 0.2s, box-shadow 0.2s, background 0.3s;
      user-select: none;
    }
    #echosight-fab:hover {
      transform: scale(1.1);
      box-shadow: 0 6px 30px rgba(249, 115, 22, 0.6);
    }
    #echosight-fab:active { transform: scale(0.95); }
    #echosight-fab.listening {
      background: linear-gradient(135deg, #ef4444, #dc2626);
      animation: echosight-fab-pulse 1.5s infinite;
    }
    #echosight-fab.processing {
      background: linear-gradient(135deg, #3b82f6, #2563eb);
    }
    @keyframes echosight-fab-pulse {
      0%, 100% { box-shadow: 0 4px 20px rgba(239, 68, 68, 0.4); }
      50% { box-shadow: 0 4px 40px rgba(239, 68, 68, 0.8); }
    }
  `;
  document.head.appendChild(style);
  document.body.appendChild(floatingBtn);

  floatingBtn.addEventListener('click', () => {
    toggleVoice();
  });
}

function updateFloatingButton() {
  if (!floatingBtn) return;
  if (isListening) {
    floatingBtn.className = 'listening';
  } else if (isProcessing) {
    floatingBtn.className = 'processing';
  } else {
    floatingBtn.className = '';
  }
}

function updateIndicator(status: 'ready' | 'listening' | 'processing' | 'error', message: string) {
  if (!indicator) return;

  indicator.className = status;
  indicator.style.display = 'flex';

  const statusEl = indicator.querySelector('.echosight-status');
  if (statusEl) statusEl.textContent = message;

  const iconEl = indicator.querySelector('.echosight-mic-icon') as HTMLElement;
  if (iconEl) {
    const colors: Record<string, string> = {
      ready: '#4ade80',
      listening: '#f97316',
      processing: '#3b82f6',
      error: '#ef4444',
    };
    iconEl.style.color = colors[status];
  }
}

function hideIndicator() {
  if (indicator) indicator.style.display = 'none';
}

// Voice handlers
async function handleVoiceResult(transcript: string) {
  updateIndicator('processing', `"${transcript}"`);

  try {
    const pageContext = await getPageContext();

    const response = await chrome.runtime.sendMessage({
      type: 'PROCESS_COMMAND',
      command: transcript,
      pageContext,
    });

    // Restart recognition before speaking so voice can interrupt (ChatGPT-style)
    isProcessing = false;
    if (continuousMode && !isListening) {
      try { recognition?.start(); } catch { /* ignore */ }
    }

    if (response.success) {
      if (response.action === 'speak') {
        updateIndicator('ready', 'Speaking...');
        await speak(response.response || 'Done');
      } else if (response.action === 'read_page') {
        updateIndicator('ready', 'Reading...');
        const content = getMainContent();
        await speak(content.substring(0, 3000));
      } else if (response.action === 'none') {
        // Action already handled (e.g. accessibility actions executed in content script)
        updateIndicator('ready', 'Done');
      }
    } else {
      updateIndicator('error', response.error || 'Error');
      await speak(response.response || response.error || 'Something went wrong');
    }
  } catch (error) {
    console.error('Command error:', error);
    updateIndicator('error', 'Error');
    await speak('Sorry, something went wrong');
  }

  // Done speaking — restart recognition if continuous and not already listening
  updateFloatingButton();

  if (continuousMode) {
    updateIndicator('ready', 'Say a command...');
    if (!isListening) {
      setTimeout(() => {
        if (continuousMode && !isProcessing && !isListening) {
          try { recognition?.start(); } catch { /* ignore */ }
        }
      }, 300);
    }
  } else {
    setTimeout(hideIndicator, 3000);
  }
}

// Get page context
async function getPageContext() {
  return {
    url: window.location.href,
    title: document.title,
    elements: getInteractiveElements(),
  };
}

function getInteractiveElements(): Array<{type: string; text: string; visible: boolean}> {
  const elements: Array<{type: string; text: string; visible: boolean}> = [];

  document.querySelectorAll('button, [role="button"], input[type="submit"], input[type="button"]').forEach((el) => {
    const htmlEl = el as HTMLElement;
    if (isVisible(htmlEl)) {
      elements.push({ type: 'button', text: getElementText(htmlEl), visible: true });
    }
  });

  document.querySelectorAll('a[href]').forEach((el) => {
    const htmlEl = el as HTMLElement;
    if (isVisible(htmlEl)) {
      elements.push({ type: 'link', text: getElementText(htmlEl), visible: true });
    }
  });

  document.querySelectorAll('input:not([type="hidden"]), textarea, select').forEach((el) => {
    const htmlEl = el as HTMLInputElement;
    if (isVisible(htmlEl)) {
      elements.push({ type: 'input', text: htmlEl.placeholder || htmlEl.name || getLabel(htmlEl) || '', visible: true });
    }
  });

  return elements;
}

function isVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
}

function getElementText(el: HTMLElement): string {
  return (el.getAttribute('aria-label') || el.textContent?.trim() || el.getAttribute('title') || '').substring(0, 50);
}

function getLabel(input: HTMLInputElement): string {
  if (input.id) {
    const label = document.querySelector(`label[for="${input.id}"]`);
    if (label) return label.textContent?.trim() || '';
  }
  return '';
}

function getMainContent(): string {
  // Prioritized selectors — article first (best for blogs)
  const selectors = [
    'article', '[role="article"]',
    'main', '[role="main"]',
    '.post-content', '.entry-content', '.article-body', '.article-content',
    '.blog-post', '.post-body',
    '.content', '#content',
  ];

  let target: Element | null = null;
  for (const selector of selectors) {
    target = document.querySelector(selector);
    if (target) break;
  }
  if (!target) target = document.body;

  // Clone and strip noise
  const clone = target.cloneNode(true) as HTMLElement;
  const noiseSelectors = [
    'script', 'style', 'noscript', 'iframe', 'svg',
    'nav', 'header', 'footer', 'aside', 'form',
    '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]', '[role="complementary"]',
    '.ad', '.ads', '.advertisement', '.sidebar', '.menu', '.nav',
    '.breadcrumb', '.breadcrumbs', '.comments', '.comment-section',
    '.social-share', '.share-buttons', '.related-posts', '.related',
    '.widget', '.cookie-banner', '.cookie-notice', '.popup', '.modal',
    '.newsletter', '.subscribe', '.signup',
  ];
  for (const sel of noiseSelectors) {
    clone.querySelectorAll(sel).forEach(el => el.remove());
  }

  const text = (clone.textContent || '').replace(/\s+/g, ' ').trim();
  return text;
}

// Text-to-speech
let isSpeaking = false;
function stopSpeaking() {
  isSpeaking = false;
  speechSynthesis.cancel();
}

async function speak(text: string): Promise<void> {
  if (!text) return;

  // Cancel any ongoing speech and wait for Chrome to settle
  speechSynthesis.cancel();
  await new Promise(r => setTimeout(r, 50));

  // Split long text into sentences to avoid Chrome's ~15s TTS hang
  const chunks = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];

  isSpeaking = true;

  for (const chunk of chunks) {
    if (!isSpeaking) break; // Interrupted

    await new Promise<void>((resolve) => {
      const utterance = new SpeechSynthesisUtterance(chunk.trim());
      utterance.rate = voiceSpeed;
      utterance.pitch = voicePitch;
      utterance.volume = 1.0;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();

      speechSynthesis.speak(utterance);

      // Chrome workaround: resume if paused, and safety timeout
      const keepAlive = setInterval(() => {
        if (!isSpeaking) { speechSynthesis.cancel(); clearInterval(keepAlive); resolve(); return; }
        if (speechSynthesis.paused) speechSynthesis.resume();
      }, 5000);

      utterance.onend = () => { clearInterval(keepAlive); resolve(); };
      utterance.onerror = () => { clearInterval(keepAlive); resolve(); };
    });
  }

  isSpeaking = false;
}

// Message listener
function setupMessageListener() {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    handleMessage(message)
      .then(sendResponse)
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  });
}

async function handleMessage(message: Record<string, unknown>): Promise<{success: boolean; listening?: boolean; error?: string}> {
  switch (message.type) {
    case 'TOGGLE_VOICE':
      return toggleVoice();

    case 'RUN_COMMAND':
      handleVoiceResult(message.command as string);
      return { success: true };

    case 'EXECUTE_ACTION':
      return executeAction(message);

    case 'SETTINGS_UPDATED':
      loadUserSettings();
      return { success: true };

    default:
      return { success: false, error: 'Unknown message type' };
  }
}

function toggleVoice(): {success: boolean; listening: boolean} {
  // Stop any ongoing speech when toggling
  if (isSpeaking) {
    stopSpeaking();
  }

  if (isListening || continuousMode) {
    continuousMode = false;
    recognition?.stop();
    hideIndicator();
    updateFloatingButton();
    chrome.storage.local.set({ echosightContinuousMode: false });
  } else {
    continuousMode = true;
    try { recognition?.start(); } catch { /* ignore */ }
    updateFloatingButton();
    chrome.storage.local.set({ echosightContinuousMode: true });
  }
  return { success: true, listening: continuousMode };
}

async function executeAction(message: Record<string, unknown>): Promise<{success: boolean; error?: string; text?: string; elements?: Array<{type: string; text: string; visible: boolean}>}> {
  const action = message.action as string;
  try {
    switch (action) {
      case 'click': await clickElement(message.target as string); break;
      case 'scroll': scroll(message.direction as string); break;
      case 'navigate': await navigateTo(message.target as string); break;
      case 'fill_form': fillForm(message.data as Record<string, string>); break;
      case 'search': await searchOnPage(message.target as string); break;
      // Accessibility actions
      case 'next_heading': navigateHeadings('next'); break;
      case 'prev_heading': navigateHeadings('prev'); break;
      case 'go_to_landmark': goToLandmark(message.target as string); break;
      case 'show_numbers': showNumberOverlay(); break;
      case 'click_number': clickNumberedElement(message.number as number); break;
      case 'describe_images': describeImages(); break;
      case 'toggle_focus': toggleFocusAnnouncement(); break;
      case 'start_reading': startContinuousReading(); break;
      case 'stop_reading': stopContinuousReading(); break;
      case 'next_paragraph': readNextParagraph(); break;
      case 'prev_paragraph': readPrevParagraph(); break;
      case 'repeat_last': repeatLast(); break;
      case 'speed_up': speedUp(); break;
      case 'slow_down': slowDown(); break;
      case 'get_page_text': return { success: true, text: getPageTextForSummary() };
      case 'get_elements': return { success: true, elements: getInteractiveElements() };
      case 'agent_speak': await speak(message.text as string || ''); break;
      case 'read_table': readTable(); break;
      case 'table_next_row': tableNextRow(); break;
      case 'table_next_col': tableNextCol(); break;
      case 'toggle_sound_cues': toggleSoundCues(); break;
      case 'toggle_high_contrast': toggleHighContrast(); break;
      case 'zoom_in': zoomIn(); break;
      case 'zoom_out': zoomOut(); break;
      case 'save_bookmark': saveBookmark(); break;
      case 'list_bookmarks': listBookmarks(); break;
      case 'toggle_mutation_announcement': toggleMutationAnnouncement(); break;
      case 'clear_number_overlay': clearNumberOverlay(); break;
    }
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Action failed' };
  }
}

async function clickElement(target: string): Promise<void> {
  const normalizedTarget = target.toLowerCase().trim();
  const clickables = document.querySelectorAll(
    'button, a, [role="button"], input[type="submit"], input[type="button"], [onclick], label[for], summary, [tabindex]'
  );

  let bestMatch: { el: HTMLElement; score: number } | null = null;

  for (const el of clickables) {
    const htmlEl = el as HTMLElement;
    if (!isVisible(htmlEl)) continue;

    const texts = [
      el.textContent?.trim() || '',
      el.getAttribute('aria-label') || '',
      el.getAttribute('title') || '',
      el.getAttribute('alt') || '',
      el.getAttribute('value') || '',
      el.getAttribute('placeholder') || '',
      el.getAttribute('name') || '',
      el.getAttribute('id') || '',
      (el as HTMLAnchorElement).href ? new URL((el as HTMLAnchorElement).href, location.href).pathname : '',
    ].map(t => t.toLowerCase().trim()).filter(Boolean);

    for (const text of texts) {
      let score = 0;
      if (text === normalizedTarget) score = 100;
      else if (text.includes(normalizedTarget)) score = 80;
      else if (normalizedTarget.includes(text) && text.length > 2) score = 70;
      else {
        const targetWords = normalizedTarget.split(/\s+/);
        const textWords = text.split(/\s+/);
        const matchingWords = targetWords.filter(tw => textWords.some(ew => ew.includes(tw) || tw.includes(ew)));
        if (matchingWords.length > 0) score = (matchingWords.length / targetWords.length) * 60;
      }
      if (score > 0 && (!bestMatch || score > bestMatch.score)) {
        bestMatch = { el: htmlEl, score };
      }
    }
  }

  if (bestMatch && bestMatch.score >= 30) {
    const htmlEl = bestMatch.el;
    htmlEl.classList.add('echosight-highlight');
    htmlEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await new Promise(r => setTimeout(r, 300));
    htmlEl.click();
    setTimeout(() => htmlEl.classList.remove('echosight-highlight'), 1000);
    return;
  }

  throw new Error(`Could not find "${target}"`);
}

function scroll(direction: string): void {
  const amount = window.innerHeight * 0.8;
  switch (direction) {
    case 'up': window.scrollBy({ top: -amount, behavior: 'smooth' }); break;
    case 'down': window.scrollBy({ top: amount, behavior: 'smooth' }); break;
    case 'top': window.scrollTo({ top: 0, behavior: 'smooth' }); break;
    case 'bottom': window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); break;
  }
}

async function navigateTo(target: string): Promise<void> {
  const normalizedTarget = target.toLowerCase();
  const links = document.querySelectorAll('a[href]');
  for (const el of links) {
    const text = getElementText(el as HTMLElement).toLowerCase();
    const href = (el as HTMLAnchorElement).href.toLowerCase();
    if (text.includes(normalizedTarget) || href.includes(normalizedTarget)) {
      (el as HTMLAnchorElement).click();
      return;
    }
  }
  throw new Error(`Could not find "${target}"`);
}

function fillForm(data: Record<string, string>): void {
  if (!data || Object.keys(data).length === 0) {
    const inputs = document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]), textarea');
    inputs.forEach((input) => {
      const htmlInput = input as HTMLInputElement;
      const type = htmlInput.type || 'text';
      if (type === 'email') htmlInput.value = 'demo@echosight.app';
      else if (type === 'text') htmlInput.value = 'Demo User';
      htmlInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return;
  }
  for (const [label, value] of Object.entries(data)) {
    const input = findInput(label);
    if (input) {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
}

function findInput(label: string): HTMLInputElement | null {
  const normalized = label.toLowerCase();
  const inputs = document.querySelectorAll('input, textarea');
  for (const input of inputs) {
    const htmlInput = input as HTMLInputElement;
    const inputLabel = (htmlInput.placeholder || htmlInput.name || getLabel(htmlInput)).toLowerCase();
    if (inputLabel.includes(normalized)) return htmlInput;
  }
  return null;
}

async function searchOnPage(query: string): Promise<void> {
  const searchSelectors = [
    'input[type="search"]', 'input[name="q"]', 'input[name="query"]',
    'input[name="search"]', 'input[name="s"]', 'input[placeholder*="search" i]',
    'input[placeholder*="find" i]', 'input[aria-label*="search" i]',
    '[role="searchbox"]', '#search', '.search-input', '.search-box',
  ];

  let searchInput: HTMLInputElement | null = null;
  for (const selector of searchSelectors) {
    searchInput = document.querySelector(selector) as HTMLInputElement;
    if (searchInput && isVisible(searchInput)) break;
    searchInput = null;
  }

  if (!searchInput) {
    const inputs = document.querySelectorAll('input[type="text"], input:not([type])');
    for (const input of inputs) {
      if (isVisible(input as HTMLElement)) { searchInput = input as HTMLInputElement; break; }
    }
  }

  if (!searchInput) throw new Error('No search field found on this page');

  searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
  searchInput.classList.add('echosight-highlight');
  searchInput.focus();
  searchInput.value = query;
  searchInput.dispatchEvent(new Event('input', { bubbles: true }));
  searchInput.dispatchEvent(new Event('change', { bubbles: true }));

  await new Promise(r => setTimeout(r, 300));

  const form = searchInput.closest('form');
  if (form) {
    form.submit();
  } else {
    searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    searchInput.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    searchInput.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
  }

  setTimeout(() => searchInput!.classList.remove('echosight-highlight'), 1000);
}

async function loadUserSettings() {
  try {
    const result = await chrome.storage.sync.get('echosightSettings');
    if (result.echosightSettings) {
      voiceSpeed = result.echosightSettings.voiceSpeed || 1.0;
      voicePitch = result.echosightSettings.voicePitch || 1.0;
    }
  } catch {
    // Use defaults
  }
}

// Initialize
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

loadUserSettings();
